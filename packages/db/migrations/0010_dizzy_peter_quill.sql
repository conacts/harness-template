CREATE TABLE "workspace_outbox_event" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"event_name" text NOT NULL,
	"payload_json" jsonb NOT NULL,
	"idempotency_key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"last_error_message" text,
	"next_attempt_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_outbox_event_name_check" CHECK ("workspace_outbox_event"."event_name" in ('workspace.created')),
	CONSTRAINT "workspace_outbox_event_status_check" CHECK ("workspace_outbox_event"."status" in ('pending', 'retryable', 'delivered')),
	CONSTRAINT "workspace_outbox_event_payload_json_check" CHECK (jsonb_typeof("workspace_outbox_event"."payload_json") = 'object'),
	CONSTRAINT "workspace_outbox_event_idempotency_key_check" CHECK (length(trim("workspace_outbox_event"."idempotency_key")) > 0),
	CONSTRAINT "workspace_outbox_event_attempt_count_check" CHECK ("workspace_outbox_event"."attempt_count" >= 0),
	CONSTRAINT "workspace_outbox_event_last_error_message_check" CHECK ("workspace_outbox_event"."last_error_message" is null or length(trim("workspace_outbox_event"."last_error_message")) > 0),
	CONSTRAINT "workspace_outbox_event_delivery_state_check" CHECK (("workspace_outbox_event"."status" = 'delivered' and "workspace_outbox_event"."delivered_at" is not null) or ("workspace_outbox_event"."status" in ('pending', 'retryable') and "workspace_outbox_event"."delivered_at" is null)),
	CONSTRAINT "workspace_outbox_event_retryable_error_check" CHECK ("workspace_outbox_event"."status" <> 'retryable' or "workspace_outbox_event"."last_error_message" is not null)
);
--> statement-breakpoint
ALTER TABLE "workspace_outbox_event" ADD CONSTRAINT "workspace_outbox_event_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_outbox_event" ADD CONSTRAINT "workspace_outbox_event_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workspace_outbox_event_ready_idx" ON "workspace_outbox_event" USING btree ("status","next_attempt_at","created_at");--> statement-breakpoint
CREATE INDEX "workspace_outbox_event_workspace_idx" ON "workspace_outbox_event" USING btree ("organization_id","workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_outbox_event_idempotency_key_unique" ON "workspace_outbox_event" USING btree ("idempotency_key");--> statement-breakpoint
CREATE TRIGGER workspace_outbox_event_set_updated_at
BEFORE UPDATE ON "workspace_outbox_event"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
