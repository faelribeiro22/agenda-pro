import { Injectable } from "@nestjs/common";
import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { concatMap } from "rxjs";
import type { Observable } from "rxjs";
import type { Request } from "express";
import { getRequestStore } from "../database/context.js";
import type { AuditService } from "./audit.service.js";
import { AUDIT_ACTION_KEY } from "../auth/decorators.js";

/**
 * Registra auditoria de mutações (POST/PUT/PATCH/DELETE) cujo handler tenha
 * `@AuditAction`. Roda dentro da transação da requisição (interceptor externo),
 * então a escrita de auditoria participa do commit/rollback.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") {
      return next.handle();
    }
    const request = context.switchToHttp().getRequest<Request>();
    if (["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase())) {
      return next.handle();
    }
    const action = this.reflector.get<string>(AUDIT_ACTION_KEY, context.getHandler());
    if (!action) {
      return next.handle();
    }

    const store = getRequestStore();
    if (!store?.identity) {
      return next.handle();
    }

    return next.handle().pipe(
      concatMap(async (value: unknown) => {
        await this.recordSuccess(action, request);
        return value;
      }),
    );
  }

  async recordSuccess(action: string, request: Request): Promise<void> {
    if (getRequestStore()?.auditRecorded) {
      return;
    }
    const params = request.params as Record<string, string>;
    const resourceId = params.id ?? params.tenantId ?? params.membershipId ?? params.roleId ?? null;
    const [resourceType] = action.split(".");
    await this.auditService.record({
      action,
      resourceType: resourceType ?? "unknown",
      resourceId: resourceId ?? null,
      metadata: {
        method: request.method,
        path: request.route?.path ?? request.path,
      },
    });
  }
}
