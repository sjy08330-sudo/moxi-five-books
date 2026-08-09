CREATE TABLE IF NOT EXISTS story_bibles (
  book_id uuid PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 2,
  data jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS story_bibles_updated_idx ON story_bibles(updated_at DESC);
