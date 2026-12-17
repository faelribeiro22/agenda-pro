import { Injectable } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { and, eq } from "drizzle-orm";
import type { Request } from "express";
import { fromNodeHeaders } from "better-auth/node";
import type { Identity, PermissionKey, ResolvedTenant } from "@agenda-pro/contracts";
import { AppException, forbidden, unauthorized } from "../common/errors.js";
import { requireRequestStore } from "../database/context.js";
import type { TenantContextService } from "../database/tenant-context.js";
import { tenantMemberships, tenants } from "../database/schema.js";
import type { AuthService } from "./auth.service.js";
import {
  IS_PUBLIC_KEY,
  REQUIRE_PERMISSIONS_KEY,
  REQUIRE_PLATFORM_OWNER_KEY,
  REQUIRE_TENANT_KEY,
} from "./decorators.js";
import type { PermissionsService } from "../rbac/permissions.service.js";

interface MembershipRow {
  membershipId: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  tenantStatus: ResolvedTenant["status"];
}

/**
 * Guard global default-deny:
 * - valida a sessão Better Auth;
 * - resolve o tenant a partir da sessão + hint de header validado contra
 *   memberships ativos (nunca confia no header sem vínculo);
 * - aplica requisitos de platform owner, tenant e permissões efetivas.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
    private readonly tenancy: TenantContextService,
    private readonly permissionsService: PermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const store = requireRequestStore();

    const session = await this.authService.getSession(fromNodeHeaders(request.headers));
    if (!session) {
      throw unauthorized();
    }

    const isPlatformOwner = await this.authService.isPlatformOwner(session.userId);
    const memberships = await this.tenancy.runWithUser(session.userId, (tx) =>
      tx
        .select({
          membershipId: tenantMemberships.id,
          tenantId: tenantMemberships.tenantId,
          tenantSlug: tenants.slug,
          tenantName: tenants.name,
          tenantStatus: tenants.status,
        })
        .from(tenantMemberships)
        .innerJoin(tenants, eq(tenants.id, tenantMemberships.tenantId))
        .where(
          and(eq(tenantMemberships.userId, session.userId), eq(tenantMemberships.status, "active")),
        ),
    );

    const hintId = request.header("x-tenant-id")?.trim();
    const hintSlug = request.header("x-tenant-slug")?.trim().toLowerCase();
    const activeMemberships = memberships.filter((row) => row.tenantStatus === "active");

    let selected: MembershipRow | undefined;
    if (hintId || hintSlug) {
      selected = memberships.find((row) =>
        hintId ? row.tenantId === hintId : row.tenantSlug === hintSlug,
      );
      if (!selected) {
        throw forbidden("Sem vínculo ativo com o tenant informado");
      }
      if (selected.tenantStatus !== "active") {
        throw new AppException(403, "TENANT_UNAVAILABLE", "Tenant suspenso ou indisponível");
      }
    } else if (activeMemberships.length === 1) {
      selected = activeMemberships[0];
    }

    let permissionKeys: Array<PermissionKey> = [];
    if (selected) {
      permissionKeys = await this.permissionsService.getEffectivePermissions(
        selected.tenantId,
        selected.membershipId,
      );
    }

    const tenant: ResolvedTenant | null = selected
      ? {
          id: selected.tenantId,
          slug: selected.tenantSlug,
          name: selected.tenantName,
          status: selected.tenantStatus,
        }
      : null;

    const identity: Identity = {
      user: {
        id: session.userId,
        email: session.email,
        name: session.name,
        emailVerified: session.emailVerified,
      },
      isPlatformOwner,
      tenant,
      membershipId: selected?.membershipId ?? null,
      permissions: permissionKeys,
      sessionId: session.sessionId,
    };
    store.identity = identity;

    const requirePlatformOwner = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_PLATFORM_OWNER_KEY,
      targets,
    );
    if (requirePlatformOwner && !isPlatformOwner) {
      throw forbidden("Acesso restrito ao proprietário da plataforma");
    }
    if (requirePlatformOwner && isPlatformOwner) {
      store.usePlatformContext = true;
    }

    const requireTenant = this.reflector.getAllAndOverride<boolean>(REQUIRE_TENANT_KEY, targets);
    if (requireTenant && !tenant) {
      throw new AppException(400, "TENANT_REQUIRED", "Selecione um tenant ativo");
    }

    const requiredPermissions =
      this.reflector.getAllAndOverride<Array<PermissionKey>>(REQUIRE_PERMISSIONS_KEY, targets) ??
      [];
    if (requiredPermissions.length > 0) {
      if (!tenant) {
        throw new AppException(400, "TENANT_REQUIRED", "Selecione um tenant ativo");
      }
      const missing = requiredPermissions.filter(
        (permission) => !identity.permissions.includes(permission),
      );
      if (missing.length > 0) {
        throw forbidden("Permissão insuficiente");
      }
    }

    return true;
  }
}
