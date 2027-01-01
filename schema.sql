CREATE TABLE IF NOT EXISTS agenda(day TEXT PRIMARY KEY, races TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS installs(
  reader TEXT PRIMARY KEY, phone TEXT UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS results(
  race TEXT NOT NULL, stage INTEGER NOT NULL CHECK(stage>0),
  day TEXT NOT NULL, winner TEXT NOT NULL, standings TEXT NOT NULL,
  PRIMARY KEY(race, stage)
);
CREATE TABLE IF NOT EXISTS progress(
  reader TEXT NOT NULL, race TEXT NOT NULL, stage INTEGER NOT NULL,
  PRIMARY KEY(reader, race)
);
CREATE INDEX IF NOT EXISTS results_day ON results(day);
CREATE TABLE IF NOT EXISTS links(
  digest TEXT PRIMARY KEY, reader TEXT NOT NULL, race TEXT NOT NULL,
  stage INTEGER NOT NULL, day TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS published(
  race TEXT, stage INTEGER, at INTEGER, PRIMARY KEY(race,stage)
);
CREATE TRIGGER IF NOT EXISTS publication AFTER INSERT ON results BEGIN
  INSERT INTO published VALUES(new.race,new.stage,unixepoch()) ON CONFLICT DO NOTHING;
END;
INSERT OR IGNORE INTO published SELECT race,stage,unixepoch() FROM results;

-- Older installations keep their implicit spoiler protection and timer.
CREATE TABLE IF NOT EXISTS defaults_by_reader(
  reader TEXT PRIMARY KEY REFERENCES installs(reader) ON DELETE CASCADE,
  mode TEXT NOT NULL, hours INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS rotation(
  reader TEXT PRIMARY KEY REFERENCES installs(reader) ON DELETE CASCADE,
  lineup TEXT NOT NULL, slot INTEGER NOT NULL, position INTEGER NOT NULL,
  hold_until INTEGER NOT NULL DEFAULT 0
);

-- Only rehearsal links may point at an archived day. Their progress is separate.
CREATE TABLE IF NOT EXISTS replay_links(
  digest TEXT PRIMARY KEY REFERENCES links(digest) ON DELETE CASCADE,
  progress_reader TEXT NOT NULL, issued INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cx_sources(
  race TEXT PRIMARY KEY, day TEXT NOT NULL, source_id TEXT NOT NULL,
  checked INTEGER NOT NULL DEFAULT 0
);

-- Replaces rotation, which held one position per reader. One reader can now run
-- several displays, so the position also depends on the display and its filters.
CREATE TABLE IF NOT EXISTS rotation_views(
  reader TEXT NOT NULL REFERENCES installs(reader) ON DELETE CASCADE,
  view TEXT NOT NULL,
  lineup TEXT NOT NULL, slot INTEGER NOT NULL, position INTEGER NOT NULL,
  hold_until INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(reader, view)
);
