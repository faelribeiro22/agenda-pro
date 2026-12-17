import { Injectable } from "@nestjs/common";
import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import { Observable, lastValueFrom } from "rxjs";
import type { Request } from "express";
import { getRequestStore, requireRequestStore } from "../database/context.js";
import type { TenantContextService } from "../database/tenant-context.js";

/**
 * Abre uma transação por requisição autenticada e define o contexto RLS com
 * `set_config(..., true)` (transacional):
 * - usuário de tenant: `app.tenant_id` + `app.user_id`;
 * - platform owner em rota administrativa: `app.is_platform = on` + `app.user_id`.
 *
 * Commit no sucesso, rollback em erro. Como o setting é local à transação, não
 * há vazamento para outras requisições que reutilizem a conexão do pool.
 */
@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  constructor(private readonly tenancy: TenantContextService) {}

  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const store = getRequestStore();
    const identity = store?.identity;
    if (!store || !identity) {
      return next.handle();
    }

    const stream = next.handle();
    const userId = identity.user.id;

    const runInTx = (
      run: (fn: Parameters<TenantContextService["runWithTenant"]>[1]) => Promise<unknown>,
    ): Observable<unknown> =>
      new Observable((subscriber) => {
        let active = true;
        run(async (tx) => {
          const requestStore = requireRequestStore();
          const previous = requestStore.tx;
          requestStore.tx = tx;
          try {
            const value = await lastValueFrom(stream, { defaultValue: undefined });
            if (active) {
              subscriber.next(value);
              subscriber.complete();
            }
          } finally {
            requestStore.tx = previous;
          }
        }).catch((error: unknown) => {
          if (active) {
            subscriber.error(error);
          }
        });
        return () => {
          active = false;
        };
      });

    // Rotas administrativas explícitas usam contexto de plataforma mesmo que o
    // owner também tenha um tenant selecionado por header.
    if (store.usePlatformContext && identity.isPlatformOwner) {
      return runInTx((fn) => this.tenancy.runAsPlatform(fn, { userId }));
    }

    if (identity.tenant) {
      const tenantId = identity.tenant.id;
      return runInTx((fn) => this.tenancy.runWithTenant(tenantId, fn, { userId }));
    }

    return stream;
  }
}

export type { Request };
