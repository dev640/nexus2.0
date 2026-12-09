package com.nexus.backend.web;

import com.nexus.backend.security.JwtAuthenticationFilter;
import com.nexus.backend.security.NexusUserPrincipal;
import com.nexus.backend.service.PlatformSessionService;
import com.nexus.backend.service.PlatformSessionService.Perspective;
import com.nexus.backend.service.PlatformSessionService.Preview;
import com.nexus.backend.service.PlatformSessionService.SessionRow;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@RequiredArgsConstructor
public class PlatformSessionController {
    private final PlatformSessionService sessions;

    @GetMapping("/companies/{companyId}/sessions")
    public ResponseEntity<List<SessionRow>> list(@PathVariable long companyId) {
        return privateResponse(sessions.list(companyId));
    }

    @DeleteMapping("/companies/{companyId}/sessions/{id}")
    public void revoke(@PathVariable long companyId, @PathVariable UUID id) {
        sessions.revoke(companyId, id);
    }

    @PostMapping("/companies/{companyId}/force-logout")
    public void forceLogout(@PathVariable long companyId) {
        sessions.forceLogout(companyId);
    }

    @PostMapping("/accounts/{userId}/support-preview")
    public ResponseEntity<Preview> start(@PathVariable long userId, @AuthenticationPrincipal NexusUserPrincipal operator,
        @RequestAttribute(JwtAuthenticationFilter.SESSION_ATTRIBUTE) UUID session) {
        return privateResponse(sessions.startPreview(userId, operator.getUserId(), session));
    }

    @GetMapping("/support-previews/{id}")
    public ResponseEntity<Perspective> view(@PathVariable UUID id, @AuthenticationPrincipal NexusUserPrincipal operator,
        @RequestAttribute(JwtAuthenticationFilter.SESSION_ATTRIBUTE) UUID session) {
        return privateResponse(sessions.perspective(id, operator.getUserId(), session));
    }

    @DeleteMapping("/support-previews/{id}")
    public void end(@PathVariable UUID id, @AuthenticationPrincipal NexusUserPrincipal operator,
        @RequestAttribute(JwtAuthenticationFilter.SESSION_ATTRIBUTE) UUID session) {
        sessions.endPreview(id, operator.getUserId(), session);
    }

    private static <T> ResponseEntity<T> privateResponse(T value) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value);
    }
}
