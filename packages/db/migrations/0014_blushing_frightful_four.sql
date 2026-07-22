ALTER TABLE "storage_object" ADD COLUMN "upload_settled_at" timestamp with time zone;--> statement-breakpoint
UPDATE "storage_object"
SET "upload_settled_at" = CURRENT_TIMESTAMP
WHERE "upload_attempted_at" IS NOT NULL;
