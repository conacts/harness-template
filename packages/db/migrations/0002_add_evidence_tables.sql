CREATE TABLE "evidence_citation" (
	"id" text PRIMARY KEY NOT NULL,
	"evidence_claim_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"document_id" text NOT NULL,
	"document_version_id" text NOT NULL,
	"document_chunk_id" text NOT NULL,
	"document_source_span_id" text,
	"ai_generation_id" text,
	"relation" text NOT NULL,
	"quote_text" text,
	"quote_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidence_citation_relation_check" CHECK ("evidence_citation"."relation" in ('supports', 'contradicts', 'related')),
	CONSTRAINT "evidence_citation_quote_text_check" CHECK ("evidence_citation"."quote_text" is null or length(trim("evidence_citation"."quote_text")) > 0),
	CONSTRAINT "evidence_citation_quote_hash_check" CHECK ("evidence_citation"."quote_hash" is null or length(trim("evidence_citation"."quote_hash")) > 0),
	CONSTRAINT "evidence_citation_quote_hash_required_check" CHECK ("evidence_citation"."quote_text" is null or "evidence_citation"."quote_hash" is not null)
);
--> statement-breakpoint
CREATE TABLE "evidence_claim" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"workspace_id" text,
	"created_by_user_id" text,
	"source_resource_type" text,
	"source_resource_id" text,
	"ai_generation_id" text,
	"claim_key" text,
	"claim_text" text NOT NULL,
	"support_status" text DEFAULT 'unassessed' NOT NULL,
	"confidence_score" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidence_claim_text_check" CHECK (length(trim("evidence_claim"."claim_text")) > 0),
	CONSTRAINT "evidence_claim_support_status_check" CHECK ("evidence_claim"."support_status" in ('unassessed', 'supported', 'partially_supported', 'unsupported', 'contradicted')),
	CONSTRAINT "evidence_claim_confidence_score_check" CHECK ("evidence_claim"."confidence_score" is null or ("evidence_claim"."confidence_score" >= 0 and "evidence_claim"."confidence_score" <= 100)),
	CONSTRAINT "evidence_claim_source_resource_pair_check" CHECK (("evidence_claim"."source_resource_type" is null and "evidence_claim"."source_resource_id" is null) or ("evidence_claim"."source_resource_type" is not null and "evidence_claim"."source_resource_id" is not null)),
	CONSTRAINT "evidence_claim_source_resource_type_check" CHECK ("evidence_claim"."source_resource_type" is null or length(trim("evidence_claim"."source_resource_type")) > 0),
	CONSTRAINT "evidence_claim_source_resource_id_check" CHECK ("evidence_claim"."source_resource_id" is null or length(trim("evidence_claim"."source_resource_id")) > 0),
	CONSTRAINT "evidence_claim_key_check" CHECK ("evidence_claim"."claim_key" is null or length(trim("evidence_claim"."claim_key")) > 0)
);
--> statement-breakpoint
ALTER TABLE "evidence_citation" ADD CONSTRAINT "evidence_citation_evidence_claim_id_evidence_claim_id_fk" FOREIGN KEY ("evidence_claim_id") REFERENCES "public"."evidence_claim"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_citation" ADD CONSTRAINT "evidence_citation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_citation" ADD CONSTRAINT "evidence_citation_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_citation" ADD CONSTRAINT "evidence_citation_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_citation" ADD CONSTRAINT "evidence_citation_document_version_id_document_version_id_fk" FOREIGN KEY ("document_version_id") REFERENCES "public"."document_version"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_citation" ADD CONSTRAINT "evidence_citation_document_chunk_id_document_chunk_id_fk" FOREIGN KEY ("document_chunk_id") REFERENCES "public"."document_chunk"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_citation" ADD CONSTRAINT "evidence_citation_document_source_span_id_document_source_span_id_fk" FOREIGN KEY ("document_source_span_id") REFERENCES "public"."document_source_span"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_citation" ADD CONSTRAINT "evidence_citation_ai_generation_id_ai_generations_id_fk" FOREIGN KEY ("ai_generation_id") REFERENCES "public"."ai_generations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_claim" ADD CONSTRAINT "evidence_claim_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_claim" ADD CONSTRAINT "evidence_claim_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_claim" ADD CONSTRAINT "evidence_claim_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_claim" ADD CONSTRAINT "evidence_claim_ai_generation_id_ai_generations_id_fk" FOREIGN KEY ("ai_generation_id") REFERENCES "public"."ai_generations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "evidence_citation_claim_id_idx" ON "evidence_citation" USING btree ("evidence_claim_id");--> statement-breakpoint
CREATE INDEX "evidence_citation_organization_created_at_idx" ON "evidence_citation" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "evidence_citation_workspace_id_idx" ON "evidence_citation" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "evidence_citation_document_id_idx" ON "evidence_citation" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "evidence_citation_document_version_id_idx" ON "evidence_citation" USING btree ("document_version_id");--> statement-breakpoint
CREATE INDEX "evidence_citation_document_chunk_id_idx" ON "evidence_citation" USING btree ("document_chunk_id");--> statement-breakpoint
CREATE INDEX "evidence_citation_document_source_span_id_idx" ON "evidence_citation" USING btree ("document_source_span_id");--> statement-breakpoint
CREATE INDEX "evidence_citation_ai_generation_id_idx" ON "evidence_citation" USING btree ("ai_generation_id");--> statement-breakpoint
CREATE INDEX "evidence_citation_relation_idx" ON "evidence_citation" USING btree ("organization_id","relation");--> statement-breakpoint
CREATE UNIQUE INDEX "evidence_citation_claim_source_relation_unique" ON "evidence_citation" USING btree ("evidence_claim_id","document_chunk_id","document_source_span_id","relation");--> statement-breakpoint
CREATE INDEX "evidence_claim_organization_created_at_idx" ON "evidence_claim" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "evidence_claim_organization_support_status_idx" ON "evidence_claim" USING btree ("organization_id","support_status");--> statement-breakpoint
CREATE INDEX "evidence_claim_workspace_id_idx" ON "evidence_claim" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "evidence_claim_created_by_user_id_idx" ON "evidence_claim" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE INDEX "evidence_claim_ai_generation_id_idx" ON "evidence_claim" USING btree ("ai_generation_id");--> statement-breakpoint
CREATE INDEX "evidence_claim_source_resource_idx" ON "evidence_claim" USING btree ("organization_id","source_resource_type","source_resource_id");--> statement-breakpoint
CREATE UNIQUE INDEX "evidence_claim_source_key_unique" ON "evidence_claim" USING btree ("organization_id","source_resource_type","source_resource_id","claim_key");--> statement-breakpoint
DROP TRIGGER IF EXISTS evidence_claim_set_updated_at ON "evidence_claim";--> statement-breakpoint
CREATE TRIGGER evidence_claim_set_updated_at
BEFORE UPDATE ON "evidence_claim"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
