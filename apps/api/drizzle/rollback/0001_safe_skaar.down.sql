DROP TABLE IF EXISTS "class_types";--> statement-breakpoint
DROP TABLE IF EXISTS "levels";--> statement-breakpoint
DROP TABLE IF EXISTS "audit_logs";--> statement-breakpoint
DROP TABLE IF EXISTS "membership_roles";--> statement-breakpoint
DROP TABLE IF EXISTS "tenant_invitations";--> statement-breakpoint
DROP TABLE IF EXISTS "role_permissions";--> statement-breakpoint
DROP TABLE IF EXISTS "tenant_memberships";--> statement-breakpoint
DROP TABLE IF EXISTS "tenant_roles";--> statement-breakpoint
DROP TABLE IF EXISTS "tenant_settings";--> statement-breakpoint
DROP TABLE IF EXISTS "platform_owners";--> statement-breakpoint
DROP TABLE IF EXISTS "permissions";--> statement-breakpoint
DROP TABLE IF EXISTS "verification";--> statement-breakpoint
DROP TABLE IF EXISTS "account";--> statement-breakpoint
DROP TABLE IF EXISTS "session";--> statement-breakpoint
DROP TABLE IF EXISTS "user";--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "updated_at";--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "deleted_at";--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "suspended_at";--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "plan";--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "contact_phone";--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "contact_email";--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "contact_name";--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "status";--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "slug";--> statement-breakpoint
DROP TYPE IF EXISTS "actor_type";--> statement-breakpoint
DROP TYPE IF EXISTS "invitation_status";--> statement-breakpoint
DROP TYPE IF EXISTS "membership_status";--> statement-breakpoint
DROP TYPE IF EXISTS "tenant_status";--> statement-breakpoint
