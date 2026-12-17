import { createParamDecorator, SetMetadata } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import type { Identity, PermissionKey, ResolvedTenant } from "@agenda-pro/contracts";
import { getRequestStore } from "../database/context.js";
import { unauthorized } from "../common/errors.js";

export const IS_PUBLIC_KEY = "agenda:isPublic";
export const REQUIRE_PLATFORM_OWNER_KEY = "agenda:requirePlatformOwner";
export const REQUIRE_TENANT_KEY = "agenda:requireTenant";
export const REQUIRE_PERMISSIONS_KEY = "agenda:requirePermissions";
export const AUDIT_ACTION_KEY = "agenda:auditAction";

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const RequirePlatformOwner = () => SetMetadata(REQUIRE_PLATFORM_OWNER_KEY, true);
export const RequireTenant = () => SetMetadata(REQUIRE_TENANT_KEY, true);
export const RequirePermission = (...permissions: Array<PermissionKey>) =>
  SetMetadata(REQUIRE_PERMISSIONS_KEY, permissions);
export const AuditAction = (action: string) => SetMetadata(AUDIT_ACTION_KEY, action);

export const CurrentIdentity = createParamDecorator(
  (_data: unknown, _ctx: ExecutionContext): Identity => {
    const identity = getRequestStore()?.identity;
    if (!identity) {
      throw unauthorized();
    }
    return identity;
  },
);

export const CurrentTenant = createParamDecorator(
  (_data: unknown, _ctx: ExecutionContext): ResolvedTenant => {
    const tenant = getRequestStore()?.identity?.tenant;
    if (!tenant) {
      throw unauthorized("Nenhum tenant ativo selecionado");
    }
    return tenant;
  },
);
