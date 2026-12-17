import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AdminAuthProvider, useAdminAuth } from "./auth/AuthContext";
import { AdminLayout } from "./components/Layout";
import { AdminLoginPage } from "./pages/LoginPage";
import { TenantsPage } from "./pages/TenantsPage";
import { TenantDetailPage } from "./pages/TenantDetailPage";
import { PlatformAuditPage } from "./pages/AuditPage";

function RequireOwner({ children }: { children: ReactNode }) {
  const { me, loading, checkFailed } = useAdminAuth();
  if (loading && !me) {
    return <p className="page-loading">Carregando sessão…</p>;
  }
  if (!me || checkFailed || !me.isPlatformOwner) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function LoginRoute() {
  const { me, loading, checkFailed } = useAdminAuth();
  if (loading && !me) {
    return <p className="page-loading">Carregando sessão…</p>;
  }
  if (me?.isPlatformOwner && !checkFailed) {
    return <Navigate to="/" replace />;
  }
  return <AdminLoginPage />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginRoute />} />
      <Route
        element={
          <RequireOwner>
            <AdminLayout />
          </RequireOwner>
        }
      >
        <Route path="/" element={<TenantsPage />} />
        <Route path="/tenants/:id" element={<TenantDetailPage />} />
        <Route path="/audit" element={<PlatformAuditPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AdminAuthProvider>
        <AppRoutes />
      </AdminAuthProvider>
    </BrowserRouter>
  );
}
