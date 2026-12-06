-- Quota global : une réservation au maximum par journée UTC.
-- Aucune requête, image ou vidéo n'est conservée dans cette table.
CREATE TABLE IF NOT EXISTS mia_video_daily_quota (
  utc_day TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL
);
