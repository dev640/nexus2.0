package com.nexus.backend.config;

import com.nexus.backend.security.MaintenanceFilter;
import com.nexus.backend.service.PlatformSettingsService;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class MaintenanceConfig {
    @Bean
    FilterRegistrationBean<MaintenanceFilter> tenantMaintenanceFilter(PlatformSettingsService settings) {
        var registration = new FilterRegistrationBean<>(new MaintenanceFilter(settings));
        registration.addUrlPatterns("/api/*");
        // Inside the Spring Security chain's authenticated request context.
        registration.setOrder(0);
        return registration;
    }
}
