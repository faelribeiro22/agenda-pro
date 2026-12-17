import { Injectable } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";
import type { PermissionKey } from "@agenda-pro/contracts";
import type { DbTransaction } from "../database/db.js";
import type { TenantContextService } from "../database/tenant-context.js";
import { membershipRoles, rolePermissions, tenantSettings } from "../database/schema.js";

const CACHE_TTL_MS = 15_000;

interface CacheEntry {
  permissions: Array<PermissionKey>;
  expiresAt: number;
}

/**
 * Cache em memória por (tenant, membership) com TTL curto e invalidação
 * explícita em toda mutação de RBAC. O banco é a fonte da verdade. Em múltiplas
 * instâncias, a defasagem máxima é o TTL; mutações também incrementam
 * `tenant_settings.rbac_version` para observabilidade/auditoria.
 */
@Injectable()
export class PermissionsService {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(private readonly tenancy: TenantContextService) {}

  async getEffectivePermissions(
    tenantId: string,
    membershipId: string,
  ): Promise<Array<PermissionKey>> {
    const cacheKey = `${tenantId}:${membershipId}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return [...cached.permissions];
    }

    const permissions = await this.tenancy.runWithTenant(tenantId, async (tx) => {
      const rows = await tx
        .selectDistinct({ permissionKey: rolePermissions.permissionKey })
        .from(rolePermissions)
        .innerJoin(
          membershipRoles,
          and(
            eq(membershipRoles.roleId, rolePermissions.roleId),
            eq(membershipRoles.tenantId, rolePermissions.tenantId),
          ),
        )
        .where(
          and(
            eq(membershipRoles.membershipId, membershipId),
            eq(membershipRoles.tenantId, tenantId),
          ),
        );
      return rows.map((row) => row.permissionKey as PermissionKey).sort();
    });

    this.cache.set(cacheKey, {
      permissions: [...permissions],
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
    return permissions;
  }

  invalidateTenant(tenantId: string): void {
    const prefix = `${tenantId}:`;
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  invalidateMembership(tenantId: string, membershipId: string): void {
    this.cache.delete(`${tenantId}:${membershipId}`);
  }

  /** Incrementa a versão de RBAC do tenant na transação corrente. */
  async bumpRbacVersion(tx: DbTransaction, tenantId: string): Promise<void> {
    await tx
      .update(tenantSettings)
      .set({
        rbacVersion: sql`${tenantSettings.rbacVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(tenantSettings.tenantId, tenantId));
  }
}
