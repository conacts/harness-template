CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS account_set_updated_at ON "account";
--> statement-breakpoint
CREATE TRIGGER account_set_updated_at
BEFORE UPDATE ON "account"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS agent_approval_request_set_updated_at ON "agent_approval_request";
--> statement-breakpoint
CREATE TRIGGER agent_approval_request_set_updated_at
BEFORE UPDATE ON "agent_approval_request"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS agent_profile_set_updated_at ON "agent_profile";
--> statement-breakpoint
CREATE TRIGGER agent_profile_set_updated_at
BEFORE UPDATE ON "agent_profile"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS agent_run_set_updated_at ON "agent_run";
--> statement-breakpoint
CREATE TRIGGER agent_run_set_updated_at
BEFORE UPDATE ON "agent_run"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS agent_tool_invocation_set_updated_at ON "agent_tool_invocation";
--> statement-breakpoint
CREATE TRIGGER agent_tool_invocation_set_updated_at
BEFORE UPDATE ON "agent_tool_invocation"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS ai_generations_set_updated_at ON "ai_generations";
--> statement-breakpoint
CREATE TRIGGER ai_generations_set_updated_at
BEFORE UPDATE ON "ai_generations"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS apikey_set_updated_at ON "apikey";
--> statement-breakpoint
CREATE TRIGGER apikey_set_updated_at
BEFORE UPDATE ON "apikey"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS chat_set_updated_at ON "chat";
--> statement-breakpoint
CREATE TRIGGER chat_set_updated_at
BEFORE UPDATE ON "chat"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS chat_stream_set_updated_at ON "chat_stream";
--> statement-breakpoint
CREATE TRIGGER chat_stream_set_updated_at
BEFORE UPDATE ON "chat_stream"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS document_set_updated_at ON "document";
--> statement-breakpoint
CREATE TRIGGER document_set_updated_at
BEFORE UPDATE ON "document"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS document_parse_run_set_updated_at ON "document_parse_run";
--> statement-breakpoint
CREATE TRIGGER document_parse_run_set_updated_at
BEFORE UPDATE ON "document_parse_run"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS organization_set_updated_at ON "organization";
--> statement-breakpoint
CREATE TRIGGER organization_set_updated_at
BEFORE UPDATE ON "organization"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS session_set_updated_at ON "session";
--> statement-breakpoint
CREATE TRIGGER session_set_updated_at
BEFORE UPDATE ON "session"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS storage_object_set_updated_at ON "storage_object";
--> statement-breakpoint
CREATE TRIGGER storage_object_set_updated_at
BEFORE UPDATE ON "storage_object"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS user_set_updated_at ON "user";
--> statement-breakpoint
CREATE TRIGGER user_set_updated_at
BEFORE UPDATE ON "user"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS verification_set_updated_at ON "verification";
--> statement-breakpoint
CREATE TRIGGER verification_set_updated_at
BEFORE UPDATE ON "verification"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS workspace_set_updated_at ON "workspace";
--> statement-breakpoint
CREATE TRIGGER workspace_set_updated_at
BEFORE UPDATE ON "workspace"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
