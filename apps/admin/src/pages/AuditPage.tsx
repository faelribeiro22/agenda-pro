import { useCallback, useEffect, useState } from "react";
import type { Paginated } from "@agenda-pro/contracts";
import { apiFetch } from "../lib/api";
import { errorMessage, formatDateTime } from "../lib/format";
import type { PayloadGuard } from "../lib/guards";
import { isNullableString, isPaginated, isRecord, isString } from "../lib/guards";

interface AuditLogItem {
  id: string;
  tenantId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorType: string;
  actorUserId: string | null;
  requestId: string | null;
  createdAt: string;
}

function isAuditLogItem(value: unknown): value is AuditLogItem {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isString(value.id) &&
    isNullableString(value.tenantId) &&
    isString(value.action) &&
    isString(value.resourceType) &&
    isNullableString(value.resourceId) &&
    isString(value.actorType) &&
    isNullableString(value.actorUserId) &&
    isNullableString(value.requestId) &&
    isString(value.createdAt)
  );
}

const auditLogPageGuard: PayloadGuard<Paginated<AuditLogItem>> = isPaginated(isAuditLogItem);

interface AuditQueryState {
  key: string;
  data: Paginated<AuditLogItem> | null;
  error: string | null;
}

export function PlatformAuditPage() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [state, setState] = useState<AuditQueryState | null>(null);
  const pageSize = 25;
  const requestKey = `${page}|${action}|${tenantId}`;

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (action.trim()) {
        params.set("action", action.trim());
      }
      if (tenantId.trim()) {
        params.set("tenantId", tenantId.trim());
      }
      const result = await apiFetch(
        `/api/v1/admin/audit-logs?${params.toString()}`,
        {},
        auditLogPageGuard,
      );
      setState({ key: requestKey, data: result, error: null });
    } catch (error_) {
      setState((previous) => ({
        key: requestKey,
        data: previous?.data ?? null,
        error: errorMessage(error_),
      }));
    }
  }, [page, action, tenantId, requestKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const current = state?.key === requestKey ? state : null;
  const loading = current === null;
  const data = current?.data ?? null;
  const error = current?.error ?? null;

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <span className="eyebrow">Plataforma</span>
          <h1>Auditoria global</h1>
          <p className="muted">Ações administrativas de todos os tenants.</p>
        </div>
        <div className="filters">
          <label>
            Ação
            <input
              type="search"
              placeholder="ex.: tenant.created"
              value={action}
              onChange={(event) => {
                setAction(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            Tenant ID
            <input
              type="text"
              placeholder="UUID do tenant"
              value={tenantId}
              onChange={(event) => {
                setTenantId(event.target.value);
                setPage(1);
              }}
            />
          </label>
        </div>
      </header>
      {error && (
        <p className="alert error" role="alert">
          {error}
        </p>
      )}
      <div className="card table-card">
        <table>
          <thead>
            <tr>
              <th>Quando</th>
              <th>Ação</th>
              <th>Tenant</th>
              <th>Ator</th>
              <th>Request ID</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((item) => (
              <tr key={item.id}>
                <td>{formatDateTime(item.createdAt)}</td>
                <td>
                  <code>{item.action}</code>
                </td>
                <td className="muted small">{item.tenantId ?? "plataforma"}</td>
                <td>
                  {item.actorType}
                  {item.actorUserId ? <div className="muted small">{item.actorUserId}</div> : null}
                </td>
                <td className="muted small">{item.requestId ?? "—"}</td>
              </tr>
            ))}
            {!loading && data?.items.length === 0 && (
              <tr>
                <td colSpan={5} className="empty-cell">
                  Nenhum registro encontrado.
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
            Página {data.page} de {Math.max(1, data.totalPages)} · {data.total} registro(s)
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
