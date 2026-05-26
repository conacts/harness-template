CREATE TABLE "connector_connection" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"display_name" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"credential_ref_type" text NOT NULL,
	"credential_ref_id" text NOT NULL,
	"external_account_id" text,
	"health_status" text DEFAULT 'unknown' NOT NULL,
	"health_message" text,
	"last_health_checked_at" timestamp with time zone,
	"metadata_json" jsonb,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connector_connection_provider_id_check" CHECK ("connector_connection"."provider_id" in ('mock', 'google_drive')),
	CONSTRAINT "connector_connection_status_check" CHECK ("connector_connection"."status" in ('pending', 'active', 'unhealthy', 'disabled', 'deleted')),
	CONSTRAINT "connector_connection_credential_ref_type_check" CHECK ("connector_connection"."credential_ref_type" in ('better_auth_account', 'credential_vault', 'test_fixture')),
	CONSTRAINT "connector_connection_health_status_check" CHECK ("connector_connection"."health_status" in ('unknown', 'healthy', 'unhealthy')),
	CONSTRAINT "connector_connection_display_name_check" CHECK (length(trim("connector_connection"."display_name")) > 0),
	CONSTRAINT "connector_connection_credential_ref_id_check" CHECK (length(trim("connector_connection"."credential_ref_id")) > 0),
	CONSTRAINT "connector_connection_external_account_id_check" CHECK ("connector_connection"."external_account_id" is null or length(trim("connector_connection"."external_account_id")) > 0),
	CONSTRAINT "connector_connection_health_message_check" CHECK ("connector_connection"."health_message" is null or length(trim("connector_connection"."health_message")) > 0),
	CONSTRAINT "connector_connection_metadata_json_check" CHECK ("connector_connection"."metadata_json" is null or jsonb_typeof("connector_connection"."metadata_json") = 'object')
);
--> statement-breakpoint
CREATE TABLE "connector_external_artifact" (
	"id" text PRIMARY KEY NOT NULL,
	"external_resource_id" text NOT NULL,
	"connection_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"sync_job_id" text,
	"kind" text NOT NULL,
	"status" text DEFAULT 'available' NOT NULL,
	"content_type" text NOT NULL,
	"original_filename" text,
	"byte_size" bigint DEFAULT 0 NOT NULL,
	"checksum_sha256" text,
	"provider_version" text,
	"error_code" text,
	"error_message" text,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connector_external_artifact_provider_id_check" CHECK ("connector_external_artifact"."provider_id" in ('mock', 'google_drive')),
	CONSTRAINT "connector_external_artifact_kind_check" CHECK ("connector_external_artifact"."kind" in ('source', 'export', 'metadata')),
	CONSTRAINT "connector_external_artifact_status_check" CHECK ("connector_external_artifact"."status" in ('available', 'failed', 'deleted')),
	CONSTRAINT "connector_external_artifact_content_type_check" CHECK (length(trim("connector_external_artifact"."content_type")) > 0),
	CONSTRAINT "connector_external_artifact_original_filename_check" CHECK ("connector_external_artifact"."original_filename" is null or length(trim("connector_external_artifact"."original_filename")) > 0),
	CONSTRAINT "connector_external_artifact_byte_size_check" CHECK ("connector_external_artifact"."byte_size" >= 0),
	CONSTRAINT "connector_external_artifact_checksum_sha256_check" CHECK ("connector_external_artifact"."checksum_sha256" is null or length(trim("connector_external_artifact"."checksum_sha256")) > 0),
	CONSTRAINT "connector_external_artifact_provider_version_check" CHECK ("connector_external_artifact"."provider_version" is null or length(trim("connector_external_artifact"."provider_version")) > 0),
	CONSTRAINT "connector_external_artifact_error_code_check" CHECK ("connector_external_artifact"."error_code" is null or length(trim("connector_external_artifact"."error_code")) > 0),
	CONSTRAINT "connector_external_artifact_error_message_check" CHECK ("connector_external_artifact"."error_message" is null or length(trim("connector_external_artifact"."error_message")) > 0),
	CONSTRAINT "connector_external_artifact_metadata_json_check" CHECK ("connector_external_artifact"."metadata_json" is null or jsonb_typeof("connector_external_artifact"."metadata_json") = 'object'),
	CONSTRAINT "connector_external_artifact_failed_error_check" CHECK ("connector_external_artifact"."status" <> 'failed' or "connector_external_artifact"."error_message" is not null)
);
--> statement-breakpoint
CREATE TABLE "connector_external_resource" (
	"id" text PRIMARY KEY NOT NULL,
	"connection_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"provider_resource_id" text NOT NULL,
	"resource_type" text NOT NULL,
	"display_name" text NOT NULL,
	"mime_type" text,
	"parent_provider_resource_id" text,
	"web_url" text,
	"checksum_sha256" text,
	"provider_version" text,
	"byte_size" bigint,
	"status" text DEFAULT 'active' NOT NULL,
	"provider_modified_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connector_external_resource_provider_id_check" CHECK ("connector_external_resource"."provider_id" in ('mock', 'google_drive')),
	CONSTRAINT "connector_external_resource_status_check" CHECK ("connector_external_resource"."status" in ('active', 'deleted', 'unavailable')),
	CONSTRAINT "connector_external_resource_provider_resource_id_check" CHECK (length(trim("connector_external_resource"."provider_resource_id")) > 0),
	CONSTRAINT "connector_external_resource_resource_type_check" CHECK (length(trim("connector_external_resource"."resource_type")) > 0),
	CONSTRAINT "connector_external_resource_display_name_check" CHECK (length(trim("connector_external_resource"."display_name")) > 0),
	CONSTRAINT "connector_external_resource_mime_type_check" CHECK ("connector_external_resource"."mime_type" is null or length(trim("connector_external_resource"."mime_type")) > 0),
	CONSTRAINT "connector_external_resource_parent_provider_resource_id_check" CHECK ("connector_external_resource"."parent_provider_resource_id" is null or length(trim("connector_external_resource"."parent_provider_resource_id")) > 0),
	CONSTRAINT "connector_external_resource_web_url_check" CHECK ("connector_external_resource"."web_url" is null or length(trim("connector_external_resource"."web_url")) > 0),
	CONSTRAINT "connector_external_resource_checksum_sha256_check" CHECK ("connector_external_resource"."checksum_sha256" is null or length(trim("connector_external_resource"."checksum_sha256")) > 0),
	CONSTRAINT "connector_external_resource_provider_version_check" CHECK ("connector_external_resource"."provider_version" is null or length(trim("connector_external_resource"."provider_version")) > 0),
	CONSTRAINT "connector_external_resource_byte_size_check" CHECK ("connector_external_resource"."byte_size" is null or "connector_external_resource"."byte_size" >= 0),
	CONSTRAINT "connector_external_resource_metadata_json_check" CHECK ("connector_external_resource"."metadata_json" is null or jsonb_typeof("connector_external_resource"."metadata_json") = 'object')
);
--> statement-breakpoint
CREATE TABLE "connector_sync_cursor" (
	"id" text PRIMARY KEY NOT NULL,
	"connection_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"cursor_key" text NOT NULL,
	"cursor_value_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connector_sync_cursor_provider_id_check" CHECK ("connector_sync_cursor"."provider_id" in ('mock', 'google_drive')),
	CONSTRAINT "connector_sync_cursor_key_check" CHECK (length(trim("connector_sync_cursor"."cursor_key")) > 0),
	CONSTRAINT "connector_sync_cursor_value_json_check" CHECK ("connector_sync_cursor"."cursor_value_json" is null or jsonb_typeof("connector_sync_cursor"."cursor_value_json") = 'object')
);
--> statement-breakpoint
CREATE TABLE "connector_sync_job" (
	"id" text PRIMARY KEY NOT NULL,
	"connection_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"mode" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"cursor_key" text,
	"resource_count" integer DEFAULT 0 NOT NULL,
	"artifact_count" integer DEFAULT 0 NOT NULL,
	"error_code" text,
	"error_message" text,
	"metadata_json" jsonb,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"canceled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connector_sync_job_provider_id_check" CHECK ("connector_sync_job"."provider_id" in ('mock', 'google_drive')),
	CONSTRAINT "connector_sync_job_mode_check" CHECK ("connector_sync_job"."mode" in ('incremental', 'full')),
	CONSTRAINT "connector_sync_job_status_check" CHECK ("connector_sync_job"."status" in ('running', 'completed', 'failed', 'canceled')),
	CONSTRAINT "connector_sync_job_cursor_key_check" CHECK ("connector_sync_job"."cursor_key" is null or length(trim("connector_sync_job"."cursor_key")) > 0),
	CONSTRAINT "connector_sync_job_resource_count_check" CHECK ("connector_sync_job"."resource_count" >= 0),
	CONSTRAINT "connector_sync_job_artifact_count_check" CHECK ("connector_sync_job"."artifact_count" >= 0),
	CONSTRAINT "connector_sync_job_error_code_check" CHECK ("connector_sync_job"."error_code" is null or length(trim("connector_sync_job"."error_code")) > 0),
	CONSTRAINT "connector_sync_job_error_message_check" CHECK ("connector_sync_job"."error_message" is null or length(trim("connector_sync_job"."error_message")) > 0),
	CONSTRAINT "connector_sync_job_metadata_json_check" CHECK ("connector_sync_job"."metadata_json" is null or jsonb_typeof("connector_sync_job"."metadata_json") = 'object'),
	CONSTRAINT "connector_sync_job_status_timestamps_check" CHECK (("connector_sync_job"."status" = 'running' and "connector_sync_job"."completed_at" is null and "connector_sync_job"."failed_at" is null and "connector_sync_job"."canceled_at" is null) or ("connector_sync_job"."status" = 'completed' and "connector_sync_job"."completed_at" is not null and "connector_sync_job"."failed_at" is null and "connector_sync_job"."canceled_at" is null) or ("connector_sync_job"."status" = 'failed' and "connector_sync_job"."failed_at" is not null and "connector_sync_job"."completed_at" is null and "connector_sync_job"."canceled_at" is null) or ("connector_sync_job"."status" = 'canceled' and "connector_sync_job"."canceled_at" is not null and "connector_sync_job"."completed_at" is null and "connector_sync_job"."failed_at" is null)),
	CONSTRAINT "connector_sync_job_failed_error_check" CHECK ("connector_sync_job"."status" <> 'failed' or "connector_sync_job"."error_message" is not null)
);
--> statement-breakpoint
ALTER TABLE "connector_connection" ADD CONSTRAINT "connector_connection_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_connection" ADD CONSTRAINT "connector_connection_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_external_artifact" ADD CONSTRAINT "connector_external_artifact_external_resource_id_connector_external_resource_id_fk" FOREIGN KEY ("external_resource_id") REFERENCES "public"."connector_external_resource"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_external_artifact" ADD CONSTRAINT "connector_external_artifact_connection_id_connector_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."connector_connection"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_external_artifact" ADD CONSTRAINT "connector_external_artifact_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_external_artifact" ADD CONSTRAINT "connector_external_artifact_sync_job_id_connector_sync_job_id_fk" FOREIGN KEY ("sync_job_id") REFERENCES "public"."connector_sync_job"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_external_resource" ADD CONSTRAINT "connector_external_resource_connection_id_connector_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."connector_connection"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_external_resource" ADD CONSTRAINT "connector_external_resource_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_sync_cursor" ADD CONSTRAINT "connector_sync_cursor_connection_id_connector_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."connector_connection"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_sync_cursor" ADD CONSTRAINT "connector_sync_cursor_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_sync_job" ADD CONSTRAINT "connector_sync_job_connection_id_connector_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."connector_connection"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_sync_job" ADD CONSTRAINT "connector_sync_job_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "connector_connection_organization_created_at_idx" ON "connector_connection" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "connector_connection_provider_status_idx" ON "connector_connection" USING btree ("organization_id","provider_id","status");--> statement-breakpoint
CREATE INDEX "connector_connection_created_by_user_id_idx" ON "connector_connection" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "connector_connection_organization_id_unique" ON "connector_connection" USING btree ("id","organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "connector_connection_credential_ref_unique" ON "connector_connection" USING btree ("organization_id","provider_id","credential_ref_type","credential_ref_id");--> statement-breakpoint
CREATE INDEX "connector_external_artifact_resource_idx" ON "connector_external_artifact" USING btree ("external_resource_id");--> statement-breakpoint
CREATE INDEX "connector_external_artifact_connection_idx" ON "connector_external_artifact" USING btree ("connection_id","created_at");--> statement-breakpoint
CREATE INDEX "connector_external_artifact_organization_status_idx" ON "connector_external_artifact" USING btree ("organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX "connector_external_artifact_sync_job_idx" ON "connector_external_artifact" USING btree ("sync_job_id");--> statement-breakpoint
CREATE INDEX "connector_external_artifact_provider_idx" ON "connector_external_artifact" USING btree ("organization_id","provider_id");--> statement-breakpoint
CREATE INDEX "connector_external_resource_organization_status_idx" ON "connector_external_resource" USING btree ("organization_id","status","updated_at");--> statement-breakpoint
CREATE INDEX "connector_external_resource_connection_status_idx" ON "connector_external_resource" USING btree ("connection_id","status");--> statement-breakpoint
CREATE INDEX "connector_external_resource_provider_idx" ON "connector_external_resource" USING btree ("organization_id","provider_id","provider_resource_id");--> statement-breakpoint
CREATE UNIQUE INDEX "connector_external_resource_connection_provider_unique" ON "connector_external_resource" USING btree ("connection_id","provider_resource_id");--> statement-breakpoint
CREATE UNIQUE INDEX "connector_external_resource_organization_id_unique" ON "connector_external_resource" USING btree ("id","organization_id");--> statement-breakpoint
CREATE INDEX "connector_sync_cursor_organization_idx" ON "connector_sync_cursor" USING btree ("organization_id","provider_id");--> statement-breakpoint
CREATE UNIQUE INDEX "connector_sync_cursor_connection_key_unique" ON "connector_sync_cursor" USING btree ("connection_id","cursor_key");--> statement-breakpoint
CREATE INDEX "connector_sync_job_connection_status_idx" ON "connector_sync_job" USING btree ("connection_id","status");--> statement-breakpoint
CREATE INDEX "connector_sync_job_organization_status_idx" ON "connector_sync_job" USING btree ("organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX "connector_sync_job_provider_idx" ON "connector_sync_job" USING btree ("organization_id","provider_id");--> statement-breakpoint
CREATE UNIQUE INDEX "connector_sync_job_organization_id_unique" ON "connector_sync_job" USING btree ("id","organization_id");--> statement-breakpoint
DROP TRIGGER IF EXISTS connector_connection_set_updated_at ON "connector_connection";
--> statement-breakpoint
CREATE TRIGGER connector_connection_set_updated_at
BEFORE UPDATE ON "connector_connection"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS connector_external_artifact_set_updated_at ON "connector_external_artifact";
--> statement-breakpoint
CREATE TRIGGER connector_external_artifact_set_updated_at
BEFORE UPDATE ON "connector_external_artifact"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS connector_external_resource_set_updated_at ON "connector_external_resource";
--> statement-breakpoint
CREATE TRIGGER connector_external_resource_set_updated_at
BEFORE UPDATE ON "connector_external_resource"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS connector_sync_cursor_set_updated_at ON "connector_sync_cursor";
--> statement-breakpoint
CREATE TRIGGER connector_sync_cursor_set_updated_at
BEFORE UPDATE ON "connector_sync_cursor"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS connector_sync_job_set_updated_at ON "connector_sync_job";
--> statement-breakpoint
CREATE TRIGGER connector_sync_job_set_updated_at
BEFORE UPDATE ON "connector_sync_job"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
