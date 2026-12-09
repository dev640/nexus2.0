package com.nexus.backend.chat;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import com.nexus.backend.security.SessionHandshake;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;


/**
 * Registers the chat socket at /ws/chat and authenticates the handshake with a
 * JWT passed as the `token` query parameter — the same rule as the whiteboard.
 *
 * <p>The handshake also enforces {@code must_change_password}: a socket hands
 * out chat traffic, so an account that is refused every HTTP request would
 * otherwise still read the channel here. The gate cannot be the servlet filter's
 * for this request — see MustChangePasswordHandshakeGuard.
 */
@Configuration
public class ChatSocketConfig implements WebSocketConfigurer {

    private static final Logger log = LoggerFactory.getLogger(ChatSocketConfig.class);

    /**
     * Session attributes the handler reads. Written by the handshake and read by
     * the handler, so they are named once here rather than agreed by string.
     */
    public static final String COMPANY_ATTRIBUTE = "companyId";
    public static final String USER_ATTRIBUTE = "userId";

    private final ChatSocketHandler handler;
    private final SessionHandshake handshake;

    public ChatSocketConfig(ChatSocketHandler handler, SessionHandshake handshake) {
        this.handler = handler;
        this.handshake = handshake;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(handler, "/ws/chat")
            .addInterceptors(handshake)
            .setAllowedOriginPatterns("*");
    }

}
