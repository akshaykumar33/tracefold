-- Accounts belong to people, not tenants, so these tables have no workspace
-- policy. Only the web server can reach them; the worker has no access.
GRANT SELECT, INSERT, UPDATE, DELETE ON users, sessions, identities, verifications, two_factors TO tracefold_app;
--> statement-breakpoint
GRANT UPDATE (name, kind, personal_user_id), DELETE ON workspaces TO tracefold_app;
--> statement-breakpoint
GRANT DELETE ON guest_sessions TO tracefold_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (role), DELETE ON workspace_members TO tracefold_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (role, token_hash, invited_by, created_at, expires_at, accepted_at), DELETE ON invitations TO tracefold_app;
--> statement-breakpoint
-- No UPDATE or DELETE: a service cannot rewrite history.
GRANT SELECT, INSERT ON audit_events TO tracefold_app;
--> statement-breakpoint

ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY workspace_isolation ON workspace_members USING (workspace_id = current_workspace_id());
--> statement-breakpoint
CREATE POLICY workspace_isolation ON invitations USING (workspace_id = current_workspace_id());
--> statement-breakpoint
CREATE POLICY workspace_isolation ON audit_events USING (workspace_id = current_workspace_id());
--> statement-breakpoint

-- Choosing a workspace happens before one is selected, so these two lookups run
-- with the owner's rights. Each answers only about the person it is given.
CREATE FUNCTION workspaces_of(member uuid)
RETURNS TABLE (id uuid, name text, kind text, role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT w.id, w.name, w.kind, m.role
  FROM workspace_members m JOIN workspaces w ON w.id = m.workspace_id
  WHERE m.user_id = member
  ORDER BY w.kind DESC, w.name, w.id
$$;
--> statement-breakpoint
CREATE FUNCTION workspace_of_resource(resource uuid, member uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT m.workspace_id FROM workspace_members m
  WHERE m.user_id = member AND (
    EXISTS (SELECT 1 FROM analyses a WHERE a.id = resource AND a.workspace_id = m.workspace_id)
    OR EXISTS (SELECT 1 FROM refactorings r WHERE r.id = resource AND r.workspace_id = m.workspace_id)
  )
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION workspaces_of(uuid), workspace_of_resource(uuid, uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION workspaces_of(uuid), workspace_of_resource(uuid, uuid) TO tracefold_app;
--> statement-breakpoint

-- Locking the workspace makes two owners who leave at once take turns, so the
-- second one is refused. When the workspace is being deleted it is already gone
-- here, and so is the user of a personal workspace whose account is deleted.
CREATE FUNCTION keep_an_owner() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF OLD.role = 'owner' AND (TG_OP = 'DELETE' OR NEW.role <> 'owner') THEN
    PERFORM 1 FROM workspaces w
    WHERE w.id = OLD.workspace_id
      AND (w.personal_user_id IS NULL OR EXISTS (SELECT 1 FROM users WHERE id = w.personal_user_id))
    FOR NO KEY UPDATE;
    IF FOUND AND NOT EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_id = OLD.workspace_id AND role = 'owner' AND user_id <> OLD.user_id
    ) THEN
      RAISE EXCEPTION 'a workspace must keep an owner'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'workspace_members_owner_check';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
--> statement-breakpoint
CREATE TRIGGER workspace_members_owner BEFORE UPDATE OF role OR DELETE ON workspace_members
FOR EACH ROW EXECUTE FUNCTION keep_an_owner();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION run_maintenance() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  expired_jobs integer;
  recovered_jobs integer;
  erased_sources integer;
  removed_guests integer;
BEGIN
  UPDATE jobs SET status = 'EXPIRED', finished_at = now(), lease_token = NULL, lease_expires_at = NULL
  WHERE status IN ('QUEUED', 'RUNNING') AND expires_at <= now();
  GET DIAGNOSTICS expired_jobs = ROW_COUNT;

  -- A lapsed lease means the worker died or stalled. Dropping the token fences
  -- it out, so a late result from that worker is discarded.
  UPDATE jobs SET
    status = CASE WHEN attempt < max_attempts THEN 'QUEUED' ELSE 'FAILED' END,
    error = CASE WHEN attempt < max_attempts THEN NULL ELSE 'analyzer_crashed' END,
    finished_at = CASE WHEN attempt < max_attempts THEN NULL ELSE now() END,
    available_at = now() + make_interval(secs => 2 ^ attempt),
    lease_token = NULL,
    lease_expires_at = NULL
  WHERE status = 'RUNNING' AND lease_expires_at <= now();
  GET DIAGNOSTICS recovered_jobs = ROW_COUNT;

  UPDATE source_artifacts
  SET ciphertext = NULL, nonce = NULL, erased_at = now(), erased_reason = 'expired'
  WHERE erased_at IS NULL AND expires_at <= now();
  GET DIAGNOSTICS erased_sources = ROW_COUNT;

  DELETE FROM workspaces WHERE kind = 'guest' AND id IN (
    SELECT workspace_id FROM guest_sessions WHERE expires_at <= now()
  );
  GET DIAGNOSTICS removed_guests = ROW_COUNT;

  DELETE FROM idempotency_keys WHERE expires_at <= now();
  DELETE FROM sessions WHERE expires_at <= now();
  DELETE FROM verifications WHERE expires_at <= now();
  DELETE FROM invitations WHERE accepted_at IS NULL AND expires_at <= now();
  DELETE FROM rate_limits WHERE window_start < now() - interval '1 day';

  RETURN jsonb_build_object(
    'expired_jobs', expired_jobs,
    'recovered_jobs', recovered_jobs,
    'erased_sources', erased_sources,
    'removed_guests', removed_guests
  );
END $$;
