ALTER TABLE members ADD COLUMN email TEXT;
ALTER TABLE passes ADD COLUMN code_id TEXT;
ALTER TABLE passes ADD COLUMN suffix TEXT;
ALTER TABLE passes ADD COLUMN revoked INTEGER;
CREATE UNIQUE INDEX code_identifiers ON passes(code_id);
CREATE INDEX member_created ON members(created,uid);
CREATE INDEX code_created ON passes(issued,code_id);
