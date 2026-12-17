import { Inject, Injectable } from "@nestjs/common";
import { and, count, eq, gt, ilike, inArray, ne, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { z } from "zod";
import { PERMISSIONS, SYSTEM_ROLES } from "@agenda-pro/contracts";
import type { Paginated, TenantSettingsDto, TenantStatus } from "@agenda-pro/contracts";
import { AppException, conflict, notFound } from "../common/errors.js";
import { offsetFor, paginate, resolveSortColumn } from "../common/pagination.js";
import { APP_CONFIG } from "../config/config.js";
import type { AppConfig } from "../config/config.js";
import type { DbTransaction } from "../database/db.js";
import type { TenantContextService } from "../database/tenant-context.js";
import {
  membershipRoles,
  permissions,
  tenantInvitations,
  tenantMemberships,
  tenantRoles,
  tenantSettings,
  tenants,
} from "../database/schema.js";
import type { AuditService } from "../audit/audit.service.js";
import type { AuthService } from "../auth/auth.service.js";
import type { EmailService } from "../auth/email.service.js";
import type { RolesService } from "../rbac/roles.service.js";
import {
  buildInvitationUrl,
  generateInvitationToken,
  INVITATION_TTL_MS,
} from "../invitations/token.js";

export const emailSchema = z
  .string()
  .trim()
  .min(3)
  .max(320)
  .transform((value) => value.toLowerCase())
  .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), { message: "E-mail inválido" });

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(40)
  .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/, {
    message: "Slug deve conter letras minúsculas, números e hífens",
  });

export const createTenantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: slugSchema,
  plan: z.string().trim().min(1).max(40).default("free"),
  contactName: z.string().trim().max(120).optional(),
  contactEmail: emailSchema.optional(),
  contactPhone: z.string().trim().max(40).optional(),
  ownerEmail: emailSchema,
  ownerName: z.string().trim().max(120).optional(),
});

export const updateTenantSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    slug: slugSchema.optional(),
    plan: z.string().trim().min(1).max(40).optional(),
    contactName: z.string().trim().max(120).nullable().optional(),
    contactEmail: z.union([emailSchema, z.null()]).optional(),
    contactPhone: z.string().trim().max(40).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "Informe ao menos um campo" });

export const listTenantsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: z.enum(["active", "suspended", "deleted"]).optional(),
  sort: z.enum(["createdAt", "name", "slug", "status", "plan"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export interface TenantUsage {
  members: number;
  activeMembers: number;
  invitedMembers: number;
  inactiveMembers: number;
  roles: number;
  pendingInvitations: number;
}

export interface TenantMemberView {
  id: string;
  userId: string | null;
  email: string;
  name: string | null;
  status: string;
  roles: Array<{ id: string; name: string; key: string | null }>;
  createdAt: Date;
  activatedAt: Date | null;
}

export interface TenantAdminView {
  id: string;
  slug: string;
  name: string;
  status: TenantStatus;
  plan: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  suspendedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  settings: TenantSettingsDto;
  usage: TenantUsage;
}

export interface TenantDetailView extends TenantAdminView {
  members: Array<TenantMemberView>;
}

export interface CreatedInvitationView {
  id: string;
  email: string;
  expiresAt: Date;
  inviteUrl: string;
}

const SORT_COLUMNS = {
  createdAt: tenants.createdAt,
  name: tenants.name,
  slug: tenants.slug,
  status: tenants.status,
  plan: tenants.plan,
} as const;

@Injectable()
export class TenantAdminService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly tenancy: TenantContextService,
    private readonly rolesService: RolesService,
    private readonly auditService: AuditService,
    private readonly authService: AuthService,
    private readonly emailService: EmailService,
  ) {}

  private getTx(): DbTransaction {
    return this.tenancy.getTransaction();
  }

  private async ensurePermissionCatalog(tx: DbTransaction): Promise<void> {
    await tx
      .insert(permissions)
      .values(
        PERMISSIONS.map((permission) => ({
          key: permission.key,
          groupName: permission.group,
          description: permission.description,
        })),
      )
      .onConflictDoNothing();
  }

  async list(query: z.infer<typeof listTenantsQuerySchema>): Promise<Paginated<TenantAdminView>> {
    const tx = this.getTx();
    const conditions: Array<SQL> = [];
    if (query.status) {
      conditions.push(eq(tenants.status, query.status));
    } else {
      conditions.push(ne(tenants.status, "deleted"));
    }
    if (query.q) {
      const pattern = `%${query.q.replaceAll(/[%_]/g, String.raw`\$&`)}%`;
      conditions.push(
        or(
          ilike(tenants.name, pattern),
          ilike(tenants.slug, pattern),
          ilike(tenants.contactEmail, pattern),
        ) as SQL,
      );
    }
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const column = resolveSortColumn(query.sort, SORT_COLUMNS, SORT_COLUMNS.createdAt);
    const orderBy = query.order === "asc" ? sql`${column} asc` : sql`${column} desc`;

    const rows = await tx
      .select()
      .from(tenants)
      .where(where)
      .orderBy(orderBy)
      .limit(query.pageSize)
      .offset(offsetFor(query.page, query.pageSize));
    const totalRows = await tx.select({ value: count() }).from(tenants).where(where);

    const ids = rows.map((row) => row.id);
    const settingsMap = await this.settingsFor(ids);
    const usageMap = await this.usageFor(ids);

    const items = rows.map((row) =>
      this.toView(
        row,
        settingsMap.get(row.id) ?? defaultSettings(),
        usageMap.get(row.id) ?? emptyUsage(),
      ),
    );
    return paginate(items, query.page, query.pageSize, totalRows[0]?.value ?? 0);
  }

  async getDetail(tenantId: string): Promise<TenantDetailView> {
    const tx = this.getTx();
    const tenant = await this.findTenantOrThrow(tx, tenantId);
    const settingsMap = await this.settingsFor([tenantId]);
    const usageMap = await this.usageFor([tenantId]);
    const members = await this.membersFor(tenantId);
    return {
      ...this.toView(
        tenant,
        settingsMap.get(tenantId) ?? defaultSettings(),
        usageMap.get(tenantId) ?? emptyUsage(),
      ),
      members,
    };
  }

  async create(
    input: z.infer<typeof createTenantSchema>,
    actorUserId: string,
  ): Promise<{ tenant: TenantDetailView; ownerInvitation: CreatedInvitationView }> {
    const tx = this.getTx();
    await this.ensurePermissionCatalog(tx);

    const existingSlug = await tx
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.slug, input.slug))
      .limit(1);
    if (existingSlug.length > 0) {
      throw conflict("Slug de tenant já está em uso");
    }

    const [tenant] = await tx
      .insert(tenants)
      .values({
        name: input.name.trim(),
        slug: input.slug,
        plan: input.plan,
        contactName: input.contactName?.trim() || null,
        contactEmail: input.contactEmail ?? null,
        contactPhone: input.contactPhone?.trim() || null,
      })
      .returning();
    if (!tenant) {
      throw conflict("Não foi possível criar o tenant");
    }

    await tx.insert(tenantSettings).values({ tenantId: tenant.id });
    await this.rolesService.seedSystemRoles(tx, tenant.id, SYSTEM_ROLES);

    const adminRole = await tx
      .select({ id: tenantRoles.id })
      .from(tenantRoles)
      .where(and(eq(tenantRoles.tenantId, tenant.id), eq(tenantRoles.key, "admin")))
      .limit(1);
    if (!adminRole[0]) {
      throw new Error("Admin role was not seeded");
    }

    const [membership] = await tx
      .insert(tenantMemberships)
      .values({
        tenantId: tenant.id,
        email: input.ownerEmail,
        name: input.ownerName?.trim() || null,
        status: "invited",
        invitedAt: new Date(),
        createdBy: actorUserId,
      })
      .returning();
    if (!membership) {
      throw conflict("Não foi possível criar o convite do administrador");
    }

    await tx.insert(membershipRoles).values({
      membershipId: membership.id,
      roleId: adminRole[0].id,
      tenantId: tenant.id,
      assignedBy: actorUserId,
    });

    const { token, tokenHash } = generateInvitationToken();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    const [invitation] = await tx
      .insert(tenantInvitations)
      .values({
        tenantId: tenant.id,
        membershipId: membership.id,
        email: input.ownerEmail,
        tokenHash,
        expiresAt,
        createdBy: actorUserId,
      })
      .returning();
    if (!invitation) {
      throw conflict("Não foi possível criar o convite");
    }

    await this.auditService.record({
      action: "tenant.created",
      resourceType: "tenant",
      resourceId: tenant.id,
      tenantId: tenant.id,
      actorType: "platform_owner",
      actorUserId,
      metadata: { slug: tenant.slug, plan: tenant.plan, ownerMembershipId: membership.id },
    });

    const inviteUrl = buildInvitationUrl(this.config.webAppUrl, token);
    await this.emailService.sendInvitation(input.ownerEmail, tenant.name, inviteUrl);

    return {
      tenant: await this.getDetail(tenant.id),
      ownerInvitation: {
        id: invitation.id,
        email: invitation.email,
        expiresAt: invitation.expiresAt,
        inviteUrl,
      },
    };
  }

  async update(
    tenantId: string,
    input: z.infer<typeof updateTenantSchema>,
  ): Promise<TenantDetailView> {
    const tx = this.getTx();
    const tenant = await this.findTenantOrThrow(tx, tenantId);
    if (tenant.status !== "active") {
      throw new AppException(
        409,
        "TENANT_UNAVAILABLE",
        "Tenant suspenso ou excluído não pode ser editado",
      );
    }
    if (input.slug && input.slug !== tenant.slug) {
      const existing = await tx
        .select({ id: tenants.id })
        .from(tenants)
        .where(and(eq(tenants.slug, input.slug), ne(tenants.id, tenantId)))
        .limit(1);
      if (existing.length > 0) {
        throw conflict("Slug de tenant já está em uso");
      }
    }
    await tx
      .update(tenants)
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.plan !== undefined ? { plan: input.plan } : {}),
        ...(input.contactName !== undefined
          ? { contactName: input.contactName?.trim() || null }
          : {}),
        ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail } : {}),
        ...(input.contactPhone !== undefined
          ? { contactPhone: input.contactPhone?.trim() || null }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, tenantId));
    await this.auditService.record({
      action: "tenant.updated",
      resourceType: "tenant",
      resourceId: tenantId,
      tenantId,
      actorType: "platform_owner",
      metadata: { fields: Object.keys(input) },
    });
    return this.getDetail(tenantId);
  }

  async suspend(tenantId: string): Promise<TenantDetailView> {
    const tx = this.getTx();
    const tenant = await this.findTenantOrThrow(tx, tenantId);
    if (tenant.status === "deleted") {
      throw new AppException(409, "TENANT_UNAVAILABLE", "Tenant excluído não pode ser suspenso");
    }
    if (tenant.status === "suspended") {
      throw conflict("Tenant já está suspenso");
    }
    await tx
      .update(tenants)
      .set({ status: "suspended", suspendedAt: new Date(), updatedAt: new Date() })
      .where(eq(tenants.id, tenantId));
    await this.revokeTenantSessions(tx, tenantId);
    await this.auditService.record({
      action: "tenant.suspended",
      resourceType: "tenant",
      resourceId: tenantId,
      tenantId,
      actorType: "platform_owner",
    });
    return this.getDetail(tenantId);
  }

  async reactivate(tenantId: string): Promise<TenantDetailView> {
    const tx = this.getTx();
    const tenant = await this.findTenantOrThrow(tx, tenantId);
    if (tenant.status === "deleted") {
      throw new AppException(409, "TENANT_UNAVAILABLE", "Tenant excluído não pode ser reativado");
    }
    if (tenant.status === "active") {
      throw conflict("Tenant já está ativo");
    }
    await tx
      .update(tenants)
      .set({ status: "active", suspendedAt: null, updatedAt: new Date() })
      .where(eq(tenants.id, tenantId));
    await this.auditService.record({
      action: "tenant.reactivated",
      resourceType: "tenant",
      resourceId: tenantId,
      tenantId,
      actorType: "platform_owner",
    });
    return this.getDetail(tenantId);
  }

  async remove(tenantId: string): Promise<void> {
    const tx = this.getTx();
    const tenant = await this.findTenantOrThrow(tx, tenantId);
    if (tenant.status === "deleted") {
      throw conflict("Tenant já está excluído");
    }
    await this.revokeTenantSessions(tx, tenantId);
    await tx
      .update(tenantInvitations)
      .set({ status: "revoked", revokedAt: new Date(), updatedAt: new Date() })
      .where(
        and(eq(tenantInvitations.tenantId, tenantId), eq(tenantInvitations.status, "pending")),
      );
    await tx
      .update(tenants)
      .set({ status: "deleted", deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(tenants.id, tenantId));
    await this.auditService.record({
      action: "tenant.deleted",
      resourceType: "tenant",
      resourceId: tenantId,
      tenantId,
      actorType: "platform_owner",
    });
  }

  private async findTenantOrThrow(
    tx: DbTransaction,
    tenantId: string,
  ): Promise<typeof tenants.$inferSelect> {
    const rows = await tx.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    const tenant = rows[0];
    if (!tenant) {
      throw notFound("Tenant não encontrado");
    }
    return tenant;
  }

  private async settingsFor(ids: Array<string>): Promise<Map<string, TenantSettingsDto>> {
    const map = new Map<string, TenantSettingsDto>();
    if (ids.length === 0) {
      return map;
    }
    const rows = await this.tenancy
      .getTransaction()
      .select({
        tenantId: tenantSettings.tenantId,
        timezone: tenantSettings.timezone,
        locale: tenantSettings.locale,
        supportEmail: tenantSettings.supportEmail,
        rbacVersion: tenantSettings.rbacVersion,
      })
      .from(tenantSettings)
      .where(inArray(tenantSettings.tenantId, ids));
    for (const row of rows) {
      map.set(row.tenantId, {
        timezone: row.timezone,
        locale: row.locale,
        supportEmail: row.supportEmail,
        rbacVersion: row.rbacVersion,
      });
    }
    return map;
  }

  private async usageFor(ids: Array<string>): Promise<Map<string, TenantUsage>> {
    const map = new Map<string, TenantUsage>();
    if (ids.length === 0) {
      return map;
    }
    for (const id of ids) {
      map.set(id, emptyUsage());
    }
    const tx = this.tenancy.getTransaction();

    const memberRows = await tx
      .select({
        tenantId: tenantMemberships.tenantId,
        status: tenantMemberships.status,
        value: count(),
      })
      .from(tenantMemberships)
      .where(inArray(tenantMemberships.tenantId, ids))
      .groupBy(tenantMemberships.tenantId, tenantMemberships.status);
    const roleRows = await tx
      .select({ tenantId: tenantRoles.tenantId, value: count() })
      .from(tenantRoles)
      .where(inArray(tenantRoles.tenantId, ids))
      .groupBy(tenantRoles.tenantId);
    const invitationRows = await tx
      .select({ tenantId: tenantInvitations.tenantId, value: count() })
      .from(tenantInvitations)
      .where(
        and(
          inArray(tenantInvitations.tenantId, ids),
          eq(tenantInvitations.status, "pending"),
          gt(tenantInvitations.expiresAt, new Date()),
        ),
      )
      .groupBy(tenantInvitations.tenantId);

    for (const row of memberRows) {
      const usage = map.get(row.tenantId);
      if (!usage) {
        continue;
      }
      if (row.status === "active") {
        usage.activeMembers += row.value;
        usage.members += row.value;
      } else if (row.status === "invited") {
        usage.invitedMembers += row.value;
        usage.members += row.value;
      } else if (row.status === "inactive") {
        usage.inactiveMembers += row.value;
        usage.members += row.value;
      }
    }
    for (const row of roleRows) {
      const usage = map.get(row.tenantId);
      if (usage) {
        usage.roles = row.value;
      }
    }
    for (const row of invitationRows) {
      const usage = map.get(row.tenantId);
      if (usage) {
        usage.pendingInvitations = row.value;
      }
    }
    return map;
  }

  private async membersFor(tenantId: string): Promise<Array<TenantMemberView>> {
    const tx = this.tenancy.getTransaction();
    const members = await tx
      .select({
        id: tenantMemberships.id,
        userId: tenantMemberships.userId,
        email: tenantMemberships.email,
        name: tenantMemberships.name,
        status: tenantMemberships.status,
        createdAt: tenantMemberships.createdAt,
        activatedAt: tenantMemberships.activatedAt,
      })
      .from(tenantMemberships)
      .where(and(eq(tenantMemberships.tenantId, tenantId), ne(tenantMemberships.status, "deleted")))
      .orderBy(sql`${tenantMemberships.createdAt} desc`)
      .limit(100);
    if (members.length === 0) {
      return [];
    }
    const roleRows = await tx
      .select({
        membershipId: membershipRoles.membershipId,
        roleId: tenantRoles.id,
        roleName: tenantRoles.name,
        roleKey: tenantRoles.key,
      })
      .from(membershipRoles)
      .innerJoin(
        tenantRoles,
        and(
          eq(tenantRoles.id, membershipRoles.roleId),
          eq(tenantRoles.tenantId, membershipRoles.tenantId),
        ),
      )
      .where(
        and(
          eq(membershipRoles.tenantId, tenantId),
          inArray(
            membershipRoles.membershipId,
            members.map((member) => member.id),
          ),
        ),
      );
    const rolesByMembership = new Map<
      string,
      Array<{ id: string; name: string; key: string | null }>
    >();
    for (const row of roleRows) {
      const list = rolesByMembership.get(row.membershipId) ?? [];
      list.push({ id: row.roleId, name: row.roleName, key: row.roleKey });
      rolesByMembership.set(row.membershipId, list);
    }
    return members.map((member) => ({
      ...member,
      roles: rolesByMembership.get(member.id) ?? [],
    }));
  }

  private async revokeTenantSessions(tx: DbTransaction, tenantId: string): Promise<void> {
    const rows = await tx
      .selectDistinct({ userId: tenantMemberships.userId })
      .from(tenantMemberships)
      .where(
        and(eq(tenantMemberships.tenantId, tenantId), sql`${tenantMemberships.userId} is not null`),
      );
    await Promise.all(
      rows
        .map((row) => row.userId)
        .filter((userId): userId is string => Boolean(userId))
        .map((userId) => this.authService.revokeUserSessions(userId)),
    );
  }

  private toView(
    tenant: typeof tenants.$inferSelect,
    settings: TenantSettingsDto,
    usage: TenantUsage,
  ): TenantAdminView {
    return {
      id: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      status: tenant.status,
      plan: tenant.plan,
      contactName: tenant.contactName,
      contactEmail: tenant.contactEmail,
      contactPhone: tenant.contactPhone,
      suspendedAt: tenant.suspendedAt,
      deletedAt: tenant.deletedAt,
      createdAt: tenant.createdAt,
      updatedAt: tenant.updatedAt,
      settings,
      usage,
    };
  }
}

function emptyUsage(): TenantUsage {
  return {
    members: 0,
    activeMembers: 0,
    invitedMembers: 0,
    inactiveMembers: 0,
    roles: 0,
    pendingInvitations: 0,
  };
}

function defaultSettings(): TenantSettingsDto {
  return {
    timezone: "America/Sao_Paulo",
    locale: "pt-BR",
    supportEmail: null,
    rbacVersion: 1,
  };
}
