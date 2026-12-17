import { Inject, Injectable } from "@nestjs/common";
import { and, asc, count, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { z } from "zod";
import type { Paginated } from "@agenda-pro/contracts";
import { AppException, badRequest, conflict, notFound } from "../common/errors.js";
import { offsetFor, paginate, resolveSortColumn } from "../common/pagination.js";
import { APP_CONFIG } from "../config/config.js";
import type { AppConfig } from "../config/config.js";
import type { AuditService } from "../audit/audit.service.js";
import type { AuthService } from "../auth/auth.service.js";
import type { EmailService } from "../auth/email.service.js";
import type { DbTransaction } from "../database/db.js";
import type { TenantContextService } from "../database/tenant-context.js";
import {
  membershipRoles,
  tenantInvitations,
  tenantMemberships,
  tenantRoles,
  tenants,
} from "../database/schema.js";
import {
  buildInvitationUrl,
  generateInvitationToken,
  INVITATION_TTL_MS,
} from "../invitations/token.js";
import type { PermissionsService } from "../rbac/permissions.service.js";
import type {
  listMembersQuerySchema,
  inviteMemberSchema,
  assignRolesSchema,
} from "./members.schemas.js";

export interface MemberView {
  id: string;
  userId: string | null;
  email: string;
  name: string | null;
  status: string;
  roles: Array<{ id: string; name: string; key: string | null }>;
  invitedAt: Date | null;
  activatedAt: Date | null;
  deactivatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface InvitationResult {
  id: string;
  email: string;
  expiresAt: Date;
  inviteUrl: string;
}

const SORT_COLUMNS = {
  createdAt: tenantMemberships.createdAt,
  email: tenantMemberships.email,
  name: tenantMemberships.name,
  status: tenantMemberships.status,
  activatedAt: tenantMemberships.activatedAt,
} as const;

@Injectable()
export class MembersService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly tenancy: TenantContextService,
    private readonly permissionsService: PermissionsService,
    private readonly auditService: AuditService,
    private readonly authService: AuthService,
    private readonly emailService: EmailService,
  ) {}

  private getTx(): DbTransaction {
    return this.tenancy.getTransaction();
  }

  async list(
    tenantId: string,
    query: z.infer<typeof listMembersQuerySchema>,
  ): Promise<Paginated<MemberView>> {
    const tx = this.getTx();
    const conditions: Array<SQL> = [eq(tenantMemberships.tenantId, tenantId)];
    if (query.status) {
      conditions.push(eq(tenantMemberships.status, query.status));
    } else {
      conditions.push(ne(tenantMemberships.status, "deleted"));
    }
    if (query.q) {
      const pattern = `%${query.q.replaceAll(/[%_]/g, String.raw`\$&`)}%`;
      conditions.push(
        or(ilike(tenantMemberships.email, pattern), ilike(tenantMemberships.name, pattern)) as SQL,
      );
    }
    const where = and(...conditions);
    const column = resolveSortColumn(query.sort, SORT_COLUMNS, SORT_COLUMNS.createdAt);
    const orderBy = query.order === "asc" ? sql`${column} asc` : sql`${column} desc`;

    // Consultas sequenciais na mesma transação/conexão (evita uso concorrente do client).
    const members = await tx
      .select()
      .from(tenantMemberships)
      .where(where)
      .orderBy(orderBy)
      .limit(query.pageSize)
      .offset(offsetFor(query.page, query.pageSize));
    const totalRows = await tx.select({ value: count() }).from(tenantMemberships).where(where);

    const rolesMap = await this.rolesForMemberships(
      tx,
      tenantId,
      members.map((member) => member.id),
    );
    const items = members.map((member) => ({
      id: member.id,
      userId: member.userId,
      email: member.email,
      name: member.name,
      status: member.status,
      roles: rolesMap.get(member.id) ?? [],
      invitedAt: member.invitedAt,
      activatedAt: member.activatedAt,
      deactivatedAt: member.deactivatedAt,
      createdAt: member.createdAt,
      updatedAt: member.updatedAt,
    }));
    return paginate(items, query.page, query.pageSize, totalRows[0]?.value ?? 0);
  }

  async get(tenantId: string, membershipId: string): Promise<MemberView> {
    const tx = this.getTx();
    const member = await this.findMembership(tx, tenantId, membershipId);
    const rolesMap = await this.rolesForMemberships(tx, tenantId, [member.id]);
    return {
      id: member.id,
      userId: member.userId,
      email: member.email,
      name: member.name,
      status: member.status,
      roles: rolesMap.get(member.id) ?? [],
      invitedAt: member.invitedAt,
      activatedAt: member.activatedAt,
      deactivatedAt: member.deactivatedAt,
      createdAt: member.createdAt,
      updatedAt: member.updatedAt,
    };
  }

  async invite(
    tenantId: string,
    tenantName: string,
    input: z.infer<typeof inviteMemberSchema>,
    actorUserId: string,
  ): Promise<{ member: MemberView; invitation: InvitationResult }> {
    const tx = this.getTx();
    const existing = await tx
      .select({ id: tenantMemberships.id, status: tenantMemberships.status })
      .from(tenantMemberships)
      .where(
        and(
          eq(tenantMemberships.tenantId, tenantId),
          sql`lower(${tenantMemberships.email}) = lower(${input.email})`,
          ne(tenantMemberships.status, "deleted"),
        ),
      )
      .limit(1);
    if (existing[0]) {
      if (existing[0].status === "invited") {
        throw conflict("Já existe um convite pendente para este e-mail; use o reenvio");
      }
      throw conflict("Este e-mail já pertence a um membro do tenant");
    }

    const roleIds = await this.resolveRoleIds(tx, tenantId, input.roleIds);

    const [membership] = await tx
      .insert(tenantMemberships)
      .values({
        tenantId,
        email: input.email,
        name: input.name?.trim() || null,
        status: "invited",
        invitedAt: new Date(),
        createdBy: actorUserId,
      })
      .returning();
    if (!membership) {
      throw conflict("Não foi possível criar o convite");
    }

    await tx.insert(membershipRoles).values(
      roleIds.map((roleId) => ({
        membershipId: membership.id,
        roleId,
        tenantId,
        assignedBy: actorUserId,
      })),
    );

    const invitation = await this.issueInvitation(tx, {
      tenantId,
      membershipId: membership.id,
      email: input.email,
      actorUserId,
    });

    await this.auditService.record({
      action: "membership.invited",
      resourceType: "membership",
      resourceId: membership.id,
      tenantId,
      actorType: "tenant_user",
      actorUserId,
      metadata: { roleIds },
    });

    await this.emailService.sendInvitation(input.email, tenantName, invitation.inviteUrl);
    return { member: await this.get(tenantId, membership.id), invitation };
  }

  async resendInvitation(
    tenantId: string,
    tenantName: string,
    membershipId: string,
    actorUserId: string,
  ): Promise<InvitationResult> {
    const tx = this.getTx();
    const member = await this.findMembership(tx, tenantId, membershipId);
    if (member.status !== "invited") {
      throw conflict("Convite só pode ser reenviado para membros com status convidado");
    }
    await tx
      .update(tenantInvitations)
      .set({ status: "revoked", revokedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(tenantInvitations.membershipId, membershipId),
          eq(tenantInvitations.tenantId, tenantId),
          eq(tenantInvitations.status, "pending"),
        ),
      );
    const invitation = await this.issueInvitation(tx, {
      tenantId,
      membershipId,
      email: member.email,
      actorUserId,
    });
    await this.auditService.record({
      action: "invitation.resent",
      resourceType: "invitation",
      resourceId: invitation.id,
      tenantId,
      actorType: "tenant_user",
      actorUserId,
      metadata: { membershipId },
    });
    await this.emailService.sendInvitation(member.email, tenantName, invitation.inviteUrl);
    return invitation;
  }

  async cancelInvitation(
    tenantId: string,
    membershipId: string,
    actorUserId: string,
  ): Promise<void> {
    const tx = this.getTx();
    const member = await this.findMembership(tx, tenantId, membershipId);
    if (member.status !== "invited") {
      throw conflict("Somente convites pendentes podem ser cancelados");
    }
    await tx
      .update(tenantInvitations)
      .set({ status: "revoked", revokedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(tenantInvitations.membershipId, membershipId),
          eq(tenantInvitations.tenantId, tenantId),
          eq(tenantInvitations.status, "pending"),
        ),
      );
    await tx.delete(membershipRoles).where(eq(membershipRoles.membershipId, membershipId));
    await tx
      .update(tenantMemberships)
      .set({
        status: "deleted",
        deletedAt: new Date(),
        anonymizedAt: new Date(),
        email: anonymizedEmail(membershipId),
        name: null,
        updatedAt: new Date(),
      })
      .where(and(eq(tenantMemberships.id, membershipId), eq(tenantMemberships.tenantId, tenantId)));
    await this.permissionsService.bumpRbacVersion(tx, tenantId);
    this.permissionsService.invalidateMembership(tenantId, membershipId);
    await this.auditService.record({
      action: "invitation.cancelled",
      resourceType: "membership",
      resourceId: membershipId,
      tenantId,
      actorType: "tenant_user",
      actorUserId,
    });
  }

  async deactivate(
    tenantId: string,
    membershipId: string,
    actorUserId: string,
  ): Promise<MemberView> {
    const tx = this.getTx();
    const member = await this.findMembership(tx, tenantId, membershipId);
    if (member.status !== "active") {
      throw conflict("Membro não está ativo");
    }
    await this.ensureNotLastAdmin(tx, tenantId, membershipId);
    await tx
      .update(tenantMemberships)
      .set({ status: "inactive", deactivatedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(tenantMemberships.id, membershipId), eq(tenantMemberships.tenantId, tenantId)));
    await this.permissionsService.bumpRbacVersion(tx, tenantId);
    this.permissionsService.invalidateMembership(tenantId, membershipId);
    if (member.userId) {
      await this.authService.revokeUserSessions(member.userId);
    }
    await this.auditService.record({
      action: "membership.deactivated",
      resourceType: "membership",
      resourceId: membershipId,
      tenantId,
      actorType: "tenant_user",
      actorUserId,
    });
    return this.get(tenantId, membershipId);
  }

  async reactivate(
    tenantId: string,
    membershipId: string,
    actorUserId: string,
  ): Promise<MemberView> {
    const tx = this.getTx();
    const member = await this.findMembership(tx, tenantId, membershipId);
    if (member.status !== "inactive") {
      throw conflict("Somente membros inativos podem ser reativados");
    }
    await tx
      .update(tenantMemberships)
      .set({
        status: "active",
        activatedAt: new Date(),
        deactivatedAt: null,
        updatedAt: new Date(),
      })
      .where(and(eq(tenantMemberships.id, membershipId), eq(tenantMemberships.tenantId, tenantId)));
    await this.permissionsService.bumpRbacVersion(tx, tenantId);
    this.permissionsService.invalidateMembership(tenantId, membershipId);
    await this.auditService.record({
      action: "membership.reactivated",
      resourceType: "membership",
      resourceId: membershipId,
      tenantId,
      actorType: "tenant_user",
      actorUserId,
    });
    return this.get(tenantId, membershipId);
  }

  async assignRoles(
    tenantId: string,
    membershipId: string,
    input: z.infer<typeof assignRolesSchema>,
    actorUserId: string,
  ): Promise<MemberView> {
    const tx = this.getTx();
    const member = await this.findMembership(tx, tenantId, membershipId);
    if (member.status === "deleted") {
      throw conflict("Membro excluído não pode receber roles");
    }
    const roleIds = [...new Set(input.roleIds)];
    if (roleIds.length > 0) {
      const valid = await tx
        .select({ id: tenantRoles.id })
        .from(tenantRoles)
        .where(and(eq(tenantRoles.tenantId, tenantId), inArray(tenantRoles.id, roleIds)));
      if (valid.length !== roleIds.length) {
        throw badRequest("VALIDATION_ERROR", "Role inválida para o tenant");
      }
    }

    const adminRole = await tx
      .select({ id: tenantRoles.id })
      .from(tenantRoles)
      .where(and(eq(tenantRoles.tenantId, tenantId), eq(tenantRoles.key, "admin")))
      .limit(1);
    const adminRoleId = adminRole[0]?.id;
    if (adminRoleId) {
      const current = await tx
        .select({ roleId: membershipRoles.roleId })
        .from(membershipRoles)
        .where(
          and(
            eq(membershipRoles.membershipId, membershipId),
            eq(membershipRoles.tenantId, tenantId),
          ),
        );
      const wasAdmin = current.some((row) => row.roleId === adminRoleId);
      const remainsAdmin = roleIds.includes(adminRoleId);
      if (wasAdmin && !remainsAdmin) {
        const others = await this.countOtherAdmins(tx, tenantId, membershipId);
        if (others === 0) {
          throw conflict("O tenant precisa de ao menos um administrador ativo ou convidado");
        }
      }
    }

    await tx
      .delete(membershipRoles)
      .where(
        and(eq(membershipRoles.membershipId, membershipId), eq(membershipRoles.tenantId, tenantId)),
      );
    if (roleIds.length > 0) {
      await tx.insert(membershipRoles).values(
        roleIds.map((roleId) => ({
          membershipId,
          roleId,
          tenantId,
          assignedBy: actorUserId,
        })),
      );
    }
    await this.permissionsService.bumpRbacVersion(tx, tenantId);
    this.permissionsService.invalidateMembership(tenantId, membershipId);
    await this.auditService.record({
      action: "membership.roles_assigned",
      resourceType: "membership",
      resourceId: membershipId,
      tenantId,
      actorType: "tenant_user",
      actorUserId,
      metadata: { roleIds },
    });
    return this.get(tenantId, membershipId);
  }

  async remove(tenantId: string, membershipId: string, actorUserId: string): Promise<void> {
    const tx = this.getTx();
    const member = await this.findMembership(tx, tenantId, membershipId);
    if (member.status === "deleted") {
      throw conflict("Membro já está excluído");
    }
    await this.ensureNotLastAdmin(tx, tenantId, membershipId);
    await tx
      .update(tenantInvitations)
      .set({ status: "revoked", revokedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(tenantInvitations.membershipId, membershipId),
          eq(tenantInvitations.tenantId, tenantId),
          eq(tenantInvitations.status, "pending"),
        ),
      );
    await tx
      .delete(membershipRoles)
      .where(
        and(eq(membershipRoles.membershipId, membershipId), eq(membershipRoles.tenantId, tenantId)),
      );
    await tx
      .update(tenantMemberships)
      .set({
        status: "deleted",
        userId: null,
        email: anonymizedEmail(membershipId),
        name: null,
        deletedAt: new Date(),
        anonymizedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(tenantMemberships.id, membershipId), eq(tenantMemberships.tenantId, tenantId)));
    if (member.userId) {
      await this.authService.revokeUserSessions(member.userId);
    }
    await this.permissionsService.bumpRbacVersion(tx, tenantId);
    this.permissionsService.invalidateMembership(tenantId, membershipId);
    await this.auditService.record({
      action: "membership.deleted",
      resourceType: "membership",
      resourceId: membershipId,
      tenantId,
      actorType: "tenant_user",
      actorUserId,
    });
  }

  async findMembership(tx: DbTransaction, tenantId: string, membershipId: string) {
    const rows = await tx
      .select()
      .from(tenantMemberships)
      .where(and(eq(tenantMemberships.id, membershipId), eq(tenantMemberships.tenantId, tenantId)))
      .limit(1);
    const member = rows[0];
    if (!member) {
      throw notFound("Membro não encontrado");
    }
    return member;
  }

  private async issueInvitation(
    tx: DbTransaction,
    input: { tenantId: string; membershipId: string; email: string; actorUserId: string },
  ): Promise<InvitationResult> {
    const { token, tokenHash } = generateInvitationToken();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    const [invitation] = await tx
      .insert(tenantInvitations)
      .values({
        tenantId: input.tenantId,
        membershipId: input.membershipId,
        email: input.email,
        tokenHash,
        expiresAt,
        createdBy: input.actorUserId,
      })
      .returning();
    if (!invitation) {
      throw conflict("Não foi possível emitir o convite");
    }
    return {
      id: invitation.id,
      email: invitation.email,
      expiresAt: invitation.expiresAt,
      inviteUrl: buildInvitationUrl(this.config.webAppUrl, token),
    };
  }

  private async resolveRoleIds(
    tx: DbTransaction,
    tenantId: string,
    requested: Array<string> | undefined,
  ): Promise<Array<string>> {
    if (requested && requested.length > 0) {
      const unique = [...new Set(requested)];
      const valid = await tx
        .select({ id: tenantRoles.id })
        .from(tenantRoles)
        .where(and(eq(tenantRoles.tenantId, tenantId), inArray(tenantRoles.id, unique)));
      if (valid.length !== unique.length) {
        throw badRequest("VALIDATION_ERROR", "Role inválida para o tenant");
      }
      return unique;
    }
    const defaultRole = await tx
      .select({ id: tenantRoles.id })
      .from(tenantRoles)
      .where(and(eq(tenantRoles.tenantId, tenantId), eq(tenantRoles.key, "member")))
      .limit(1);
    if (!defaultRole[0]) {
      throw new AppException(500, "INTERNAL_ERROR", "Role padrão ausente no tenant");
    }
    return [defaultRole[0].id];
  }

  private async rolesForMemberships(
    tx: DbTransaction,
    tenantId: string,
    membershipIds: Array<string>,
  ): Promise<Map<string, Array<{ id: string; name: string; key: string | null }>>> {
    const map = new Map<string, Array<{ id: string; name: string; key: string | null }>>();
    if (membershipIds.length === 0) {
      return map;
    }
    const rows = await tx
      .select({
        membershipId: membershipRoles.membershipId,
        roleId: tenantRoles.id,
        name: tenantRoles.name,
        key: tenantRoles.key,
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
          inArray(membershipRoles.membershipId, membershipIds),
        ),
      )
      .orderBy(asc(tenantRoles.name));
    for (const row of rows) {
      const list = map.get(row.membershipId) ?? [];
      list.push({ id: row.roleId, name: row.name, key: row.key });
      map.set(row.membershipId, list);
    }
    return map;
  }

  private async ensureNotLastAdmin(
    tx: DbTransaction,
    tenantId: string,
    membershipId: string,
  ): Promise<void> {
    const adminRole = await tx
      .select({ id: tenantRoles.id })
      .from(tenantRoles)
      .where(and(eq(tenantRoles.tenantId, tenantId), eq(tenantRoles.key, "admin")))
      .limit(1);
    const adminRoleId = adminRole[0]?.id;
    if (!adminRoleId) {
      return;
    }
    const member = await tx
      .select({ status: tenantMemberships.status })
      .from(tenantMemberships)
      .where(and(eq(tenantMemberships.id, membershipId), eq(tenantMemberships.tenantId, tenantId)))
      .limit(1);
    const status = member[0]?.status;
    if (!status || !["active", "invited"].includes(status)) {
      return;
    }
    const assignment = await tx
      .select({ roleId: membershipRoles.roleId })
      .from(membershipRoles)
      .where(
        and(
          eq(membershipRoles.membershipId, membershipId),
          eq(membershipRoles.tenantId, tenantId),
          eq(membershipRoles.roleId, adminRoleId),
        ),
      )
      .limit(1);
    if (!assignment[0]) {
      return;
    }
    const others = await this.countOtherAdmins(tx, tenantId, membershipId);
    if (others === 0) {
      throw conflict("O tenant precisa de ao menos um administrador ativo ou convidado");
    }
  }

  private async countOtherAdmins(
    tx: DbTransaction,
    tenantId: string,
    excludeMembershipId: string,
  ): Promise<number> {
    const rows = await tx
      .select({ value: count() })
      .from(membershipRoles)
      .innerJoin(
        tenantRoles,
        and(
          eq(tenantRoles.id, membershipRoles.roleId),
          eq(tenantRoles.tenantId, membershipRoles.tenantId),
        ),
      )
      .innerJoin(
        tenantMemberships,
        and(
          eq(tenantMemberships.id, membershipRoles.membershipId),
          eq(tenantMemberships.tenantId, membershipRoles.tenantId),
        ),
      )
      .where(
        and(
          eq(membershipRoles.tenantId, tenantId),
          eq(tenantRoles.key, "admin"),
          inArray(tenantMemberships.status, ["active", "invited"]),
          ne(membershipRoles.membershipId, excludeMembershipId),
        ),
      );
    return rows[0]?.value ?? 0;
  }

  async tenantName(tenantId: string): Promise<string> {
    const rows = await this.getTx()
      .select({ name: tenants.name })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);
    return rows[0]?.name ?? "AgendaPro";
  }
}

function anonymizedEmail(membershipId: string): string {
  return `deleted+${membershipId}@invalid.local`;
}
