package com.nexus.backend.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.RedisConnectionFactory;

class OptionalRedisListenerContainerTest {
    @Test
    void missingRedisDoesNotBreakBeanLifecycle() {
        var container = new OptionalRedisListenerContainer(null);
        assertThat(container.isAutoStartup()).isFalse();
        assertDoesNotThrow(() -> {
            container.afterPropertiesSet();
            container.start();
            container.stop();
            container.destroy();
        });
        assertThat(container.isRunning()).isFalse();
    }

    @Test
    void constructionAndInitializationDoNotStartSubscriptions() throws Exception {
        var factory = mock(RedisConnectionFactory.class);
        var container = new OptionalRedisListenerContainer(factory);
        try {
            container.afterPropertiesSet();
            assertThat(container.isAutoStartup()).isTrue();
            assertThat(container.isRunning()).isFalse();
            verifyNoInteractions(factory);
        } finally {
            container.destroy();
        }
    }
}
