package com.nexus.backend.service;

import com.nexus.backend.domain.audit.AuditAction;
import com.nexus.backend.domain.company.Company;
import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.dto.AddCompanyAdminRequest;
import com.nexus.backend.dto.CompanyDetailResponse;
import com.nexus.backend.dto.CreateCompanyRequest;
import com.nexus.backend.dto.CreatedUserResponse;
import com.nexus.backend.dto.UpdateCompanyRequest;
import com.nexus.backend.exception.ResourceNotFoundException;
import com.nexus.backend.repository.UserRepository;
import com.nexus.backend.dto.CreatedCompanyResponse;
import com.nexus.backend.exception.DuplicateEmailException;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.repository.CompanyRepository;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.SQLException;
import java.util.Locale;
import java.util.Map;
import java.util.function.Consumer;

/** Creates a company and its first administrator as one audited operation. */
@Service
public class CompanyService {

    private static final String DUPLICATE_COMPANY_MESSAGE = "A workspace with that name already exists";

    private final CompanyRepository companyRepository;
    private final AdminAccountService adminAccountService;
    private final AuditService auditService;

    private final UserRepository userRepository;

    public CompanyService(
        UserRepository userRepository,
        CompanyRepository companyRepository,
        AdminAccountService adminAccountService,
        AuditService auditService
    ) {
        this.userRepository = userRepository;
        this.companyRepository = companyRepository;
        this.adminAccountService = adminAccountService;
        this.auditService = auditService;
    }

    /**
     * SUPER_ADMIN acts outside any company, so this method intentionally does
     * not use CurrentTenant. The admin account is explicitly attached to the
     * newly created company.
     */
    @Transactional
    public CreatedCompanyResponse create(CreateCompanyRequest request) {
        String companyName = request == null || request.name() == null ? "" : request.name().trim();
        if (companyName.length() < 2 || companyName.length() > 200) {
            throw new ValidationException("Name must be between 2 and 200 characters");
        }

        if (companyRepository.findByNameIgnoreCase(companyName).isPresent()) {
            throw new ValidationException(DUPLICATE_COMPANY_MESSAGE);
        }

        Company company = new Company(companyName);
        company.setContactPerson(required(request.contactPerson(), "Contact person"));
        company.setContactEmail(required(request.contactEmail(), "Contact email"));
        company.setContactPhone(required(request.contactPhone(), "Contact phone"));
        company.setCountry(required(request.country(), "Country"));
        Company savedCompany;
        try {
            savedCompany = companyRepository.save(company);
        } catch (DataIntegrityViolationException ex) {
            if (isDuplicateCompanyName(ex)) {
                throw new ValidationException(DUPLICATE_COMPANY_MESSAGE);
            }
            throw ex;
        }

        String adminName = request.adminName().trim();
        String adminEmail = normalizeEmail(request.adminEmail());
        AdminAccountService.ProvisionedUser provisioned;
        try {
            provisioned = adminAccountService.provisionUser(
                savedCompany.getId(), adminName, adminEmail, UserRole.ADMIN, null);
        } catch (DuplicateEmailException ex) {
            throw ex;
        }

        var admin = provisioned.user();
        auditService.record(AuditAction.COMPANY_CREATED, "Company", savedCompany.getId(),
            Map.of("name", savedCompany.getName(), "adminEmail", admin.getEmail()));

        return new CreatedCompanyResponse(
            savedCompany.getId(),
            savedCompany.getName(),
            admin.getId(),
            admin.getName(),
            admin.getEmail(),
            admin.getRole(),
            provisioned.password()
        );
    }

    @Transactional(readOnly = true)
    public CompanyDetailResponse get(Long id) {
        return CompanyDetailResponse.from(find(id));
    }

    @Transactional
    public CompanyDetailResponse update(Long id, UpdateCompanyRequest request) {
        Company company = find(id);
        if (request.name() != null) {
            String name = request.name().trim();
            if (name.length() < 2) {
                throw new ValidationException("Name must be between 2 and 200 characters");
            }
            company.setName(name);
        }
        if (request.contactPerson() != null) {
            company.setContactPerson(required(request.contactPerson(), "Contact person"));
        }
        if (request.contactEmail() != null) {
            company.setContactEmail(required(request.contactEmail(), "Contact email"));
        }
        if (request.contactPhone() != null) {
            company.setContactPhone(required(request.contactPhone(), "Contact phone"));
        }
        if (request.country() != null) {
            company.setCountry(required(request.country(), "Country"));
        }
        optional(request.legalName(), company::setLegalName);
        optional(request.registrationNo(), company::setRegistrationNo);
        optional(request.industry(), company::setIndustry);
        optional(request.address(), company::setAddress);
        optional(request.city(), company::setCity);
        optional(request.website(), company::setWebsite);
        optional(request.companySize(), company::setCompanySize);
        try {
            // Flushed here so a unique-index refusal is answered as one, not as a 500 at commit.
            companyRepository.saveAndFlush(company);
        } catch (DataIntegrityViolationException ex) {
            throw new ValidationException("That company name or registration number is already used");
        }
        auditService.record(AuditAction.COMPANY_UPDATED, "Company", id, Map.of("name", company.getName()));
        return CompanyDetailResponse.from(company);
    }

    /** Adds another administrator; the generated password is returned once. */
    @Transactional
    public CreatedUserResponse addAdmin(Long companyId, AddCompanyAdminRequest request) {
        find(companyId);
        var provisioned = adminAccountService.provisionUser(
            companyId, request.name().trim(), normalizeEmail(request.email()), UserRole.ADMIN, null);
        var admin = provisioned.user();
        auditService.record(AuditAction.USER_CREATED, "User", admin.getId(),
            Map.of("email", admin.getEmail(), "role", UserRole.ADMIN.name(),
                "companyId", companyId, "via", "operator"));
        return new CreatedUserResponse(
            admin.getId(), admin.getName(), admin.getEmail(), admin.getRole(), provisioned.password());
    }

    /** Issues a company admin a new password. Other roles are reset by their own admin. */
    @Transactional
    public CreatedUserResponse reissueAdminCredentials(Long companyId, Long userId) {
        var admin = userRepository.findByIdAndCompanyId(userId, companyId)
            .filter(user -> user.getRole() == UserRole.ADMIN)
            .orElseThrow(() -> new ResourceNotFoundException("Company admin", "id", userId));
        String password = adminAccountService.issueNewPassword(admin);
        auditService.record(AuditAction.ADMIN_CREDENTIALS_REISSUED, "User", admin.getId(),
            Map.of("email", admin.getEmail(), "companyId", companyId));
        return new CreatedUserResponse(
            admin.getId(), admin.getName(), admin.getEmail(), admin.getRole(), password);
    }

    private Company find(Long id) {
        return companyRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Company", "id", id));
    }

    private static String required(String value, String field) {
        if (value == null || value.isBlank()) {
            throw new ValidationException(field + " is required");
        }
        return value.trim();
    }

    private static void optional(String value, Consumer<String> setter) {
        if (value != null) {
            setter.accept(value.isBlank() ? null : value.trim());
        }
    }

    private static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    private static boolean isDuplicateCompanyName(DataIntegrityViolationException exception) {
        for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
            if (cause instanceof ConstraintViolationException violation
                && "ux_companies_name_lower".equals(violation.getConstraintName())) {
                return true;
            }
            if (cause instanceof SQLException sql
                && "23505".equals(sql.getSQLState())
                && sql.getMessage() != null
                && sql.getMessage().contains("ux_companies_name_lower")) {
                return true;
            }
        }
        return false;
    }
}
