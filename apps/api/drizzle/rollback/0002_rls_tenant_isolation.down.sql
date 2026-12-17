DROP POLICY IF EXISTS "audit_logs_tenant_insert" ON "audit_logs";--> statement-breakpoint
DROP POLICY IF EXISTS "audit_logs_tenant_select" ON "audit_logs";--> statement-breakpoint
DROP POLICY IF EXISTS "audit_logs_platform_all" ON "audit_logs";--> statement-breakpoint
ALTER TABLE "audit_logs" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_logs" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS "membership_roles_scoped" ON "membership_roles";--> statement-breakpoint
ALTER TABLE "membership_roles" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "membership_roles" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS "tenant_invitations_token_select" ON "tenant_invitations";--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_invitations_scoped" ON "tenant_invitations";--> statement-breakpoint
ALTER TABLE "tenant_invitations" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenant_invitations" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS "tenant_memberships_self_select" ON "tenant_memberships";--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_memberships_scoped" ON "tenant_memberships";--> statement-breakpoint
ALTER TABLE "tenant_memberships" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenant_memberships" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS "role_permissions_scoped" ON "role_permissions";--> statement-breakpoint
ALTER TABLE "role_permissions" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "role_permissions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS "tenant_roles_scoped" ON "tenant_roles";--> statement-breakpoint
ALTER TABLE "tenant_roles" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenant_roles" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS "class_types_platform_write" ON "class_types";--> statement-breakpoint
DROP POLICY IF EXISTS "class_types_read_authenticated" ON "class_types";--> statement-breakpoint
ALTER TABLE "class_types" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "class_types" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS "levels_platform_write" ON "levels";--> statement-breakpoint
DROP POLICY IF EXISTS "levels_read_authenticated" ON "levels";--> statement-breakpoint
ALTER TABLE "levels" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "levels" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS "permissions_platform_write" ON "permissions";--> statement-breakpoint
DROP POLICY IF EXISTS "permissions_read_authenticated" ON "permissions";--> statement-breakpoint
ALTER TABLE "permissions" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "permissions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS "platform_owners_platform_write" ON "platform_owners";--> statement-breakpoint
DROP POLICY IF EXISTS "platform_owners_self_select" ON "platform_owners";--> statement-breakpoint
ALTER TABLE "platform_owners" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_owners" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS "tenant_settings_scoped" ON "tenant_settings";--> statement-breakpoint
ALTER TABLE "tenant_settings" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenant_settings" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS "tenants_platform_write" ON "tenants";--> statement-breakpoint
DROP POLICY IF EXISTS "tenants_select_scoped" ON "tenants";--> statement-breakpoint
ALTER TABLE "tenants" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenants" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP FUNCTION IF EXISTS public.app_invitation_token_hash();--> statement-breakpoint
DROP FUNCTION IF EXISTS public.app_is_platform();--> statement-breakpoint
DROP FUNCTION IF EXISTS public.app_current_user_id();--> statement-breakpoint
DROP FUNCTION IF EXISTS public.app_current_tenant_id();--> statement-breakpoint
