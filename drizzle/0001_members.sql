CREATE TABLE members (
  uid TEXT PRIMARY KEY NOT NULL,
  created INTEGER NOT NULL,
  member_id TEXT UNIQUE NOT NULL,
  customer TEXT UNIQUE,
  subscription TEXT,
  billing_state TEXT NOT NULL DEFAULT 'none',
  paid_until INTEGER NOT NULL DEFAULT 0,
  cancel_end INTEGER NOT NULL DEFAULT 0,
  refresh_seq INTEGER NOT NULL DEFAULT 0,
  applied_seq INTEGER NOT NULL DEFAULT 0,
  operation TEXT,
  operation_end INTEGER NOT NULL DEFAULT 0,
  checkout_id TEXT,
  checkout_end INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE passes (
  digest TEXT PRIMARY KEY NOT NULL,
  issued INTEGER NOT NULL,
  issuer TEXT NOT NULL,
  claimed_by TEXT REFERENCES members(uid),
  claimed INTEGER,
  valid_until INTEGER
);
--> statement-breakpoint
CREATE INDEX pass_access ON passes(claimed_by,valid_until);
--> statement-breakpoint
CREATE TABLE billing_events (
  event_id TEXT PRIMARY KEY NOT NULL, processed INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE issuer (
  role TEXT PRIMARY KEY NOT NULL CHECK(role='owner'),
  uid TEXT UNIQUE NOT NULL REFERENCES members(uid)
);
