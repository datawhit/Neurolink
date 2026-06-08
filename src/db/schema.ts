import {
  date,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Cortex multi-tenant schema.
 *
 * Tenant isolation is enforced at the database with Postgres Row-Level Security
 * (see drizzle/migrations RLS migration and docs/adr/0002-rls-via-session-guc.md).
 * Every tenant-scoped table carries `tenant_id uuid NOT NULL`. Clients NEVER send
 * tenant_id; the server resolves it from the authenticated Clerk organization and
 * sets it as the `app.tenant_id` session GUC inside a transaction.
 */

export const tenants = pgTable("tenants", {
  id: uuid("id").primaryKey().defaultRandom(),
  clerkOrgId: text("clerk_org_id").notNull().unique(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  clerkUserId: text("clerk_user_id").notNull().unique(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id),
  email: text("email").notNull(),
  role: text("role").default("member").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const tenantConfig = pgTable("tenant_config", {
  tenantId: uuid("tenant_id")
    .primaryKey()
    .references(() => tenants.id),
  labels: jsonb("labels"),
  enabledModules: jsonb("enabled_modules"),
  branding: jsonb("branding"),
  customFields: jsonb("custom_fields"),
  pipelineStages: jsonb("pipeline_stages"),
  riskRules: jsonb("risk_rules"),
  aiDailyBudgetCents: integer("ai_daily_budget_cents").default(0).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id),
  name: text("name").notNull(),
  status: text("status"),
  tags: text("tags").array(),
  customFields: jsonb("custom_fields"),
  riskScore: integer("risk_score"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export const records = pgTable("records", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id),
  type: text("type"),
  title: text("title").notNull(),
  value: numeric("value"),
  stage: text("stage"),
  dueDate: date("due_date"),
  customFields: jsonb("custom_fields"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export const transactions = pgTable("transactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id),
  recordId: uuid("record_id").references(() => records.id),
  clientId: uuid("client_id").references(() => clients.id),
  amount: numeric("amount"),
  currency: text("currency").default("USD").notNull(),
  type: text("type"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const pipelineStages = pgTable("pipeline_stages", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id),
  name: text("name").notNull(),
  order: integer("order"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const riskEvents = pgTable("risk_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id),
  clientId: uuid("client_id").references(() => clients.id),
  recordId: uuid("record_id").references(() => records.id),
  ruleKey: text("rule_key"),
  severity: text("severity"),
  message: text("message"),
  suggestedAction: text("suggested_action"),
  status: text("status").default("open").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const schema = {
  tenants,
  users,
  tenantConfig,
  clients,
  records,
  transactions,
  pipelineStages,
  riskEvents,
};
