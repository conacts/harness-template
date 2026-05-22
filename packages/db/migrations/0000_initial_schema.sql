CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"id_token" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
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
	"chat_message_id" text,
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
	"chat_id" text,
	"trigger_message_id" text,
	"chat_stream_id" text,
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
CREATE TABLE "apikey" (
	"id" text PRIMARY KEY NOT NULL,
	"config_id" text DEFAULT 'default' NOT NULL,
	"name" text,
	"start" text,
	"prefix" text,
	"key" text NOT NULL,
	"reference_id" text NOT NULL,
	"refill_interval" integer,
	"refill_amount" integer,
	"last_refill_at" timestamp with time zone,
	"enabled" boolean DEFAULT true,
	"rate_limit_enabled" boolean DEFAULT true,
	"rate_limit_time_window" integer,
	"rate_limit_max" integer,
	"request_count" integer,
	"remaining" integer,
	"last_request" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"permissions" text,
	"metadata" text
);
--> statement-breakpoint
CREATE TABLE "chat" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"owner_user_id" text NOT NULL,
	"forked_from_chat_id" text,
	"title" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"visibility" text DEFAULT 'private' NOT NULL,
	"origin" text DEFAULT 'user' NOT NULL,
	"created_by_actor_type" text NOT NULL,
	"created_by_actor_id" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chat_title_check" CHECK (length(trim("chat"."title")) > 0),
	CONSTRAINT "chat_status_check" CHECK ("chat"."status" in ('active', 'archived')),
	CONSTRAINT "chat_visibility_check" CHECK ("chat"."visibility" in ('private', 'organization')),
	CONSTRAINT "chat_origin_check" CHECK ("chat"."origin" in ('user', 'agent', 'workflow', 'system')),
	CONSTRAINT "chat_created_by_actor_type_check" CHECK ("chat"."created_by_actor_type" in ('user', 'api_key', 'agent', 'system', 'workflow')),
	CONSTRAINT "chat_created_by_actor_id_check" CHECK ("chat"."created_by_actor_id" is null or length(trim("chat"."created_by_actor_id")) > 0),
	CONSTRAINT "chat_archived_at_check" CHECK (("chat"."status" = 'archived' and "chat"."archived_at" is not null) or ("chat"."status" = 'active' and "chat"."archived_at" is null))
);
--> statement-breakpoint
CREATE TABLE "chat_message" (
	"id" text PRIMARY KEY NOT NULL,
	"chat_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"role" text NOT NULL,
	"source" text NOT NULL,
	"parts_json" jsonb NOT NULL,
	"metadata_json" jsonb,
	"ai_generation_id" text,
	"agent_run_id" text,
	"created_by_actor_type" text NOT NULL,
	"created_by_actor_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chat_message_role_check" CHECK ("chat_message"."role" in ('user', 'assistant', 'system', 'agent', 'tool')),
	CONSTRAINT "chat_message_source_check" CHECK ("chat_message"."source" in ('human', 'ai', 'agent', 'system', 'tool')),
	CONSTRAINT "chat_message_ai_generation_id_required_check" CHECK ("chat_message"."source" <> 'ai' or "chat_message"."ai_generation_id" is not null),
	CONSTRAINT "chat_message_agent_run_id_required_check" CHECK ("chat_message"."source" not in ('agent', 'tool') or "chat_message"."agent_run_id" is not null),
	CONSTRAINT "chat_message_role_source_check" CHECK (("chat_message"."source" = 'human' and "chat_message"."role" = 'user') or ("chat_message"."source" = 'ai' and "chat_message"."role" = 'assistant') or ("chat_message"."source" = 'agent' and "chat_message"."role" in ('agent', 'assistant')) or ("chat_message"."source" = 'system' and "chat_message"."role" = 'system') or ("chat_message"."source" = 'tool' and "chat_message"."role" = 'tool')),
	CONSTRAINT "chat_message_parts_json_check" CHECK (jsonb_typeof("chat_message"."parts_json") = 'array' and jsonb_array_length("chat_message"."parts_json") > 0),
	CONSTRAINT "chat_message_agent_run_id_check" CHECK ("chat_message"."agent_run_id" is null or length(trim("chat_message"."agent_run_id")) > 0),
	CONSTRAINT "chat_message_created_by_actor_type_check" CHECK ("chat_message"."created_by_actor_type" in ('user', 'api_key', 'agent', 'system', 'workflow')),
	CONSTRAINT "chat_message_created_by_actor_id_check" CHECK ("chat_message"."created_by_actor_id" is null or length(trim("chat_message"."created_by_actor_id")) > 0)
);
--> statement-breakpoint
CREATE TABLE "chat_message_attachment" (
	"id" text PRIMARY KEY NOT NULL,
	"chat_id" text NOT NULL,
	"chat_message_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"resource_type" text NOT NULL,
	"resource_id" text NOT NULL,
	"storage_object_id" text,
	"label" text,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chat_message_attachment_resource_type_check" CHECK (length(trim("chat_message_attachment"."resource_type")) > 0),
	CONSTRAINT "chat_message_attachment_resource_id_check" CHECK (length(trim("chat_message_attachment"."resource_id")) > 0),
	CONSTRAINT "chat_message_attachment_label_check" CHECK ("chat_message_attachment"."label" is null or length(trim("chat_message_attachment"."label")) > 0)
);
--> statement-breakpoint
CREATE TABLE "chat_message_citation" (
	"id" text PRIMARY KEY NOT NULL,
	"chat_id" text NOT NULL,
	"chat_message_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"part_index" integer,
	"resource_type" text NOT NULL,
	"resource_id" text NOT NULL,
	"document_id" text,
	"document_chunk_id" text,
	"document_source_span_id" text,
	"quote_hash" text,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chat_message_citation_part_index_check" CHECK ("chat_message_citation"."part_index" is null or "chat_message_citation"."part_index" >= 0),
	CONSTRAINT "chat_message_citation_resource_type_check" CHECK (length(trim("chat_message_citation"."resource_type")) > 0),
	CONSTRAINT "chat_message_citation_resource_id_check" CHECK (length(trim("chat_message_citation"."resource_id")) > 0),
	CONSTRAINT "chat_message_citation_quote_hash_check" CHECK ("chat_message_citation"."quote_hash" is null or length(trim("chat_message_citation"."quote_hash")) > 0)
);
--> statement-breakpoint
CREATE TABLE "chat_participant" (
	"id" text PRIMARY KEY NOT NULL,
	"chat_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"participant_type" text NOT NULL,
	"user_id" text,
	"agent_profile_id" text,
	"display_name" text,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"left_at" timestamp with time zone,
	CONSTRAINT "chat_participant_type_check" CHECK ("chat_participant"."participant_type" in ('user', 'assistant', 'agent', 'system')),
	CONSTRAINT "chat_participant_agent_profile_id_check" CHECK ("chat_participant"."agent_profile_id" is null or length(trim("chat_participant"."agent_profile_id")) > 0),
	CONSTRAINT "chat_participant_identity_check" CHECK (("chat_participant"."participant_type" = 'user' and "chat_participant"."user_id" is not null and "chat_participant"."agent_profile_id" is null) or ("chat_participant"."participant_type" = 'agent' and "chat_participant"."agent_profile_id" is not null and "chat_participant"."user_id" is null) or ("chat_participant"."participant_type" in ('assistant', 'system') and "chat_participant"."user_id" is null and "chat_participant"."agent_profile_id" is null)),
	CONSTRAINT "chat_participant_display_name_check" CHECK ("chat_participant"."display_name" is null or length(trim("chat_participant"."display_name")) > 0),
	CONSTRAINT "chat_participant_left_at_check" CHECK ("chat_participant"."left_at" is null or "chat_participant"."left_at" >= "chat_participant"."joined_at")
);
--> statement-breakpoint
CREATE TABLE "chat_stream" (
	"id" text PRIMARY KEY NOT NULL,
	"chat_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"response_message_id" text,
	"ai_generation_id" text,
	"agent_run_id" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"canceled_at" timestamp with time zone,
	"error_code" text,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chat_stream_status_check" CHECK ("chat_stream"."status" in ('pending', 'streaming', 'completed', 'failed', 'canceled')),
	CONSTRAINT "chat_stream_agent_run_id_check" CHECK ("chat_stream"."agent_run_id" is null or length(trim("chat_stream"."agent_run_id")) > 0),
	CONSTRAINT "chat_stream_error_code_check" CHECK ("chat_stream"."error_code" is null or length(trim("chat_stream"."error_code")) > 0),
	CONSTRAINT "chat_stream_error_message_check" CHECK ("chat_stream"."error_message" is null or length(trim("chat_stream"."error_message")) > 0),
	CONSTRAINT "chat_stream_status_timestamps_check" CHECK (("chat_stream"."status" = 'pending' and "chat_stream"."started_at" is null and "chat_stream"."completed_at" is null and "chat_stream"."failed_at" is null and "chat_stream"."canceled_at" is null) or ("chat_stream"."status" = 'streaming' and "chat_stream"."started_at" is not null and "chat_stream"."completed_at" is null and "chat_stream"."failed_at" is null and "chat_stream"."canceled_at" is null) or ("chat_stream"."status" = 'completed' and "chat_stream"."completed_at" is not null and "chat_stream"."failed_at" is null and "chat_stream"."canceled_at" is null) or ("chat_stream"."status" = 'failed' and "chat_stream"."failed_at" is not null and "chat_stream"."completed_at" is null and "chat_stream"."canceled_at" is null) or ("chat_stream"."status" = 'canceled' and "chat_stream"."canceled_at" is not null and "chat_stream"."completed_at" is null and "chat_stream"."failed_at" is null)),
	CONSTRAINT "chat_stream_failed_error_check" CHECK ("chat_stream"."status" <> 'failed' or "chat_stream"."error_message" is not null)
);
--> statement-breakpoint
CREATE TABLE "document" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"source_type" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_source_type_check" CHECK ("document"."source_type" in ('upload', 'pasted_text', 'fixture', 'connector', 'generated')),
	CONSTRAINT "document_status_check" CHECK ("document"."status" in ('active', 'archived', 'deleted')),
	CONSTRAINT "document_title_check" CHECK (length(trim("document"."title")) > 0),
	CONSTRAINT "document_description_check" CHECK ("document"."description" is null or length(trim("document"."description")) > 0)
);
--> statement-breakpoint
CREATE TABLE "document_chunk" (
	"id" text PRIMARY KEY NOT NULL,
	"document_id" text NOT NULL,
	"document_version_id" text NOT NULL,
	"document_parse_run_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"chunk_index" integer NOT NULL,
	"content_text" text NOT NULL,
	"content_hash" text,
	"token_count" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_chunk_index_check" CHECK ("document_chunk"."chunk_index" >= 0),
	CONSTRAINT "document_chunk_content_text_check" CHECK (length(trim("document_chunk"."content_text")) > 0),
	CONSTRAINT "document_chunk_content_hash_check" CHECK ("document_chunk"."content_hash" is null or length(trim("document_chunk"."content_hash")) > 0),
	CONSTRAINT "document_chunk_token_count_check" CHECK ("document_chunk"."token_count" is null or "document_chunk"."token_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "document_parse_run" (
	"id" text PRIMARY KEY NOT NULL,
	"document_id" text NOT NULL,
	"document_version_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"parser_type" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_parse_run_parser_type_check" CHECK (length(trim("document_parse_run"."parser_type")) > 0),
	CONSTRAINT "document_parse_run_status_check" CHECK ("document_parse_run"."status" in ('pending', 'running', 'completed', 'failed')),
	CONSTRAINT "document_parse_run_chunk_count_check" CHECK ("document_parse_run"."chunk_count" >= 0),
	CONSTRAINT "document_parse_run_error_message_check" CHECK ("document_parse_run"."error_message" is null or length(trim("document_parse_run"."error_message")) > 0)
);
--> statement-breakpoint
CREATE TABLE "document_source_span" (
	"id" text PRIMARY KEY NOT NULL,
	"document_id" text NOT NULL,
	"document_version_id" text NOT NULL,
	"document_chunk_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"span_kind" text NOT NULL,
	"start_offset" integer,
	"end_offset" integer,
	"page_number" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_source_span_kind_check" CHECK ("document_source_span"."span_kind" in ('text_offset', 'page', 'row', 'cell', 'bounding_box')),
	CONSTRAINT "document_source_span_offsets_check" CHECK (("document_source_span"."start_offset" is null and "document_source_span"."end_offset" is null) or ("document_source_span"."start_offset" is not null and "document_source_span"."end_offset" is not null and "document_source_span"."start_offset" >= 0 and "document_source_span"."end_offset" > "document_source_span"."start_offset")),
	CONSTRAINT "document_source_span_page_number_check" CHECK ("document_source_span"."page_number" is null or "document_source_span"."page_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "document_version" (
	"id" text PRIMARY KEY NOT NULL,
	"document_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"version_number" integer NOT NULL,
	"source_type" text NOT NULL,
	"status" text DEFAULT 'available' NOT NULL,
	"storage_object_id" text,
	"content_type" text NOT NULL,
	"original_filename" text,
	"byte_size" bigint DEFAULT 0 NOT NULL,
	"checksum_sha256" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_version_number_check" CHECK ("document_version"."version_number" > 0),
	CONSTRAINT "document_version_source_type_check" CHECK ("document_version"."source_type" in ('upload', 'pasted_text', 'fixture', 'connector', 'generated')),
	CONSTRAINT "document_version_status_check" CHECK ("document_version"."status" in ('pending', 'available', 'failed', 'deleted')),
	CONSTRAINT "document_version_content_type_check" CHECK (length(trim("document_version"."content_type")) > 0),
	CONSTRAINT "document_version_byte_size_check" CHECK ("document_version"."byte_size" >= 0),
	CONSTRAINT "document_version_original_filename_check" CHECK ("document_version"."original_filename" is null or length(trim("document_version"."original_filename")) > 0)
);
--> statement-breakpoint
CREATE TABLE "invitation" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"inviter_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"role" text,
	"status" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"role" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organization" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"logo" text,
	"metadata" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "workspace" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"active_organization_id" text,
	"impersonated_by" text,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "storage_object" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_type" text NOT NULL,
	"owner_id" text NOT NULL,
	"organization_id" text,
	"created_by_user_id" text,
	"provider" text DEFAULT 'vercel_blob' NOT NULL,
	"bucket" text DEFAULT 'default' NOT NULL,
	"object_key" text NOT NULL,
	"original_filename" text,
	"content_type" text NOT NULL,
	"byte_size" bigint NOT NULL,
	"checksum_sha256" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"visibility" text DEFAULT 'private' NOT NULL,
	"purpose" text NOT NULL,
	"available_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "storage_object_owner_type_check" CHECK ("storage_object"."owner_type" in ('organization', 'user', 'system')),
	CONSTRAINT "storage_object_provider_check" CHECK ("storage_object"."provider" in ('vercel_blob', 's3', 'local_fake')),
	CONSTRAINT "storage_object_status_check" CHECK ("storage_object"."status" in ('pending', 'available', 'deleted', 'quarantined', 'failed')),
	CONSTRAINT "storage_object_visibility_check" CHECK ("storage_object"."visibility" in ('private', 'organization', 'public_signed')),
	CONSTRAINT "storage_object_purpose_check" CHECK ("storage_object"."purpose" in ('upload', 'document', 'export', 'eval_artifact', 'ai_artifact')),
	CONSTRAINT "storage_object_byte_size_check" CHECK ("storage_object"."byte_size" >= 0),
	CONSTRAINT "storage_object_content_type_check" CHECK (length(trim("storage_object"."content_type")) > 0),
	CONSTRAINT "storage_object_object_key_check" CHECK (length(trim("storage_object"."object_key")) > 0),
	CONSTRAINT "storage_object_organization_owner_check" CHECK ("storage_object"."owner_type" <> 'organization' or "storage_object"."organization_id" = "storage_object"."owner_id")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" text DEFAULT 'user',
	"banned" boolean DEFAULT false,
	"ban_reason" text,
	"ban_expires" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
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
ALTER TABLE "agent_artifact" ADD CONSTRAINT "agent_artifact_chat_message_id_chat_message_id_fk" FOREIGN KEY ("chat_message_id") REFERENCES "public"."chat_message"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_permission_snapshot" ADD CONSTRAINT "agent_permission_snapshot_agent_run_id_agent_run_id_fk" FOREIGN KEY ("agent_run_id") REFERENCES "public"."agent_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_permission_snapshot" ADD CONSTRAINT "agent_permission_snapshot_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_permission_snapshot" ADD CONSTRAINT "agent_permission_snapshot_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_profile" ADD CONSTRAINT "agent_profile_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_agent_profile_id_agent_profile_id_fk" FOREIGN KEY ("agent_profile_id") REFERENCES "public"."agent_profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_chat_id_chat_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."chat"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_trigger_message_id_chat_message_id_fk" FOREIGN KEY ("trigger_message_id") REFERENCES "public"."chat_message"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_chat_stream_id_chat_stream_id_fk" FOREIGN KEY ("chat_stream_id") REFERENCES "public"."chat_stream"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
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
ALTER TABLE "ai_generations" ADD CONSTRAINT "ai_generations_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_generations" ADD CONSTRAINT "ai_generations_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_generations" ADD CONSTRAINT "ai_generations_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat" ADD CONSTRAINT "chat_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat" ADD CONSTRAINT "chat_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat" ADD CONSTRAINT "chat_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat" ADD CONSTRAINT "chat_forked_from_chat_id_chat_id_fk" FOREIGN KEY ("forked_from_chat_id") REFERENCES "public"."chat"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_chat_id_chat_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."chat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_ai_generation_id_ai_generations_id_fk" FOREIGN KEY ("ai_generation_id") REFERENCES "public"."ai_generations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_attachment" ADD CONSTRAINT "chat_message_attachment_chat_id_chat_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."chat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_attachment" ADD CONSTRAINT "chat_message_attachment_chat_message_id_chat_message_id_fk" FOREIGN KEY ("chat_message_id") REFERENCES "public"."chat_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_attachment" ADD CONSTRAINT "chat_message_attachment_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_attachment" ADD CONSTRAINT "chat_message_attachment_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_attachment" ADD CONSTRAINT "chat_message_attachment_storage_object_id_storage_object_id_fk" FOREIGN KEY ("storage_object_id") REFERENCES "public"."storage_object"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_citation" ADD CONSTRAINT "chat_message_citation_chat_id_chat_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."chat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_citation" ADD CONSTRAINT "chat_message_citation_chat_message_id_chat_message_id_fk" FOREIGN KEY ("chat_message_id") REFERENCES "public"."chat_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_citation" ADD CONSTRAINT "chat_message_citation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_citation" ADD CONSTRAINT "chat_message_citation_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_citation" ADD CONSTRAINT "chat_message_citation_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_citation" ADD CONSTRAINT "chat_message_citation_document_chunk_id_document_chunk_id_fk" FOREIGN KEY ("document_chunk_id") REFERENCES "public"."document_chunk"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message_citation" ADD CONSTRAINT "chat_message_citation_document_source_span_id_document_source_span_id_fk" FOREIGN KEY ("document_source_span_id") REFERENCES "public"."document_source_span"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_participant" ADD CONSTRAINT "chat_participant_chat_id_chat_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."chat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_participant" ADD CONSTRAINT "chat_participant_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_participant" ADD CONSTRAINT "chat_participant_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_participant" ADD CONSTRAINT "chat_participant_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_stream" ADD CONSTRAINT "chat_stream_chat_id_chat_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."chat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_stream" ADD CONSTRAINT "chat_stream_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_stream" ADD CONSTRAINT "chat_stream_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_stream" ADD CONSTRAINT "chat_stream_response_message_id_chat_message_id_fk" FOREIGN KEY ("response_message_id") REFERENCES "public"."chat_message"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_stream" ADD CONSTRAINT "chat_stream_ai_generation_id_ai_generations_id_fk" FOREIGN KEY ("ai_generation_id") REFERENCES "public"."ai_generations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_chunk" ADD CONSTRAINT "document_chunk_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_chunk" ADD CONSTRAINT "document_chunk_document_version_id_document_version_id_fk" FOREIGN KEY ("document_version_id") REFERENCES "public"."document_version"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_chunk" ADD CONSTRAINT "document_chunk_document_parse_run_id_document_parse_run_id_fk" FOREIGN KEY ("document_parse_run_id") REFERENCES "public"."document_parse_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_chunk" ADD CONSTRAINT "document_chunk_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_parse_run" ADD CONSTRAINT "document_parse_run_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_parse_run" ADD CONSTRAINT "document_parse_run_document_version_id_document_version_id_fk" FOREIGN KEY ("document_version_id") REFERENCES "public"."document_version"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_parse_run" ADD CONSTRAINT "document_parse_run_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_source_span" ADD CONSTRAINT "document_source_span_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_source_span" ADD CONSTRAINT "document_source_span_document_version_id_document_version_id_fk" FOREIGN KEY ("document_version_id") REFERENCES "public"."document_version"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_source_span" ADD CONSTRAINT "document_source_span_document_chunk_id_document_chunk_id_fk" FOREIGN KEY ("document_chunk_id") REFERENCES "public"."document_chunk"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_source_span" ADD CONSTRAINT "document_source_span_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_version" ADD CONSTRAINT "document_version_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_version" ADD CONSTRAINT "document_version_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_version" ADD CONSTRAINT "document_version_storage_object_id_storage_object_id_fk" FOREIGN KEY ("storage_object_id") REFERENCES "public"."storage_object"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviter_id_user_id_fk" FOREIGN KEY ("inviter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace" ADD CONSTRAINT "workspace_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_active_organization_id_organization_id_fk" FOREIGN KEY ("active_organization_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_impersonated_by_user_id_fk" FOREIGN KEY ("impersonated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storage_object" ADD CONSTRAINT "storage_object_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storage_object" ADD CONSTRAINT "storage_object_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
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
CREATE INDEX "agent_artifact_chat_message_id_idx" ON "agent_artifact" USING btree ("chat_message_id");--> statement-breakpoint
CREATE INDEX "agent_permission_snapshot_agent_run_id_idx" ON "agent_permission_snapshot" USING btree ("agent_run_id");--> statement-breakpoint
CREATE INDEX "agent_permission_snapshot_organization_id_idx" ON "agent_permission_snapshot" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "agent_permission_snapshot_workspace_id_idx" ON "agent_permission_snapshot" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "agent_profile_organization_id_idx" ON "agent_profile" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_profile_organization_slug_unique" ON "agent_profile" USING btree ("organization_id","slug");--> statement-breakpoint
CREATE INDEX "agent_run_organization_created_at_idx" ON "agent_run" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "agent_run_organization_status_idx" ON "agent_run" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "agent_run_workspace_id_idx" ON "agent_run" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "agent_run_agent_profile_id_idx" ON "agent_run" USING btree ("agent_profile_id");--> statement-breakpoint
CREATE INDEX "agent_run_chat_id_idx" ON "agent_run" USING btree ("chat_id");--> statement-breakpoint
CREATE INDEX "agent_run_trigger_message_id_idx" ON "agent_run" USING btree ("trigger_message_id");--> statement-breakpoint
CREATE INDEX "agent_run_chat_stream_id_idx" ON "agent_run" USING btree ("chat_stream_id");--> statement-breakpoint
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
CREATE INDEX "agent_tool_invocation_ai_generation_id_idx" ON "agent_tool_invocation" USING btree ("ai_generation_id");--> statement-breakpoint
CREATE INDEX "ai_generations_organization_created_at_idx" ON "ai_generations" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_generations_organization_status_idx" ON "ai_generations" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "ai_generations_workspace_id_idx" ON "ai_generations" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "ai_generations_created_by_user_id_idx" ON "ai_generations" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE INDEX "ai_generations_workflow_run_id_idx" ON "ai_generations" USING btree ("organization_id","workflow_run_id");--> statement-breakpoint
CREATE INDEX "ai_generations_correlation_id_idx" ON "ai_generations" USING btree ("organization_id","correlation_id");--> statement-breakpoint
CREATE INDEX "ai_generations_idempotency_key_idx" ON "ai_generations" USING btree ("organization_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "audit_event_organization_occurred_at_idx" ON "audit_event" USING btree ("organization_id","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_event_action_idx" ON "audit_event" USING btree ("organization_id","action","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_event_resource_idx" ON "audit_event" USING btree ("organization_id","resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "audit_event_workflow_run_id_idx" ON "audit_event" USING btree ("organization_id","workflow_run_id");--> statement-breakpoint
CREATE INDEX "audit_event_correlation_id_idx" ON "audit_event" USING btree ("organization_id","correlation_id");--> statement-breakpoint
CREATE INDEX "audit_event_idempotency_key_idx" ON "audit_event" USING btree ("organization_id","idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "apikey_key_unique" ON "apikey" USING btree ("key");--> statement-breakpoint
CREATE INDEX "apikey_reference_id_idx" ON "apikey" USING btree ("reference_id");--> statement-breakpoint
CREATE INDEX "apikey_config_id_idx" ON "apikey" USING btree ("config_id");--> statement-breakpoint
CREATE INDEX "apikey_enabled_idx" ON "apikey" USING btree ("enabled");--> statement-breakpoint
CREATE INDEX "apikey_expires_at_idx" ON "apikey" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "apikey_last_request_idx" ON "apikey" USING btree ("last_request");--> statement-breakpoint
CREATE INDEX "apikey_config_reference_created_idx" ON "apikey" USING btree ("config_id","reference_id","created_at");--> statement-breakpoint
CREATE INDEX "chat_organization_created_at_idx" ON "chat" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "chat_owner_user_created_at_idx" ON "chat" USING btree ("owner_user_id","created_at");--> statement-breakpoint
CREATE INDEX "chat_workspace_id_idx" ON "chat" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "chat_visibility_idx" ON "chat" USING btree ("organization_id","visibility");--> statement-breakpoint
CREATE INDEX "chat_forked_from_chat_id_idx" ON "chat" USING btree ("forked_from_chat_id");--> statement-breakpoint
CREATE INDEX "chat_message_chat_created_at_idx" ON "chat_message" USING btree ("chat_id","created_at");--> statement-breakpoint
CREATE INDEX "chat_message_organization_created_at_idx" ON "chat_message" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "chat_message_workspace_id_idx" ON "chat_message" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "chat_message_ai_generation_id_idx" ON "chat_message" USING btree ("ai_generation_id");--> statement-breakpoint
CREATE INDEX "chat_message_agent_run_id_idx" ON "chat_message" USING btree ("agent_run_id");--> statement-breakpoint
CREATE INDEX "chat_message_attachment_chat_id_idx" ON "chat_message_attachment" USING btree ("chat_id");--> statement-breakpoint
CREATE INDEX "chat_message_attachment_message_id_idx" ON "chat_message_attachment" USING btree ("chat_message_id");--> statement-breakpoint
CREATE INDEX "chat_message_attachment_organization_id_idx" ON "chat_message_attachment" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "chat_message_attachment_workspace_id_idx" ON "chat_message_attachment" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "chat_message_attachment_storage_object_id_idx" ON "chat_message_attachment" USING btree ("storage_object_id");--> statement-breakpoint
CREATE INDEX "chat_message_attachment_resource_idx" ON "chat_message_attachment" USING btree ("resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "chat_message_citation_chat_id_idx" ON "chat_message_citation" USING btree ("chat_id");--> statement-breakpoint
CREATE INDEX "chat_message_citation_message_id_idx" ON "chat_message_citation" USING btree ("chat_message_id");--> statement-breakpoint
CREATE INDEX "chat_message_citation_organization_id_idx" ON "chat_message_citation" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "chat_message_citation_workspace_id_idx" ON "chat_message_citation" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "chat_message_citation_resource_idx" ON "chat_message_citation" USING btree ("resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "chat_message_citation_document_id_idx" ON "chat_message_citation" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "chat_message_citation_document_chunk_id_idx" ON "chat_message_citation" USING btree ("document_chunk_id");--> statement-breakpoint
CREATE INDEX "chat_message_citation_document_source_span_id_idx" ON "chat_message_citation" USING btree ("document_source_span_id");--> statement-breakpoint
CREATE INDEX "chat_participant_chat_id_idx" ON "chat_participant" USING btree ("chat_id");--> statement-breakpoint
CREATE INDEX "chat_participant_organization_id_idx" ON "chat_participant" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "chat_participant_workspace_id_idx" ON "chat_participant" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "chat_participant_user_id_idx" ON "chat_participant" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "chat_participant_type_idx" ON "chat_participant" USING btree ("chat_id","participant_type");--> statement-breakpoint
CREATE INDEX "chat_stream_chat_status_idx" ON "chat_stream" USING btree ("chat_id","status");--> statement-breakpoint
CREATE INDEX "chat_stream_organization_status_idx" ON "chat_stream" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "chat_stream_workspace_id_idx" ON "chat_stream" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "chat_stream_response_message_id_idx" ON "chat_stream" USING btree ("response_message_id");--> statement-breakpoint
CREATE INDEX "chat_stream_ai_generation_id_idx" ON "chat_stream" USING btree ("ai_generation_id");--> statement-breakpoint
CREATE INDEX "chat_stream_agent_run_id_idx" ON "chat_stream" USING btree ("agent_run_id");--> statement-breakpoint
CREATE INDEX "document_organization_id_idx" ON "document" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "document_created_by_user_id_idx" ON "document" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE INDEX "document_status_idx" ON "document" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "document_chunk_document_id_idx" ON "document_chunk" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "document_chunk_document_version_id_idx" ON "document_chunk" USING btree ("document_version_id");--> statement-breakpoint
CREATE INDEX "document_chunk_document_parse_run_id_idx" ON "document_chunk" USING btree ("document_parse_run_id");--> statement-breakpoint
CREATE INDEX "document_chunk_organization_id_idx" ON "document_chunk" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "document_chunk_parse_run_index_unique" ON "document_chunk" USING btree ("document_parse_run_id","chunk_index");--> statement-breakpoint
CREATE INDEX "document_parse_run_document_id_idx" ON "document_parse_run" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "document_parse_run_document_version_id_idx" ON "document_parse_run" USING btree ("document_version_id");--> statement-breakpoint
CREATE INDEX "document_parse_run_organization_id_idx" ON "document_parse_run" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "document_parse_run_status_idx" ON "document_parse_run" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "document_source_span_document_id_idx" ON "document_source_span" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "document_source_span_document_version_id_idx" ON "document_source_span" USING btree ("document_version_id");--> statement-breakpoint
CREATE INDEX "document_source_span_document_chunk_id_idx" ON "document_source_span" USING btree ("document_chunk_id");--> statement-breakpoint
CREATE INDEX "document_source_span_organization_id_idx" ON "document_source_span" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "document_version_document_id_idx" ON "document_version" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "document_version_organization_id_idx" ON "document_version" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "document_version_storage_object_id_idx" ON "document_version" USING btree ("storage_object_id");--> statement-breakpoint
CREATE UNIQUE INDEX "document_version_document_id_number_unique" ON "document_version" USING btree ("document_id","version_number");--> statement-breakpoint
CREATE INDEX "invitation_email_idx" ON "invitation" USING btree ("email");--> statement-breakpoint
CREATE INDEX "invitation_organization_id_idx" ON "invitation" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "member_user_id_idx" ON "member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "member_organization_id_idx" ON "member" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "member_user_id_organization_id_unique" ON "member" USING btree ("user_id","organization_id");--> statement-breakpoint
CREATE INDEX "workspace_organization_id_idx" ON "workspace" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_organization_id_slug_unique" ON "workspace" USING btree ("organization_id","slug");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_active_organization_id_idx" ON "session" USING btree ("active_organization_id");--> statement-breakpoint
CREATE INDEX "storage_object_owner_idx" ON "storage_object" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "storage_object_organization_id_idx" ON "storage_object" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "storage_object_created_by_user_id_idx" ON "storage_object" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE INDEX "storage_object_status_idx" ON "storage_object" USING btree ("status");--> statement-breakpoint
CREATE INDEX "storage_object_purpose_idx" ON "storage_object" USING btree ("purpose");--> statement-breakpoint
CREATE UNIQUE INDEX "storage_object_provider_bucket_key_unique" ON "storage_object" USING btree ("provider","bucket","object_key");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");