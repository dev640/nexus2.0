-- A person's own title, typed by the admin who creates the account:
-- "Backend Engineer", "Head of Design", "Finance Lead".
--
-- Deliberately separate from users.role. Role is the permission grant the
-- application enforces; designation is what the person is called on their team,
-- so it can be anything and is never read by an access rule. Nullable because
-- existing accounts predate the field and an admin may simply not know it.
ALTER TABLE users ADD COLUMN designation VARCHAR(100);
