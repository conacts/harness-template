CREATE TABLE "ai_generations" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"created_by_user_id" text,
	"operation_kind" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"mode" text DEFAULT 'fake' NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"model_profile" text NOT NULL,
	"prompt_id" text,
	"prompt_version" text,
	"workflow_run_id" text,
	"request_id" text,
	"correlation_id" text,
	"idempotency_key" text,
	"input_hash" text,
	"output_hash" text,
	"redacted_input_json" jsonb,
	"redacted_output_json" jsonb,
	"provider_metadata_json" jsonb,
	"input_tokens" integer,
	"output_tokens" integer,
	"total_tokens" integer,
	"latency_ms" integer,
	"error_code" text,
	"error_message" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_generations_operation_kind_check" CHECK ("ai_generations"."operation_kind" in ('generate_text', 'generate_object')),
	CONSTRAINT "ai_generations_status_check" CHECK ("ai_generations"."status" in ('pending', 'completed', 'failed')),
	CONSTRAINT "ai_generations_mode_check" CHECK ("ai_generations"."mode" in ('fake', 'recorded', 'live')),
	CONSTRAINT "ai_generations_provider_check" CHECK (length(trim("ai_generations"."provider")) > 0),
	CONSTRAINT "ai_generations_model_check" CHECK (length(trim("ai_generations"."model")) > 0),
	CONSTRAINT "ai_generations_model_profile_check" CHECK (length(trim("ai_generations"."model_profile")) > 0),
	CONSTRAINT "ai_generations_prompt_id_check" CHECK ("ai_generations"."prompt_id" is null or length(trim("ai_generations"."prompt_id")) > 0),
	CONSTRAINT "ai_generations_prompt_version_check" CHECK ("ai_generations"."prompt_version" is null or length(trim("ai_generations"."prompt_version")) > 0),
	CONSTRAINT "ai_generations_workflow_run_id_check" CHECK ("ai_generations"."workflow_run_id" is null or length(trim("ai_generations"."workflow_run_id")) > 0),
	CONSTRAINT "ai_generations_request_id_check" CHECK ("ai_generations"."request_id" is null or length(trim("ai_generations"."request_id")) > 0),
	CONSTRAINT "ai_generations_correlation_id_check" CHECK ("ai_generations"."correlation_id" is null or length(trim("ai_generations"."correlation_id")) > 0),
	CONSTRAINT "ai_generations_idempotency_key_check" CHECK ("ai_generations"."idempotency_key" is null or length(trim("ai_generations"."idempotency_key")) > 0),
	CONSTRAINT "ai_generations_input_hash_check" CHECK ("ai_generations"."input_hash" is null or length(trim("ai_generations"."input_hash")) > 0),
	CONSTRAINT "ai_generations_output_hash_check" CHECK ("ai_generations"."output_hash" is null or length(trim("ai_generations"."output_hash")) > 0),
	CONSTRAINT "ai_generations_input_tokens_check" CHECK ("ai_generations"."input_tokens" is null or "ai_generations"."input_tokens" >= 0),
	CONSTRAINT "ai_generations_output_tokens_check" CHECK ("ai_generations"."output_tokens" is null or "ai_generations"."output_tokens" >= 0),
	CONSTRAINT "ai_generations_total_tokens_check" CHECK ("ai_generations"."total_tokens" is null or "ai_generations"."total_tokens" >= 0),
	CONSTRAINT "ai_generations_latency_ms_check" CHECK ("ai_generations"."latency_ms" is null or "ai_generations"."latency_ms" >= 0),
	CONSTRAINT "ai_generations_error_code_check" CHECK ("ai_generations"."error_code" is null or length(trim("ai_generations"."error_code")) > 0),
	CONSTRAINT "ai_generations_error_message_check" CHECK ("ai_generations"."error_message" is null or length(trim("ai_generations"."error_message")) > 0),
	CONSTRAINT "ai_generations_status_timestamps_check" CHECK (("ai_generations"."status" = 'pending' and "ai_generations"."completed_at" is null and "ai_generations"."failed_at" is null) or ("ai_generations"."status" = 'completed' and "ai_generations"."completed_at" is not null and "ai_generations"."failed_at" is null) or ("ai_generations"."status" = 'failed' and "ai_generations"."failed_at" is not null and "ai_generations"."completed_at" is null)),
	CONSTRAINT "ai_generations_failed_error_check" CHECK ("ai_generations"."status" <> 'failed' or "ai_generations"."error_message" is not null)
);
--> statement-breakpoint
ALTER TABLE "ai_generations" ADD CONSTRAINT "ai_generations_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_generations" ADD CONSTRAINT "ai_generations_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_generations" ADD CONSTRAINT "ai_generations_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_generations_organization_created_at_idx" ON "ai_generations" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_generations_organization_status_idx" ON "ai_generations" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "ai_generations_workspace_id_idx" ON "ai_generations" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "ai_generations_created_by_user_id_idx" ON "ai_generations" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE INDEX "ai_generations_workflow_run_id_idx" ON "ai_generations" USING btree ("organization_id","workflow_run_id");--> statement-breakpoint
CREATE INDEX "ai_generations_correlation_id_idx" ON "ai_generations" USING btree ("organization_id","correlation_id");--> statement-breakpoint
CREATE INDEX "ai_generations_idempotency_key_idx" ON "ai_generations" USING btree ("organization_id","idempotency_key");
--> statement-breakpoint
CREATE TRIGGER ai_generations_set_updated_at
BEFORE UPDATE ON "ai_generations"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
