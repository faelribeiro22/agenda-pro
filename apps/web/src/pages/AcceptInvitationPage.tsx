import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { errorMessage } from "../lib/format";

interface InvitationPreview {
  tenantName: string;
  tenantSlug: string;
  email: string;
  expiresAt: string;
}

export function AcceptInvitationPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<{ email: string; existingUser: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    if (!token) {
      setLoading(false);
      setLoadError("Convite inválido ou expirado.");
      return;
    }
    apiFetch<InvitationPreview>(`/api/v1/invitations/${encodeURIComponent(token)}`, {
      skipTenant: true,
    })
      .then((data) => {
        if (active) {
          setPreview(data);
        }
      })
      .catch((error_) => {
        if (active) {setLoadError(errorMessage(error_, "Convite inválido ou expirado."));}
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await apiFetch<{ email: string; existingUser: boolean }>(
        "/api/v1/invitations/accept",
        {
          method: "POST",
          skipTenant: true,
          body: {
            token,
            ...(name.trim() ? { name: name.trim() } : {}),
            ...(password ? { password } : {}),
          },
        },
      );
      setAccepted({ email: result.email, existingUser: result.existingUser });
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="brand centered">
          <span className="brand-mark">A</span>
          <div>
            <strong>AgendaPro</strong>
            <small>Convite de acesso</small>
          </div>
        </div>
        <h1>Aceitar convite</h1>
        {loading && <p className="muted">Validando convite…</p>}
        {loadError && (
          <>
            <p className="alert error" role="alert">
              {loadError}
            </p>
            <Link to="/login">Ir para o login</Link>
          </>
        )}
        {preview && !accepted && (
          <form onSubmit={handleSubmit} className="stack">
            <p>
              Você foi convidado para <strong>{preview.tenantName}</strong> ({preview.tenantSlug})
              com o e-mail <strong>{preview.email}</strong>.
            </p>
            {error && (
              <p className="alert error" role="alert">
                {error}
              </p>
            )}
            <label>
              Seu nome
              <input
                type="text"
                name="name"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label>
              Senha
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                minLength={8}
                placeholder="Obrigatória para novos usuários"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <p className="muted small">
              Se já possui conta, deixe a senha em branco para manter a senha atual.
            </p>
            <button type="submit" className="button primary full" disabled={submitting}>
              {submitting ? "Aceitando…" : "Aceitar convite"}
            </button>
          </form>
        )}
        {accepted && (
          <>
            <p className="alert success" role="status">
              Convite aceito!{" "}
              {accepted.existingUser
                ? "Seu usuário existente foi vinculado ao tenant."
                : "Sua conta foi criada."}{" "}
              Entre com {accepted.email}.
            </p>
            <Link className="button primary full" to="/login">
              Entrar no AgendaPro
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
