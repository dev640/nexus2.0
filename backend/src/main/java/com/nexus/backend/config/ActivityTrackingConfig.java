package com.nexus.backend.config;

import com.nexus.backend.repository.UserRepository;
import com.nexus.backend.security.NexusUserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Instant;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.Authentication;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class ActivityTrackingConfig {
    @Bean
    WebMvcConfigurer authenticatedActivity(UserRepository users) {
        HandlerInterceptor activity = new HandlerInterceptor() {
            @Override
            public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
                if (response.getStatus() < 400 && request.getUserPrincipal() instanceof Authentication auth
                    && auth.getPrincipal() instanceof NexusUserPrincipal principal
                    && !(principal instanceof com.nexus.backend.security.SupportPreviewPrincipal)) {
                    Instant now = Instant.now();
                    users.recordActivity(principal.getUserId(), now, now.minusSeconds(60));
                }
            }
        };
        return new WebMvcConfigurer() {
            @Override
            public void addInterceptors(InterceptorRegistry registry) {
                registry.addInterceptor(activity).addPathPatterns("/api/**");
            }
        };
    }
}
