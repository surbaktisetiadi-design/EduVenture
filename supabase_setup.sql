-- ============================================================================
-- SKRIP SQL SUPABASE UNTUK EDUVENTURE 3D (MULTIPLAYER + PILAR PENGETAHUAN)
-- Jalankan skrip ini di menu SQL Editor pada Dashboard Supabase Anda
-- ============================================================================

-- 1. Tabel Token Akses Guru
CREATE TABLE IF NOT EXISTS teacher_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_code TEXT UNIQUE NOT NULL,
  teacher_name TEXT NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Contoh token awal untuk guru (silakan ubah sesuai kebutuhan)
INSERT INTO teacher_tokens (token_code, teacher_name, is_active)
VALUES 
  ('GURU-EDUVENTURE-2026', 'Pak Budi Santoso', TRUE),
  ('ADMIN-KELAS-123', 'Bu Rina Wijaya', TRUE)
ON CONFLICT (token_code) DO NOTHING;

-- Fungsi RPC aman untuk verifikasi token guru
CREATE OR REPLACE FUNCTION verify_teacher_token(input_token TEXT)
RETURNS TABLE(valid BOOLEAN, teacher_name TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT TRUE, t.teacher_name
  FROM teacher_tokens t
  WHERE t.token_code = input_token AND t.is_active = TRUE
  LIMIT 1;
END;
$$;

-- 2. Tabel Skor & Peringkat Siswa
CREATE TABLE IF NOT EXISTS student_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL,
  player_name TEXT NOT NULL,
  gender TEXT DEFAULT 'male',
  score INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(room_code, player_name)
);

-- 3. Tabel Bank Soal Kuis
CREATE TABLE IF NOT EXISTS quiz_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic TEXT NOT NULL,
  question TEXT NOT NULL,
  options JSONB NOT NULL,
  answer_index INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Tabel Pilar Pengetahuan (Link Web Mata Pelajaran Eksternal)
CREATE TABLE IF NOT EXISTS knowledge_pillars (
  pillar_index INTEGER PRIMARY KEY,
  subject_name TEXT NOT NULL,
  description TEXT DEFAULT 'Klik untuk membuka materi pembelajaran interaktif.',
  web_url TEXT NOT NULL,
  accent_color TEXT DEFAULT '#2563eb',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Isi awal 4 Pilar Pengetahuan (Bisa diubah langsung dari Supabase atau Panel Guru)
INSERT INTO knowledge_pillars (pillar_index, subject_name, description, web_url, accent_color)
VALUES
  (0, 'Matematika', 'Portal Materi & Latihan Aljabar dan Geometri', 'https://id.wikipedia.org/wiki/Matematika', '#2563eb'),
  (1, 'IPA & Sains', 'Eksplorasi Fisika, Biologi, dan Tata Surya', 'https://id.wikipedia.org/wiki/Ilmu_pengetahuan_alam', '#059669'),
  (2, 'IPS & Sejarah', 'Sejarah Nusantara, Geografi, dan Ekonomi', 'https://id.wikipedia.org/wiki/Ilmu_pengetahuan_sosial', '#d97706'),
  (3, 'Bahasa & Literasi', 'Tata Bahasa Indonesia, Sastra, dan Literasi Digital', 'https://id.wikipedia.org/wiki/Bahasa_Indonesia', '#7c3aed')
ON CONFLICT (pillar_index) DO NOTHING;

-- Aktifkan RLS & Kebijakan Akses Publik Baca/Tulis untuk Game
ALTER TABLE student_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_pillars ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read scores" ON student_scores;
CREATE POLICY "Public read scores" ON student_scores FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public upsert scores" ON student_scores;
CREATE POLICY "Public upsert scores" ON student_scores FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update scores" ON student_scores;
CREATE POLICY "Public update scores" ON student_scores FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Public read quizzes" ON quiz_questions;
CREATE POLICY "Public read quizzes" ON quiz_questions FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read pillars" ON knowledge_pillars;
CREATE POLICY "Public read pillars" ON knowledge_pillars FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public update pillars" ON knowledge_pillars;
CREATE POLICY "Public update pillars" ON knowledge_pillars FOR UPDATE USING (true);
DROP POLICY IF EXISTS "Public insert pillars" ON knowledge_pillars;
CREATE POLICY "Public insert pillars" ON knowledge_pillars FOR INSERT WITH CHECK (true);

-- 5. Kuis Live: sesi dan jawaban untuk riwayat serta analisis butir soal
CREATE TABLE IF NOT EXISTS quiz_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL,
  topic TEXT NOT NULL,
  started_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS quiz_session_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
  question_index INTEGER NOT NULL CHECK (question_index >= 0),
  question_text TEXT NOT NULL,
  student_id TEXT NOT NULL,
  player_name TEXT NOT NULL,
  team_id TEXT,
  answer_index INTEGER NOT NULL CHECK (answer_index >= 0),
  is_correct BOOLEAN NOT NULL,
  points_awarded INTEGER NOT NULL DEFAULT 0 CHECK (points_awarded >= 0),
  answered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, student_id, question_index)
);

ALTER TABLE quiz_session_answers
  ADD COLUMN IF NOT EXISTS points_awarded INTEGER NOT NULL DEFAULT 0;

ALTER TABLE quiz_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_session_answers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read quiz sessions" ON quiz_sessions;
CREATE POLICY "Public read quiz sessions" ON quiz_sessions FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public insert quiz sessions" ON quiz_sessions;
CREATE POLICY "Public insert quiz sessions" ON quiz_sessions FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update quiz sessions" ON quiz_sessions;
CREATE POLICY "Public update quiz sessions" ON quiz_sessions FOR UPDATE USING (true);
DROP POLICY IF EXISTS "Public read quiz answers" ON quiz_session_answers;
CREATE POLICY "Public read quiz answers" ON quiz_session_answers FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public insert quiz answers" ON quiz_session_answers;
CREATE POLICY "Public insert quiz answers" ON quiz_session_answers FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update quiz answers" ON quiz_session_answers;
CREATE POLICY "Public update quiz answers" ON quiz_session_answers FOR UPDATE USING (true);

-- 6. Obrolan kelas, pembagian tim, dan presentasi aktif per ruangan
CREATE TABLE IF NOT EXISTS class_chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL,
  player_id TEXT NOT NULL,
  player_name TEXT NOT NULL,
  player_role TEXT NOT NULL DEFAULT 'student',
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 240),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS class_team_assignments (
  room_code TEXT NOT NULL,
  student_id TEXT NOT NULL,
  team_id TEXT NOT NULL CHECK (team_id IN ('red', 'blue', 'green', 'yellow')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_code, student_id)
);

CREATE TABLE IF NOT EXISTS class_presentations (
  room_code TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  source_url TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS student_inventory (
  room_code TEXT NOT NULL,
  player_name TEXT NOT NULL,
  owned_accessories JSONB NOT NULL DEFAULT '[]'::jsonb,
  equipped_accessory TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_code, player_name)
);

ALTER TABLE class_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_team_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_presentations ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_inventory ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read class chat" ON class_chat_messages;
CREATE POLICY "Public read class chat" ON class_chat_messages FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public insert class chat" ON class_chat_messages;
CREATE POLICY "Public insert class chat" ON class_chat_messages FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public read team assignments" ON class_team_assignments;
CREATE POLICY "Public read team assignments" ON class_team_assignments FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public upsert team assignments" ON class_team_assignments;
CREATE POLICY "Public upsert team assignments" ON class_team_assignments FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update team assignments" ON class_team_assignments;
CREATE POLICY "Public update team assignments" ON class_team_assignments FOR UPDATE USING (true);
DROP POLICY IF EXISTS "Public read class presentation" ON class_presentations;
CREATE POLICY "Public read class presentation" ON class_presentations FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public insert class presentation" ON class_presentations;
CREATE POLICY "Public insert class presentation" ON class_presentations FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update class presentation" ON class_presentations;
CREATE POLICY "Public update class presentation" ON class_presentations FOR UPDATE USING (true);
DROP POLICY IF EXISTS "Public delete class presentation" ON class_presentations;
CREATE POLICY "Public delete class presentation" ON class_presentations FOR DELETE USING (true);
DROP POLICY IF EXISTS "Public read student inventory" ON student_inventory;
CREATE POLICY "Public read student inventory" ON student_inventory FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public upsert student inventory" ON student_inventory;
CREATE POLICY "Public upsert student inventory" ON student_inventory FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public update student inventory" ON student_inventory;
CREATE POLICY "Public update student inventory" ON student_inventory FOR UPDATE USING (true);

-- Hak tabel Postgres diperlukan selain policy RLS agar Supabase REST API dapat mengakses tabel.
GRANT SELECT, INSERT, UPDATE ON TABLE public.quiz_sessions TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.quiz_session_answers TO anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.class_chat_messages TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.class_team_assignments TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.class_presentations TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.student_inventory TO anon, authenticated;
