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
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "storage_object" ADD CONSTRAINT "storage_object_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storage_object" ADD CONSTRAINT "storage_object_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "storage_object_owner_idx" ON "storage_object" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "storage_object_organization_id_idx" ON "storage_object" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "storage_object_created_by_user_id_idx" ON "storage_object" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE INDEX "storage_object_status_idx" ON "storage_object" USING btree ("status");--> statement-breakpoint
CREATE INDEX "storage_object_purpose_idx" ON "storage_object" USING btree ("purpose");--> statement-breakpoint
CREATE UNIQUE INDEX "storage_object_provider_bucket_key_unique" ON "storage_object" USING btree ("provider","bucket","object_key");--> statement-breakpoint
CREATE TRIGGER storage_object_set_updated_at
BEFORE UPDATE ON "storage_object"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
