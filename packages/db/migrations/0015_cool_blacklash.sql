ALTER TABLE "billing_checkout_session" ADD COLUMN "provider_attempt_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "billing_checkout_session" ADD COLUMN "pending_hosted_claim_authoritative" boolean DEFAULT true NOT NULL;--> statement-breakpoint
WITH "ranked_pending_hosted_checkout" AS (
	SELECT
		"id",
		row_number() OVER (
			PARTITION BY "organization_id", "provider"
			ORDER BY "created_at" DESC, "id" DESC
		) AS "claim_rank"
	FROM "billing_checkout_session"
	WHERE "status" = 'pending'
		AND "metadata_json" ->> 'checkoutUrlRequested' = 'true'
)
UPDATE "billing_checkout_session"
SET "pending_hosted_claim_authoritative" = false
FROM "ranked_pending_hosted_checkout"
WHERE "billing_checkout_session"."id" = "ranked_pending_hosted_checkout"."id"
	AND "ranked_pending_hosted_checkout"."claim_rank" > 1;--> statement-breakpoint
CREATE UNIQUE INDEX "billing_checkout_session_pending_hosted_organization_provider_unique" ON "billing_checkout_session" USING btree ("organization_id","provider") WHERE "billing_checkout_session"."status" = 'pending' and "billing_checkout_session"."pending_hosted_claim_authoritative" = true and "billing_checkout_session"."metadata_json" ->> 'checkoutUrlRequested' = 'true';
