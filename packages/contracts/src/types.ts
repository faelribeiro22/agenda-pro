import type { PermissionKey } from "./permissions.js";

export type TenantId = string;
export type UserId = string;

export type TenantStatus = "active" | "suspended" | "deleted";
export type MembershipStatus = "invited" | "active" | "inactive" | "deleted";
export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";
export type PlatformRole = "platform_owner";

export type ActorType = "platform_owner" | "tenant_user" | "system";

export interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: unknown;
  };
}

export interface Paginated<T> {
  items: Array<T>;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface SessionUser {
  id: UserId;
  email: string;
  name: string;
  emailVerified: boolean;
}

export interface ResolvedTenant {
  id: TenantId;
  slug: string;
  name: string;
  status: TenantStatus;
}

export interface Identity {
  user: SessionUser;
  isPlatformOwner: boolean;
  tenant: ResolvedTenant | null;
  membershipId: string | null;
  permissions: Array<PermissionKey>;
  sessionId: string;
}

export interface MeResponse extends Identity {
  /** Nome do app recomendado para o ator (admin = painel global). */
  audience: "platform" | "tenant";
}

export interface TenantOption {
  id: TenantId;
  slug: string;
  name: string;
  membershipId: string;
}

export type TenantSettingsDto = {
  timezone: string;
  locale: string;
  supportEmail: string | null;
  rbacVersion: number;
};
