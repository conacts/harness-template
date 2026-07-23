import { sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import {
  boolean,
  check,
  foreignKey,
  index,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  pgTable,
} from "drizzle-orm/pg-core"

import { organization } from "./organizations.js"
import { columnInValues } from "./vocabulary.js"

export const billingProviderValues = ["stripe"] as const
export const billingCustomerStatusValues = ["active", "archived"] as const
export const billingCheckoutSessionModeValues = ["payment", "subscription", "setup"] as const
export const billingCheckoutSessionStatusValues = [
  "pending",
  "completed",
  "expired",
  "canceled",
  "failed",
] as const
export const billingSubscriptionStatusValues = [
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "paused",
] as const

export type BillingProvider = (typeof billingProviderValues)[number]
export type BillingCustomerStatus = (typeof billingCustomerStatusValues)[number]
export type BillingCheckoutSessionMode = (typeof billingCheckoutSessionModeValues)[number]
export type BillingCheckoutSessionStatus = (typeof billingCheckoutSessionStatusValues)[number]
export type BillingSubscriptionStatus = (typeof billingSubscriptionStatusValues)[number]
export type BillingMetadata = Readonly<Record<string, unknown>>

export const billingCustomer = pgTable(
  "billing_customer",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    provider: text("provider").$type<BillingProvider>().notNull().default("stripe"),
    providerCustomerId: text("provider_customer_id").notNull(),
    email: text("email"),
    name: text("name"),
    status: text("status").$type<BillingCustomerStatus>().notNull().default("active"),
    metadataJson: jsonb("metadata_json").$type<BillingMetadata | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("billing_customer_provider_check", columnInValues(table.provider, billingProviderValues)),
    check(
      "billing_customer_provider_customer_id_check",
      sql`length(trim(${table.providerCustomerId})) > 0`
    ),
    check(
      "billing_customer_status_check",
      columnInValues(table.status, billingCustomerStatusValues)
    ),
    check(
      "billing_customer_email_check",
      sql`${table.email} is null or length(trim(${table.email})) > 0`
    ),
    check(
      "billing_customer_name_check",
      sql`${table.name} is null or length(trim(${table.name})) > 0`
    ),
    check(
      "billing_customer_metadata_json_check",
      sql`${table.metadataJson} is null or jsonb_typeof(${table.metadataJson}) = 'object'`
    ),
    index("billing_customer_organization_id_idx").on(table.organizationId),
    uniqueIndex("billing_customer_id_organization_id_unique").on(table.id, table.organizationId),
    uniqueIndex("billing_customer_provider_customer_id_unique").on(
      table.provider,
      table.providerCustomerId
    ),
    uniqueIndex("billing_customer_active_organization_provider_unique")
      .on(table.organizationId, table.provider)
      .where(sql`${table.status} = 'active'`),
  ]
)

export const billingCheckoutSession = pgTable(
  "billing_checkout_session",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    billingCustomerId: text("billing_customer_id")
      .notNull()
      .references(() => billingCustomer.id),
    provider: text("provider").$type<BillingProvider>().notNull().default("stripe"),
    providerCheckoutSessionId: text("provider_checkout_session_id"),
    providerAttemptStartedAt: timestamp("provider_attempt_started_at", { withTimezone: true }),
    pendingHostedClaimAuthoritative: boolean("pending_hosted_claim_authoritative")
      .notNull()
      .default(true),
    mode: text("mode").$type<BillingCheckoutSessionMode>().notNull(),
    status: text("status").$type<BillingCheckoutSessionStatus>().notNull().default("pending"),
    successUrl: text("success_url").notNull(),
    cancelUrl: text("cancel_url").notNull(),
    idempotencyKey: text("idempotency_key"),
    metadataJson: jsonb("metadata_json").$type<BillingMetadata | null>(),
    errorSummary: text("error_summary"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "billing_checkout_session_provider_check",
      columnInValues(table.provider, billingProviderValues)
    ),
    check(
      "billing_checkout_session_provider_id_check",
      sql`${table.providerCheckoutSessionId} is null or length(trim(${table.providerCheckoutSessionId})) > 0`
    ),
    check(
      "billing_checkout_session_mode_check",
      columnInValues(table.mode, billingCheckoutSessionModeValues)
    ),
    check(
      "billing_checkout_session_status_check",
      columnInValues(table.status, billingCheckoutSessionStatusValues)
    ),
    check("billing_checkout_session_success_url_check", sql`length(trim(${table.successUrl})) > 0`),
    check("billing_checkout_session_cancel_url_check", sql`length(trim(${table.cancelUrl})) > 0`),
    check(
      "billing_checkout_session_idempotency_key_check",
      sql`${table.idempotencyKey} is null or length(trim(${table.idempotencyKey})) > 0`
    ),
    check(
      "billing_checkout_session_metadata_json_check",
      sql`${table.metadataJson} is null or jsonb_typeof(${table.metadataJson}) = 'object'`
    ),
    check(
      "billing_checkout_session_error_summary_check",
      sql`${table.errorSummary} is null or length(trim(${table.errorSummary})) > 0`
    ),
    index("billing_checkout_session_organization_status_idx").on(
      table.organizationId,
      table.status
    ),
    index("billing_checkout_session_customer_id_idx").on(table.billingCustomerId),
    foreignKey({
      columns: [table.billingCustomerId, table.organizationId],
      foreignColumns: [billingCustomer.id, billingCustomer.organizationId],
      name: "billing_checkout_session_customer_organization_fk",
    }),
    uniqueIndex("billing_checkout_session_provider_session_id_unique").on(
      table.provider,
      table.providerCheckoutSessionId
    ),
    uniqueIndex("billing_checkout_session_provider_idempotency_key_unique").on(
      table.provider,
      table.idempotencyKey
    ),
    uniqueIndex("billing_checkout_session_pending_hosted_organization_provider_unique")
      .on(table.organizationId, table.provider)
      .where(
        sql`${table.status} = 'pending' and ${table.pendingHostedClaimAuthoritative} = true and ${table.metadataJson} ->> 'checkoutUrlRequested' = 'true'`
      ),
  ]
)

export const billingSubscription = pgTable(
  "billing_subscription",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    billingCustomerId: text("billing_customer_id").references(() => billingCustomer.id, {
      onDelete: "set null",
    }),
    provider: text("provider").$type<BillingProvider>().notNull().default("stripe"),
    providerSubscriptionId: text("provider_subscription_id").notNull(),
    providerPriceId: text("provider_price_id"),
    status: text("status").$type<BillingSubscriptionStatus>().notNull(),
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    trialStart: timestamp("trial_start", { withTimezone: true }),
    trialEnd: timestamp("trial_end", { withTimezone: true }),
    metadataJson: jsonb("metadata_json").$type<BillingMetadata | null>(),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "billing_subscription_provider_check",
      columnInValues(table.provider, billingProviderValues)
    ),
    check(
      "billing_subscription_provider_subscription_id_check",
      sql`length(trim(${table.providerSubscriptionId})) > 0`
    ),
    check(
      "billing_subscription_provider_price_id_check",
      sql`${table.providerPriceId} is null or length(trim(${table.providerPriceId})) > 0`
    ),
    check(
      "billing_subscription_status_check",
      columnInValues(table.status, billingSubscriptionStatusValues)
    ),
    check(
      "billing_subscription_current_period_check",
      sql`(${table.currentPeriodStart} is null and ${table.currentPeriodEnd} is null) or (${table.currentPeriodStart} is not null and ${table.currentPeriodEnd} is not null and ${table.currentPeriodEnd} > ${table.currentPeriodStart})`
    ),
    check(
      "billing_subscription_trial_period_check",
      sql`(${table.trialStart} is null and ${table.trialEnd} is null) or (${table.trialStart} is not null and ${table.trialEnd} is not null and ${table.trialEnd} > ${table.trialStart})`
    ),
    check(
      "billing_subscription_metadata_json_check",
      sql`${table.metadataJson} is null or jsonb_typeof(${table.metadataJson}) = 'object'`
    ),
    index("billing_subscription_organization_status_idx").on(table.organizationId, table.status),
    index("billing_subscription_customer_id_idx").on(table.billingCustomerId),
    uniqueIndex("billing_subscription_provider_subscription_id_unique").on(
      table.provider,
      table.providerSubscriptionId
    ),
  ]
)

export type BillingCustomer = InferSelectModel<typeof billingCustomer>
export type BillingCustomerInsert = InferInsertModel<typeof billingCustomer>
export type BillingCheckoutSession = InferSelectModel<typeof billingCheckoutSession>
export type BillingCheckoutSessionInsert = InferInsertModel<typeof billingCheckoutSession>
export type BillingSubscription = InferSelectModel<typeof billingSubscription>
export type BillingSubscriptionInsert = InferInsertModel<typeof billingSubscription>
