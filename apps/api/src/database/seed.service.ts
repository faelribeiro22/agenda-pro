import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { PERMISSIONS, SYSTEM_ROLES } from "@agenda-pro/contracts";
import type { TenantContextService } from "./tenant-context.js";
import { classTypes, levels, permissions, tenantSettings, tenants } from "./schema.js";
import type { RolesService } from "../rbac/roles.service.js";

const DEFAULT_LEVELS = [
  { key: "basic", name: "Básico", sortOrder: 1 },
  { key: "intermediate", name: "Intermediário", sortOrder: 2 },
  { key: "advanced", name: "Avançado", sortOrder: 3 },
  { key: "business", name: "Business", sortOrder: 4 },
] as const;

const DEFAULT_CLASS_TYPES = [
  { key: "regular", name: "Aula regular", sortOrder: 1 },
  { key: "trial", name: "Aula experimental", sortOrder: 2 },
  { key: "conversation", name: "Conversação", sortOrder: 3 },
  { key: "exam_prep", name: "Preparatório para exames", sortOrder: 4 },
] as const;

export interface SeedSummary {
  permissions: number;
  levels: number;
  classTypes: number;
  tenantsProcessed: number;
}

/**
 * Seed idempotente: pode ser executado repetidamente sem duplicar dados.
 * - catálogo de permissões (fonte: packages/contracts);
 * - níveis e tipos de aula padrão;
 * - settings e roles de sistema para tenants existentes.
 */
@Injectable()
export class SeedService {
  constructor(
    private readonly tenancy: TenantContextService,
    private readonly rolesService: RolesService,
  ) {}

  async run(): Promise<SeedSummary> {
    return this.tenancy.runAsPlatform(async (tx) => {
      for (const permission of PERMISSIONS) {
        await tx
          .insert(permissions)
          .values({
            key: permission.key,
            groupName: permission.group,
            description: permission.description,
          })
          .onConflictDoUpdate({
            target: permissions.key,
            set: {
              groupName: sql`excluded.group_name`,
              description: sql`excluded.description`,
              updatedAt: new Date(),
            },
          });
      }

      for (const level of DEFAULT_LEVELS) {
        await tx
          .insert(levels)
          .values({ key: level.key, name: level.name, sortOrder: level.sortOrder })
          .onConflictDoUpdate({
            target: levels.key,
            set: {
              name: sql`excluded.name`,
              sortOrder: sql`excluded.sort_order`,
              updatedAt: new Date(),
            },
          });
      }

      for (const classType of DEFAULT_CLASS_TYPES) {
        await tx
          .insert(classTypes)
          .values({ key: classType.key, name: classType.name, sortOrder: classType.sortOrder })
          .onConflictDoUpdate({
            target: classTypes.key,
            set: {
              name: sql`excluded.name`,
              sortOrder: sql`excluded.sort_order`,
              updatedAt: new Date(),
            },
          });
      }

      const tenantRows = await tx
        .select({ id: tenants.id })
        .from(tenants)
        .where(sql`${tenants.status} <> 'deleted'`);
      for (const tenant of tenantRows) {
        await tx.insert(tenantSettings).values({ tenantId: tenant.id }).onConflictDoNothing();
        await this.rolesService.seedSystemRoles(tx, tenant.id, SYSTEM_ROLES);
      }

      return {
        permissions: PERMISSIONS.length,
        levels: DEFAULT_LEVELS.length,
        classTypes: DEFAULT_CLASS_TYPES.length,
        tenantsProcessed: tenantRows.length,
      };
    });
  }
}
