-- F1 Analysis: Initial PostgreSQL schema for Supabase
-- Run this in Supabase SQL Editor or via `supabase db push`

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Users Table
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  password_hash text NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  provider text NOT NULL DEFAULT 'credentials' CHECK (provider IN ('credentials', 'google')),
  favorite_team text NOT NULL DEFAULT '',
  favorite_driver text NOT NULL DEFAULT '',
  favorite_circuit text NOT NULL DEFAULT '',
  member_since text NOT NULL DEFAULT to_char(now(), 'YYYY'),
  profile_completed boolean NOT NULL DEFAULT false,
  predictions_count integer NOT NULL DEFAULT 0 CHECK (predictions_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_lowercase_chk CHECK (email = lower(btrim(email)))
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uidx
  ON public.users (lower(email));

-- Automatically maintain updated_at on row updates
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Bookmarks Table
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  year integer NOT NULL,
  round integer NOT NULL,
  gp_name text NOT NULL,
  location text NOT NULL DEFAULT '',
  event_date text NOT NULL DEFAULT '',
  p1_driver text NOT NULL DEFAULT '',
  p1_team text NOT NULL DEFAULT '',
  p1_lap_time text NOT NULL DEFAULT '',
  q1_lap_time text NOT NULL DEFAULT '',
  win_prob_pct numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bookmarks_user_year_round_unique UNIQUE (user_id, year, round)
);

CREATE INDEX IF NOT EXISTS bookmarks_user_id_idx
  ON public.bookmarks (user_id);

-- Atomic helper for incrementing a user's predictions_count
CREATE OR REPLACE FUNCTION public.increment_predictions_count(target_user_id uuid)
RETURNS integer
LANGUAGE sql
AS $$
  UPDATE public.users
  SET predictions_count = predictions_count + 1
  WHERE id = target_user_id
  RETURNING predictions_count;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security (server uses service_role key; block direct anon access)
-- ---------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;
