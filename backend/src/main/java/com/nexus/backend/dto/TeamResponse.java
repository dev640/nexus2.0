package com.nexus.backend.dto;

import java.util.List;

public record TeamResponse(
    Long id,
    String name,
    List<Long> memberIds,
    List<Long> projectIds
) {}
