package com.nexus.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** SUPER_ADMIN request to create a company and its first administrator. */
public record CreateCompanyRequest(
    @NotBlank(message = "Name is required")
    @Size(min = 2, max = 200, message = "Name must be between 2 and 200 characters")
    String name,

    @NotBlank(message = "Name is required")
    @Size(min = 2, max = 100, message = "Name must be between 2 and 100 characters")
    String adminName,

    @NotBlank(message = "Email is required")
    @Email(message = "Email should be valid")
    String adminEmail,

    @NotBlank(message = "Contact person is required")
    @Size(max = 100, message = "Contact person must not exceed 100 characters")
    String contactPerson,

    @NotBlank(message = "Contact email is required")
    @Email(message = "Contact email should be valid")
    @Size(max = 255, message = "Contact email must not exceed 255 characters")
    String contactEmail,

    @NotBlank(message = "Contact phone is required")
    @Size(max = 50, message = "Contact phone must not exceed 50 characters")
    String contactPhone,

    @NotBlank(message = "Country is required")
    @Size(max = 100, message = "Country must not exceed 100 characters")
    String country
) {}
