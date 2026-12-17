import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { errorMessage } from "../lib/format";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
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
      navigate("/", { replace: true });
    } catch (error_) {
      setError(errorMessage(error_, "Não foi possível entrar."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="brand centered">
          <span className="brand-mark">A</span>
          <div>
            <strong>AgendaPro</strong>
            <small>Gestão de agendas para equipes e professores</small>
          </div>
        </div>
        <h1>Entrar</h1>
        <p className="muted">Use as credenciais recebidas pelo convite do seu tenant.</p>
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
        <div className="auth-links">
          <Link to="/forgot-password">Esqueci minha senha</Link>
        </div>
        <p className="muted small">Não há cadastro público: o acesso é criado por convite.</p>
      </form>
    </div>
  );
}
