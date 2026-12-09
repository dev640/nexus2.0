CREATE TABLE company_invitations (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL CHECK (email = lower(trim(email))),
    role VARCHAR(50) NOT NULL CHECK (role IN ('ADMIN', 'MANAGER', 'DEVELOPER', 'MEMBER', 'VIEWER')),
    invited_by VARCHAR(255) NOT NULL,
    code_hash CHAR(64) UNIQUE,
    status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED', 'DELIVERY_FAILED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    accepted_at TIMESTAMPTZ,
    CHECK (expires_at > created_at),
    CHECK ((status = 'PENDING') = (code_hash IS NOT NULL)),
    CHECK ((status = 'ACCEPTED') = (accepted_at IS NOT NULL))
);

-- Accounts have globally unique email. Require an explicit revocation before
-- an operator can replace a live offer with a different company or role.
CREATE UNIQUE INDEX ux_company_invitations_pending_email
    ON company_invitations (email) WHERE status = 'PENDING';
CREATE INDEX ix_company_invitations_pending_expiry
    ON company_invitations (expires_at) WHERE status = 'PENDING';
