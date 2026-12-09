package com.nexus.backend.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;

/** Lets Spring initialize listeners before starting them; Redis remains optional. */
public class OptionalRedisListenerContainer extends RedisMessageListenerContainer {
    private static final Logger log = LoggerFactory.getLogger(OptionalRedisListenerContainer.class);
    private final boolean configured;

    public OptionalRedisListenerContainer(RedisConnectionFactory factory) {
        configured = factory != null;
        if (configured) setConnectionFactory(factory);
        setAutoStartup(configured);
    }

    @Override
    public void afterPropertiesSet() {
        if (configured) super.afterPropertiesSet();
    }

    @Override
    public void start() {
        if (!configured) return;
        try {
            super.start();
        } catch (RuntimeException ex) {
            log.warn("Redis listener unavailable; running single-instance: {}", ex.getMessage());
        }
    }

    @Override
    public void destroy() throws Exception {
        if (configured) super.destroy();
    }
}
