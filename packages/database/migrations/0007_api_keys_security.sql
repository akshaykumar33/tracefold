-- No UPDATE: a key cannot be moved, renewed or given more access.
GRANT SELECT, INSERT, DELETE ON api_keys TO tracefold_app;
--> statement-breakpoint
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY workspace_isolation ON api_keys USING (workspace_id = current_workspace_id());
--> statement-breakpoint

-- A key is what tells us the workspace, so this lookup runs before one is
-- selected. It answers only to someone who holds the key. The time of use is
-- written at most every five minutes, to keep reads cheap.
CREATE FUNCTION use_api_key(hash bytea)
RETURNS TABLE (workspace_id uuid, user_id uuid, access text, role text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE api_keys k SET last_used_at = now()
  WHERE k.token_hash = hash AND k.expires_at > now()
    AND (k.last_used_at IS NULL OR k.last_used_at < now() - interval '5 minutes');
  RETURN QUERY
    SELECT k.workspace_id, k.user_id, k.access, m.role
    FROM api_keys k
    JOIN workspace_members m ON m.workspace_id = k.workspace_id AND m.user_id = k.user_id
    WHERE k.token_hash = hash AND k.expires_at > now();
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION use_api_key(bytea) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION use_api_key(bytea) TO tracefold_app;
