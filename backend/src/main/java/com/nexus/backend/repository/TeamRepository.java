package com.nexus.backend.repository;

import com.nexus.backend.domain.team.Team;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TeamRepository extends JpaRepository<Team, Long> {

    /** Fetches both small assignment sets with the team's company-scoped listing. */
    @EntityGraph(attributePaths = {"memberIds", "projectIds"})
    @Query("select distinct t from Team t where t.companyId = :companyId order by t.name asc")
    List<Team> findAllForCompany(@Param("companyId") Long companyId);

    /** Loads assignments in the same query as the team for mutation responses. */
    @EntityGraph(attributePaths = {"memberIds", "projectIds"})
    @Query("select distinct t from Team t where t.id = :id and t.companyId = :companyId")
    Optional<Team> findScopedWithAssignments(@Param("id") Long id, @Param("companyId") Long companyId);

    Optional<Team> findByIdAndCompanyId(Long id, Long companyId);
}
