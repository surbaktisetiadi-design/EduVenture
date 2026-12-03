# EduVenture 3D - Versi 6 Belajar Kolaboratif

## Fitur
1. **Arsitektur OOP Murni**: Seluruh elemen 3D, fisika pijakan, NPC, satwa, jaringan, dan UI dipisah per modul.
2. **Multiplayer Supabase Realtime**: Sinkronisasi posisi karakter, animasi jalan/lari/lompat/angkat tangan, chat balon di atas kepala, dan papan peringkat kelas secara real-time.
3. **Kustomisasi Karakter & Peran**:
   - **Siswa**: Pilihan karakter Siswa Laki-laki, Siswi Perempuan, Siswi Berhijab, serta warna baju/seragam.
   - **Guru**: Login menggunakan Token Guru dengan akses **Panel Pantau Guru** (Panggil Semua Siswa, Kuis Serentak, Pengumuman Kelas, Kelola Link Pilar Mapel, Unduh Nilai CSV).
4. **Gedung Pilar Pengetahuan (Web Mapel Pop-up)**:
   - Aula marmer megah dengan 4 Pilar Mapel bercahaya yang terhubung ke tabel `knowledge_pillars` di Supabase.
   - Membuka halaman web materi dari situs luar melalui pop-up `<iframe>` lengkap dengan tombol cadangan *Buka di Tab Baru*.
5. **Lingkungan Hidup & Tidak Kosong**:
   - Jalur batu menuju gedung dan area utama, observatorium berkubah dengan model Matahari dan delapan planet yang bisa diklik untuk membaca pengetahuan, kolam ikan & jembatan kayu lengkung, amfiteater batu, serta satwa aktif.
6. **Efek Suara**: Efek prosedural ringan untuk langkah, lompatan, interaksi, kristal, dan jawaban kuis; suara dapat dimatikan melalui tombol speaker di HUD.
7. **Suasana Dinamis**: Suara air di dekat air mancur/kolam, kicau burung di siang hari, jangkrik pada malam hari, serta fanfare saat misi dan podium.
8. **Ruang Belajar 3D**: Layar presentasi serentak YouTube/Google Slides di Amfiteater, laboratorium pilah sampah 3D, dan mode teleskop dengan fakta planet.
9. **Kolaborasi Kelas**: Pembagian 4 tim dan skor kuis live, obrolan kelas tersimpan, serta toko aksesoris avatar yang dibeli memakai poin.
10. **Evaluasi Guru**: Riwayat sesi kuis tersimpan dan analisis soal yang paling banyak dijawab salah.

## Cara Menjalankan
1. Jalankan versi terbaru `supabase_setup.sql` di **SQL Editor** proyek Supabase Anda. Jika pernah menjalankan skrip sebelumnya, jalankan ulang versi terbaru agar hak akses tabel v6 ikut diterapkan. Skrip menambahkan tabel v6 tanpa menghapus skor atau data v5.
2. Buka `src/config/supabaseConfig.js` lalu isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY`.
3. Jalankan folder ini menggunakan server lokal (seperti ekstensi **Live Server** di VS Code atau `npx serve .`).
4. Di panel Guru, gunakan **Bagi 4 Tim** dan kontrol **Presentasi Amfiteater**. Siswa dapat membuka **Chat Kelas** dan **Toko Aksesoris** dari HUD.
