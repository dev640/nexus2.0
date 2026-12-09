package com.nexus.backend.domain.audit;

/**
 * The recorded action names, as a closed vocabulary rather than free-form
 * strings.
 *
 * <p>Audit rows are read back by operators and by reports; a typo in a string
 * literal at one call site would silently split one action into two that look
 * identical in a listing. Keeping the set here also makes it obvious which
 * actions are currently instrumented and which are still to come.
 */
public enum AuditAction {

    /** An admin created an account. */
    USER_CREATED,

    /** An admin deleted an account. */
    USER_DELETED,

    /** An admin changed an account's role. */
    USER_ROLE_CHANGED,

    /** A signed-in user replaced their own password. */
    PASSWORD_CHANGED,

    /** A locked-out user filed a password-reset request. */
    PASSWORD_RESET_REQUESTED,

    /** An admin issued a new password for a reset request. */
    PASSWORD_RESET_RESOLVED,

    /** An admin closed a reset request without issuing a password. */
    PASSWORD_RESET_DISMISSED,

    /** A SUPER_ADMIN suspended a company, locking its people out. */
    COMPANY_SUSPENDED,

    /** A SUPER_ADMIN restored a suspended company. */
    COMPANY_REINSTATED,

    /** A SUPER_ADMIN permanently removed a company and its workspace data. */
    COMPANY_DELETED,

    /** A sign-in was refused. The password is never recorded. */
    LOGIN_FAILED,

    /** A SUPER_ADMIN edited a company profile. */
    COMPANY_UPDATED,

    /** A SUPER_ADMIN issued a company admin a new password. */
    ADMIN_CREDENTIALS_REISSUED,

    COMPANY_SESSIONS_LISTED,
    SESSION_REVOKED,
    COMPANY_LOGOUT,
    SUPPORT_PREVIEW_STARTED,
    SUPPORT_PREVIEW_READ,
    SUPPORT_PREVIEW_ENDED,
    PLATFORM_SETTINGS_UPDATED,
    COMPANY_INVITATION_CREATED,
    COMPANY_INVITATION_REVOKED,
    COMPANY_INVITATION_DELIVERY_FAILED,
    /** A SUPER_ADMIN created a company together with its first admin account. */
    COMPANY_CREATED
}
