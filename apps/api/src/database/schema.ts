import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Root tenant registry. Every tenant-scoped table added later must carry an
 * explicit `tenant_id` and RLS policies (see `.guidelines/rules/architecture-rules.md.template`).
 */
export const tenants = pgTable("tenants", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
