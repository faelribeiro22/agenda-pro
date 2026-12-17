import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { errorMessage } from "../lib/format";

export function ResetPasswordPage() {
  const { resetPassword } = useAuth();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("A senha deve ter ao menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("As senhas informadas não coincidem.");
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>Definir nova senha</h1>
        {!token && (
          <p className="alert error" role="alert">
            Token ausente ou inválido. Solicite um novo link de recuperação.
          </p>
        )}
        {done ? (
          <>
            <p className="alert success" role="status">
              Senha atualizada com sucesso. Suas sessões anteriores foram encerradas.
            </p>
            <Link className="button primary full" to="/login">
              Ir para o login
            </Link>
          </>
        ) : (
          <>
            {error && (
              <p className="alert error" role="alert">
                {error}
              </p>
            )}
            <label>
              Nova senha
              <input
                type="password"
                name="newPassword"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label>
              Confirmar nova senha
              <input
                type="password"
                name="confirmPassword"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </label>
            <button type="submit" className="button primary full" disabled={submitting || !token}>
              {submitting ? "Salvando…" : "Salvar nova senha"}
            </button>
            <div className="auth-links">
              <Link to="/login">Voltar para o login</Link>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
