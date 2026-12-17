import { Controller, Get } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { and, asc, eq } from "drizzle-orm";
import type { Identity, MeResponse } from "@agenda-pro/contracts";
import { CurrentIdentity, RequireTenant } from "../auth/decorators.js";
import type { TenantContextService } from "../database/tenant-context.js";
import { tenantMemberships, tenants } from "../database/schema.js";

@ApiTags("me")
@ApiBearerAuth()
@Controller("api/v1/me")
export class MeController {
  constructor(private readonly tenancy: TenantContextService) {}

  @Get()
  @ApiOperation({ summary: "Identidade resolvida, tenant ativo e permissões efetivas" })
  getMe(@CurrentIdentity() identity: Identity): MeResponse {
    return {
      ...identity,
      audience: identity.isPlatformOwner ? "platform" : "tenant",
    };
  }

  @Get("permissions")
  @RequireTenant()
  @ApiOperation({ summary: "Permissões efetivas do usuário no tenant atual" })
  getPermissions(@CurrentIdentity() identity: Identity) {
    return {
      tenantId: identity.tenant?.id ?? null,
      permissions: identity.permissions,
    };
  }

  @Get("tenants")
  @ApiOperation({ summary: "Tenants ativos vinculados ao usuário autenticado" })
  async getTenants(@CurrentIdentity() identity: Identity) {
    return this.tenancy.runWithUser(identity.user.id, (tx) =>
      tx
        .select({
          id: tenants.id,
          slug: tenants.slug,
          name: tenants.name,
          membershipId: tenantMemberships.id,
        })
        .from(tenantMemberships)
        .innerJoin(tenants, eq(tenants.id, tenantMemberships.tenantId))
        .where(
          and(
            eq(tenantMemberships.userId, identity.user.id),
            eq(tenantMemberships.status, "active"),
            eq(tenants.status, "active"),
          ),
        )
        .orderBy(asc(tenants.name)),
    );
  }
}
