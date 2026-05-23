CREATE TABLE "export_artifact" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"created_by_user_id" text,
	"source_resource_type" text NOT NULL,
	"source_resource_id" text NOT NULL,
	"format" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"title" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"storage_object_id" text,
	"checksum_sha256" text,
	"byte_size" bigint,
	"metadata_json" jsonb,
	"error_code" text,
	"error_message" text,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "export_artifact_format_check" CHECK ("export_artifact"."format" in ('json', 'markdown')),
	CONSTRAINT "export_artifact_status_check" CHECK ("export_artifact"."status" in ('pending', 'completed', 'failed')),
	CONSTRAINT "export_artifact_source_resource_type_check" CHECK (length(trim("export_artifact"."source_resource_type")) > 0),
	CONSTRAINT "export_artifact_source_resource_id_check" CHECK (length(trim("export_artifact"."source_resource_id")) > 0),
	CONSTRAINT "export_artifact_title_check" CHECK (length(trim("export_artifact"."title")) > 0),
	CONSTRAINT "export_artifact_file_name_check" CHECK (length(trim("export_artifact"."file_name")) > 0),
	CONSTRAINT "export_artifact_mime_type_check" CHECK (length(trim("export_artifact"."mime_type")) > 0),
	CONSTRAINT "export_artifact_checksum_sha256_check" CHECK ("export_artifact"."checksum_sha256" is null or length(trim("export_artifact"."checksum_sha256")) > 0),
	CONSTRAINT "export_artifact_byte_size_check" CHECK ("export_artifact"."byte_size" is null or "export_artifact"."byte_size" >= 0),
	CONSTRAINT "export_artifact_metadata_json_check" CHECK ("export_artifact"."metadata_json" is null or jsonb_typeof("export_artifact"."metadata_json") = 'object'),
	CONSTRAINT "export_artifact_error_code_check" CHECK ("export_artifact"."error_code" is null or length(trim("export_artifact"."error_code")) > 0),
	CONSTRAINT "export_artifact_error_message_check" CHECK ("export_artifact"."error_message" is null or length(trim("export_artifact"."error_message")) > 0),
	CONSTRAINT "export_artifact_status_timestamps_check" CHECK (("export_artifact"."status" = 'pending' and "export_artifact"."completed_at" is null and "export_artifact"."failed_at" is null) or ("export_artifact"."status" = 'completed' and "export_artifact"."completed_at" is not null and "export_artifact"."failed_at" is null) or ("export_artifact"."status" = 'failed' and "export_artifact"."failed_at" is not null and "export_artifact"."completed_at" is null)),
	CONSTRAINT "export_artifact_completed_storage_check" CHECK ("export_artifact"."status" <> 'completed' or "export_artifact"."storage_object_id" is not null),
	CONSTRAINT "export_artifact_failed_error_check" CHECK ("export_artifact"."status" <> 'failed' or "export_artifact"."error_message" is not null)
);
--> statement-breakpoint
ALTER TABLE "export_artifact" ADD CONSTRAINT "export_artifact_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_artifact" ADD CONSTRAINT "export_artifact_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_artifact" ADD CONSTRAINT "export_artifact_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_artifact" ADD CONSTRAINT "export_artifact_storage_object_id_storage_object_id_fk" FOREIGN KEY ("storage_object_id") REFERENCES "public"."storage_object"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "export_artifact_organization_created_at_idx" ON "export_artifact" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "export_artifact_organization_status_idx" ON "export_artifact" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "export_artifact_workspace_id_idx" ON "export_artifact" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "export_artifact_created_by_user_id_idx" ON "export_artifact" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE INDEX "export_artifact_storage_object_id_idx" ON "export_artifact" USING btree ("storage_object_id");--> statement-breakpoint
CREATE INDEX "export_artifact_source_resource_idx" ON "export_artifact" USING btree ("organization_id","source_resource_type","source_resource_id");--> statement-breakpoint
DROP TRIGGER IF EXISTS export_artifact_set_updated_at ON "export_artifact";--> statement-breakpoint
CREATE TRIGGER export_artifact_set_updated_at
BEFORE UPDATE ON "export_artifact"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
