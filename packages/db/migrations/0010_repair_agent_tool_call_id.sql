ALTER TABLE "agent_tool_invocation" ADD COLUMN IF NOT EXISTS "tool_call_id" text;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'agent_tool_invocation_tool_call_id_check'
  ) THEN
    ALTER TABLE "agent_tool_invocation"
      ADD CONSTRAINT "agent_tool_invocation_tool_call_id_check"
      CHECK ("agent_tool_invocation"."tool_call_id" is null or length(trim("agent_tool_invocation"."tool_call_id")) > 0);
  END IF;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "agent_tool_invocation_run_tool_call_unique"
ON "agent_tool_invocation" USING btree ("agent_run_id","tool_call_id");
