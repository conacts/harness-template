CREATE TABLE "conversation" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"owner_user_id" text NOT NULL,
	"forked_from_conversation_id" text,
	"title" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"visibility" text DEFAULT 'private' NOT NULL,
	"origin" text DEFAULT 'user' NOT NULL,
	"created_by_actor_type" text NOT NULL,
	"created_by_actor_id" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversation_title_check" CHECK (length(trim("conversation"."title")) > 0),
	CONSTRAINT "conversation_status_check" CHECK ("conversation"."status" in ('active', 'archived')),
	CONSTRAINT "conversation_visibility_check" CHECK ("conversation"."visibility" in ('private', 'organization')),
	CONSTRAINT "conversation_origin_check" CHECK ("conversation"."origin" in ('user', 'agent', 'workflow', 'system')),
	CONSTRAINT "conversation_created_by_actor_type_check" CHECK ("conversation"."created_by_actor_type" in ('user', 'api_key', 'agent', 'system', 'workflow')),
	CONSTRAINT "conversation_created_by_actor_id_check" CHECK ("conversation"."created_by_actor_id" is null or length(trim("conversation"."created_by_actor_id")) > 0),
	CONSTRAINT "conversation_archived_at_check" CHECK (("conversation"."status" = 'archived' and "conversation"."archived_at" is not null) or ("conversation"."status" = 'active' and "conversation"."archived_at" is null))
);
--> statement-breakpoint
CREATE TABLE "conversation_message" (
	"id" text PRIMARY KEY NOT NULL,
	"conversation_id" text NOT NULL,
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
	CONSTRAINT "conversation_message_role_check" CHECK ("conversation_message"."role" in ('user', 'assistant', 'system', 'agent', 'tool')),
	CONSTRAINT "conversation_message_source_check" CHECK ("conversation_message"."source" in ('human', 'ai', 'agent', 'system', 'tool')),
	CONSTRAINT "conversation_message_ai_generation_id_required_check" CHECK ("conversation_message"."source" <> 'ai' or "conversation_message"."ai_generation_id" is not null),
	CONSTRAINT "conversation_message_agent_run_id_required_check" CHECK ("conversation_message"."source" not in ('agent', 'tool') or "conversation_message"."agent_run_id" is not null),
	CONSTRAINT "conversation_message_role_source_check" CHECK (("conversation_message"."source" = 'human' and "conversation_message"."role" = 'user') or ("conversation_message"."source" = 'ai' and "conversation_message"."role" = 'assistant') or ("conversation_message"."source" = 'agent' and "conversation_message"."role" in ('agent', 'assistant')) or ("conversation_message"."source" = 'system' and "conversation_message"."role" = 'system') or ("conversation_message"."source" = 'tool' and "conversation_message"."role" = 'tool')),
	CONSTRAINT "conversation_message_parts_json_check" CHECK (jsonb_typeof("conversation_message"."parts_json") = 'array' and jsonb_array_length("conversation_message"."parts_json") > 0),
	CONSTRAINT "conversation_message_agent_run_id_check" CHECK ("conversation_message"."agent_run_id" is null or length(trim("conversation_message"."agent_run_id")) > 0),
	CONSTRAINT "conversation_message_created_by_actor_type_check" CHECK ("conversation_message"."created_by_actor_type" in ('user', 'api_key', 'agent', 'system', 'workflow')),
	CONSTRAINT "conversation_message_created_by_actor_id_check" CHECK ("conversation_message"."created_by_actor_id" is null or length(trim("conversation_message"."created_by_actor_id")) > 0)
);
--> statement-breakpoint
CREATE TABLE "conversation_message_attachment" (
	"id" text PRIMARY KEY NOT NULL,
	"conversation_id" text NOT NULL,
	"conversation_message_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"resource_type" text NOT NULL,
	"resource_id" text NOT NULL,
	"storage_object_id" text,
	"label" text,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversation_message_attachment_resource_type_check" CHECK (length(trim("conversation_message_attachment"."resource_type")) > 0),
	CONSTRAINT "conversation_message_attachment_resource_id_check" CHECK (length(trim("conversation_message_attachment"."resource_id")) > 0),
	CONSTRAINT "conversation_message_attachment_label_check" CHECK ("conversation_message_attachment"."label" is null or length(trim("conversation_message_attachment"."label")) > 0)
);
--> statement-breakpoint
CREATE TABLE "conversation_message_citation" (
	"id" text PRIMARY KEY NOT NULL,
	"conversation_id" text NOT NULL,
	"conversation_message_id" text NOT NULL,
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
	CONSTRAINT "conversation_message_citation_part_index_check" CHECK ("conversation_message_citation"."part_index" is null or "conversation_message_citation"."part_index" >= 0),
	CONSTRAINT "conversation_message_citation_resource_type_check" CHECK (length(trim("conversation_message_citation"."resource_type")) > 0),
	CONSTRAINT "conversation_message_citation_resource_id_check" CHECK (length(trim("conversation_message_citation"."resource_id")) > 0),
	CONSTRAINT "conversation_message_citation_quote_hash_check" CHECK ("conversation_message_citation"."quote_hash" is null or length(trim("conversation_message_citation"."quote_hash")) > 0)
);
--> statement-breakpoint
CREATE TABLE "conversation_participant" (
	"id" text PRIMARY KEY NOT NULL,
	"conversation_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"participant_type" text NOT NULL,
	"user_id" text,
	"agent_profile_id" text,
	"display_name" text,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"left_at" timestamp with time zone,
	CONSTRAINT "conversation_participant_type_check" CHECK ("conversation_participant"."participant_type" in ('user', 'assistant', 'agent', 'system')),
	CONSTRAINT "conversation_participant_agent_profile_id_check" CHECK ("conversation_participant"."agent_profile_id" is null or length(trim("conversation_participant"."agent_profile_id")) > 0),
	CONSTRAINT "conversation_participant_identity_check" CHECK (("conversation_participant"."participant_type" = 'user' and "conversation_participant"."user_id" is not null and "conversation_participant"."agent_profile_id" is null) or ("conversation_participant"."participant_type" = 'agent' and "conversation_participant"."agent_profile_id" is not null and "conversation_participant"."user_id" is null) or ("conversation_participant"."participant_type" in ('assistant', 'system') and "conversation_participant"."user_id" is null and "conversation_participant"."agent_profile_id" is null)),
	CONSTRAINT "conversation_participant_display_name_check" CHECK ("conversation_participant"."display_name" is null or length(trim("conversation_participant"."display_name")) > 0),
	CONSTRAINT "conversation_participant_left_at_check" CHECK ("conversation_participant"."left_at" is null or "conversation_participant"."left_at" >= "conversation_participant"."joined_at")
);
--> statement-breakpoint
CREATE TABLE "conversation_stream" (
	"id" text PRIMARY KEY NOT NULL,
	"conversation_id" text NOT NULL,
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
	CONSTRAINT "conversation_stream_status_check" CHECK ("conversation_stream"."status" in ('pending', 'streaming', 'completed', 'failed', 'canceled')),
	CONSTRAINT "conversation_stream_agent_run_id_check" CHECK ("conversation_stream"."agent_run_id" is null or length(trim("conversation_stream"."agent_run_id")) > 0),
	CONSTRAINT "conversation_stream_error_code_check" CHECK ("conversation_stream"."error_code" is null or length(trim("conversation_stream"."error_code")) > 0),
	CONSTRAINT "conversation_stream_error_message_check" CHECK ("conversation_stream"."error_message" is null or length(trim("conversation_stream"."error_message")) > 0),
	CONSTRAINT "conversation_stream_status_timestamps_check" CHECK (("conversation_stream"."status" = 'pending' and "conversation_stream"."started_at" is null and "conversation_stream"."completed_at" is null and "conversation_stream"."failed_at" is null and "conversation_stream"."canceled_at" is null) or ("conversation_stream"."status" = 'streaming' and "conversation_stream"."started_at" is not null and "conversation_stream"."completed_at" is null and "conversation_stream"."failed_at" is null and "conversation_stream"."canceled_at" is null) or ("conversation_stream"."status" = 'completed' and "conversation_stream"."completed_at" is not null and "conversation_stream"."failed_at" is null and "conversation_stream"."canceled_at" is null) or ("conversation_stream"."status" = 'failed' and "conversation_stream"."failed_at" is not null and "conversation_stream"."completed_at" is null and "conversation_stream"."canceled_at" is null) or ("conversation_stream"."status" = 'canceled' and "conversation_stream"."canceled_at" is not null and "conversation_stream"."completed_at" is null and "conversation_stream"."failed_at" is null)),
	CONSTRAINT "conversation_stream_failed_error_check" CHECK ("conversation_stream"."status" <> 'failed' or "conversation_stream"."error_message" is not null)
);
--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_forked_from_conversation_id_conversation_id_fk" FOREIGN KEY ("forked_from_conversation_id") REFERENCES "public"."conversation"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message" ADD CONSTRAINT "conversation_message_conversation_id_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message" ADD CONSTRAINT "conversation_message_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message" ADD CONSTRAINT "conversation_message_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message" ADD CONSTRAINT "conversation_message_ai_generation_id_ai_generations_id_fk" FOREIGN KEY ("ai_generation_id") REFERENCES "public"."ai_generations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message_attachment" ADD CONSTRAINT "conversation_message_attachment_conversation_id_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message_attachment" ADD CONSTRAINT "conversation_message_attachment_conversation_message_id_conversation_message_id_fk" FOREIGN KEY ("conversation_message_id") REFERENCES "public"."conversation_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message_attachment" ADD CONSTRAINT "conversation_message_attachment_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message_attachment" ADD CONSTRAINT "conversation_message_attachment_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message_attachment" ADD CONSTRAINT "conversation_message_attachment_storage_object_id_storage_object_id_fk" FOREIGN KEY ("storage_object_id") REFERENCES "public"."storage_object"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message_citation" ADD CONSTRAINT "conversation_message_citation_conversation_id_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message_citation" ADD CONSTRAINT "conversation_message_citation_conversation_message_id_conversation_message_id_fk" FOREIGN KEY ("conversation_message_id") REFERENCES "public"."conversation_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message_citation" ADD CONSTRAINT "conversation_message_citation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message_citation" ADD CONSTRAINT "conversation_message_citation_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message_citation" ADD CONSTRAINT "conversation_message_citation_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message_citation" ADD CONSTRAINT "conversation_message_citation_document_chunk_id_document_chunk_id_fk" FOREIGN KEY ("document_chunk_id") REFERENCES "public"."document_chunk"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_message_citation" ADD CONSTRAINT "conversation_message_citation_document_source_span_id_document_source_span_id_fk" FOREIGN KEY ("document_source_span_id") REFERENCES "public"."document_source_span"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_participant" ADD CONSTRAINT "conversation_participant_conversation_id_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_participant" ADD CONSTRAINT "conversation_participant_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_participant" ADD CONSTRAINT "conversation_participant_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_participant" ADD CONSTRAINT "conversation_participant_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_stream" ADD CONSTRAINT "conversation_stream_conversation_id_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_stream" ADD CONSTRAINT "conversation_stream_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_stream" ADD CONSTRAINT "conversation_stream_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_stream" ADD CONSTRAINT "conversation_stream_response_message_id_conversation_message_id_fk" FOREIGN KEY ("response_message_id") REFERENCES "public"."conversation_message"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_stream" ADD CONSTRAINT "conversation_stream_ai_generation_id_ai_generations_id_fk" FOREIGN KEY ("ai_generation_id") REFERENCES "public"."ai_generations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conversation_organization_created_at_idx" ON "conversation" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "conversation_owner_user_created_at_idx" ON "conversation" USING btree ("owner_user_id","created_at");--> statement-breakpoint
CREATE INDEX "conversation_workspace_id_idx" ON "conversation" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "conversation_visibility_idx" ON "conversation" USING btree ("organization_id","visibility");--> statement-breakpoint
CREATE INDEX "conversation_forked_from_conversation_id_idx" ON "conversation" USING btree ("forked_from_conversation_id");--> statement-breakpoint
CREATE INDEX "conversation_message_conversation_created_at_idx" ON "conversation_message" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "conversation_message_organization_created_at_idx" ON "conversation_message" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "conversation_message_workspace_id_idx" ON "conversation_message" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "conversation_message_ai_generation_id_idx" ON "conversation_message" USING btree ("ai_generation_id");--> statement-breakpoint
CREATE INDEX "conversation_message_agent_run_id_idx" ON "conversation_message" USING btree ("agent_run_id");--> statement-breakpoint
CREATE INDEX "conversation_message_attachment_conversation_id_idx" ON "conversation_message_attachment" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "conversation_message_attachment_message_id_idx" ON "conversation_message_attachment" USING btree ("conversation_message_id");--> statement-breakpoint
CREATE INDEX "conversation_message_attachment_organization_id_idx" ON "conversation_message_attachment" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "conversation_message_attachment_workspace_id_idx" ON "conversation_message_attachment" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "conversation_message_attachment_storage_object_id_idx" ON "conversation_message_attachment" USING btree ("storage_object_id");--> statement-breakpoint
CREATE INDEX "conversation_message_attachment_resource_idx" ON "conversation_message_attachment" USING btree ("resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "conversation_message_citation_conversation_id_idx" ON "conversation_message_citation" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "conversation_message_citation_message_id_idx" ON "conversation_message_citation" USING btree ("conversation_message_id");--> statement-breakpoint
CREATE INDEX "conversation_message_citation_organization_id_idx" ON "conversation_message_citation" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "conversation_message_citation_workspace_id_idx" ON "conversation_message_citation" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "conversation_message_citation_resource_idx" ON "conversation_message_citation" USING btree ("resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "conversation_message_citation_document_id_idx" ON "conversation_message_citation" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "conversation_message_citation_document_chunk_id_idx" ON "conversation_message_citation" USING btree ("document_chunk_id");--> statement-breakpoint
CREATE INDEX "conversation_message_citation_document_source_span_id_idx" ON "conversation_message_citation" USING btree ("document_source_span_id");--> statement-breakpoint
CREATE INDEX "conversation_participant_conversation_id_idx" ON "conversation_participant" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "conversation_participant_organization_id_idx" ON "conversation_participant" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "conversation_participant_workspace_id_idx" ON "conversation_participant" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "conversation_participant_user_id_idx" ON "conversation_participant" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "conversation_participant_type_idx" ON "conversation_participant" USING btree ("conversation_id","participant_type");--> statement-breakpoint
CREATE INDEX "conversation_stream_conversation_status_idx" ON "conversation_stream" USING btree ("conversation_id","status");--> statement-breakpoint
CREATE INDEX "conversation_stream_organization_status_idx" ON "conversation_stream" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "conversation_stream_workspace_id_idx" ON "conversation_stream" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "conversation_stream_response_message_id_idx" ON "conversation_stream" USING btree ("response_message_id");--> statement-breakpoint
CREATE INDEX "conversation_stream_ai_generation_id_idx" ON "conversation_stream" USING btree ("ai_generation_id");--> statement-breakpoint
CREATE INDEX "conversation_stream_agent_run_id_idx" ON "conversation_stream" USING btree ("agent_run_id");
--> statement-breakpoint
CREATE TRIGGER conversation_set_updated_at
BEFORE UPDATE ON "conversation"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER conversation_stream_set_updated_at
BEFORE UPDATE ON "conversation_stream"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
