import { Injectable } from "@nestjs/common";
import { and, count, eq, gt } from "drizzle-orm";
import type { z } from "zod";
import { AppException, badRequest, conflict } from "../common/errors.js";
import type { AuditService } from "../audit/audit.service.js";
import type { AuthService } from "../auth/auth.service.js";
import type { TenantContextService } from "../database/tenant-context.js";
import {
  membershipRoles,
  tenantInvitations,
  tenantMemberships,
  tenantRoles,
  tenants,
} from "../database/schema.js";
import { hashInvitationToken } from "./token.js";
import type { PermissionsService } from "../rbac/permissions.service.js";
import type { acceptInvitationSchema } from "../members/members.schemas.js";

export interface InvitationPreview {
  tenantName: string;
  tenantSlug: string;
  email: string;
  expiresAt: Date;
}

export interface AcceptedInvitation {
  accepted: true;
  tenant: { id: string; slug: string; name: string };
  email: string;
  existingUser: boolean;
}

@Injectable()
export class InvitationsService {
  constructor(
    private readonly tenancy: TenantContextService,
    private readonly authService: AuthService,
    private readonly auditService: AuditService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private async findPendingByHash(tokenHash: string) {
    return this.tenancy.runWithInvitationToken(tokenHash, async (tx) => {
      const rows = await tx
        .select({
          id: tenantInvitations.id,
          tenantId: tenantInvitations.tenantId,
          membershipId: tenantInvitations.membershipId,
          email: tenantInvitations.email,
          expiresAt: tenantInvitations.expiresAt,
        })
        .from(tenantInvitations)
        .where(
          and(
            eq(tenantInvitations.tokenHash, tokenHash),
            eq(tenantInvitations.status, "pending"),
            gt(tenantInvitations.expiresAt, new Date()),
          ),
        )
        .limit(1);
      return rows[0] ?? null;
    });
  }

  async preview(token: string): Promise<InvitationPreview> {
    const tokenHash = hashInvitationToken(token);
    const invitation = await this.findPendingByHash(tokenHash);
    if (!invitation) {
      throw badRequest("INVALID_INVITATION", "Convite inválido ou expirado");
    }

    const tenant = await this.tenancy.runWithTenant(invitation.tenantId, async (tx) => {
      const rows = await tx
        .select({ name: tenants.name, slug: tenants.slug, status: tenants.status })
        .from(tenants)
        .where(eq(tenants.id, invitation.tenantId))
        .limit(1);
      return rows[0] ?? null;
    });
    if (!tenant || tenant.status !== "active") {
      throw new AppException(403, "TENANT_UNAVAILABLE", "Tenant indisponível");
    }
    return {
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      email: invitation.email,
      expiresAt: invitation.expiresAt,
    };
  }

  async accept(input: z.infer<typeof acceptInvitationSchema>): Promise<AcceptedInvitation> {
    const tokenHash = hashInvitationToken(input.token);
    const invitation = await this.findPendingByHash(tokenHash);
    if (!invitation) {
      throw badRequest("INVALID_INVITATION", "Convite inválido ou expirado");
    }

    return this.tenancy.runWithTenant(invitation.tenantId, async (tx) => {
      const now = new Date();

      const currentInvitation = await tx
        .select()
        .from(tenantInvitations)
        .where(
          and(
            eq(tenantInvitations.id, invitation.id),
            eq(tenantInvitations.tenantId, invitation.tenantId),
            eq(tenantInvitations.status, "pending"),
            gt(tenantInvitations.expiresAt, now),
          ),
        )
        .limit(1)
        .for("update");
      if (!currentInvitation[0]) {
        throw badRequest("INVALID_INVITATION", "Convite inválido ou expirado");
      }

      const tenantRows = await tx
        .select({ id: tenants.id, slug: tenants.slug, name: tenants.name, status: tenants.status })
        .from(tenants)
        .where(eq(tenants.id, invitation.tenantId))
        .limit(1);
      const tenant = tenantRows[0];
      if (!tenant || tenant.status !== "active") {
        throw new AppException(403, "TENANT_UNAVAILABLE", "Tenant indisponível");
      }

      const membershipRows = await tx
        .select()
        .from(tenantMemberships)
        .where(
          and(
            eq(tenantMemberships.id, invitation.membershipId),
            eq(tenantMemberships.tenantId, invitation.tenantId),
            eq(tenantMemberships.status, "invited"),
          ),
        )
        .limit(1);
      const membership = membershipRows[0];
      if (!membership) {
        throw badRequest("INVALID_INVITATION", "Convite inválido ou expirado");
      }

      const existingUser = await this.authService.findUserByEmail(membership.email);
      let userId: string;
      let usedExistingUser = false;
      if (existingUser) {
        userId = existingUser.user.id;
        usedExistingUser = true;
        const hasCredential = existingUser.accounts.some(
          (item) => item.providerId === "credential",
        );
        if (!hasCredential) {
          if (!input.password) {
            throw badRequest("VALIDATION_ERROR", "Defina uma senha para ativar o acesso", [
              { path: "password", message: "Senha obrigatória", code: "required" },
            ]);
          }
          await this.authService.setPassword(userId, input.password);
        }
      } else {
        if (!input.password) {
          throw badRequest("VALIDATION_ERROR", "Defina uma senha para ativar o acesso", [
            { path: "password", message: "Senha obrigatória", code: "required" },
          ]);
        }
        const displayName =
          input.name?.trim() || membership.name || membership.email.split("@")[0] || "Membro";
        const created = await this.authService.createCredentialUser({
          email: membership.email,
          name: displayName,
          password: input.password,
          emailVerified: true,
        });
        userId = created.id;
      }

      const consumed = await tx
        .update(tenantInvitations)
        .set({ status: "accepted", acceptedAt: now, updatedAt: now })
        .where(
          and(
            eq(tenantInvitations.id, invitation.id),
            eq(tenantInvitations.tenantId, invitation.tenantId),
            eq(tenantInvitations.status, "pending"),
            gt(tenantInvitations.expiresAt, now),
          ),
        )
        .returning({ id: tenantInvitations.id });
      if (consumed.length === 0) {
        throw badRequest("INVALID_INVITATION", "Convite inválido ou expirado");
      }

      const activated = await tx
        .update(tenantMemberships)
        .set({
          status: "active",
          userId,
          name: input.name?.trim() || membership.name,
          activatedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(tenantMemberships.id, membership.id),
            eq(tenantMemberships.tenantId, invitation.tenantId),
            eq(tenantMemberships.status, "invited"),
          ),
        )
        .returning({ id: tenantMemberships.id });
      if (activated.length === 0) {
        throw conflict("Não foi possível ativar o membro");
      }

      const assignedRoles = await tx
        .select({ value: count() })
        .from(membershipRoles)
        .where(
          and(
            eq(membershipRoles.membershipId, membership.id),
            eq(membershipRoles.tenantId, invitation.tenantId),
          ),
        );
      if ((assignedRoles[0]?.value ?? 0) === 0) {
        const defaultRole = await tx
          .select({ id: tenantRoles.id })
          .from(tenantRoles)
          .where(and(eq(tenantRoles.tenantId, invitation.tenantId), eq(tenantRoles.key, "member")))
          .limit(1);
        if (defaultRole[0]) {
          await tx.insert(membershipRoles).values({
            membershipId: membership.id,
            roleId: defaultRole[0].id,
            tenantId: invitation.tenantId,
            assignedBy: null,
          });
        }
      }

      await this.permissionsService.bumpRbacVersion(tx, invitation.tenantId);
      this.permissionsService.invalidateMembership(invitation.tenantId, membership.id);
      await this.auditService.recordInTx(tx, {
        action: "invitation.accepted",
        resourceType: "invitation",
        resourceId: invitation.id,
        tenantId: invitation.tenantId,
        actorType: "tenant_user",
        actorUserId: userId,
        metadata: { membershipId: membership.id, existingUser: usedExistingUser },
      });

      return {
        accepted: true as const,
        tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name },
        email: membership.email,
        existingUser: usedExistingUser,
      };
    });
  }
}
