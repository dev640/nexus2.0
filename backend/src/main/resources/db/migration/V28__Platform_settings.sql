CREATE TABLE platform_settings (
    id smallint PRIMARY KEY CHECK (id = 1),
    revision bigint NOT NULL DEFAULT 0,
    mode varchar(12) NOT NULL DEFAULT 'OFF' CHECK (mode IN ('OFF','IMMEDIATE','SCHEDULED')),
    starts_at timestamptz,
    ends_at timestamptz,
    message varchar(300) NOT NULL DEFAULT 'Workspace updates are paused for maintenance.',
    CHECK ((mode = 'SCHEDULED' AND starts_at IS NOT NULL AND ends_at IS NOT NULL AND starts_at < ends_at)
        OR (mode <> 'SCHEDULED' AND starts_at IS NULL AND ends_at IS NULL))
);
INSERT INTO platform_settings (id) VALUES (1);
