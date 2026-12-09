package com.nexus.backend.whiteboard;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.backend.dto.WhiteboardEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import com.nexus.backend.security.SessionHandshake;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.context.annotation.Bean;


/**
 * Registers the whiteboard socket at /ws/whiteboard and authenticates the
 * handshake with a JWT passed as the `token` query parameter.
 *
 * <p>The handshake also enforces {@code must_change_password}, for the same
 * reason as the chat socket: see MustChangePasswordHandshakeGuard.
 */
@Configuration
@EnableWebSocket
public class WhiteboardSocketConfig implements WebSocketConfigurer {

    private static final Logger log = LoggerFactory.getLogger(WhiteboardSocketConfig.class);

    /**
     * Session attributes the handler reads. Named here because the handshake
     * writes them and the handler is what depends on them: a handshake that
     * forgot one would leave the socket silently out of every broadcast, or
     * worse, in the wrong company's.
     */
    public static final String COMPANY_ATTRIBUTE = "companyId";
    public static final String USER_ATTRIBUTE = "userId";

    private final WhiteboardSocketHandler handler;
    private final SessionHandshake handshake;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public WhiteboardSocketConfig(WhiteboardSocketHandler handler, SessionHandshake handshake) {
        this.handler = handler;
        this.handshake = handshake;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(handler, "/ws/whiteboard")
            .addInterceptors(handshake)
            .setAllowedOriginPatterns("*");
    }


    /**
     * Relays events published by other instances to this instance's clients.
     *
     * Redis is optional: a single-instance deployment works with no Redis at all. This
     * container is started lazily and must not fail the application when Redis is absent
     * or unreachable (a managed Redis plugin that is still provisioning, for example) —
     * in that case the app runs without cross-instance fan-out and retries on restart.
     */
    @Bean
    public RedisMessageListenerContainer whiteboardRedisListener(
        org.springframework.beans.factory.ObjectProvider<RedisConnectionFactory> connectionFactoryProvider,
        WhiteboardBroadcaster broadcaster
    ) {
        RedisConnectionFactory connectionFactory = connectionFactoryProvider.getIfAvailable();
        RedisMessageListenerContainer container = new com.nexus.backend.config.OptionalRedisListenerContainer(connectionFactory);
        if (connectionFactory == null) {
            log.info("No Redis connection factory configured - whiteboard runs single-instance");
            return container;
        }
        container.addMessageListener(
            (message, pattern) -> {
                try {
                    WhiteboardEvent event = objectMapper.readValue(message.getBody(), WhiteboardEvent.class);
                    // Skip our own echo: this instance already delivered it locally.
                    if (!broadcaster.isOwnEvent(event)) {
                        broadcaster.deliver(event);
                    }
                } catch (Exception e) {
                    log.warn("Ignoring malformed whiteboard event from Redis: {}", e.getMessage());
                }
            },
            new ChannelTopic(WhiteboardBroadcaster.CHANNEL)
        );
        // Spring starts the listener after initializing it.
        return container;
    }
}
