package com.nexus.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Size;

/**
 * SUPER_ADMIN edit of a company profile. A field left out stays as it is; an
 * empty optional field is cleared. Status is changed only by suspend and resume.
 */
public record UpdateCompanyRequest(
    @Size(max = 200) String name,
    @Size(max = 200) String legalName,
    @Size(max = 100) String registrationNo,
    @Size(max = 100) String industry,
    @Size(max = 2000) String address,
    @Size(max = 100) String city,
    @Size(max = 100) String country,
    @Size(max = 100) String contactPerson,
    @Email(message = "Contact email should be valid") @Size(max = 255) String contactEmail,
    @Size(max = 50) String contactPhone,
    @Size(max = 255) String website,
    @Size(max = 50) String companySize
) {}
