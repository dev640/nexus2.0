-- Historical identities survive removal, just like audit_log.actor_user_id.
-- Existing rows keep their original company_id and remain filterable by it.
ALTER TABLE audit_log DROP CONSTRAINT audit_log_company_id_fkey;

-- Fail a stale entity save if an operator changed its role or suspension state
-- since it was loaded. This also protects detached profile and credential edits.
ALTER TABLE users ADD COLUMN row_version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE companies ADD COLUMN row_version BIGINT NOT NULL DEFAULT 0;

-- Only the direct ownership keys introduced in V18 change. Composite keys
-- still enforce tenant pairing and task labels cascade from their parent.
DO $$
DECLARE
    owned_table text;
BEGIN
    FOREACH owned_table IN ARRAY ARRAY[
        'users', 'workspaces', 'projects', 'sprints', 'tasks', 'wiki_pages',
        'notifications', 'whiteboard_notes', 'chat_channels', 'chat_channel_members',
        'chat_messages', 'user_avatars', 'password_reset_requests', 'knowledge_chunks',
        'ai_conversations', 'ai_messages', 'messages', 'push_subscriptions'
    ] LOOP
        EXECUTE format(
            'ALTER TABLE %I DROP CONSTRAINT %I, ADD CONSTRAINT %I
             FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE',
            owned_table, 'fk_' || owned_table || '_company', 'fk_' || owned_table || '_company');
    END LOOP;
END $$;
