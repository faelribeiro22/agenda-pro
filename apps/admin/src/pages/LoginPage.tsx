import { useState } from "react";
import type { FormEvent } from "react";
import { useAdminAuth } from "../auth/AuthContext";

export function AdminLoginPage() {
  const { login, me, checkFailed, logout } = useAdminAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "Não foi possível entrar.");
    } finally {
      setSubmitting(false);
    }
  }

  if (me && checkFailed) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1>Acesso restrito</h1>
          <p className="alert error" role="alert">
            Esta conta não é proprietária da plataforma. O painel administrativo é exclusivo do
            platform owner.
          </p>
          <button type="button" className="button secondary full" onClick={() => void logout()}>
            Sair e usar outra conta
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <form
        className="auth-card"
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
      >
        <div className="brand centered">
          <span className="brand-mark">A</span>
          <div>
            <strong>AgendaPro Admin</strong>
            <small>Painel privado do platform owner</small>
          </div>
        </div>
        <h1>Entrar no painel</h1>
        <p className="muted">
          Não há cadastro público. O acesso é provisionado por bootstrap protegido.
        </p>
        {error && (
          <p className="alert error" role="alert">
            {error}
          </p>
        )}
        <label>
          E-mail
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label>
          Senha
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <button type="submit" className="button primary full" disabled={submitting}>
          {submitting ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </div>
  );
}
