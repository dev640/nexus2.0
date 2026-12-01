package com.nexus.backend.dto;

import com.nexus.backend.domain.audit.AuditLog;

import java.time.LocalDateTime;
import java.util.Map;

/** One audit row. Returned only from a SUPER_ADMIN endpoint. */
public record AuditEntryResponse(
    Long id,
    LocalDateTime createdAt,
    String action,
    String actorEmail,
    Long companyId,
    String entityType,
    String entityId,
    String ip,
    Map<String, Object> metadata
) {
    public static AuditEntryResponse from(AuditLog row) {
        return new AuditEntryResponse(row.getId(), row.getCreatedAt(), row.getAction(), row.getActorEmail(),
            row.getCompanyId(), row.getEntityType(), row.getEntityId(), row.getIp(), row.getMetadata());
    }
}
