package com.nexus.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.backend.service.PlatformSettingsService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.Set;

@RequiredArgsConstructor
public class MaintenanceFilter extends OncePerRequestFilter {
    private static final Set<String> READ_METHODS = Set.of("GET", "HEAD", "OPTIONS");
    private static final Set<String> RECOVERY = Set.of("/api/auth/login", "/api/auth/refresh",
        "/api/auth/password-reset-request", "/api/users/me/password");
    private final PlatformSettingsService settings;
    private final ObjectMapper json = new ObjectMapper();

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (READ_METHODS.contains(request.getMethod())) return true;
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if ("POST".equals(request.getMethod()) && RECOVERY.contains(path)) return true;
        Authentication caller = SecurityContextHolder.getContext().getAuthentication();
        return path.startsWith("/api/admin/") && caller != null && caller.getAuthorities().stream()
            .anyMatch(a -> a.getAuthority().equals("ROLE_SUPER_ADMIN"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        var policy = settings.current();
        if (policy.activeAt(Instant.now())) {
            response.setStatus(503);
            response.setContentType("application/json");
            response.setHeader("Cache-Control", "no-store");
            json.writeValue(response.getOutputStream(), Map.of("status", 503, "code", "MAINTENANCE_MODE",
                "message", policy.message()));
            return;
        }
        chain.doFilter(request, response);
    }
}
