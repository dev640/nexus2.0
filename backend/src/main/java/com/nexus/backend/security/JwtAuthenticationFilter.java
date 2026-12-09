package com.nexus.backend.security;

import com.nexus.backend.tenant.TenantContext;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Authenticates API requests from a Bearer token. Two token types are accepted:
 *
 * 1. Nexus access tokens (subject = email) issued by /api/auth/login|register.
 * 2. Supabase access tokens (subject = UUID), when the optional Supabase
 *    integration is configured. Verified against Supabase's signing key and
 *    mapped to the local account (linked or auto-provisioned on first use).
 *
 * Anything else proceeds unauthenticated; Spring Security rejects protected
 * routes downstream.
 *
 * <p>The filter is also the single place the tenant is established. Once an
 * identity is in scope its company is put into {@link TenantContext} so every
 * scoped query and every insert during the request agrees on it, and it is
 * cleared in a {@code finally} on the way out — the thread goes back to
 * Tomcat's pool and would otherwise hand this company to the next request that
 * happens to land on it, which is the one bug that would leak one company's
 * data to another.
 *
 * <p>The company is read from the account row (through the principal) rather
 * than from a token claim, so moving someone between companies takes effect on
 * their next request instead of when their token expires.
 * The token's account version is checked against that same row, so a password
 * change invalidates the credentials that predate it.
 */
@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final SessionAuthenticator authenticator;
    private final com.nexus.backend.service.PlatformSessionService previews;
    public static final String SESSION_ATTRIBUTE = "nexus.authenticatedSession";

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        Authentication operator = null;
        boolean preview = request.getHeader(SupportPreviewScope.HEADER) != null;
        try {
            authenticate(request);
            operator = SecurityContextHolder.getContext().getAuthentication();
            if (preview && !applyPreview(request, response, operator)) return;
            filterChain.doFilter(request, response);
        } finally {
            // Unconditional, including the unauthenticated early returns below:
            // this thread is about to be reused and must not carry a company.
            TenantContext.clear();
            if (preview) SecurityContextHolder.getContext().setAuthentication(operator);
        }
    }

    private boolean applyPreview(HttpServletRequest request, HttpServletResponse response, Authentication operator)
            throws IOException {
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("Vary", "Authorization, " + SupportPreviewScope.HEADER);
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (!SupportPreviewScope.allows(request.getMethod(), path) || operator == null
            || !(operator.getPrincipal() instanceof NexusUserPrincipal principal) || !principal.isSuperAdmin()
            || principal.isMustChangePassword()
            || !(request.getAttribute(SESSION_ATTRIBUTE) instanceof java.util.UUID session)) {
            refusePreview(response);
            return false;
        }
        try {
            var target = previews.target(java.util.UUID.fromString(request.getHeader(SupportPreviewScope.HEADER)),
                principal.getUserId(), session, path);
            SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                target, null, target.getAuthorities()));
            TenantContext.setTenantId(target.getCompanyId());
            return true;
        } catch (IllegalArgumentException | com.nexus.backend.exception.ResourceNotFoundException rejected) {
            refusePreview(response);
            return false;
        }
    }

    private void refusePreview(HttpServletResponse response) throws IOException {
        response.setStatus(403);
        response.setContentType("application/json");
        response.getWriter().write("{\"code\":\"SUPPORT_PREVIEW_UNAVAILABLE\",\"message\":\"Support preview is unavailable for this request\"}");
    }

    /** Establishes the authentication (and with it the tenant) for this request. */
    private void authenticate(HttpServletRequest request) {
        final String authHeader = request.getHeader("Authorization");
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return;
        }
        final String token = authHeader.substring(7);

        if (SecurityContextHolder.getContext().getAuthentication() == null) {
            Authentication authentication = resolveAuthentication(token, request);
            if (authentication != null) {
                SecurityContextHolder.getContext().setAuthentication(authentication);
            }
        }

        // Derived from whatever authentication is in scope, so a principal set by
        // an earlier filter is honoured too. Null for SUPER_ADMIN and for
        // unauthenticated requests, which is the correct scope for both.
        TenantContext.setTenantId(companyIdOf(
            SecurityContextHolder.getContext().getAuthentication()));
    }

    /**
     * The company of the authenticated account, or null when there is none
     * (an anonymous request, or a SUPER_ADMIN who belongs to no company).
     */
    private static Long companyIdOf(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof NexusUserPrincipal principal) {
            return principal.getCompanyId();
        }
        return null;
    }

    private Authentication resolveAuthentication(String token, HttpServletRequest request) {
        var access = authenticator.authenticate(token);
        if (access == null) return null;
        request.setAttribute(SESSION_ATTRIBUTE, access.sessionId());
        var userDetails = access.principal();
        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                userDetails, null, userDetails.getAuthorities());
        auth.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
        return auth;
    }
}
