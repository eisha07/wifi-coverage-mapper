-- SignalMap schema (SQLite). Applied automatically by api/bootstrap.php.
CREATE TABLE IF NOT EXISTS reports (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  building    TEXT    NOT NULL CHECK (building IN ('gate','seecs','nbs','library','smme','sada','cafe','hostels','sports')),
  floor       INTEGER NOT NULL CHECK (floor BETWEEN -1 AND 6),
  spot        TEXT    NOT NULL CHECK (length(spot) BETWEEN 2 AND 40),
  type        TEXT    NOT NULL CHECK (type IN ('no-signal','drops','slow','login')),
  bars        INTEGER NOT NULL CHECK (bars BETWEEN 0 AND 4),
  speed       REAL    NOT NULL CHECK (speed BETWEEN 0 AND 1000),
  observed_at TEXT    NOT NULL,                      -- ISO 8601, UTC
  device      TEXT    NOT NULL CHECK (device IN ('laptop','phone','tablet','other')),
  note        TEXT    NOT NULL DEFAULT '' CHECK (length(note) <= 280),
  reporter    TEXT    NOT NULL,
  status      TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  confirms    INTEGER NOT NULL DEFAULT 0 CHECK (confirms >= 0),
  owner       TEXT                                   -- session owner id; NULL for seeded sample rows
);
CREATE INDEX IF NOT EXISTS idx_reports_building ON reports (building, status);
