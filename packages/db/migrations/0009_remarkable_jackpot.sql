CREATE TABLE "agent_approval_request" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_run_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"tool_invocation_id" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"reason" text NOT NULL,
	"requested_by_actor_type" text NOT NULL,
	"requested_by_actor_id" text,
	"resolved_by_user_id" text,
	"resolved_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_approval_request_status_check" CHECK ("agent_approval_request"."status" in ('pending', 'approved', 'denied', 'expired', 'canceled')),
	CONSTRAINT "agent_approval_request_reason_check" CHECK (length(trim("agent_approval_request"."reason")) > 0),
	CONSTRAINT "agent_approval_request_requested_by_actor_type_check" CHECK ("agent_approval_request"."requested_by_actor_type" in ('user', 'api_key', 'agent', 'system', 'workflow')),
	CONSTRAINT "agent_approval_request_requested_by_actor_id_check" CHECK ("agent_approval_request"."requested_by_actor_id" is null or length(trim("agent_approval_request"."requested_by_actor_id")) > 0),
	CONSTRAINT "agent_approval_request_metadata_json_check" CHECK ("agent_approval_request"."metadata_json" is null or jsonb_typeof("agent_approval_request"."metadata_json") = 'object'),
	CONSTRAINT "agent_approval_request_resolution_check" CHECK (("agent_approval_request"."status" = 'pending' and "agent_approval_request"."resolved_at" is null and "agent_approval_request"."resolved_by_user_id" is null) or ("agent_approval_request"."status" <> 'pending' and "agent_approval_request"."resolved_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "agent_artifact" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_run_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"artifact_type" text NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" text NOT NULL,
	"storage_object_id" text,
	"document_id" text,
	"conversation_message_id" text,
	"label" text,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_artifact_artifact_type_check" CHECK (length(trim("agent_artifact"."artifact_type")) > 0),
	CONSTRAINT "agent_artifact_resource_type_check" CHECK (length(trim("agent_artifact"."resource_type")) > 0),
	CONSTRAINT "agent_artifact_resource_id_check" CHECK (length(trim("agent_artifact"."resource_id")) > 0),
	CONSTRAINT "agent_artifact_label_check" CHECK ("agent_artifact"."label" is null or length(trim("agent_artifact"."label")) > 0),
	CONSTRAINT "agent_artifact_metadata_json_check" CHECK ("agent_artifact"."metadata_json" is null or jsonb_typeof("agent_artifact"."metadata_json") = 'object')
);
--> statement-breakpoint
CREATE TABLE "agent_permission_snapshot" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_run_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"actor_type" text NOT NULL,
	"actor_id" text,
	"permissions_json" jsonb NOT NULL,
	"allowed_tool_ids_json" jsonb NOT NULL,
	"approval_policy_json" jsonb,
	"budget_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_permission_snapshot_actor_type_check" CHECK ("agent_permission_snapshot"."actor_type" in ('user', 'api_key', 'agent', 'system', 'workflow')),
	CONSTRAINT "agent_permission_snapshot_actor_id_check" CHECK ("agent_permission_snapshot"."actor_id" is null or length(trim("agent_permission_snapshot"."actor_id")) > 0),
	CONSTRAINT "agent_permission_snapshot_permissions_json_check" CHECK (jsonb_typeof("agent_permission_snapshot"."permissions_json") = 'array'),
	CONSTRAINT "agent_permission_snapshot_allowed_tool_ids_json_check" CHECK (jsonb_typeof("agent_permission_snapshot"."allowed_tool_ids_json") = 'array'),
	CONSTRAINT "agent_permission_snapshot_approval_policy_json_check" CHECK ("agent_permission_snapshot"."approval_policy_json" is null or jsonb_typeof("agent_permission_snapshot"."approval_policy_json") = 'object'),
	CONSTRAINT "agent_permission_snapshot_budget_json_check" CHECK ("agent_permission_snapshot"."budget_json" is null or jsonb_typeof("agent_permission_snapshot"."budget_json") = 'object')
);
--> statement-breakpoint
CREATE TABLE "agent_profile" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"default_model_profile" text NOT NULL,
	"instructions_version" text,
	"status" text DEFAULT 'active' NOT NULL,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_profile_name_check" CHECK (length(trim("agent_profile"."name")) > 0),
	CONSTRAINT "agent_profile_slug_check" CHECK (length(trim("agent_profile"."slug")) > 0),
	CONSTRAINT "agent_profile_default_model_profile_check" CHECK (length(trim("agent_profile"."default_model_profile")) > 0),
	CONSTRAINT "agent_profile_instructions_version_check" CHECK ("agent_profile"."instructions_version" is null or length(trim("agent_profile"."instructions_version")) > 0),
	CONSTRAINT "agent_profile_status_check" CHECK ("agent_profile"."status" in ('active', 'archived')),
	CONSTRAINT "agent_profile_metadata_json_check" CHECK ("agent_profile"."metadata_json" is null or jsonb_typeof("agent_profile"."metadata_json") = 'object')
);
--> statement-breakpoint
CREATE TABLE "agent_run" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"agent_profile_id" text,
	"conversation_id" text,
	"trigger_message_id" text,
	"conversation_stream_id" text,
	"objective" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"origin" text NOT NULL,
	"initiating_actor_type" text NOT NULL,
	"initiating_actor_id" text,
	"model_profile" text NOT NULL,
	"workflow_run_id" text,
	"request_id" text,
	"correlation_id" text,
	"idempotency_key" text,
	"allowed_tool_ids_json" jsonb NOT NULL,
	"budget_json" jsonb,
	"policy_json" jsonb,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"canceled_at" timestamp with time zone,
	"error_code" text,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_run_objective_check" CHECK (length(trim("agent_run"."objective")) > 0),
	CONSTRAINT "agent_run_status_check" CHECK ("agent_run"."status" in ('pending', 'running', 'waiting_for_approval', 'completed', 'failed', 'canceled')),
	CONSTRAINT "agent_run_origin_check" CHECK ("agent_run"."origin" in ('chat', 'workflow', 'cron', 'api', 'system')),
	CONSTRAINT "agent_run_initiating_actor_type_check" CHECK ("agent_run"."initiating_actor_type" in ('user', 'api_key', 'agent', 'system', 'workflow')),
	CONSTRAINT "agent_run_initiating_actor_id_check" CHECK ("agent_run"."initiating_actor_id" is null or length(trim("agent_run"."initiating_actor_id")) > 0),
	CONSTRAINT "agent_run_model_profile_check" CHECK (length(trim("agent_run"."model_profile")) > 0),
	CONSTRAINT "agent_run_workflow_run_id_check" CHECK ("agent_run"."workflow_run_id" is null or length(trim("agent_run"."workflow_run_id")) > 0),
	CONSTRAINT "agent_run_request_id_check" CHECK ("agent_run"."request_id" is null or length(trim("agent_run"."request_id")) > 0),
	CONSTRAINT "agent_run_correlation_id_check" CHECK ("agent_run"."correlation_id" is null or length(trim("agent_run"."correlation_id")) > 0),
	CONSTRAINT "agent_run_idempotency_key_check" CHECK ("agent_run"."idempotency_key" is null or length(trim("agent_run"."idempotency_key")) > 0),
	CONSTRAINT "agent_run_allowed_tool_ids_json_check" CHECK (jsonb_typeof("agent_run"."allowed_tool_ids_json") = 'array'),
	CONSTRAINT "agent_run_budget_json_check" CHECK ("agent_run"."budget_json" is null or jsonb_typeof("agent_run"."budget_json") = 'object'),
	CONSTRAINT "agent_run_policy_json_check" CHECK ("agent_run"."policy_json" is null or jsonb_typeof("agent_run"."policy_json") = 'object'),
	CONSTRAINT "agent_run_error_code_check" CHECK ("agent_run"."error_code" is null or length(trim("agent_run"."error_code")) > 0),
	CONSTRAINT "agent_run_error_message_check" CHECK ("agent_run"."error_message" is null or length(trim("agent_run"."error_message")) > 0),
	CONSTRAINT "agent_run_status_timestamps_check" CHECK (("agent_run"."status" = 'pending' and "agent_run"."started_at" is null and "agent_run"."completed_at" is null and "agent_run"."failed_at" is null and "agent_run"."canceled_at" is null) or ("agent_run"."status" in ('running', 'waiting_for_approval') and "agent_run"."started_at" is not null and "agent_run"."completed_at" is null and "agent_run"."failed_at" is null and "agent_run"."canceled_at" is null) or ("agent_run"."status" = 'completed' and "agent_run"."started_at" is not null and "agent_run"."completed_at" is not null and "agent_run"."failed_at" is null and "agent_run"."canceled_at" is null) or ("agent_run"."status" = 'failed' and "agent_run"."started_at" is not null and "agent_run"."failed_at" is not null and "agent_run"."completed_at" is null and "agent_run"."canceled_at" is null) or ("agent_run"."status" = 'canceled' and "agent_run"."started_at" is not null and "agent_run"."canceled_at" is not null and "agent_run"."completed_at" is null and "agent_run"."failed_at" is null)),
	CONSTRAINT "agent_run_failed_error_check" CHECK ("agent_run"."status" <> 'failed' or "agent_run"."error_message" is not null)
);
--> statement-breakpoint
CREATE TABLE "agent_run_step" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_run_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"sequence" integer NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"ai_generation_id" text,
	"tool_invocation_id" text,
	"approval_request_id" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"error_code" text,
	"error_message" text,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_run_step_sequence_check" CHECK ("agent_run_step"."sequence" >= 0),
	CONSTRAINT "agent_run_step_kind_check" CHECK ("agent_run_step"."kind" in ('model_call', 'tool_call', 'tool_result', 'approval', 'artifact', 'message', 'system')),
	CONSTRAINT "agent_run_step_status_check" CHECK ("agent_run_step"."status" in ('pending', 'running', 'completed', 'failed', 'skipped')),
	CONSTRAINT "agent_run_step_title_check" CHECK (length(trim("agent_run_step"."title")) > 0),
	CONSTRAINT "agent_run_step_summary_check" CHECK ("agent_run_step"."summary" is null or length(trim("agent_run_step"."summary")) > 0),
	CONSTRAINT "agent_run_step_error_code_check" CHECK ("agent_run_step"."error_code" is null or length(trim("agent_run_step"."error_code")) > 0),
	CONSTRAINT "agent_run_step_error_message_check" CHECK ("agent_run_step"."error_message" is null or length(trim("agent_run_step"."error_message")) > 0),
	CONSTRAINT "agent_run_step_metadata_json_check" CHECK ("agent_run_step"."metadata_json" is null or jsonb_typeof("agent_run_step"."metadata_json") = 'object'),
	CONSTRAINT "agent_run_step_status_timestamps_check" CHECK (("agent_run_step"."status" in ('pending', 'skipped') and "agent_run_step"."started_at" is null and "agent_run_step"."completed_at" is null and "agent_run_step"."failed_at" is null) or ("agent_run_step"."status" = 'running' and "agent_run_step"."started_at" is not null and "agent_run_step"."completed_at" is null and "agent_run_step"."failed_at" is null) or ("agent_run_step"."status" = 'completed' and "agent_run_step"."started_at" is not null and "agent_run_step"."completed_at" is not null and "agent_run_step"."failed_at" is null) or ("agent_run_step"."status" = 'failed' and "agent_run_step"."started_at" is not null and "agent_run_step"."failed_at" is not null and "agent_run_step"."completed_at" is null)),
	CONSTRAINT "agent_run_step_failed_error_check" CHECK ("agent_run_step"."status" <> 'failed' or "agent_run_step"."error_message" is not null)
);
--> statement-breakpoint
CREATE TABLE "agent_tool_invocation" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_run_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"tool_id" text NOT NULL,
	"tool_name" text NOT NULL,
	"tool_call_id" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"approval_required" boolean DEFAULT false NOT NULL,
	"input_hash" text,
	"output_hash" text,
	"redacted_input_json" jsonb,
	"redacted_output_json" jsonb,
	"ai_generation_id" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"denied_at" timestamp with time zone,
	"canceled_at" timestamp with time zone,
	"error_code" text,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_tool_invocation_tool_id_check" CHECK (length(trim("agent_tool_invocation"."tool_id")) > 0),
	CONSTRAINT "agent_tool_invocation_tool_name_check" CHECK (length(trim("agent_tool_invocation"."tool_name")) > 0),
	CONSTRAINT "agent_tool_invocation_tool_call_id_check" CHECK ("agent_tool_invocation"."tool_call_id" is null or length(trim("agent_tool_invocation"."tool_call_id")) > 0),
	CONSTRAINT "agent_tool_invocation_status_check" CHECK ("agent_tool_invocation"."status" in ('pending', 'waiting_for_approval', 'running', 'completed', 'failed', 'denied', 'canceled')),
	CONSTRAINT "agent_tool_invocation_input_hash_check" CHECK ("agent_tool_invocation"."input_hash" is null or length(trim("agent_tool_invocation"."input_hash")) > 0),
	CONSTRAINT "agent_tool_invocation_output_hash_check" CHECK ("agent_tool_invocation"."output_hash" is null or length(trim("agent_tool_invocation"."output_hash")) > 0),
	CONSTRAINT "agent_tool_invocation_redacted_input_json_check" CHECK ("agent_tool_invocation"."redacted_input_json" is null or jsonb_typeof("agent_tool_invocation"."redacted_input_json") = 'object'),
	CONSTRAINT "agent_tool_invocation_redacted_output_json_check" CHECK ("agent_tool_invocation"."redacted_output_json" is null or jsonb_typeof("agent_tool_invocation"."redacted_output_json") = 'object'),
	CONSTRAINT "agent_tool_invocation_error_code_check" CHECK ("agent_tool_invocation"."error_code" is null or length(trim("agent_tool_invocation"."error_code")) > 0),
	CONSTRAINT "agent_tool_invocation_error_message_check" CHECK ("agent_tool_invocation"."error_message" is null or length(trim("agent_tool_invocation"."error_message")) > 0),
	CONSTRAINT "agent_tool_invocation_status_timestamps_check" CHECK (("agent_tool_invocation"."status" in ('pending', 'waiting_for_approval') and "agent_tool_invocation"."started_at" is null and "agent_tool_invocation"."completed_at" is null and "agent_tool_invocation"."failed_at" is null and "agent_tool_invocation"."denied_at" is null and "agent_tool_invocation"."canceled_at" is null) or ("agent_tool_invocation"."status" = 'running' and "agent_tool_invocation"."started_at" is not null and "agent_tool_invocation"."completed_at" is null and "agent_tool_invocation"."failed_at" is null and "agent_tool_invocation"."denied_at" is null and "agent_tool_invocation"."canceled_at" is null) or ("agent_tool_invocation"."status" = 'completed' and "agent_tool_invocation"."started_at" is not null and "agent_tool_invocation"."completed_at" is not null and "agent_tool_invocation"."failed_at" is null and "agent_tool_invocation"."denied_at" is null and "agent_tool_invocation"."canceled_at" is null) or ("agent_tool_invocation"."status" = 'failed' and "agent_tool_invocation"."started_at" is not null and "agent_tool_invocation"."failed_at" is not null and "agent_tool_invocation"."completed_at" is null and "agent_tool_invocation"."denied_at" is null and "agent_tool_invocation"."canceled_at" is null) or ("agent_tool_invocation"."status" = 'denied' and "agent_tool_invocation"."denied_at" is not null and "agent_tool_invocation"."completed_at" is null and "agent_tool_invocation"."failed_at" is null and "agent_tool_invocation"."canceled_at" is null) or ("agent_tool_invocation"."status" = 'canceled' and "agent_tool_invocation"."canceled_at" is not null and "agent_tool_invocation"."completed_at" is null and "agent_tool_invocation"."failed_at" is null and "agent_tool_invocation"."denied_at" is null)),
	CONSTRAINT "agent_tool_invocation_waiting_approval_required_check" CHECK ("agent_tool_invocation"."status" <> 'waiting_for_approval' or "agent_tool_invocation"."approval_required" = true),
	CONSTRAINT "agent_tool_invocation_failed_error_check" CHECK ("agent_tool_invocation"."status" <> 'failed' or "agent_tool_invocation"."error_message" is not null)
);
--> statement-breakpoint
ALTER TABLE "agent_approval_request" ADD CONSTRAINT "agent_approval_request_agent_run_id_agent_run_id_fk" FOREIGN KEY ("agent_run_id") REFERENCES "public"."agent_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_approval_request" ADD CONSTRAINT "agent_approval_request_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_approval_request" ADD CONSTRAINT "agent_approval_request_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_approval_request" ADD CONSTRAINT "agent_approval_request_tool_invocation_id_agent_tool_invocation_id_fk" FOREIGN KEY ("tool_invocation_id") REFERENCES "public"."agent_tool_invocation"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_approval_request" ADD CONSTRAINT "agent_approval_request_resolved_by_user_id_user_id_fk" FOREIGN KEY ("resolved_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_artifact" ADD CONSTRAINT "agent_artifact_agent_run_id_agent_run_id_fk" FOREIGN KEY ("agent_run_id") REFERENCES "public"."agent_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_artifact" ADD CONSTRAINT "agent_artifact_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_artifact" ADD CONSTRAINT "agent_artifact_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_artifact" ADD CONSTRAINT "agent_artifact_storage_object_id_storage_object_id_fk" FOREIGN KEY ("storage_object_id") REFERENCES "public"."storage_object"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_artifact" ADD CONSTRAINT "agent_artifact_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_artifact" ADD CONSTRAINT "agent_artifact_conversation_message_id_conversation_message_id_fk" FOREIGN KEY ("conversation_message_id") REFERENCES "public"."conversation_message"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_permission_snapshot" ADD CONSTRAINT "agent_permission_snapshot_agent_run_id_agent_run_id_fk" FOREIGN KEY ("agent_run_id") REFERENCES "public"."agent_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_permission_snapshot" ADD CONSTRAINT "agent_permission_snapshot_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_permission_snapshot" ADD CONSTRAINT "agent_permission_snapshot_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_profile" ADD CONSTRAINT "agent_profile_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_agent_profile_id_agent_profile_id_fk" FOREIGN KEY ("agent_profile_id") REFERENCES "public"."agent_profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_conversation_id_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversation"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_trigger_message_id_conversation_message_id_fk" FOREIGN KEY ("trigger_message_id") REFERENCES "public"."conversation_message"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_conversation_stream_id_conversation_stream_id_fk" FOREIGN KEY ("conversation_stream_id") REFERENCES "public"."conversation_stream"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run_step" ADD CONSTRAINT "agent_run_step_agent_run_id_agent_run_id_fk" FOREIGN KEY ("agent_run_id") REFERENCES "public"."agent_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run_step" ADD CONSTRAINT "agent_run_step_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run_step" ADD CONSTRAINT "agent_run_step_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run_step" ADD CONSTRAINT "agent_run_step_ai_generation_id_ai_generations_id_fk" FOREIGN KEY ("ai_generation_id") REFERENCES "public"."ai_generations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run_step" ADD CONSTRAINT "agent_run_step_tool_invocation_id_agent_tool_invocation_id_fk" FOREIGN KEY ("tool_invocation_id") REFERENCES "public"."agent_tool_invocation"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run_step" ADD CONSTRAINT "agent_run_step_approval_request_id_agent_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."agent_approval_request"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_tool_invocation" ADD CONSTRAINT "agent_tool_invocation_agent_run_id_agent_run_id_fk" FOREIGN KEY ("agent_run_id") REFERENCES "public"."agent_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_tool_invocation" ADD CONSTRAINT "agent_tool_invocation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_tool_invocation" ADD CONSTRAINT "agent_tool_invocation_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_tool_invocation" ADD CONSTRAINT "agent_tool_invocation_ai_generation_id_ai_generations_id_fk" FOREIGN KEY ("ai_generation_id") REFERENCES "public"."ai_generations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_approval_request_agent_run_id_idx" ON "agent_approval_request" USING btree ("agent_run_id");--> statement-breakpoint
CREATE INDEX "agent_approval_request_organization_status_idx" ON "agent_approval_request" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "agent_approval_request_workspace_id_idx" ON "agent_approval_request" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "agent_approval_request_tool_invocation_id_idx" ON "agent_approval_request" USING btree ("tool_invocation_id");--> statement-breakpoint
CREATE INDEX "agent_approval_request_resolved_by_user_id_idx" ON "agent_approval_request" USING btree ("resolved_by_user_id");--> statement-breakpoint
CREATE INDEX "agent_artifact_agent_run_id_idx" ON "agent_artifact" USING btree ("agent_run_id");--> statement-breakpoint
CREATE INDEX "agent_artifact_organization_id_idx" ON "agent_artifact" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "agent_artifact_workspace_id_idx" ON "agent_artifact" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "agent_artifact_resource_idx" ON "agent_artifact" USING btree ("resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "agent_artifact_storage_object_id_idx" ON "agent_artifact" USING btree ("storage_object_id");--> statement-breakpoint
CREATE INDEX "agent_artifact_document_id_idx" ON "agent_artifact" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "agent_artifact_conversation_message_id_idx" ON "agent_artifact" USING btree ("conversation_message_id");--> statement-breakpoint
CREATE INDEX "agent_permission_snapshot_agent_run_id_idx" ON "agent_permission_snapshot" USING btree ("agent_run_id");--> statement-breakpoint
CREATE INDEX "agent_permission_snapshot_organization_id_idx" ON "agent_permission_snapshot" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "agent_permission_snapshot_workspace_id_idx" ON "agent_permission_snapshot" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "agent_profile_organization_id_idx" ON "agent_profile" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_profile_organization_slug_unique" ON "agent_profile" USING btree ("organization_id","slug");--> statement-breakpoint
CREATE INDEX "agent_run_organization_created_at_idx" ON "agent_run" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "agent_run_organization_status_idx" ON "agent_run" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "agent_run_workspace_id_idx" ON "agent_run" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "agent_run_agent_profile_id_idx" ON "agent_run" USING btree ("agent_profile_id");--> statement-breakpoint
CREATE INDEX "agent_run_conversation_id_idx" ON "agent_run" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "agent_run_trigger_message_id_idx" ON "agent_run" USING btree ("trigger_message_id");--> statement-breakpoint
CREATE INDEX "agent_run_conversation_stream_id_idx" ON "agent_run" USING btree ("conversation_stream_id");--> statement-breakpoint
CREATE INDEX "agent_run_workflow_run_id_idx" ON "agent_run" USING btree ("organization_id","workflow_run_id");--> statement-breakpoint
CREATE INDEX "agent_run_correlation_id_idx" ON "agent_run" USING btree ("organization_id","correlation_id");--> statement-breakpoint
CREATE INDEX "agent_run_idempotency_key_idx" ON "agent_run" USING btree ("organization_id","idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_run_step_run_sequence_unique" ON "agent_run_step" USING btree ("agent_run_id","sequence");--> statement-breakpoint
CREATE INDEX "agent_run_step_agent_run_id_idx" ON "agent_run_step" USING btree ("agent_run_id");--> statement-breakpoint
CREATE INDEX "agent_run_step_organization_id_idx" ON "agent_run_step" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "agent_run_step_workspace_id_idx" ON "agent_run_step" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "agent_run_step_ai_generation_id_idx" ON "agent_run_step" USING btree ("ai_generation_id");--> statement-breakpoint
CREATE INDEX "agent_run_step_tool_invocation_id_idx" ON "agent_run_step" USING btree ("tool_invocation_id");--> statement-breakpoint
CREATE INDEX "agent_run_step_approval_request_id_idx" ON "agent_run_step" USING btree ("approval_request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_tool_invocation_run_tool_call_unique" ON "agent_tool_invocation" USING btree ("agent_run_id","tool_call_id");--> statement-breakpoint
CREATE INDEX "agent_tool_invocation_agent_run_id_idx" ON "agent_tool_invocation" USING btree ("agent_run_id");--> statement-breakpoint
CREATE INDEX "agent_tool_invocation_organization_status_idx" ON "agent_tool_invocation" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "agent_tool_invocation_workspace_id_idx" ON "agent_tool_invocation" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "agent_tool_invocation_tool_id_idx" ON "agent_tool_invocation" USING btree ("organization_id","tool_id");--> statement-breakpoint
CREATE INDEX "agent_tool_invocation_ai_generation_id_idx" ON "agent_tool_invocation" USING btree ("ai_generation_id");
--> statement-breakpoint
CREATE TRIGGER agent_profile_set_updated_at
BEFORE UPDATE ON "agent_profile"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER agent_run_set_updated_at
BEFORE UPDATE ON "agent_run"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER agent_tool_invocation_set_updated_at
BEFORE UPDATE ON "agent_tool_invocation"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER agent_approval_request_set_updated_at
BEFORE UPDATE ON "agent_approval_request"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
