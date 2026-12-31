-- Defence in depth for Supabase:
-- 1) The "afsl" schema is not exposed by the Data API, but revoke anyway.
REVOKE ALL ON SCHEMA afsl FROM anon, authenticated;--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA afsl FROM anon, authenticated;--> statement-breakpoint
REVOKE ALL ON ALL SEQUENCES IN SCHEMA afsl FROM anon, authenticated;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA afsl REVOKE ALL ON TABLES FROM anon, authenticated;--> statement-breakpoint
-- 2) RLS on with no policies = deny-all for every role except the table owner (the app server).
ALTER TABLE afsl.users ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE afsl.sessions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE afsl.login_attempts ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE afsl.branch_mappings ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE afsl.submissions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE afsl.petty_cash_items ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE afsl.attachments ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE afsl.resubmit_requests ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE afsl.audit_log ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- 3) Audit log is append-only.
CREATE OR REPLACE FUNCTION afsl.audit_log_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$;--> statement-breakpoint
CREATE TRIGGER audit_log_no_update BEFORE UPDATE OR DELETE ON afsl.audit_log
  FOR EACH ROW EXECUTE FUNCTION afsl.audit_log_immutable();
