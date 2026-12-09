package com.nexus.backend.dto;

import java.time.LocalDate;
import java.util.List;

/** Explicit projections shared by the platform views and their exports. */
public final class PlatformReports {
    private PlatformReports() {}

    public record Filters(Long companyId, String action, String user, String q, LocalDate from, LocalDate to) {}
    public record Event(long id, String createdAt, String action, Long actorUserId, String actorEmail,
                        Long companyId, String companyName, String entityType, String entityId) {}
    public record EventPage(List<Event> items, long total, int page, int size) {}
    public record CountPoint(String period, long count) {}
    public record RoleCount(String role, long count) {}
    public record StatusPoint(String period, long suspended, long reinstated) {}
    public record CompanyStatistics(long companyId, List<RoleCount> roleBreakdown, List<CountPoint> activityHeatmap,
                                    List<CountPoint> accountGrowth, List<Event> suspensionHistory) {}
    public record PlatformStatistics(List<CountPoint> companyGrowth, List<RoleCount> roleBreakdown,
                                     List<StatusPoint> suspensionRecovery) {}
    public record RoleHistoryEntry(long id, String createdAt, String actorEmail, String fromRole, String toRole) {}
}
