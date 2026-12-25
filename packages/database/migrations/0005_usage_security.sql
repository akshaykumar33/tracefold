-- Read only: no request to the web server can change what a workspace pays for.
GRANT SELECT ON subscriptions TO tracefold_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (used) ON usage_counters TO tracefold_app;
--> statement-breakpoint
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE usage_counters ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY workspace_isolation ON subscriptions USING (workspace_id = current_workspace_id());
--> statement-breakpoint
CREATE POLICY workspace_isolation ON usage_counters USING (workspace_id = current_workspace_id());
--> statement-breakpoint

-- Gives work back when its job does not succeed. A job finishes only once, so
-- this cannot happen twice. It runs as the owner because the worker, which
-- finishes most jobs, has no access to usage.
CREATE FUNCTION return_usage() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE usage_counters SET used = used - 1
  WHERE workspace_id = NEW.workspace_id AND meter = NEW.kind
    AND period_start = NEW.usage_period_start AND used > 0;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER jobs_return_usage AFTER UPDATE OF status ON jobs
FOR EACH ROW WHEN (OLD.status <> NEW.status AND NEW.status IN ('FAILED', 'CANCELLED', 'EXPIRED'))
EXECUTE FUNCTION return_usage();
