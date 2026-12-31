-- The audit log stays append-only, with one exception: when a user is removed, Postgres clears
-- actor_id on their rows (ON DELETE SET NULL). That update is allowed only if nothing else in the
-- row changes; actor_name still records who did it. Without this, nobody who ever signed in could be removed.
CREATE OR REPLACE FUNCTION afsl.audit_log_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.actor_id IS NOT NULL
     AND NEW.actor_id IS NULL
     AND (to_jsonb(NEW) - 'actor_id') = (to_jsonb(OLD) - 'actor_id') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$;
