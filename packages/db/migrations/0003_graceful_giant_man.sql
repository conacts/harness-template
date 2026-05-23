CREATE TABLE "billing_checkout_session" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"billing_customer_id" text NOT NULL,
	"provider" text DEFAULT 'stripe' NOT NULL,
	"provider_checkout_session_id" text,
	"mode" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"success_url" text NOT NULL,
	"cancel_url" text NOT NULL,
	"idempotency_key" text,
	"metadata_json" jsonb,
	"error_summary" text,
	"completed_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_checkout_session_provider_check" CHECK ("billing_checkout_session"."provider" in ('stripe')),
	CONSTRAINT "billing_checkout_session_provider_id_check" CHECK ("billing_checkout_session"."provider_checkout_session_id" is null or length(trim("billing_checkout_session"."provider_checkout_session_id")) > 0),
	CONSTRAINT "billing_checkout_session_mode_check" CHECK ("billing_checkout_session"."mode" in ('payment', 'subscription', 'setup')),
	CONSTRAINT "billing_checkout_session_status_check" CHECK ("billing_checkout_session"."status" in ('pending', 'completed', 'expired', 'canceled', 'failed')),
	CONSTRAINT "billing_checkout_session_success_url_check" CHECK (length(trim("billing_checkout_session"."success_url")) > 0),
	CONSTRAINT "billing_checkout_session_cancel_url_check" CHECK (length(trim("billing_checkout_session"."cancel_url")) > 0),
	CONSTRAINT "billing_checkout_session_idempotency_key_check" CHECK ("billing_checkout_session"."idempotency_key" is null or length(trim("billing_checkout_session"."idempotency_key")) > 0),
	CONSTRAINT "billing_checkout_session_metadata_json_check" CHECK ("billing_checkout_session"."metadata_json" is null or jsonb_typeof("billing_checkout_session"."metadata_json") = 'object'),
	CONSTRAINT "billing_checkout_session_error_summary_check" CHECK ("billing_checkout_session"."error_summary" is null or length(trim("billing_checkout_session"."error_summary")) > 0)
);
--> statement-breakpoint
CREATE TABLE "billing_customer" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"provider" text DEFAULT 'stripe' NOT NULL,
	"provider_customer_id" text NOT NULL,
	"email" text,
	"name" text,
	"status" text DEFAULT 'active' NOT NULL,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_customer_provider_check" CHECK ("billing_customer"."provider" in ('stripe')),
	CONSTRAINT "billing_customer_provider_customer_id_check" CHECK (length(trim("billing_customer"."provider_customer_id")) > 0),
	CONSTRAINT "billing_customer_status_check" CHECK ("billing_customer"."status" in ('active', 'archived')),
	CONSTRAINT "billing_customer_email_check" CHECK ("billing_customer"."email" is null or length(trim("billing_customer"."email")) > 0),
	CONSTRAINT "billing_customer_name_check" CHECK ("billing_customer"."name" is null or length(trim("billing_customer"."name")) > 0),
	CONSTRAINT "billing_customer_metadata_json_check" CHECK ("billing_customer"."metadata_json" is null or jsonb_typeof("billing_customer"."metadata_json") = 'object')
);
--> statement-breakpoint
CREATE TABLE "billing_subscription" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"billing_customer_id" text,
	"provider" text DEFAULT 'stripe' NOT NULL,
	"provider_subscription_id" text NOT NULL,
	"provider_price_id" text,
	"status" text NOT NULL,
	"current_period_start" timestamp with time zone,
	"current_period_end" timestamp with time zone,
	"cancel_at_period_end" boolean DEFAULT false NOT NULL,
	"trial_start" timestamp with time zone,
	"trial_end" timestamp with time zone,
	"metadata_json" jsonb,
	"canceled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_subscription_provider_check" CHECK ("billing_subscription"."provider" in ('stripe')),
	CONSTRAINT "billing_subscription_provider_subscription_id_check" CHECK (length(trim("billing_subscription"."provider_subscription_id")) > 0),
	CONSTRAINT "billing_subscription_provider_price_id_check" CHECK ("billing_subscription"."provider_price_id" is null or length(trim("billing_subscription"."provider_price_id")) > 0),
	CONSTRAINT "billing_subscription_status_check" CHECK ("billing_subscription"."status" in ('incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused')),
	CONSTRAINT "billing_subscription_current_period_check" CHECK (("billing_subscription"."current_period_start" is null and "billing_subscription"."current_period_end" is null) or ("billing_subscription"."current_period_start" is not null and "billing_subscription"."current_period_end" is not null and "billing_subscription"."current_period_end" > "billing_subscription"."current_period_start")),
	CONSTRAINT "billing_subscription_trial_period_check" CHECK (("billing_subscription"."trial_start" is null and "billing_subscription"."trial_end" is null) or ("billing_subscription"."trial_start" is not null and "billing_subscription"."trial_end" is not null and "billing_subscription"."trial_end" > "billing_subscription"."trial_start")),
	CONSTRAINT "billing_subscription_metadata_json_check" CHECK ("billing_subscription"."metadata_json" is null or jsonb_typeof("billing_subscription"."metadata_json") = 'object')
);
--> statement-breakpoint
ALTER TABLE "billing_checkout_session" ADD CONSTRAINT "billing_checkout_session_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_checkout_session" ADD CONSTRAINT "billing_checkout_session_billing_customer_id_billing_customer_id_fk" FOREIGN KEY ("billing_customer_id") REFERENCES "public"."billing_customer"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_customer" ADD CONSTRAINT "billing_customer_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_subscription" ADD CONSTRAINT "billing_subscription_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_subscription" ADD CONSTRAINT "billing_subscription_billing_customer_id_billing_customer_id_fk" FOREIGN KEY ("billing_customer_id") REFERENCES "public"."billing_customer"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "billing_checkout_session_organization_status_idx" ON "billing_checkout_session" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "billing_checkout_session_customer_id_idx" ON "billing_checkout_session" USING btree ("billing_customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_checkout_session_provider_session_id_unique" ON "billing_checkout_session" USING btree ("provider","provider_checkout_session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_checkout_session_provider_idempotency_key_unique" ON "billing_checkout_session" USING btree ("provider","idempotency_key");--> statement-breakpoint
CREATE INDEX "billing_customer_organization_id_idx" ON "billing_customer" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_customer_provider_customer_id_unique" ON "billing_customer" USING btree ("provider","provider_customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_customer_active_organization_provider_unique" ON "billing_customer" USING btree ("organization_id","provider") WHERE "billing_customer"."status" = 'active';--> statement-breakpoint
CREATE INDEX "billing_subscription_organization_status_idx" ON "billing_subscription" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "billing_subscription_customer_id_idx" ON "billing_subscription" USING btree ("billing_customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_subscription_provider_subscription_id_unique" ON "billing_subscription" USING btree ("provider","provider_subscription_id");--> statement-breakpoint
DROP TRIGGER IF EXISTS billing_checkout_session_set_updated_at ON "billing_checkout_session";--> statement-breakpoint
CREATE TRIGGER billing_checkout_session_set_updated_at
BEFORE UPDATE ON "billing_checkout_session"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();--> statement-breakpoint
DROP TRIGGER IF EXISTS billing_customer_set_updated_at ON "billing_customer";--> statement-breakpoint
CREATE TRIGGER billing_customer_set_updated_at
BEFORE UPDATE ON "billing_customer"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();--> statement-breakpoint
DROP TRIGGER IF EXISTS billing_subscription_set_updated_at ON "billing_subscription";--> statement-breakpoint
CREATE TRIGGER billing_subscription_set_updated_at
BEFORE UPDATE ON "billing_subscription"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
