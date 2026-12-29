CREATE TABLE pc_accounts (
  uid TEXT PRIMARY KEY NOT NULL,
  label TEXT NOT NULL,
  created INTEGER NOT NULL,
  suspended INTEGER NOT NULL DEFAULT 0 CHECK (suspended IN (0,1)),
  expires INTEGER NOT NULL DEFAULT 0,
  settings TEXT
);
--> statement-breakpoint
CREATE INDEX pc_member_created ON pc_accounts(created DESC);
--> statement-breakpoint
CREATE TABLE pc_management (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  uid TEXT NOT NULL REFERENCES pc_accounts(uid) ON DELETE RESTRICT,
  price INTEGER NOT NULL DEFAULT 2000 CHECK (price BETWEEN 0 AND 999999),
  offer TEXT NOT NULL DEFAULT 'PakCheck Pro',
  contact TEXT NOT NULL DEFAULT '',
  changed INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE pc_passes (
  digest TEXT NOT NULL PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  suffix TEXT NOT NULL,
  issued INTEGER NOT NULL,
  redeem_by INTEGER NOT NULL,
  claimed TEXT,
  activation TEXT,
  redeemed INTEGER,
  revoked INTEGER,
  CHECK (redeemed IS NULL OR revoked IS NULL)
);
--> statement-breakpoint
CREATE INDEX pc_passes_by_issued ON pc_passes(issued DESC);
--> statement-breakpoint
CREATE TABLE pc_summaries (
  uid TEXT NOT NULL REFERENCES pc_accounts(uid) ON DELETE CASCADE,
  report TEXT NOT NULL,
  recorded INTEGER NOT NULL,
  words INTEGER NOT NULL,
  matched INTEGER NOT NULL,
  considered INTEGER NOT NULL,
  sources INTEGER NOT NULL,
  scope TEXT NOT NULL,
  PRIMARY KEY (uid,report)
);
--> statement-breakpoint
CREATE INDEX pc_member_report_time ON pc_summaries(uid,recorded DESC);
--> statement-breakpoint
CREATE TABLE pc_membership_events (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  action TEXT NOT NULL,
  subject TEXT NOT NULL,
  recorded INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE pc_requests (
  uid TEXT PRIMARY KEY NOT NULL REFERENCES pc_accounts(uid) ON DELETE CASCADE,
  contact TEXT NOT NULL,
  requested INTEGER NOT NULL
);
