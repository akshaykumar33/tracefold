GRANT SELECT, INSERT, UPDATE (name, permissions), DELETE ON custom_roles TO tracefold_app;
--> statement-breakpoint
GRANT UPDATE (custom_role_id) ON workspace_members TO tracefold_app;
--> statement-breakpoint
GRANT UPDATE (custom_role_id) ON invitations TO tracefold_app;
--> statement-breakpoint
ALTER TABLE custom_roles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY workspace_isolation ON custom_roles USING (workspace_id = current_workspace_id());
--> statement-breakpoint

-- These two now also return what a custom role allows. The columns are added at
-- the end, so the version that is still running keeps working.
DROP FUNCTION workspaces_of(uuid);
--> statement-breakpoint
CREATE FUNCTION workspaces_of(member uuid)
RETURNS TABLE (id uuid, name text, kind text, role text, custom_role_id uuid, custom_name text, custom_permissions text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT w.id, w.name, w.kind, m.role, r.id, r.name, r.permissions
  FROM workspace_members m
  JOIN workspaces w ON w.id = m.workspace_id
  LEFT JOIN custom_roles r ON r.workspace_id = m.workspace_id AND r.id = m.custom_role_id
  WHERE m.user_id = member
  ORDER BY w.kind DESC, w.name, w.id
$$;
--> statement-breakpoint
DROP FUNCTION use_api_key(bytea);
--> statement-breakpoint
CREATE FUNCTION use_api_key(hash bytea)
RETURNS TABLE (workspace_id uuid, user_id uuid, access text, role text, custom_permissions text[])
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE api_keys k SET last_used_at = now()
  WHERE k.token_hash = hash AND k.expires_at > now()
    AND (k.last_used_at IS NULL OR k.last_used_at < now() - interval '5 minutes');
  RETURN QUERY
    SELECT k.workspace_id, k.user_id, k.access, m.role, r.permissions
    FROM api_keys k
    JOIN workspace_members m ON m.workspace_id = k.workspace_id AND m.user_id = k.user_id
    LEFT JOIN custom_roles r ON r.workspace_id = m.workspace_id AND r.id = m.custom_role_id
    WHERE k.token_hash = hash AND k.expires_at > now();
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION workspaces_of(uuid), use_api_key(bytea) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION workspaces_of(uuid), use_api_key(bytea) TO tracefold_app;
