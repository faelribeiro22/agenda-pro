import { Injectable } from "@nestjs/common";
import type { DatabaseService } from "./db.js";
import type { DbTransaction } from './db.js';
import { getCurrentTransaction } from "./context.js";

@Injectable()
export class TenantContextService {
  constructor(private readonly database: DatabaseService) {}

  runWithTenant<T>(
    tenantId: string,
    fn: (tx: DbTransaction) => Promise<T>,
    options?: { userId?: string },
  ): Promise<T> {
    return this.database.withSessionSettings(
      {
        "app.tenant_id": tenantId,
        "app.user_id": options?.userId,
      },
      fn,
    );
  }

  /**
   * Contexto de plataforma (cross-tenant), restrito a operações autorizadas de
   * platform owner/seed. Em produção, a role do banco deve ter privilégios
   * mínimos; este setting é defesa em profundidade para as policies.
   */
  runAsPlatform<T>(
    fn: (tx: DbTransaction) => Promise<T>,
    options?: { userId?: string },
  ): Promise<T> {
    return this.database.withSessionSettings(
      {
        "app.is_platform": "on",
        "app.user_id": options?.userId,
      },
      fn,
    );
  }

  runWithUser<T>(userId: string, fn: (tx: DbTransaction) => Promise<T>): Promise<T> {
    return this.database.withSessionSettings({ "app.user_id": userId }, fn);
  }

  runWithInvitationToken<T>(tokenHash: string, fn: (tx: DbTransaction) => Promise<T>): Promise<T> {
    return this.database.withSessionSettings({ "app.invitation_token_hash": tokenHash }, fn);
  }

  getTransaction(): DbTransaction {
    const tx = getCurrentTransaction();
    if (!tx) {
      throw new Error("No tenant/platform transaction in the current request context");
    }
    return tx;
  }
}
