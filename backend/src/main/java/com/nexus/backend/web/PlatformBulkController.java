package com.nexus.backend.web;

import com.nexus.backend.service.PlatformBulkService;
import com.nexus.backend.service.PlatformBulkService.RoleChange;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/bulk")
@RequiredArgsConstructor
@PreAuthorize("hasRole('SUPER_ADMIN')")
@ResponseStatus(HttpStatus.NO_CONTENT)
public class PlatformBulkController {
    private final PlatformBulkService bulk;

    public record CompanySelection(List<Long> companyIds) {}
    public record CompanyDeletion(List<Long> companyIds, String confirmation) {}
    public record RoleChanges(List<RoleChange> changes) {}

    @PostMapping("/companies/suspend")
    public void suspend(@RequestBody CompanySelection selection) {
        bulk.setSuspended(selection.companyIds(), true);
    }

    @PostMapping("/companies/resume")
    public void resume(@RequestBody CompanySelection selection) {
        bulk.setSuspended(selection.companyIds(), false);
    }

    @PostMapping("/companies/delete")
    public void delete(@RequestBody CompanyDeletion selection) {
        bulk.deleteCompanies(selection.companyIds(), selection.confirmation());
    }

    @PostMapping("/accounts/roles")
    public void changeRoles(@RequestBody RoleChanges request) {
        bulk.changeRoles(request.changes());
    }
}
