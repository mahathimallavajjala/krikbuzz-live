-- 002_match_seq.sql: Track monotonic sequence number per match across infinite demo loops

ALTER TABLE matches
  ADD COLUMN IF NOT EXISTS last_seq BIGINT NOT NULL DEFAULT 0;
