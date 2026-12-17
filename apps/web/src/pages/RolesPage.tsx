import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { PermissionKey } from "@agenda-pro/contracts";
import { useAuth } from "../auth/AuthContext";
import { apiFetch } from "../lib/api";
import { errorMessage } from "../lib/format";

interface PermissionInfo {
  key: PermissionKey;
  group: string;
  description: string;
}

interface RoleItem {
  id: string;
  key: string | null;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: Array<PermissionKey>;
}

function PermissionSelector({
  catalog,
  selected,
  disabled,
  onChange,
}: {
  catalog: Array<PermissionInfo>;
  selected: Array<PermissionKey>;
  disabled: boolean;
  onChange: (next: Array<PermissionKey>) => void;
}) {
  const groups = [...new Set(catalog.map((item) => item.group))];
  return (
    <div className="permission-groups">
      {groups.map((group) => {
        const items = catalog.filter((item) => item.group === group);
        return (
          <fieldset key={group} className="permission-group">
            <legend>{group}</legend>
            {items.map((item) => (
              <label key={item.key} className="checkbox-row" title={item.description}>
                <input
                  type="checkbox"
                  checked={selected.includes(item.key)}
                  disabled={disabled}
                  onChange={(event) => {
                    if (event.target.checked) {
                      onChange([...selected, item.key]);
                    } else {
                      onChange(selected.filter((key) => key !== item.key));
                    }
                  }}
                />
                <span>{item.key}</span>
                <small className="muted">{item.description}</small>
              </label>
            ))}
          </fieldset>
        );
      })}
    </div>
  );
}

export function RolesPage() {
  const { hasPermission, me } = useAuth();
  const canManage = hasPermission("roles.manage");
  const [roles, setRoles] = useState<Array<RoleItem>>([]);
  const [catalog, setCatalog] = useState<Array<PermissionInfo>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newPermissions, setNewPermissions] = useState<Array<PermissionKey>>([]);

  const [editing, setEditing] = useState<RoleItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPermissions, setEditPermissions] = useState<Array<PermissionKey>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [roleList, permissionList] = await Promise.all([
        apiFetch<Array<RoleItem>>("/api/v1/roles"),
        apiFetch<Array<PermissionInfo>>("/api/v1/permissions"),
      ]);
      setRoles(roleList);
      setCatalog(permissionList);
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await apiFetch<RoleItem>("/api/v1/roles", {
        method: "POST",
        body: {
          name: newName.trim(),
          ...(newDescription.trim() ? { description: newDescription.trim() } : {}),
          permissions: newPermissions,
        },
      });
      setNewName("");
      setNewDescription("");
      setNewPermissions([]);
      setCreating(false);
      setSuccess("Role criada com sucesso.");
      await load();
    } catch (error_) {
      setError(errorMessage(error_));
    }
  }

  function startEdit(role: RoleItem) {
    setEditing(role);
    setEditName(role.name);
    setEditDescription(role.description ?? "");
    setEditPermissions([...role.permissions]);
    setError(null);
    setSuccess(null);
  }

  async function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) {
      return;
    }
    setError(null);
    setSuccess(null);
    const isProtectedAdmin = editing.key === "admin";
    try {
      await apiFetch<RoleItem>(`/api/v1/roles/${editing.id}`, {
        method: "PATCH",
        body: {
          name: editName.trim(),
          description: editDescription.trim() || null,
          ...(isProtectedAdmin ? {} : { permissions: editPermissions }),
        },
      });
      setEditing(null);
      setSuccess("Role atualizada. Permissões efetivas são recalculadas na hora.");
      await load();
    } catch (error_) {
      setError(errorMessage(error_));
    }
  }

  async function handleDelete(role: RoleItem) {
    if (!window.confirm(`Remover a role "${role.name}"?`)) {
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      await apiFetch<void>(`/api/v1/roles/${role.id}`, { method: "DELETE" });
      setSuccess("Role removida.");
      await load();
    } catch (error_) {
      setError(errorMessage(error_));
    }
  }

  if (loading && roles.length === 0) {
    return <p className="muted">Carregando roles…</p>;
  }

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <span className="eyebrow">Tenant {me?.tenant?.slug}</span>
          <h1>Roles e permissões</h1>
          <p className="muted">
            Cada role reúne permissões do catálogo do produto e é atribuída aos membros do tenant.
          </p>
        </div>
        {canManage && (
          <button type="button" className="button primary" onClick={() => setCreating((v) => !v)}>
            {creating ? "Fechar" : "Nova role"}
          </button>
        )}
      </header>
      {error && (
        <p className="alert error" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="alert success" role="status">
          {success}
        </p>
      )}

      {creating && canManage && (
        <form className="card stack" onSubmit={handleCreate}>
          <h2>Criar role</h2>
          <div className="form-grid">
            <label>
              Nome
              <input
                required
                minLength={2}
                maxLength={80}
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
              />
            </label>
            <label>
              Descrição
              <input
                maxLength={255}
                value={newDescription}
                onChange={(event) => setNewDescription(event.target.value)}
              />
            </label>
          </div>
          <PermissionSelector
            catalog={catalog}
            selected={newPermissions}
            disabled={false}
            onChange={setNewPermissions}
          />
          <div className="form-footer">
            <span className="muted small">
              {newPermissions.length} permissão(ões) selecionada(s)
            </span>
            <button type="submit" className="button primary">
              Salvar role
            </button>
          </div>
        </form>
      )}

      {editing && (
        <form className="card stack" onSubmit={handleUpdate}>
          <h2>Editar role: {editing.name}</h2>
          {editing.key === "admin" && (
            <p className="alert info">A role Administrador sempre possui todas as permissões.</p>
          )}
          <div className="form-grid">
            <label>
              Nome
              <input
                required
                minLength={2}
                maxLength={80}
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
              />
            </label>
            <label>
              Descrição
              <input
                maxLength={255}
                value={editDescription}
                onChange={(event) => setEditDescription(event.target.value)}
              />
            </label>
          </div>
          <PermissionSelector
            catalog={catalog}
            selected={editing.key === "admin" ? catalog.map((item) => item.key) : editPermissions}
            disabled={editing.key === "admin"}
            onChange={setEditPermissions}
          />
          <div className="form-footer">
            <button type="button" className="button secondary" onClick={() => setEditing(null)}>
              Cancelar
            </button>
            <button type="submit" className="button primary">
              Salvar alterações
            </button>
          </div>
        </form>
      )}

      <div className="cards-grid">
        {roles.map((role) => (
          <article key={role.id} className="card role-card">
            <header className="card-header">
              <div>
                <h2>{role.name}</h2>
                <p className="muted small">
                  {role.isSystem ? `Sistema${role.key ? ` · ${role.key}` : ""}` : "Customizada"}
                </p>
              </div>
              {canManage && (
                <div className="row-actions">
                  <button
                    type="button"
                    className="button secondary small"
                    onClick={() => startEdit(role)}
                  >
                    Editar
                  </button>
                  {!role.isSystem && (
                    <button
                      type="button"
                      className="button danger small"
                      onClick={() => void handleDelete(role)}
                    >
                      Remover
                    </button>
                  )}
                </div>
              )}
            </header>
            {role.description && <p>{role.description}</p>}
            <p className="muted small">{role.permissions.length} permissão(ões)</p>
            <ul className="tag-list">
              {role.permissions.map((permission) => (
                <li key={permission} className="tag">
                  {permission}
                </li>
              ))}
              {role.permissions.length === 0 && <li className="muted small">Sem permissões</li>}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}
