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
