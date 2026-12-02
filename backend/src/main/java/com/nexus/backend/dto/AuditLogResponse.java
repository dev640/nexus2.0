package com.nexus.backend.dto;

import java.time.LocalDateTime;
import java.util.Map;

/** Response DTO for an audit log entry shown in the admin audit listing. */
public record AuditLogResponse(
    Long id,
    String actorEmail,
    Long companyId,
    String action,
    String entityType,
    String entityId,
    String ip,
    LocalDateTime createdAt,
    Map<String, Object> metadata
) {
    public static AuditLogResponse fromEntity(com.nexus.backend.domain.audit.AuditLog entity) {
        return new AuditLogResponse(
            entity.getId(),
            entity.getActorEmail(),
            entity.getCompanyId(),
            entity.getAction(),
            entity.getEntityType(),
            entity.getEntityId(),
            entity.getIp(),
            entity.getCreatedAt(),
            entity.getMetadata()
        );
    }
}