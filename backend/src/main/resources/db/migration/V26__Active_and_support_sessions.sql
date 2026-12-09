-- No credentials are persisted. Revoked external session IDs remain tombstoned
-- because the identity provider may continue refreshing that session.
ALTER TABLE users ADD COLUMN sessions_revoked_at TIMESTAMPTZ;
CREATE TABLE auth_sessions (
    id UUID PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users ON DELETE CASCADE,
    company_id BIGINT REFERENCES companies ON DELETE CASCADE,
    token_version INTEGER NOT NULL,
    source VARCHAR(12) NOT NULL CHECK (source IN ('NEXUS','LEGACY','SUPABASE')),
    external_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    refresh_seq BIGINT NOT NULL DEFAULT 0,
    UNIQUE (user_id, source, external_id)
);
CREATE INDEX auth_sessions_company ON auth_sessions(company_id) WHERE revoked_at IS NULL;
CREATE TABLE support_previews (
    id UUID PRIMARY KEY,
    operator_session UUID NOT NULL REFERENCES auth_sessions ON DELETE CASCADE,
    operator_id BIGINT NOT NULL REFERENCES users ON DELETE CASCADE,
    target_id BIGINT NOT NULL REFERENCES users ON DELETE CASCADE,
    company_id BIGINT NOT NULL REFERENCES companies ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    CHECK (operator_id <> target_id)
);
CREATE INDEX support_previews_company ON support_previews(company_id) WHERE ended_at IS NULL;
