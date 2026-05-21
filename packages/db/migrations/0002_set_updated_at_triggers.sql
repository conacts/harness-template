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
CREATE TRIGGER account_set_updated_at
BEFORE UPDATE ON "account"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER apikey_set_updated_at
BEFORE UPDATE ON "apikey"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER organization_set_updated_at
BEFORE UPDATE ON "organization"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER workspace_set_updated_at
BEFORE UPDATE ON "workspace"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER session_set_updated_at
BEFORE UPDATE ON "session"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER user_set_updated_at
BEFORE UPDATE ON "user"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER verification_set_updated_at
BEFORE UPDATE ON "verification"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
