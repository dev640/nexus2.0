package com.nexus.backend.dto;

import com.nexus.backend.domain.company.Company;

import java.time.LocalDateTime;

/** A company's full profile. Returned only from a SUPER_ADMIN endpoint. */
public record CompanyDetailResponse(
    Long id,
    String name,
    String status,
    String legalName,
    String registrationNo,
    String industry,
    String address,
    String city,
    String country,
    String contactPerson,
    String contactEmail,
    String contactPhone,
    String website,
    String companySize,
    LocalDateTime createdAt
) {
    public static CompanyDetailResponse from(Company c) {
        return new CompanyDetailResponse(c.getId(), c.getName(), c.getStatus(), c.getLegalName(),
            c.getRegistrationNo(), c.getIndustry(), c.getAddress(), c.getCity(), c.getCountry(),
            c.getContactPerson(), c.getContactEmail(), c.getContactPhone(), c.getWebsite(),
            c.getCompanySize(), c.getCreatedAt());
    }
}
