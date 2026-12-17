import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Identity, ResolvedTenant } from "@agenda-pro/contracts";
import { ApiError, apiFetch } from "../lib/api";
import type { PayloadGuard } from "../lib/guards";
import { isArrayOf, isBoolean, isNullableString, isRecord, isString } from "../lib/guards";

interface AdminAuthValue {
  me: Identity | null;
  loading: boolean;
  checkFailed: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthValue | null>(null);

function isResolvedTenant(value: unknown): value is ResolvedTenant {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isString(value.id) && isString(value.slug) && isString(value.name) && isString(value.status)
  );
}

function isSessionUser(value: unknown): value is Identity["user"] {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isString(value.id) &&
    isString(value.email) &&
    isString(value.name) &&
    isBoolean(value.emailVerified)
  );
}

const isPermissionList = isArrayOf(isString);

function isIdentity(value: unknown): value is Identity {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isSessionUser(value.user) &&
    isBoolean(value.isPlatformOwner) &&
    (value.tenant === null || isResolvedTenant(value.tenant)) &&
    isNullableString(value.membershipId) &&
    isPermissionList(value.permissions) &&
    isString(value.sessionId)
  );
}

const identityGuard: PayloadGuard<Identity> = isIdentity;

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Identity | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkFailed, setCheckFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const identity = await apiFetch("/api/v1/me", {}, identityGuard);
      setMe(identity);
      setCheckFailed(!identity.isPlatformOwner);
    } catch (error) {
      setMe(null);
      setCheckFailed(!(error instanceof ApiError && error.status === 401));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(
    async (email: string, password: string) => {
      await apiFetch("/api/auth/sign-in/email", {
        method: "POST",
        body: { email, password },
      });
      await refresh();
    },
    [refresh],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch("/api/auth/sign-out", { method: "POST" });
    } catch {
      // Sessão pode já estar revogada; limpa o estado local de qualquer forma.
    }
    setMe(null);
    setCheckFailed(false);
  }, []);

  const value = useMemo<AdminAuthValue>(
    () => ({ me, loading, checkFailed, login, logout, refresh }),
    [me, loading, checkFailed, login, logout, refresh],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth(): AdminAuthValue {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error("useAdminAuth deve ser usado dentro de AdminAuthProvider");
  }
  return context;
}
