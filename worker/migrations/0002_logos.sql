-- Logos de las instituciones cuando no hay un bucket R2 configurado (ver src/lib/logos.ts).
CREATE TABLE logos (
  key TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  data BLOB NOT NULL,
  created_at TEXT NOT NULL
);
