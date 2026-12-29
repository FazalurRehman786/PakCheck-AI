CREATE TABLE IF NOT EXISTS pc_task (
 id TEXT PRIMARY KEY NOT NULL,
 started BIGINT NOT NULL,
 expires BIGINT NOT NULL,
 total BIGINT NOT NULL,
 done BIGINT NOT NULL DEFAULT 0,
 finished BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS pc_expiry ON pc_task(expires);

CREATE TABLE IF NOT EXISTS pc_answer (
 task TEXT NOT NULL REFERENCES pc_task(id) ON DELETE CASCADE,
 route BIGINT NOT NULL,
 part BIGINT NOT NULL,
 payload BYTEA NOT NULL,
 PRIMARY KEY (task,route,part)
);

CREATE TABLE IF NOT EXISTS pc_limit (
 bucket TEXT PRIMARY KEY NOT NULL,
 uses BIGINT NOT NULL,
 until_ms BIGINT NOT NULL
);

CREATE TABLE members (
  uid TEXT PRIMARY KEY NOT NULL,
  created BIGINT NOT NULL,
  member_id TEXT UNIQUE NOT NULL,
  customer TEXT UNIQUE,
  subscription TEXT,
  billing_state TEXT NOT NULL DEFAULT 'none',
  paid_until BIGINT NOT NULL DEFAULT 0,
  cancel_end BIGINT NOT NULL DEFAULT 0,
  refresh_seq BIGINT NOT NULL DEFAULT 0,
  applied_seq BIGINT NOT NULL DEFAULT 0,
  operation TEXT,
  operation_end BIGINT NOT NULL DEFAULT 0,
  checkout_id TEXT,
  checkout_end BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE passes (
  digest TEXT PRIMARY KEY NOT NULL,
  issued BIGINT NOT NULL,
  issuer TEXT NOT NULL,
  claimed_by TEXT REFERENCES members(uid),
  claimed BIGINT,
  valid_until BIGINT
);

CREATE INDEX pass_access ON passes(claimed_by,valid_until);

CREATE TABLE billing_events (
  event_id TEXT PRIMARY KEY NOT NULL, processed BIGINT NOT NULL
);

CREATE TABLE issuer (
  role TEXT PRIMARY KEY NOT NULL CHECK(role='owner'),
  uid TEXT UNIQUE NOT NULL REFERENCES members(uid)
);

ALTER TABLE members ADD COLUMN email TEXT;
ALTER TABLE passes ADD COLUMN code_id TEXT;
ALTER TABLE passes ADD COLUMN suffix TEXT;
ALTER TABLE passes ADD COLUMN revoked BIGINT;
CREATE UNIQUE INDEX code_identifiers ON passes(code_id);
CREATE INDEX member_created ON members(created,uid);
CREATE INDEX code_created ON passes(issued,code_id);
