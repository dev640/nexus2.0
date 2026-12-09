package com.nexus.backend.security;

import com.nexus.backend.config.SupabaseProperties;
import com.nexus.backend.service.SessionService;
import com.nexus.backend.service.SupabaseUserService;
import io.jsonwebtoken.JwtException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.UUID;

/** Both transports authenticate the same bearer against the same live session. */
@Component
@RequiredArgsConstructor
public class SessionAuthenticator {
    private final JwtUtil jwt;
    private final UserDetailsService accounts;
    private final SupabaseTokenVerifier verifier;
    private final SupabaseUserService providerAccounts;
    private final SupabaseProperties provider;
    private final SessionService sessions;

    public record Access(NexusUserPrincipal principal, UUID sessionId, Instant expiresAt) {}

    public Access authenticate(String token) {
        String subject = null;
        try {
            subject = jwt.extractUsername(token);
        } catch (JwtException | IllegalArgumentException ignored) {
            // A configured provider uses a different signing key.
        }
        try {
            if (subject != null && subject.contains("@")) {
                NexusUserPrincipal user = principal(subject);
                if (!jwt.validateToken(token, subject, user.getTokenVersion())) return null;
                UUID id = sessions.localAccess(user, token);
                return id == null ? null : new Access(user, id, jwt.extractExpiration(token).toInstant());
            }
            if (!provider.isEnabled()) return null;
            var claims = verifier.verify(token);
            var linked = providerAccounts.resolveUser(claims);
            NexusUserPrincipal user = principal(linked.getEmail());
            if (!user.getUserId().equals(linked.getId())) return null;
            return new Access(user, sessions.supabaseAccess(user, claims), claims.getExpiration().toInstant());
        } catch (JwtException | IllegalArgumentException | UsernameNotFoundException rejected) {
            return null;
        }
    }

    private NexusUserPrincipal principal(String email) {
        if (accounts.loadUserByUsername(email) instanceof NexusUserPrincipal user) return user;
        throw new UsernameNotFoundException("Account unavailable");
    }
}
