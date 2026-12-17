import { useCallback, useEffect, useState } from "react";
import type { Paginated } from "@agenda-pro/contracts";
import { apiFetch } from "../lib/api";
import { errorMessage, formatDateTime } from "../lib/format";

interface AuditLogItem {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorType: string;
  actorUserId: string | null;
  requestId: string | null;
  createdAt: string;
}

export function AuditPage() {
  const [data, setData] = useState<Paginated<AuditLogItem> | null>(null);
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pageSize = 20;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (action.trim()) {
        params.set("action", action.trim());
      }
      const result = await apiFetch<Paginated<AuditLogItem>>(
        `/api/v1/audit-logs?${params.toString()}`,
      );
      setData(result);
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setLoading(false);
    }
  }, [page, action]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <span className="eyebrow">Segurança</span>
          <h1>Auditoria</h1>
          <p className="muted">Registro das ações realizadas neste tenant.</p>
        </div>
        <div className="filters">
          <label>
            Ação
            <input
              type="search"
              name="action"
              placeholder="ex.: membership.invited"
              value={action}
              onChange={(event) => {
                setAction(event.target.value);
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
              <th>Recurso</th>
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
                <td>
                  {item.resourceType}
                  {item.resourceId ? (
                    <span className="muted small"> · {item.resourceId}</span>
                  ) : null}
                </td>
                <td>
                  {item.actorType}
                  {item.actorUserId ? (
                    <span className="muted small"> · {item.actorUserId}</span>
                  ) : null}
                </td>
                <td>
                  <span className="muted small">{item.requestId ?? "—"}</span>
                </td>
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
