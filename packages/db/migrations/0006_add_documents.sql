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
CREATE UNIQUE INDEX "document_version_document_id_number_unique" ON "document_version" USING btree ("document_id","version_number");
--> statement-breakpoint
CREATE TRIGGER document_set_updated_at
BEFORE UPDATE ON "document"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER document_parse_run_set_updated_at
BEFORE UPDATE ON "document_parse_run"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
