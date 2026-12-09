package com.nexus.backend.security;

import com.nexus.backend.service.SessionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.server.HandshakeInterceptor;
import org.springframework.web.util.UriComponentsBuilder;

import java.time.Instant;
import java.util.UUID;
import java.util.function.BooleanSupplier;

@Component
@RequiredArgsConstructor
public class SessionHandshake implements HandshakeInterceptor {
    private final SessionAuthenticator authenticator;
    private final SessionService sessions;
    public static final String CHECK = "sessionActive";

    @Override
    public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler,
                                   java.util.Map<String, Object> attributes) {
        String token = UriComponentsBuilder.fromUri(request.getURI()).build().getQueryParams().getFirst("token");
        if (token == null || token.isBlank()) return false;
        var access = authenticator.authenticate(token);
        if (access == null) return false;
        var user = access.principal();
        if (user.getCompanyId() == null || user.isSuperAdmin() || user.isCompanySuspended()
            || user.isMustChangePassword()) return false;
        attributes.put("userId", user.getUserId());
        attributes.put("companyId", user.getCompanyId());
        attributes.put("email", user.getUsername());
        attributes.put(CHECK, check(access.sessionId(), user.getUserId(), user.getCompanyId(), access.expiresAt()));
        return true;
    }

    private BooleanSupplier check(UUID session, Long user, Long company, Instant expiry) {
        return () -> Instant.now().isBefore(expiry) && sessions.socketActive(session, user, company);
    }

    public static boolean active(WebSocketSession socket) {
        try {
            return socket.getAttributes().get(CHECK) instanceof BooleanSupplier check && check.getAsBoolean();
        } catch (org.springframework.dao.DataAccessException unavailable) {
            return false;
        }
    }

    @Override
    public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler,
                               Exception exception) {}
}
