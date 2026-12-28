CREATE TABLE IF NOT EXISTS pc_task (
 id TEXT PRIMARY KEY NOT NULL,
 started INTEGER NOT NULL,
 expires INTEGER NOT NULL,
 total INTEGER NOT NULL,
 done INTEGER NOT NULL DEFAULT 0,
 finished INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS pc_expiry ON pc_task(expires);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS pc_answer (
 task TEXT NOT NULL REFERENCES pc_task(id) ON DELETE CASCADE,
 route INTEGER NOT NULL,
 part INTEGER NOT NULL,
 payload BLOB NOT NULL,
 PRIMARY KEY (task,route,part)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS pc_limit (
 bucket TEXT PRIMARY KEY NOT NULL,
 uses INTEGER NOT NULL,
 until_ms INTEGER NOT NULL
);
