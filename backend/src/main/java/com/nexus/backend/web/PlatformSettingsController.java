package com.nexus.backend.web;

import com.nexus.backend.service.PlatformSettingsService;
import com.nexus.backend.service.PlatformSettingsService.Settings;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/admin/settings")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@RequiredArgsConstructor
public class PlatformSettingsController {
    private final PlatformSettingsService service;

    @GetMapping
    public Settings get() { return service.current(); }

    @PutMapping
    public Settings update(@RequestBody Settings settings) { return service.update(settings); }

    @ExceptionHandler(PlatformSettingsService.StaleSettingsException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public Map<String, String> stale() {
        return Map.of("message", "Another operator changed the settings. Reload before saving.");
    }
}
