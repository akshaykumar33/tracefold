-- Privileges, tenant isolation and invariants that must hold no matter which
-- program is writing. The roles themselves are created by infrastructure.

GRANT USAGE ON SCHEMA public TO tracefold_app, tracefold_worker;
--> statement-breakpoint
GRANT SELECT, INSERT ON workspaces, guest_sessions, analyses TO tracefold_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (ciphertext, nonce, erased_at, erased_reason) ON source_artifacts TO tracefold_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (status, lease_token, lease_expires_at, finished_at) ON jobs TO tracefold_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (decision, decided_at) ON refactorings TO tracefold_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON idempotency_keys TO tracefold_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (hits) ON rate_limits TO tracefold_app;
--> statement-breakpoint
GRANT SELECT, UPDATE (status, attempt, lease_token, lease_expires_at, available_at, error, started_at, finished_at) ON jobs TO tracefold_worker;
--> statement-breakpoint
GRANT SELECT, INSERT ON source_artifacts TO tracefold_worker;
--> statement-breakpoint
GRANT SELECT, UPDATE (report) ON analyses TO tracefold_worker;
--> statement-breakpoint
GRANT SELECT, UPDATE (result, output_artifact_id) ON refactorings TO tracefold_worker;
--> statement-breakpoint

-- Null when no workspace has been selected, and comparing with null matches no
-- rows, so a query that forgets its scope returns nothing.
CREATE FUNCTION current_workspace_id() RETURNS uuid
LANGUAGE sql STABLE
RETURN nullif(current_setting('app.workspace_id', true), '')::uuid;
--> statement-breakpoint

ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE source_artifacts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE analyses ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE refactorings ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY workspace_isolation ON workspaces USING (id = current_workspace_id());
--> statement-breakpoint
CREATE POLICY workspace_isolation ON source_artifacts USING (workspace_id = current_workspace_id());
--> statement-breakpoint
CREATE POLICY workspace_isolation ON jobs TO tracefold_app USING (workspace_id = current_workspace_id());
--> statement-breakpoint
-- The worker must see every tenant's queue entries to claim one. Entries hold
-- no customer content; reading that still requires the workspace scope.
CREATE POLICY worker_queue_access ON jobs TO tracefold_worker USING (true);
--> statement-breakpoint
CREATE POLICY workspace_isolation ON analyses USING (workspace_id = current_workspace_id());
--> statement-breakpoint
CREATE POLICY workspace_isolation ON refactorings USING (workspace_id = current_workspace_id());
--> statement-breakpoint
CREATE POLICY workspace_isolation ON idempotency_keys USING (workspace_id = current_workspace_id());
--> statement-breakpoint

CREATE FUNCTION enforce_job_transition() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'QUEUED' THEN
      RAISE EXCEPTION 'a job must start as QUEUED, not %', NEW.status USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.status <> OLD.status AND NOT (CASE OLD.status
      WHEN 'QUEUED' THEN NEW.status IN ('RUNNING', 'CANCELLED', 'EXPIRED')
      WHEN 'RUNNING' THEN NEW.status IN ('QUEUED', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED')
      ELSE false
    END) THEN
    RAISE EXCEPTION 'invalid job transition % -> %', OLD.status, NEW.status USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER jobs_transition BEFORE INSERT OR UPDATE OF status ON jobs
FOR EACH ROW EXECUTE FUNCTION enforce_job_transition();
--> statement-breakpoint

-- Stored code is write-once: it can be erased, never replaced or restored.
CREATE FUNCTION enforce_artifact_erasure() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.ciphertext IS NOT NULL AND NEW.ciphertext IS DISTINCT FROM OLD.ciphertext THEN
    RAISE EXCEPTION 'a source artifact can only be erased' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER source_artifacts_erasure BEFORE UPDATE OF ciphertext ON source_artifacts
FOR EACH ROW EXECUTE FUNCTION enforce_artifact_erasure();
--> statement-breakpoint

-- Periodic housekeeping across tenants. It runs with the owner's rights so
-- the worker role itself never needs cross-tenant access to customer content.
CREATE FUNCTION run_maintenance() RETURNS jsonb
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
  DELETE FROM rate_limits WHERE window_start < now() - interval '1 day';

  RETURN jsonb_build_object(
    'expired_jobs', expired_jobs,
    'recovered_jobs', recovered_jobs,
    'erased_sources', erased_sources,
    'removed_guests', removed_guests
  );
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION run_maintenance() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION run_maintenance() TO tracefold_worker;
