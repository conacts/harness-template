CREATE TABLE "audit_event" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" text,
	"action" text NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" text NOT NULL,
	"target_type" text,
	"target_id" text,
	"workflow_run_id" text,
	"request_id" text,
	"correlation_id" text,
	"idempotency_key" text,
	"outcome" text NOT NULL,
	"message" text,
	"metadata_json" jsonb,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_event_actor_type_check" CHECK ("audit_event"."actor_type" in ('user', 'api_key', 'system', 'workflow', 'connector', 'ai')),
	CONSTRAINT "audit_event_outcome_check" CHECK ("audit_event"."outcome" in ('success', 'failure', 'denied', 'skipped')),
	CONSTRAINT "audit_event_action_check" CHECK (length(trim("audit_event"."action")) > 0),
	CONSTRAINT "audit_event_resource_type_check" CHECK (length(trim("audit_event"."resource_type")) > 0),
	CONSTRAINT "audit_event_resource_id_check" CHECK (length(trim("audit_event"."resource_id")) > 0),
	CONSTRAINT "audit_event_actor_id_check" CHECK ("audit_event"."actor_id" is null or length(trim("audit_event"."actor_id")) > 0),
	CONSTRAINT "audit_event_target_pair_check" CHECK (("audit_event"."target_type" is null and "audit_event"."target_id" is null) or ("audit_event"."target_type" is not null and "audit_event"."target_id" is not null and length(trim("audit_event"."target_type")) > 0 and length(trim("audit_event"."target_id")) > 0)),
	CONSTRAINT "audit_event_workflow_run_id_check" CHECK ("audit_event"."workflow_run_id" is null or length(trim("audit_event"."workflow_run_id")) > 0),
	CONSTRAINT "audit_event_request_id_check" CHECK ("audit_event"."request_id" is null or length(trim("audit_event"."request_id")) > 0),
	CONSTRAINT "audit_event_correlation_id_check" CHECK ("audit_event"."correlation_id" is null or length(trim("audit_event"."correlation_id")) > 0),
	CONSTRAINT "audit_event_idempotency_key_check" CHECK ("audit_event"."idempotency_key" is null or length(trim("audit_event"."idempotency_key")) > 0)
);
--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_event_organization_occurred_at_idx" ON "audit_event" USING btree ("organization_id","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_event_action_idx" ON "audit_event" USING btree ("organization_id","action","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_event_resource_idx" ON "audit_event" USING btree ("organization_id","resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "audit_event_workflow_run_id_idx" ON "audit_event" USING btree ("organization_id","workflow_run_id");--> statement-breakpoint
CREATE INDEX "audit_event_correlation_id_idx" ON "audit_event" USING btree ("organization_id","correlation_id");--> statement-breakpoint
CREATE INDEX "audit_event_idempotency_key_idx" ON "audit_event" USING btree ("organization_id","idempotency_key");