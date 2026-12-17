-- RLS e funções de contexto para isolamento multi-tenant.
-- Contextos são definidos por transação via set_config(..., true):
--   app.tenant_id               uuid do tenant selecionado
--   app.user_id                 id do usuário Better Auth
--   app.is_platform             'on' apenas para operações de plataforma autorizadas
--   app.invitation_token_hash   hash SHA-256 de token de convite (lookup público)
-- Credenciais comuns da API NÃO devem ser superuser nem possuir BYPASSRLS.

CREATE OR REPLACE FUNCTION public.app_current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid
$$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.app_current_user_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')
$$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.app_is_platform()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(current_setting('app.is_platform', true), 'off') = 'on'
$$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.app_invitation_token_hash()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.invitation_token_hash', true), '')
$$;--> statement-breakpoint

/* ------------------------------- tenants -------------------------------- */
ALTER TABLE "tenants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenants" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenants_select_scoped" ON "tenants" FOR SELECT USING (
  public.app_is_platform()
  OR "id" = public.app_current_tenant_id()
  OR (
    "status" <> 'deleted'
    AND EXISTS (
      SELECT 1 FROM "tenant_memberships" m
      WHERE m."tenant_id" = "tenants"."id"
        AND m."user_id" = public.app_current_user_id()
        AND m."status" = 'active'
    )
  )
);--> statement-breakpoint
CREATE POLICY "tenants_platform_write" ON "tenants" FOR ALL USING (
  public.app_is_platform()
) WITH CHECK (
  public.app_is_platform()
);--> statement-breakpoint

/* --------------------------- tenant_settings ----------------------------- */
ALTER TABLE "tenant_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenant_settings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_settings_scoped" ON "tenant_settings" FOR ALL USING (
  public.app_is_platform()
  OR "tenant_id" = public.app_current_tenant_id()
) WITH CHECK (
  public.app_is_platform()
  OR "tenant_id" = public.app_current_tenant_id()
);--> statement-breakpoint

/* ---------------------------- platform_owners ---------------------------- */
ALTER TABLE "platform_owners" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_owners" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "platform_owners_self_select" ON "platform_owners" FOR SELECT USING (
  public.app_is_platform()
  OR "user_id" = public.app_current_user_id()
);--> statement-breakpoint
CREATE POLICY "platform_owners_platform_write" ON "platform_owners" FOR ALL USING (
  public.app_is_platform()
) WITH CHECK (
  public.app_is_platform()
);--> statement-breakpoint

/* --------------------- reference catalogs (global) ----------------------- */
ALTER TABLE "permissions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "permissions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "permissions_read_authenticated" ON "permissions" FOR SELECT USING (
  public.app_is_platform()
  OR public.app_current_tenant_id() IS NOT NULL
  OR public.app_current_user_id() IS NOT NULL
);--> statement-breakpoint
CREATE POLICY "permissions_platform_write" ON "permissions" FOR ALL USING (
  public.app_is_platform()
) WITH CHECK (
  public.app_is_platform()
);--> statement-breakpoint

ALTER TABLE "levels" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "levels" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "levels_read_authenticated" ON "levels" FOR SELECT USING (
  public.app_is_platform()
  OR public.app_current_tenant_id() IS NOT NULL
  OR public.app_current_user_id() IS NOT NULL
);--> statement-breakpoint
CREATE POLICY "levels_platform_write" ON "levels" FOR ALL USING (
  public.app_is_platform()
) WITH CHECK (
  public.app_is_platform()
);--> statement-breakpoint

ALTER TABLE "class_types" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "class_types" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "class_types_read_authenticated" ON "class_types" FOR SELECT USING (
  public.app_is_platform()
  OR public.app_current_tenant_id() IS NOT NULL
  OR public.app_current_user_id() IS NOT NULL
);--> statement-breakpoint
CREATE POLICY "class_types_platform_write" ON "class_types" FOR ALL USING (
  public.app_is_platform()
) WITH CHECK (
  public.app_is_platform()
);--> statement-breakpoint

/* ------------------------------ tenant_roles ----------------------------- */
ALTER TABLE "tenant_roles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenant_roles" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_roles_scoped" ON "tenant_roles" FOR ALL USING (
  public.app_is_platform()
  OR "tenant_id" = public.app_current_tenant_id()
) WITH CHECK (
  public.app_is_platform()
  OR "tenant_id" = public.app_current_tenant_id()
);--> statement-breakpoint

/* ---------------------------- role_permissions --------------------------- */
ALTER TABLE "role_permissions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "role_permissions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "role_permissions_scoped" ON "role_permissions" FOR ALL USING (
  public.app_is_platform()
  OR "tenant_id" = public.app_current_tenant_id()
) WITH CHECK (
  public.app_is_platform()
  OR "tenant_id" = public.app_current_tenant_id()
);--> statement-breakpoint

/* --------------------------- tenant_memberships -------------------------- */
ALTER TABLE "tenant_memberships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenant_memberships" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_memberships_scoped" ON "tenant_memberships" FOR ALL USING (
  public.app_is_platform()
  OR "tenant_id" = public.app_current_tenant_id()
) WITH CHECK (
  public.app_is_platform()
  OR "tenant_id" = public.app_current_tenant_id()
);--> statement-breakpoint
CREATE POLICY "tenant_memberships_self_select" ON "tenant_memberships" FOR SELECT USING (
  "user_id" = public.app_current_user_id()
);--> statement-breakpoint

/* --------------------------- tenant_invitations -------------------------- */
ALTER TABLE "tenant_invitations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenant_invitations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_invitations_scoped" ON "tenant_invitations" FOR ALL USING (
  public.app_is_platform()
  OR "tenant_id" = public.app_current_tenant_id()
) WITH CHECK (
  public.app_is_platform()
  OR "tenant_id" = public.app_current_tenant_id()
);--> statement-breakpoint
CREATE POLICY "tenant_invitations_token_select" ON "tenant_invitations" FOR SELECT USING (
  "token_hash" = public.app_invitation_token_hash()
);--> statement-breakpoint

/* ----------------------------- membership_roles -------------------------- */
ALTER TABLE "membership_roles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "membership_roles" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "membership_roles_scoped" ON "membership_roles" FOR ALL USING (
  public.app_is_platform()
  OR "tenant_id" = public.app_current_tenant_id()
) WITH CHECK (
  public.app_is_platform()
  OR "tenant_id" = public.app_current_tenant_id()
);--> statement-breakpoint

/* -------------------------------- audit_logs ----------------------------- */
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "audit_logs_platform_all" ON "audit_logs" FOR ALL USING (
  public.app_is_platform()
) WITH CHECK (
  public.app_is_platform()
);--> statement-breakpoint
CREATE POLICY "audit_logs_tenant_select" ON "audit_logs" FOR SELECT USING (
  "tenant_id" = public.app_current_tenant_id()
);--> statement-breakpoint
CREATE POLICY "audit_logs_tenant_insert" ON "audit_logs" FOR INSERT WITH CHECK (
  "tenant_id" = public.app_current_tenant_id()
);--> statement-breakpoint
