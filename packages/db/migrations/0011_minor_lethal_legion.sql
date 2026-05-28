CREATE TABLE "export_storage_cleanup_request" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"export_artifact_id" text NOT NULL,
	"storage_object_id" text NOT NULL,
	"reason" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"last_error_message" text,
	"next_attempt_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "export_storage_cleanup_request_reason_check" CHECK ("export_storage_cleanup_request"."reason" in ('completion_failed')),
	CONSTRAINT "export_storage_cleanup_request_status_check" CHECK ("export_storage_cleanup_request"."status" in ('pending', 'retryable', 'completed')),
	CONSTRAINT "export_storage_cleanup_request_idempotency_key_check" CHECK (length(trim("export_storage_cleanup_request"."idempotency_key")) > 0),
	CONSTRAINT "export_storage_cleanup_request_attempt_count_check" CHECK ("export_storage_cleanup_request"."attempt_count" >= 0),
	CONSTRAINT "export_storage_cleanup_request_last_error_message_check" CHECK ("export_storage_cleanup_request"."last_error_message" is null or length(trim("export_storage_cleanup_request"."last_error_message")) > 0),
	CONSTRAINT "export_storage_cleanup_request_completed_state_check" CHECK (("export_storage_cleanup_request"."status" = 'completed' and "export_storage_cleanup_request"."completed_at" is not null) or ("export_storage_cleanup_request"."status" in ('pending', 'retryable') and "export_storage_cleanup_request"."completed_at" is null)),
	CONSTRAINT "export_storage_cleanup_request_retryable_error_check" CHECK ("export_storage_cleanup_request"."status" <> 'retryable' or "export_storage_cleanup_request"."last_error_message" is not null)
);
--> statement-breakpoint
ALTER TABLE "export_storage_cleanup_request" ADD CONSTRAINT "export_storage_cleanup_request_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_storage_cleanup_request" ADD CONSTRAINT "export_storage_cleanup_request_export_artifact_id_export_artifact_id_fk" FOREIGN KEY ("export_artifact_id") REFERENCES "public"."export_artifact"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_storage_cleanup_request" ADD CONSTRAINT "export_storage_cleanup_request_storage_object_id_storage_object_id_fk" FOREIGN KEY ("storage_object_id") REFERENCES "public"."storage_object"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "export_storage_cleanup_request_ready_idx" ON "export_storage_cleanup_request" USING btree ("status","next_attempt_at","created_at");--> statement-breakpoint
CREATE INDEX "export_storage_cleanup_request_export_idx" ON "export_storage_cleanup_request" USING btree ("organization_id","export_artifact_id");--> statement-breakpoint
CREATE INDEX "export_storage_cleanup_request_storage_object_idx" ON "export_storage_cleanup_request" USING btree ("storage_object_id");--> statement-breakpoint
CREATE UNIQUE INDEX "export_storage_cleanup_request_idempotency_key_unique" ON "export_storage_cleanup_request" USING btree ("idempotency_key");--> statement-breakpoint
CREATE TRIGGER export_storage_cleanup_request_set_updated_at
BEFORE UPDATE ON "export_storage_cleanup_request"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
