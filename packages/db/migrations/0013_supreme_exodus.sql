ALTER TABLE "storage_object" ADD COLUMN "upload_attempted_at" timestamp with time zone;--> statement-breakpoint
UPDATE "storage_object"
SET "upload_attempted_at" = CURRENT_TIMESTAMP
WHERE "status" = 'pending';
