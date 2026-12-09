-- Teams are workspace-owned records. Both association tables carry company_id
-- so the database can reject cross-company member or project assignments.
CREATE TABLE teams (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id),
    name VARCHAR(100) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_teams_company_id UNIQUE (company_id, id)
);

CREATE INDEX idx_teams_company_id ON teams (company_id);

CREATE TABLE team_members (
    company_id BIGINT NOT NULL,
    team_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    PRIMARY KEY (company_id, team_id, user_id),
    CONSTRAINT fk_team_members_team
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    CONSTRAINT fk_team_members_company_team
        FOREIGN KEY (company_id, team_id) REFERENCES teams(company_id, id),
    CONSTRAINT fk_team_members_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_team_members_company_user
        FOREIGN KEY (company_id, user_id) REFERENCES users(company_id, id)
);

CREATE INDEX idx_team_members_company_user ON team_members (company_id, user_id);

CREATE TABLE team_projects (
    company_id BIGINT NOT NULL,
    team_id BIGINT NOT NULL,
    project_id BIGINT NOT NULL,
    PRIMARY KEY (company_id, team_id, project_id),
    CONSTRAINT fk_team_projects_team
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    CONSTRAINT fk_team_projects_company_team
        FOREIGN KEY (company_id, team_id) REFERENCES teams(company_id, id),
    CONSTRAINT fk_team_projects_project
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_team_projects_company_project
        FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id)
);

CREATE INDEX idx_team_projects_company_project ON team_projects (company_id, project_id);
