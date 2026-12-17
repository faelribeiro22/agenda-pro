import { Injectable } from "@nestjs/common";
import { and, count, desc, eq, gte, lte } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { ActorType, Paginated } from "@agenda-pro/contracts";
import type { DbTransaction } from "../database/db.js";
import { getCurrentTransaction, getRequestStore } from "../database/context.js";
import type { TenantContextService } from "../database/tenant-context.js";
import { auditLogs } from "../database/schema.js";
import { offsetFor, paginate } from "../common/pagination.js";

export interface AuditInput {
  action: string;
  resourceType: string;
  resourceId?: string | null;
  tenantId?: string | null;
  actorType?: ActorType;
  actorUserId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface AuditListFilters {
  page: number;
  pageSize: number;
  action?: string;
  resourceType?: string;
  actorUserId?: string;
  tenantId?: string;
  from?: Date;
  to?: Date;
}

@Injectable()
export class AuditService {
  constructor(private readonly tenancy: TenantContextService) {}

  private valuesFor(input: AuditInput) {
    const store = getRequestStore();
    const identity = store?.identity;
    const actorType: ActorType =
      input.actorType ??
      (identity?.isPlatformOwner ? "platform_owner" : identity?.tenant ? "tenant_user" : "system");
    const actorUserId = input.actorUserId ?? identity?.user.id ?? null;
    const tenantId = input.tenantId === undefined ? (identity?.tenant?.id ?? null) : input.tenantId;

    return {
      tenantId,
      actorType,
      actorUserId,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      metadata: input.metadata ?? {},
      requestId: store?.requestId ?? null,
      ipAddress: store?.ip ?? null,
      userAgent: store?.userAgent ?? null,
    };
  }

  async record(input: AuditInput): Promise<void> {
    const values = this.valuesFor(input);
    const currentTx = getCurrentTransaction();
    if (currentTx) {
      await this.recordInTx(currentTx, input);
      return;
    }
    if (values.tenantId) {
      await this.tenancy.runWithTenant(
        values.tenantId,
        async (tx) => {
          await this.recordInTx(tx, input);
        },
        { userId: values.actorUserId ?? undefined },
      );
      return;
    }
    await this.tenancy.runAsPlatform(
      async (tx) => {
        await this.recordInTx(tx, input);
      },
      { userId: values.actorUserId ?? undefined },
    );
  }

  async recordInTx(tx: DbTransaction, input: AuditInput): Promise<void> {
    await tx.insert(auditLogs).values(this.valuesFor(input));
    const store = getRequestStore();
    if (store) {
      store.auditRecorded = true;
    }
  }

  async list(filters: AuditListFilters): Promise<Paginated<typeof auditLogs.$inferSelect>> {
    const tx = this.tenancy.getTransaction();
    const conditions: Array<SQL> = [];
    if (filters.tenantId) {
      conditions.push(eq(auditLogs.tenantId, filters.tenantId));
    }
    if (filters.action) {
      conditions.push(eq(auditLogs.action, filters.action));
    }
    if (filters.resourceType) {
      conditions.push(eq(auditLogs.resourceType, filters.resourceType));
    }
    if (filters.actorUserId) {
      conditions.push(eq(auditLogs.actorUserId, filters.actorUserId));
    }
    if (filters.from) {
      conditions.push(gte(auditLogs.createdAt, filters.from));
    }
    if (filters.to) {
      conditions.push(lte(auditLogs.createdAt, filters.to));
    }
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const items = await tx
      .select()
      .from(auditLogs)
      .where(where)
      .orderBy(desc(auditLogs.createdAt))
      .limit(filters.pageSize)
      .offset(offsetFor(filters.page, filters.pageSize));
    const totalRows = await tx.select({ value: count() }).from(auditLogs).where(where);
    const total = totalRows[0]?.value ?? 0;
    return paginate(items, filters.page, filters.pageSize, total);
  }
}
