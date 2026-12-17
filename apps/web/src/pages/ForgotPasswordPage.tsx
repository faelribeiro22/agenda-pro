import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { errorMessage } from "../lib/format";

export function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>Recuperar senha</h1>
        <p className="muted">
          Se o e-mail existir, enviaremos um link para definir uma nova senha.
        </p>
        {sent && (
          <p className="alert success" role="status">
            Verifique sua caixa de entrada para concluir a redefinição.
          </p>
        )}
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
        <button type="submit" className="button primary full" disabled={submitting || sent}>
          {submitting ? "Enviando…" : "Enviar link"}
        </button>
        <div className="auth-links">
          <Link to="/login">Voltar para o login</Link>
        </div>
      </form>
    </div>
  );
}
