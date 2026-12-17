import { Injectable } from "@nestjs/common";
import { and, asc, count, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { PERMISSION_KEYS } from "@agenda-pro/contracts";
import type { PermissionKey, SystemRoleTemplate } from "@agenda-pro/contracts";
import type { DbTransaction } from "../database/db.js";
import { conflict, notFound } from "../common/errors.js";
import type { TenantContextService } from "../database/tenant-context.js";
import { membershipRoles, tenantRoles, rolePermissions, permissions } from "../database/schema.js";
import type { PermissionsService } from "./permissions.service.js";

const permissionKeySchema = z.enum(PERMISSION_KEYS);

export const roleCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(255).optional(),
  permissions: z.array(permissionKeySchema).max(PERMISSION_KEYS.length).default([]),
});

export const roleUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(255).nullable().optional(),
    permissions: z.array(permissionKeySchema).max(PERMISSION_KEYS.length).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "Informe ao menos um campo" });

export interface RoleView {
  id: string;
  key: string | null;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: Array<PermissionKey>;
  createdAt: Date;
  updatedAt: Date;
}

type RoleRow = {
  id: string;
  key: string | null;
  name: string;
  description: string | null;
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
  permissions: Array<string>;
};

@Injectable()
export class RolesService {
  constructor(
    private readonly tenancy: TenantContextService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private getTx(): DbTransaction {
    return this.tenancy.getTransaction();
  }

  async list(tenantId: string): Promise<Array<RoleView>> {
    const rows = await this.getTx()
      .select({
        id: tenantRoles.id,
        key: tenantRoles.key,
        name: tenantRoles.name,
        description: tenantRoles.description,
        isSystem: tenantRoles.isSystem,
        createdAt: tenantRoles.createdAt,
        updatedAt: tenantRoles.updatedAt,
        permissions: sql<
          Array<string>
        >`coalesce(array_agg(distinct ${rolePermissions.permissionKey}) filter (where ${rolePermissions.permissionKey} is not null), '{}')`,
      })
      .from(tenantRoles)
      .leftJoin(rolePermissions, eq(rolePermissions.roleId, tenantRoles.id))
      .where(eq(tenantRoles.tenantId, tenantId))
      .groupBy(tenantRoles.id)
      .orderBy(asc(tenantRoles.name));
    return rows.map(mapRole);
  }

  async get(tenantId: string, roleId: string): Promise<RoleView> {
    const role = await this.findRole(this.getTx(), tenantId, roleId);
    if (!role) {
      throw notFound("Role não encontrada");
    }
    return role;
  }

  async findRole(tx: DbTransaction, tenantId: string, roleId: string): Promise<RoleView | null> {
    const rows = await tx
      .select({
        id: tenantRoles.id,
        key: tenantRoles.key,
        name: tenantRoles.name,
        description: tenantRoles.description,
        isSystem: tenantRoles.isSystem,
        createdAt: tenantRoles.createdAt,
        updatedAt: tenantRoles.updatedAt,
        permissions: sql<
          Array<string>
        >`coalesce(array_agg(distinct ${rolePermissions.permissionKey}) filter (where ${rolePermissions.permissionKey} is not null), '{}')`,
      })
      .from(tenantRoles)
      .leftJoin(rolePermissions, eq(rolePermissions.roleId, tenantRoles.id))
      .where(and(eq(tenantRoles.id, roleId), eq(tenantRoles.tenantId, tenantId)))
      .groupBy(tenantRoles.id)
      .limit(1);
    return rows[0] ? mapRole(rows[0]) : null;
  }

  async create(
    tenantId: string,
    input: z.infer<typeof roleCreateSchema>,
    actorUserId: string,
  ): Promise<RoleView> {
    const tx = this.getTx();
    await this.assertNameAvailable(tx, tenantId, input.name);
    const uniquePermissions = [...new Set(input.permissions)];
    await this.assertPermissionsExist(tx, uniquePermissions);

    const [created] = await tx
      .insert(tenantRoles)
      .values({
        tenantId,
        key: null,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        isSystem: false,
      })
      .returning();
    if (!created) {
      throw conflict("Não foi possível criar a role");
    }

    if (uniquePermissions.length > 0) {
      await tx.insert(rolePermissions).values(
        uniquePermissions.map((permissionKey) => ({
          roleId: created.id,
          tenantId,
          permissionKey,
        })),
      );
    }
    await this.permissionsService.bumpRbacVersion(tx, tenantId);
    this.permissionsService.invalidateTenant(tenantId);
    void actorUserId;
    return this.get(tenantId, created.id);
  }

  async update(
    tenantId: string,
    roleId: string,
    input: z.infer<typeof roleUpdateSchema>,
  ): Promise<RoleView> {
    const tx = this.getTx();
    const existing = await this.findRole(tx, tenantId, roleId);
    if (!existing) {
      throw notFound("Role não encontrada");
    }
    if (existing.key === "admin" && input.permissions !== undefined) {
      throw conflict("A role Administrador sempre possui todas as permissões");
    }
    if (
      input.name !== undefined &&
      input.name.trim().toLowerCase() !== existing.name.toLowerCase()
    ) {
      await this.assertNameAvailable(tx, tenantId, input.name, roleId);
    }
    if (input.permissions !== undefined) {
      const uniquePermissions = [...new Set(input.permissions)];
      await this.assertPermissionsExist(tx, uniquePermissions);
    }

    await tx
      .update(tenantRoles)
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description?.trim() || null }
          : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(tenantRoles.id, roleId), eq(tenantRoles.tenantId, tenantId)));

    if (input.permissions !== undefined) {
      const uniquePermissions = [...new Set(input.permissions)];
      await tx
        .delete(rolePermissions)
        .where(and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.tenantId, tenantId)));
      if (uniquePermissions.length > 0) {
        await tx.insert(rolePermissions).values(
          uniquePermissions.map((permissionKey) => ({
            roleId,
            tenantId,
            permissionKey,
          })),
        );
      }
    }

    await this.permissionsService.bumpRbacVersion(tx, tenantId);
    this.permissionsService.invalidateTenant(tenantId);
    return this.get(tenantId, roleId);
  }

  async remove(tenantId: string, roleId: string): Promise<void> {
    const tx = this.getTx();
    const existing = await this.findRole(tx, tenantId, roleId);
    if (!existing) {
      throw notFound("Role não encontrada");
    }
    if (existing.isSystem) {
      throw conflict("Roles de sistema não podem ser removidas");
    }
    const usage = await tx
      .select({ value: count() })
      .from(membershipRoles)
      .where(and(eq(membershipRoles.roleId, roleId), eq(membershipRoles.tenantId, tenantId)));
    if ((usage[0]?.value ?? 0) > 0) {
      throw conflict("Role em uso por um ou mais membros do tenant");
    }
    await tx
      .delete(tenantRoles)
      .where(and(eq(tenantRoles.id, roleId), eq(tenantRoles.tenantId, tenantId)));
    await this.permissionsService.bumpRbacVersion(tx, tenantId);
    this.permissionsService.invalidateTenant(tenantId);
  }

  async assertPermissionsExist(tx: DbTransaction, keys: Array<PermissionKey>): Promise<void> {
    if (keys.length === 0) {
      return;
    }
    const rows = await tx
      .select({ key: permissions.key })
      .from(permissions)
      .where(inArray(permissions.key, keys));
    if (rows.length !== keys.length) {
      const found = new Set(rows.map((row) => row.key));
      const missing = keys.filter((key) => !found.has(key));
      throw conflict(`Permissões desconhecidas no catálogo: ${missing.join(", ")}`);
    }
  }

  private async assertNameAvailable(
    tx: DbTransaction,
    tenantId: string,
    name: string,
    ignoreRoleId?: string,
  ): Promise<void> {
    const conditions = [
      eq(tenantRoles.tenantId, tenantId),
      sql`lower(${tenantRoles.name}) = lower(${name.trim()})`,
    ];
    if (ignoreRoleId) {
      conditions.push(ne(tenantRoles.id, ignoreRoleId));
    }
    const rows = await tx
      .select({ id: tenantRoles.id })
      .from(tenantRoles)
      .where(and(...conditions))
      .limit(1);
    if (rows.length > 0) {
      throw conflict("Já existe uma role com este nome no tenant");
    }
  }

  /** Cria as roles de sistema do tenant a partir dos templates do contrato. */
  async seedSystemRoles(
    tx: DbTransaction,
    tenantId: string,
    templates: ReadonlyArray<SystemRoleTemplate>,
  ) {
    for (const template of templates) {
      const existing = await tx
        .select({ id: tenantRoles.id })
        .from(tenantRoles)
        .where(and(eq(tenantRoles.tenantId, tenantId), eq(tenantRoles.key, template.key)))
        .limit(1);
      let roleId = existing[0]?.id;
      if (!roleId) {
        const [inserted] = await tx
          .insert(tenantRoles)
          .values({
            tenantId,
            key: template.key,
            name: template.name,
            description: template.description,
            isSystem: true,
          })
          .returning({ id: tenantRoles.id });
        if (!inserted) {
          throw new Error("Failed to seed system role");
        }
        roleId = inserted.id;
      }
      const currentPermissions = await tx
        .select({ permissionKey: rolePermissions.permissionKey })
        .from(rolePermissions)
        .where(eq(rolePermissions.roleId, roleId));
      const currentSet = new Set(currentPermissions.map((row) => row.permissionKey));
      const missing = template.permissions.filter((key) => !currentSet.has(key));
      if (missing.length > 0) {
        await tx.insert(rolePermissions).values(
          missing.map((permissionKey) => ({
            roleId,
            tenantId,
            permissionKey,
          })),
        );
      }
    }
  }
}

function mapRole(row: RoleRow): RoleView {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    isSystem: row.isSystem,
    permissions: (row.permissions ?? []) as Array<PermissionKey>,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
