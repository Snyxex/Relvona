import { PLATFORM_ADMIN_ROLE } from "@relvona/contracts/rbac";
import { index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./schema.js";

export { PLATFORM_ADMIN_ROLE };

/** Global platform authorization. Organization roles remain in organization_members. */
export const platformRoles = pgTable("platform_roles", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  role: text("role").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  userUnique: uniqueIndex("platform_role_user_unique").on(table.userId),
  // Multiple operators may hold PLATFORM_ADMIN; the user ID remains unique.
  roleIdx: index("platform_role_name_idx").on(table.role),
}));
