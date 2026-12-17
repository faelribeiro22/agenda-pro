import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Identity, MeResponse, TenantOption } from "@agenda-pro/contracts";
import { ApiError, apiFetch, setActiveTenantId } from "../lib/api";

interface AuthContextValue {
  me: MeResponse | null;
  tenants: Array<TenantOption>;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  chooseTenant: (tenantId: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resetPassword: (token: string, newPassword: string) => Promise<void>;
  hasPermission: (permission: Identity["permissions"][number]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [tenants, setTenants] = useState<Array<TenantOption>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let identity: MeResponse;
      try {
        identity = await apiFetch<MeResponse>("/api/v1/me");
      } catch (error_) {
        if (error_ instanceof ApiError && error_.status === 403) {
          // Tenant salvo pode ter sido suspenso/removido: limpa e tenta sem hint.
          setActiveTenantId(null);
          identity = await apiFetch<MeResponse>("/api/v1/me");
        } else {
          throw error_;
        }
      }
      // Mantém o hint de tenant sincronizado com o tenant resolvido pela API.
      setActiveTenantId(identity.tenant?.id ?? null);
      setMe(identity);
      try {
        const list = await apiFetch<Array<TenantOption>>("/api/v1/me/tenants");
        setTenants(list);
      } catch {
        setTenants([]);
      }
    } catch (error_) {
      if (error_ instanceof ApiError && error_.status === 401) {
        setMe(null);
        setTenants([]);
      } else {
        setMe(null);
        setTenants([]);
        setError(error_ instanceof Error ? error_.message : "Falha ao carregar a sessão.");
      }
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
        skipTenant: true,
      });
      await refresh();
    },
    [refresh],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch("/api/auth/sign-out", { method: "POST", skipTenant: true });
    } catch {
      // Sessão já pode estar revogada; limpa estado local de qualquer forma.
    } finally {
      setActiveTenantId(null);
      setMe(null);
      setTenants([]);
    }
  }, []);

  const chooseTenant = useCallback(
    async (tenantId: string) => {
      setActiveTenantId(tenantId);
      await refresh();
    },
    [refresh],
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    await apiFetch("/api/auth/request-password-reset", {
      method: "POST",
      body: { email, redirectTo: `${window.location.origin}/reset-password` },
      skipTenant: true,
    });
  }, []);

  const resetPassword = useCallback(async (token: string, newPassword: string) => {
    await apiFetch("/api/auth/reset-password", {
      method: "POST",
      body: { token, newPassword },
      skipTenant: true,
    });
  }, []);

  const hasPermission = useCallback(
    (permission: Identity["permissions"][number]) => Boolean(me?.permissions.includes(permission)),
    [me],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      me,
      tenants,
      loading,
      error,
      login,
      logout,
      refresh,
      chooseTenant,
      requestPasswordReset,
      resetPassword,
      hasPermission,
    }),
    [
      me,
      tenants,
      loading,
      error,
      login,
      logout,
      refresh,
      chooseTenant,
      requestPasswordReset,
      resetPassword,
      hasPermission,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser usado dentro de AuthProvider");
  }
  return context;
}
