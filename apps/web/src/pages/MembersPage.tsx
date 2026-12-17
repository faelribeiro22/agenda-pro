import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Paginated } from "@agenda-pro/contracts";
import { useAuth } from "../auth/AuthContext";
import { apiFetch } from "../lib/api";
import { errorMessage, formatDateTime, MEMBER_STATUS_LABEL } from "../lib/format";

interface MemberRole {
  id: string;
  name: string;
  key: string | null;
}

interface MemberItem {
  id: string;
  userId: string | null;
  email: string;
  name: string | null;
  status: string;
  roles: Array<MemberRole>;
  invitedAt: string | null;
  activatedAt: string | null;
}

interface RoleOption {
  id: string;
  name: string;
  key: string | null;
}

interface InvitationResult {
  id: string;
  email: string;
  expiresAt: string;
  inviteUrl: string;
}

export function MembersPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission("users.manage");
  const canReadRoles = hasPermission("roles.read");

  const [data, setData] = useState<Paginated<MemberItem> | null>(null);
  const [roles, setRoles] = useState<Array<RoleOption>>([]);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("");
  const [inviting, setInviting] = useState(false);

  const [editingRolesFor, setEditingRolesFor] = useState<MemberItem | null>(null);
  const [selectedRoleIds, setSelectedRoleIds] = useState<Array<string>>([]);

  const pageSize = 10;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (query.trim()) {
        params.set("q", query.trim());
      }
      if (status) {
        params.set("status", status);
      }
      const result = await apiFetch<Paginated<MemberItem>>(`/api/v1/members?${params.toString()}`);
      setData(result);
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setLoading(false);
    }
  }, [page, query, status]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!canReadRoles) {
      return;
    }
    let active = true;
    apiFetch<Array<RoleOption>>("/api/v1/roles")
      .then((list) => {
        if (active) {
          setRoles(list);
        }
      })
      .catch(() => {
        // A lista de roles é opcional para quem só gerencia membros.
      });
    return () => {
      active = false;
    };
  }, [canReadRoles]);

  async function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setInviteUrl(null);
    setInviting(true);
    try {
      const result = await apiFetch<{ member: MemberItem; invitation: InvitationResult }>(
        "/api/v1/members/invitations",
        {
          method: "POST",
          body: {
            email: inviteEmail.trim(),
            ...(inviteName.trim() ? { name: inviteName.trim() } : {}),
            ...(inviteRoleId ? { roleIds: [inviteRoleId] } : {}),
          },
        },
      );
      setInviteEmail("");
      setInviteName("");
      setInviteRoleId("");
      setInviteUrl(result.invitation.inviteUrl);
      setSuccess(`Convite emitido para ${result.invitation.email}.`);
      await load();
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setInviting(false);
    }
  }

  async function runAction(action: () => Promise<unknown>, message: string) {
    setError(null);
    setSuccess(null);
    try {
      await action();
      setSuccess(message);
      await load();
    } catch (error_) {
      setError(errorMessage(error_));
    }
  }

  async function handleResend(member: MemberItem) {
    setError(null);
    setSuccess(null);
    try {
      const invitation = await apiFetch<InvitationResult>(
        `/api/v1/members/${member.id}/invitations/resend`,
        { method: "POST" },
      );
      setInviteUrl(invitation.inviteUrl);
      setSuccess(`Novo convite emitido para ${member.email}.`);
      await load();
    } catch (error_) {
      setError(errorMessage(error_));
    }
  }

  function startEditRoles(member: MemberItem) {
    setEditingRolesFor(member);
    setSelectedRoleIds(member.roles.map((role) => role.id));
    setError(null);
    setSuccess(null);
  }

  async function handleSaveRoles(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingRolesFor) {
      return;
    }
    await runAction(
      () =>
        apiFetch<MemberItem>(`/api/v1/members/${editingRolesFor.id}/roles`, {
          method: "PUT",
          body: { roleIds: selectedRoleIds },
        }),
      "Roles do membro atualizadas.",
    );
    setEditingRolesFor(null);
  }

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <span className="eyebrow">Equipe</span>
          <h1>Membros</h1>
          <p className="muted">Usuários vinculados ao tenant, convites pendentes e roles.</p>
        </div>
        <div className="filters">
          <label>
            Buscar
            <input
              type="search"
              name="q"
              placeholder="Nome ou e-mail"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            Status
            <select
              name="status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              <option value="invited">Convidados</option>
              <option value="active">Ativos</option>
              <option value="inactive">Inativos</option>
              <option value="deleted">Excluídos</option>
            </select>
          </label>
        </div>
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
      {inviteUrl && (
        <div className="alert info stack-sm">
          <strong>Link do convite (uso único)</strong>
          <input
            readOnly
            aria-label="Link do convite"
            value={inviteUrl}
            onFocus={(event) => event.target.select()}
          />
          <small>Enviado por e-mail. Em desenvolvimento, copie o link exibido.</small>
        </div>
      )}

      {canManage && (
        <form className="card form-grid invite-form" onSubmit={handleInvite}>
          <h2>Convidar membro</h2>
          <label>
            E-mail
            <input
              type="email"
              name="inviteEmail"
              required
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
            />
          </label>
          <label>
            Nome
            <input
              type="text"
              name="inviteName"
              value={inviteName}
              onChange={(event) => setInviteName(event.target.value)}
            />
          </label>
          {canReadRoles && (
            <label>
              Role inicial
              <select
                value={inviteRoleId}
                onChange={(event) => setInviteRoleId(event.target.value)}
              >
                <option value="">Padrão (Membro)</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="form-footer full-row">
            <span className="muted small">O convidado define a senha ao aceitar o convite.</span>
            <button type="submit" className="button primary" disabled={inviting}>
              {inviting ? "Enviando…" : "Enviar convite"}
            </button>
          </div>
        </form>
      )}

      {editingRolesFor && (
        <form className="card stack" onSubmit={handleSaveRoles}>
          <h2>Roles de {editingRolesFor.name || editingRolesFor.email}</h2>
          {roles.length === 0 ? (
            <p className="muted">Nenhuma role disponível para seleção.</p>
          ) : (
            <div className="checkbox-grid">
              {roles.map((role) => (
                <label key={role.id} className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={selectedRoleIds.includes(role.id)}
                    onChange={(event) => {
                      if (event.target.checked) {
                        setSelectedRoleIds((prev) => [...prev, role.id]);
                      } else {
                        setSelectedRoleIds((prev) => prev.filter((id) => id !== role.id));
                      }
                    }}
                  />
                  <span>{role.name}</span>
                </label>
              ))}
            </div>
          )}
          <div className="form-footer">
            <button
              type="button"
              className="button secondary"
              onClick={() => setEditingRolesFor(null)}
            >
              Cancelar
            </button>
            <button type="submit" className="button primary">
              Salvar roles
            </button>
          </div>
        </form>
      )}

      <div className="card table-card">
        <table>
          <thead>
            <tr>
              <th>Membro</th>
              <th>Status</th>
              <th>Roles</th>
              <th>Convidado em</th>
              {canManage && <th>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {data?.items.map((member) => (
              <tr key={member.id}>
                <td>
                  <strong>{member.name || "—"}</strong>
                  <div className="muted small">{member.email}</div>
                </td>
                <td>
                  <span className={`badge status-${member.status}`}>
                    {MEMBER_STATUS_LABEL[member.status] ?? member.status}
                  </span>
                </td>
                <td>
                  <div className="tag-list">
                    {member.roles.map((role) => (
                      <span key={role.id} className="tag">
                        {role.name}
                      </span>
                    ))}
                    {member.roles.length === 0 && <span className="muted small">—</span>}
                  </div>
                </td>
                <td>{formatDateTime(member.invitedAt)}</td>
                {canManage && (
                  <td>
                    <div className="row-actions wrap">
                      {member.status === "invited" && (
                        <>
                          <button
                            type="button"
                            className="button secondary small"
                            onClick={() => void handleResend(member)}
                          >
                            Reenviar
                          </button>
                          <button
                            type="button"
                            className="button danger small"
                            onClick={() =>
                              void runAction(
                                () =>
                                  apiFetch<void>(`/api/v1/members/${member.id}/invitations`, {
                                    method: "DELETE",
                                  }),
                                "Convite cancelado.",
                              )
                            }
                          >
                            Cancelar convite
                          </button>
                        </>
                      )}
                      {member.status === "active" && (
                        <button
                          type="button"
                          className="button secondary small"
                          onClick={() =>
                            void runAction(
                              () =>
                                apiFetch<MemberItem>(`/api/v1/members/${member.id}/deactivate`, {
                                  method: "POST",
                                }),
                              "Membro desativado e sessões revogadas.",
                            )
                          }
                        >
                          Desativar
                        </button>
                      )}
                      {member.status === "inactive" && (
                        <button
                          type="button"
                          className="button secondary small"
                          onClick={() =>
                            void runAction(
                              () =>
                                apiFetch<MemberItem>(`/api/v1/members/${member.id}/reactivate`, {
                                  method: "POST",
                                }),
                              "Membro reativado.",
                            )
                          }
                        >
                          Reativar
                        </button>
                      )}
                      {member.status !== "invited" && (
                        <button
                          type="button"
                          className="button secondary small"
                          onClick={() => startEditRoles(member)}
                        >
                          Roles
                        </button>
                      )}
                      {member.status !== "deleted" && (
                        <button
                          type="button"
                          className="button danger small"
                          onClick={() => {
                            if (!window.confirm(`Excluir o membro ${member.email}?`)) {
                              return;
                            }
                            void runAction(
                              () =>
                                apiFetch<void>(`/api/v1/members/${member.id}`, {
                                  method: "DELETE",
                                }),
                              "Membro excluído e anonimizado.",
                            );
                          }}
                        >
                          Excluir
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {!loading && data?.items.length === 0 && (
              <tr>
                <td colSpan={canManage ? 5 : 4} className="empty-cell">
                  Nenhum membro encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {loading && <p className="muted table-loading">Carregando…</p>}
      </div>

      {data && (
        <div className="pagination">
          <button
            type="button"
            className="button secondary"
            disabled={page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Anterior
          </button>
          <span className="muted">
            Página {data.page} de {Math.max(1, data.totalPages)} · {data.total} membro(s)
          </span>
          <button
            type="button"
            className="button secondary"
            disabled={data.page >= data.totalPages}
            onClick={() => setPage((current) => current + 1)}
          >
            Próxima
          </button>
        </div>
      )}
    </div>
  );
}
