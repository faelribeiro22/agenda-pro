import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { TenantSettingsDto } from "@agenda-pro/contracts";
import { useAuth } from "../auth/AuthContext";
import { apiFetch } from "../lib/api";
import { errorMessage } from "../lib/format";

export function SettingsPage() {
  const { hasPermission } = useAuth();
  const canUpdate = hasPermission("settings.update");
  const [settings, setSettings] = useState<TenantSettingsDto | null>(null);
  const [timezone, setTimezone] = useState("");
  const [locale, setLocale] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<TenantSettingsDto>("/api/v1/settings")
      .then((data) => {
        if (!active) {
          return;
        }
        setSettings(data);
        setTimezone(data.timezone);
        setLocale(data.locale);
        setSupportEmail(data.supportEmail ?? "");
      })
      .catch((error_) => {
        if (active) {setError(errorMessage(error_));}
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const updated = await apiFetch<TenantSettingsDto>("/api/v1/settings", {
        method: "PATCH",
        body: {
          timezone: timezone.trim(),
          locale: locale.trim(),
          supportEmail: supportEmail.trim() || null,
        },
      });
      setSettings(updated);
      setSuccess("Configurações atualizadas.");
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="muted">Carregando configurações…</p>;
  }

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <span className="eyebrow">Tenant</span>
          <h1>Configurações</h1>
          <p className="muted">Dados aplicados a todos os usuários deste tenant.</p>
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
      <form className="card form-grid" onSubmit={handleSubmit}>
        <label>
          Fuso horário
          <input
            name="timezone"
            required
            value={timezone}
            disabled={!canUpdate}
            onChange={(event) => setTimezone(event.target.value)}
          />
        </label>
        <label>
          Idioma (locale)
          <input
            name="locale"
            required
            value={locale}
            disabled={!canUpdate}
            onChange={(event) => setLocale(event.target.value)}
          />
        </label>
        <label>
          E-mail de suporte
          <input
            type="email"
            name="supportEmail"
            value={supportEmail}
            disabled={!canUpdate}
            onChange={(event) => setSupportEmail(event.target.value)}
          />
        </label>
        <div className="form-footer">
          <span className="muted small">Versão de RBAC: {settings?.rbacVersion ?? "—"}</span>
          {canUpdate && (
            <button type="submit" className="button primary" disabled={saving}>
              {saving ? "Salvando…" : "Salvar configurações"}
            </button>
          )}
        </div>
        {!canUpdate && (
          <p className="muted small">Você possui acesso somente leitura a estas configurações.</p>
        )}
      </form>
    </div>
  );
}
