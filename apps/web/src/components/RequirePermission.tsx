import type { ReactNode } from "react";
import type { PermissionKey } from "@agenda-pro/contracts";
import { useAuth } from "../auth/AuthContext";

export function RequirePermission({
  permission,
  children,
}: {
  permission: PermissionKey;
  children: ReactNode;
}) {
  const { hasPermission } = useAuth();
  if (!hasPermission(permission)) {
    return (
      <section className="card" role="alert">
        <h2>Acesso negado</h2>
        <p>Seu usuário não possui a permissão necessária para acessar esta área.</p>
      </section>
    );
  }
  return <>{children}</>;
}
