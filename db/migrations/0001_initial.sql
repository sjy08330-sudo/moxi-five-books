CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS profiles (
  user_id text PRIMARY KEY,
  display_name text,
  preferred_font text NOT NULL DEFAULT 'song' CHECK (preferred_font IN ('song','wenkai','source-serif')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS style_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text UNIQUE NOT NULL, name text NOT NULL,
  description text NOT NULL, labels jsonb NOT NULL DEFAULT '[]', style_vector vector(24) NOT NULL,
  source_metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS books (
  id uuid PRIMARY KEY, user_id text NOT NULL, title text NOT NULL, status text NOT NULL DEFAULT 'serial',
  genres jsonb NOT NULL DEFAULT '[]', relationship text NOT NULL, length_mode text NOT NULL,
  chapter_count integer NOT NULL CHECK (chapter_count IN (5,10,15,20)), target_words integer NOT NULL,
  current_words integer NOT NULL DEFAULT 0, completed_chapters integer NOT NULL DEFAULT 0,
  font text NOT NULL DEFAULT 'song', protagonist_a text NOT NULL, protagonist_b text NOT NULL,
  core_element text NOT NULL, logline text NOT NULL, world_rules jsonb NOT NULL DEFAULT '[]',
  style_vector vector(24) NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS books_user_updated_idx ON books(user_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS books_style_vector_idx ON books USING hnsw (style_vector vector_cosine_ops);
CREATE TABLE IF NOT EXISTS book_volumes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), book_id uuid NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  volume_index integer NOT NULL, title text NOT NULL, chapter_count integer NOT NULL, outline jsonb NOT NULL,
  UNIQUE(book_id,volume_index)
);
CREATE TABLE IF NOT EXISTS chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), book_id uuid NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  volume_index integer NOT NULL DEFAULT 1, chapter_index integer NOT NULL, title text NOT NULL,
  content text NOT NULL DEFAULT '', summary text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'pending',
  word_count integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(book_id,volume_index,chapter_index)
);
CREATE TABLE IF NOT EXISTS chapter_memories (
  book_id uuid PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE, canon jsonb NOT NULL DEFAULT '{}',
  unresolved_hooks jsonb NOT NULL DEFAULT '[]', updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS favorites (
  user_id text NOT NULL, book_id uuid NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,book_id)
);
CREATE TABLE IF NOT EXISTS preference_profiles (
  user_id text PRIMARY KEY, style_vector vector(24) NOT NULL, labels jsonb NOT NULL DEFAULT '[]',
  favorite_count integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS generation_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, book_id uuid REFERENCES books(id) ON DELETE CASCADE,
  kind text NOT NULL, idempotency_key text UNIQUE, status text NOT NULL DEFAULT 'pending',
  error_code text, prompt_tokens integer, completion_tokens integer, created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz
);
CREATE TABLE IF NOT EXISTS daily_usage (
  user_id text NOT NULL, usage_date date NOT NULL, kind text NOT NULL, count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,usage_date,kind)
);
CREATE TABLE IF NOT EXISTS source_connectors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, base_url text NOT NULL,
  rights_status text NOT NULL CHECK (rights_status IN ('public_domain','licensed','blocked','unknown')),
  enabled boolean NOT NULL DEFAULT false, config jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS source_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), connector_id uuid REFERENCES source_connectors(id), source_url text UNIQUE,
  title text, author text, encoding text, rights_status text NOT NULL DEFAULT 'unknown',
  derived_style jsonb, raw_retained boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
