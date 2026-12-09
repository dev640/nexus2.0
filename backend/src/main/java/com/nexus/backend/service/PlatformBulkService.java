package com.nexus.backend.service;

import com.nexus.backend.domain.audit.AuditAction;
import com.nexus.backend.domain.company.Company;
import com.nexus.backend.domain.user.User;
import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.exception.ResourceNotFoundException;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.repository.CompanyRepository;
import com.nexus.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@PreAuthorize("hasRole('SUPER_ADMIN')")
@Transactional
public class PlatformBulkService {
    private static final int MAX_BATCH = 100;
    /** Deletion cannot be undone, so one request may remove far fewer companies. */
    private static final int MAX_DELETE_BATCH = 10;
    private final CompanyRepository companies;
    private final UserRepository users;
    private final CompanySuspensionService suspension;
    private final AuditService audit;

    public record RoleChange(Long accountId, Long companyId, UserRole role) {}

    public void setSuspended(List<Long> companyIds, boolean suspended) {
        for (Company company : lockCompanies(checkedIds(companyIds))) {
            suspension.setSuspended(company, suspended);
        }
    }

    public void deleteCompanies(List<Long> companyIds, String confirmation) {
        List<Long> ids = checkedIds(companyIds);
        if (ids.size() > MAX_DELETE_BATCH) {
            throw new ValidationException("Delete at most " + MAX_DELETE_BATCH + " companies at a time");
        }
        List<Company> locked = lockCompanies(ids);
        // The phrase names the companies, not their ids: an id list can be replayed
        // from the request, while typing the names requires knowing what is removed.
        String expected = "DELETE " + locked.stream().map(Company::getName)
            .collect(Collectors.joining(", "));
        if (!expected.equals(confirmation)) {
            throw new ValidationException("Type DELETE followed by the exact company names to confirm");
        }
        for (Company company : locked) {
            audit.recordForCompany(company.getId(), AuditAction.COMPANY_DELETED, "Company", company.getId(),
                Map.of("name", company.getName()));
            suspension.closeAfterCommit(company.getId());
        }
        companies.deleteAllByIdInBatch(ids);
    }

    public void changeRoles(List<RoleChange> changes) {
        checkSize(changes);
        var byCompany = new HashMap<Long, Map<Long, UserRole>>();
        var accountIds = new HashSet<Long>();
        for (RoleChange change : changes) {
            if (change == null || !validId(change.companyId()) || !validId(change.accountId())
                || change.role() == null || change.role() == UserRole.SUPER_ADMIN) {
                throw new ValidationException("Each change requires a company, an account and a workspace role");
            }
            if (!accountIds.add(change.accountId())) {
                throw new ValidationException("Each account may appear only once");
            }
            byCompany.computeIfAbsent(change.companyId(), key -> new HashMap<>())
                .put(change.accountId(), change.role());
        }
        // All company locks come first, in database id order. Account creation,
        // single-account demotion and removal serialize on the same parent row.
        for (Company company : lockCompanies(List.copyOf(byCompany.keySet()))) {
            changeCompanyRoles(company, byCompany.get(company.getId()));
        }
    }

    private void changeCompanyRoles(Company company, Map<Long, UserRole> desired) {
        Long companyId = company.getId();
        List<User> accounts = users.lockAccountsInCompany(companyId, List.copyOf(desired.keySet()));
        if (accounts.size() != desired.size()) {
            throw new ResourceNotFoundException("Account in selected company", "companyId", companyId);
        }
        long adminDelta = 0;
        for (User account : accounts) {
            if (account.getRole() == UserRole.SUPER_ADMIN) {
                throw new ValidationException("A platform operator cannot be changed here");
            }
            if (account.getRole() == UserRole.ADMIN) adminDelta--;
            if (desired.get(account.getId()) == UserRole.ADMIN) adminDelta++;
        }
        if (adminDelta < 0 && users.countByRoleAndCompanyId(UserRole.ADMIN, companyId) + adminDelta < 1) {
            throw new ValidationException(company.getName() + " must keep at least one admin");
        }
        for (User account : accounts) {
            UserRole previous = account.getRole();
            UserRole next = desired.get(account.getId());
            if (previous == next) continue;
            account.setRole(next);
            audit.recordForCompany(companyId, AuditAction.USER_ROLE_CHANGED, "User", account.getId(),
                Map.of("email", account.getEmail(), "from", previous.name(), "to", next.name()));
        }
    }

    private List<Company> lockCompanies(List<Long> ids) {
        List<Company> locked = companies.lockAllById(ids);
        if (locked.size() != ids.size()) {
            var found = locked.stream().map(Company::getId).collect(Collectors.toSet());
            Long missing = ids.stream().filter(id -> !found.contains(id)).findFirst().orElseThrow();
            throw new ResourceNotFoundException("Company", "id", missing);
        }
        // Confirmation phrases and audit entries read the same for one selection.
        return locked.stream().sorted(Comparator.comparing(Company::getId)).toList();
    }

    private static List<Long> checkedIds(List<Long> ids) {
        checkSize(ids);
        if (ids.stream().anyMatch(id -> !validId(id)) || new HashSet<>(ids).size() != ids.size()) {
            throw new ValidationException("Company IDs must be positive and unique");
        }
        return ids.stream().sorted().toList();
    }

    private static void checkSize(List<?> values) {
        if (values == null || values.isEmpty() || values.size() > MAX_BATCH) {
            throw new ValidationException("Select between 1 and " + MAX_BATCH + " items");
        }
    }

    private static boolean validId(Long id) {
        return id != null && id > 0;
    }
}
