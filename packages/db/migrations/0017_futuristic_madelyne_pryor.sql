ALTER TABLE "ingress_rate_limit" ADD COLUMN "window_expires_at" bigint;--> statement-breakpoint
UPDATE "ingress_rate_limit"
SET "window_expires_at" = "window_started_at" + 60000;--> statement-breakpoint
ALTER TABLE "ingress_rate_limit" ALTER COLUMN "window_expires_at" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "ingress_rate_limit_window_expires_at_idx" ON "ingress_rate_limit" USING btree ("window_expires_at");
