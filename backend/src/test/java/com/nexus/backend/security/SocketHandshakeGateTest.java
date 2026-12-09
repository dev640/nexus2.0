package com.nexus.backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.chat.ChatSocketConfig;
import com.nexus.backend.chat.ChatSocketHandler;
import com.nexus.backend.config.SupabaseProperties;
import com.nexus.backend.domain.user.User;
import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.service.SupabaseUserService;
import com.nexus.backend.whiteboard.WhiteboardSocketConfig;
import com.nexus.backend.whiteboard.WhiteboardSocketHandler;
import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistration;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.web.socket.server.HandshakeInterceptor;

import java.net.URI;
import java.util.HashMap;
import java.util.Map;

/**
 * Both sockets hold the password-change gate.
 *
 * <p>The HTTP filter cannot cover these requests: a browser opens a socket
 * without an Authorization header, so no principal is ever in scope at
 * handshake time and the filter would let them through. That leaves a hole the
 * feature exists to close — an account refused every workspace endpoint would
 * still stream chat and whiteboard traffic — so the rule is applied where the
 * token is actually read, and these tests are what proves it is.
 */
class SocketHandshakeGateTest {

    private final SessionAuthenticator auth = mock(SessionAuthenticator.class);
    private final com.nexus.backend.service.SessionService sessions = mock(com.nexus.backend.service.SessionService.class);
    private final SessionHandshake handshake = new SessionHandshake(auth, sessions);

    private record Outcome(boolean allowed, Map<String,Object> attributes) {}

    @Test
    void bothRegisteredTransportsEnforceAccountAndSessionGates() throws Exception {
        for (var config : java.util.List.of(
            new ChatSocketConfig(mock(ChatSocketHandler.class), handshake),
            new WhiteboardSocketConfig(mock(WhiteboardSocketHandler.class), handshake))) {
            var interceptor = interceptorOf(config);
            when(auth.authenticate("tok")).thenReturn(null);
            assertThat(chat(interceptor, "/ws", "tok").allowed()).isFalse();
            for (var principal : java.util.List.of(
                principal(true, false), principal(false, true),
                new NexusUserPrincipal(9L, "root@test", "", UserRole.SUPER_ADMIN, null, false, false))) {
                when(auth.authenticate("tok")).thenReturn(access(principal));
                assertThat(chat(interceptor, "/ws", "tok").allowed()).isFalse();
            }
            var accepted = access(principal(false, false));
            when(auth.authenticate("tok")).thenReturn(accepted);
            var outcome = chat(interceptor, "/ws", "tok");
            assertThat(outcome.allowed()).isTrue();
            assertThat(outcome.attributes()).containsEntry("companyId", 3L).containsEntry("userId", 9L);
            var check = (java.util.function.BooleanSupplier) outcome.attributes().get(SessionHandshake.CHECK);
            when(sessions.socketActive(accepted.sessionId(), 9L, 3L)).thenReturn(true, false);
            assertThat(check.getAsBoolean()).isTrue();
            assertThat(check.getAsBoolean()).isFalse();
        }
    }

    private NexusUserPrincipal principal(boolean gated, boolean suspended) {
        return new NexusUserPrincipal(9L, "ada@test", "", UserRole.MEMBER, 3L, gated, suspended);
    }

    private SessionAuthenticator.Access access(NexusUserPrincipal user) {
        return new SessionAuthenticator.Access(user, java.util.UUID.randomUUID(), java.time.Instant.now().plusSeconds(60));
    }

    private HandshakeInterceptor interceptorOf(WebSocketConfigurer config) {
        WebSocketHandlerRegistry registry = mock(WebSocketHandlerRegistry.class);
        WebSocketHandlerRegistration registration = mock(WebSocketHandlerRegistration.class);
        when(registry.addHandler(any(WebSocketHandler.class), anyString())).thenReturn(registration);
        when(registration.addInterceptors(any(HandshakeInterceptor.class))).thenReturn(registration);

        config.registerWebSocketHandlers(registry);

        ArgumentCaptor<HandshakeInterceptor> captor = ArgumentCaptor.forClass(HandshakeInterceptor.class);
        verify(registration).addInterceptors(captor.capture());
        return captor.getValue();
    }

    /** Runs one handshake against a URL carrying the token, as a browser would. */
    private Outcome chat(HandshakeInterceptor interceptor, String path, String token) throws Exception {
        ServerHttpRequest request = mock(ServerHttpRequest.class);
        when(request.getURI()).thenReturn(URI.create("ws://localhost" + path + "?token=" + token));
        Map<String, Object> attributes = new HashMap<>();
        boolean allowed = interceptor.beforeHandshake(
            request, mock(ServerHttpResponse.class), mock(WebSocketHandler.class), attributes);
        return new Outcome(allowed, attributes);
    }
}
