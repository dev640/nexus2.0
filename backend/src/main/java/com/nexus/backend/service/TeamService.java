package com.nexus.backend.service;

import com.nexus.backend.domain.team.Team;
import com.nexus.backend.dto.TeamRequest;
import com.nexus.backend.dto.TeamResponse;
import com.nexus.backend.exception.ResourceNotFoundException;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.repository.ProjectRepository;
import com.nexus.backend.repository.TeamRepository;
import com.nexus.backend.repository.UserRepository;
import com.nexus.backend.tenant.CurrentTenant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class TeamService {

    private final TeamRepository teamRepository;
    private final UserRepository userRepository;
    private final ProjectRepository projectRepository;
    private final CurrentTenant currentTenant;

    @Transactional(readOnly = true)
    public List<TeamResponse> findAll() {
        return teamRepository.findAllForCompany(currentTenant.require()).stream()
            .map(this::mapToResponse)
            .toList();
    }

    @Transactional
    public TeamResponse create(TeamRequest request) {
        String name = request.name().trim();
        if (name.length() < 2) {
            throw new ValidationException("Team name must contain at least 2 characters");
        }

        Team team = new Team();
        team.setName(name);
        return mapToResponse(teamRepository.save(team));
    }

    @Transactional
    public void delete(Long id) {
        Team team = findTeam(id, currentTenant.require());
        teamRepository.delete(team);
    }

    @Transactional
    public TeamResponse addMember(Long teamId, Long userId) {
        Long companyId = currentTenant.require();
        if (!userRepository.existsByIdAndCompanyId(userId, companyId)) {
            throw new ResourceNotFoundException("User", "id", userId);
        }
        Team team = findTeamWithAssignments(teamId, companyId);
        team.getMemberIds().add(userId);
        team.touch();
        return mapToResponse(team);
    }

    @Transactional
    public TeamResponse removeMember(Long teamId, Long userId) {
        Team team = findTeamWithAssignments(teamId, currentTenant.require());
        team.getMemberIds().remove(userId);
        team.touch();
        return mapToResponse(team);
    }

    @Transactional
    public TeamResponse assignProject(Long teamId, Long projectId) {
        Long companyId = currentTenant.require();
        if (!projectRepository.existsByIdAndCompanyId(projectId, companyId)) {
            throw new ResourceNotFoundException("Project", "id", projectId);
        }
        Team team = findTeamWithAssignments(teamId, companyId);
        team.getProjectIds().add(projectId);
        team.touch();
        return mapToResponse(team);
    }

    @Transactional
    public TeamResponse unassignProject(Long teamId, Long projectId) {
        Team team = findTeamWithAssignments(teamId, currentTenant.require());
        team.getProjectIds().remove(projectId);
        team.touch();
        return mapToResponse(team);
    }

    private Team findTeam(Long id, Long companyId) {
        return teamRepository.findByIdAndCompanyId(id, companyId)
            .orElseThrow(() -> new ResourceNotFoundException("Team", "id", id));
    }

    private Team findTeamWithAssignments(Long id, Long companyId) {
        return teamRepository.findScopedWithAssignments(id, companyId)
            .orElseThrow(() -> new ResourceNotFoundException("Team", "id", id));
    }

    private TeamResponse mapToResponse(Team team) {
        return new TeamResponse(
            team.getId(),
            team.getName(),
            team.getMemberIds().stream().sorted().toList(),
            team.getProjectIds().stream().sorted().toList()
        );
    }
}
