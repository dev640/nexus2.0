package com.nexus.backend.config;

import com.nexus.backend.security.ApiAuthenticationEntryPoint;
import com.nexus.backend.security.JwtAuthenticationFilter;
import com.nexus.backend.security.MustChangePasswordFilter;
import com.nexus.backend.security.SuspendedCompanyFilter;
import jakarta.servlet.DispatcherType;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

/**
 * Security configuration with JWT authentication.
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthFilter;
    private final UserDetailsService userDetailsService;
    private final SecurityHeadersFilter securityHeadersFilter;

    /**
     * Comma-separated list of browser origins allowed to call the API.
     *
     * Defaults keep local development working. In production this must be set to
     * the deployed frontend origin(s) via {@code nexus.cors.allowed-origins}
     * ({@code NEXUS_CORS_ALLOWED_ORIGINS}).
     */
    @org.springframework.beans.factory.annotation.Value(
        "${nexus.cors.allowed-origins:http://localhost:5173,http://localhost:3000}")
    private String allowedOrigins;

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                // CSRF is disabled for a stateless JWT API. Protection against cross-
                // site request forgery then depends on strict CORS and on not sending
                // credentialed requests from untrusted origins.
                .csrf(csrf -> csrf.disable())
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                    // An SSE answer (SseEmitter) completes on an ASYNC dispatch, and
                    // OncePerRequestFilter skips that dispatch, so the JWT filter does
                    // not run again and the security context is empty. Re-authorizing
                    // the continuation of an already-authorized request therefore
                    // denied it — the stream died with 403 after the response was
                    // committed, and the browser saw neither an answer nor an error.
                    // ERROR is the container's error page for that same request.
                    .dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR).permitAll()
                    .requestMatchers("/api/auth/**", "/api/health", "/actuator/**", "/ws/**").permitAll()
                    .anyRequest().authenticated()
                )
                // 401 for an unauthenticated caller, instead of the 403 Spring
                // Security falls back to with no entry point. Authorization
                // refusals are unaffected: they still come from the access-denied
                // handler as 403, and the two account gates below keep writing
                // their own 403 markers because those are authenticated states.
                .exceptionHandling(ex -> ex.authenticationEntryPoint(new ApiAuthenticationEntryPoint()))
                .authenticationProvider(authenticationProvider())
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class)
                // After the JWT filter, because it decides on the principal that
                // filter establishes, and before the authorization filter, so a
                // gated account is refused whatever the endpoint's own rules say.
                // Constructed here rather than injected: as a bean it would also
                // be registered on the servlet container's chain, where it would
                // run ahead of authentication and silently do nothing.
                .addFilterAfter(new MustChangePasswordFilter(), JwtAuthenticationFilter.class)
                // After the password gate: a suspended account is refused whatever it
                // was going to do, and the two refusals are independent rules that both
                // hold before authorization. Same construction rationale as above.
                .addFilterAfter(new SuspendedCompanyFilter(), MustChangePasswordFilter.class)
                .addFilterBefore(securityHeadersFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public AuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider authProvider = new DaoAuthenticationProvider(userDetailsService);
        authProvider.setPasswordEncoder(passwordEncoder());
        return authProvider;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(List.of(allowedOrigins.split(",")));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        // Allow only the headers the API actually uses. A wildcard is convenient for
        // local development but it broadens the cross-origin surface unnecessarily.
        config.setAllowedHeaders(List.of(
                "Authorization", "X-Support-Preview", "Content-Type", "X-Requested-With", "Accept"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
