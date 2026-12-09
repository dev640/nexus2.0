package com.nexus.backend.web;

import com.nexus.backend.dto.TeamRequest;
import com.nexus.backend.dto.TeamResponse;
import com.nexus.backend.security.WorkspaceManage;
import com.nexus.backend.service.TeamService;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/teams")
@RequiredArgsConstructor
public class TeamController {

    private final TeamService teamService;

    @GetMapping
    public ResponseEntity<List<TeamResponse>> listTeams() {
        return ResponseEntity.ok(teamService.findAll());
    }

    @WorkspaceManage
    @PostMapping
    public ResponseEntity<TeamResponse> createTeam(@Valid @RequestBody TeamRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(teamService.create(request));
    }

    @WorkspaceManage
    @DeleteMapping("/{teamId}")
    public ResponseEntity<Void> deleteTeam(@PathVariable Long teamId) {
        teamService.delete(teamId);
        return ResponseEntity.noContent().build();
    }

    @WorkspaceManage
    @PutMapping("/{teamId}/members/{userId}")
    public ResponseEntity<TeamResponse> addMember(@PathVariable Long teamId, @PathVariable Long userId) {
        return ResponseEntity.ok(teamService.addMember(teamId, userId));
    }

    @WorkspaceManage
    @DeleteMapping("/{teamId}/members/{userId}")
    public ResponseEntity<TeamResponse> removeMember(@PathVariable Long teamId, @PathVariable Long userId) {
        return ResponseEntity.ok(teamService.removeMember(teamId, userId));
    }

    @WorkspaceManage
    @PutMapping("/{teamId}/projects/{projectId}")
    public ResponseEntity<TeamResponse> assignProject(@PathVariable Long teamId, @PathVariable Long projectId) {
        return ResponseEntity.ok(teamService.assignProject(teamId, projectId));
    }

    @WorkspaceManage
    @DeleteMapping("/{teamId}/projects/{projectId}")
    public ResponseEntity<TeamResponse> unassignProject(@PathVariable Long teamId, @PathVariable Long projectId) {
        return ResponseEntity.ok(teamService.unassignProject(teamId, projectId));
    }
}
