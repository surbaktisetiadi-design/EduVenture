import { gameConfig } from '../config/gameConfig.js';
import { LobbyUI } from './LobbyUI.js';

export class HudUI {
  constructor(networkManager, handlers) {
    this.network = networkManager;
    this.handlers = handlers;
    this.onlineUsers = [];

    this.liveQuizActive = false;
    this.liveQuizTopic = 'Matematika';
    this.liveQuizIndex = 0;

    this.uiLayer = document.getElementById('ui-layer');
    this.teacherPanel = document.getElementById('teacher-panel');
    this.leaderboardList = document.getElementById('leaderboard-list');
    this.banner = document.getElementById('broadcast-banner');

    this._bindEvents();
  }

  init(roomCode, userMeta) {
    this.uiLayer.classList.remove('hidden');
    document.getElementById('room-box').textContent = `🏫 Ruang: ${roomCode.toUpperCase()}`;
    if (userMeta.role === 'teacher') {
      this.teacherPanel.classList.remove('hidden');
    }
  }

  _bindEvents() {
    document.querySelectorAll('.social-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.emote) {
          this.handlers.onEmote(btn.dataset.emote, btn.dataset.hand === '1');
        } else if (btn.dataset.chat) {
          this.handlers.onChat(btn.dataset.chat);
        }
      });
    });

    // Tombol Layar Penuh & Keluar Sesi
    const btnFullscreen = document.getElementById('btn-fullscreen-toggle');
    if (btnFullscreen) {
      btnFullscreen.addEventListener('click', async () => {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen?.();
          await screen.orientation?.lock?.('landscape').catch(() => {});
        } else {
          await document.exitFullscreen?.();
        }
      });
    }

    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
      btnLogout.addEventListener('click', () => {
        LobbyUI.clearSession();
        window.location.reload();
      });
    }

    document.getElementById('btn-summon').addEventListener('click', () => {
      this.handlers.onSummonStudents();
    });

    // Kontrol Kuis Live Bertahap (Mulai -> Next -> Akhiri)
    const btnStartQuiz = document.getElementById('btn-live-quiz');
    const btnNextQuiz = document.getElementById('btn-next-quiz');
    const btnEndQuiz = document.getElementById('btn-end-quiz');
    const topicSelect = document.getElementById('live-quiz-topic');
    const statusLabel = document.getElementById('live-quiz-status');

    btnStartQuiz.addEventListener('click', () => {
      this.liveQuizTopic = topicSelect ? topicSelect.value : 'Matematika';
      const questions = gameConfig.quizzes[this.liveQuizTopic] || [];
      if (!questions.length) return;

      this.liveQuizActive = true;
      this.liveQuizIndex = 0;

      this.network.sendTeacherCommand('start_live_quiz', {
        topic: this.liveQuizTopic,
        questionIndex: 0,
        totalQuestions: questions.length,
      });

      btnStartQuiz.classList.add('hidden');
      btnNextQuiz.classList.remove('hidden');
      btnEndQuiz.classList.remove('hidden');
      if (topicSelect) topicSelect.disabled = true;

      statusLabel.classList.remove('hidden');
      statusLabel.textContent = `📌 Soal 1 dari ${questions.length} (${this.liveQuizTopic}) sedang tampil di siswa`;
      this.showBanner(`⚡ Kuis Live (${this.liveQuizTopic}) Soal 1 dimulai!`);
    });

    btnNextQuiz.addEventListener('click', () => {
      const questions = gameConfig.quizzes[this.liveQuizTopic] || [];
      if (this.liveQuizIndex + 1 >= questions.length) {
        this.showBanner('ℹ️ Ini sudah soal terakhir. Tekan "Akhiri" untuk menutup kuis.');
        return;
      }

      this.liveQuizIndex += 1;
      this.network.sendTeacherCommand('next_live_quiz', {
        topic: this.liveQuizTopic,
        questionIndex: this.liveQuizIndex,
        totalQuestions: questions.length,
      });

      const currentNum = this.liveQuizIndex + 1;
      statusLabel.textContent = `📌 Soal ${currentNum} dari ${questions.length} (${this.liveQuizTopic}) sedang tampil di siswa`;
      if (currentNum >= questions.length) {
        btnNextQuiz.textContent = '✅ Soal Terakhir';
      }
      this.showBanner(`⏭️ Guru melanjutkan ke Soal ${currentNum}!`);
    });

    btnEndQuiz.addEventListener('click', () => {
      this.liveQuizActive = false;
      this.liveQuizIndex = 0;

      this.network.sendTeacherCommand('end_live_quiz', {
        topic: this.liveQuizTopic,
      });

      btnStartQuiz.classList.remove('hidden');
      btnNextQuiz.classList.add('hidden');
      btnNextQuiz.textContent = '⏭️ Soal Selanjutnya (Next)';
      btnEndQuiz.classList.add('hidden');
      if (topicSelect) topicSelect.disabled = false;
      statusLabel.classList.add('hidden');

      this.showBanner('🏁 Kuis Serentak selesai! Peringkat kelas diperbarui.');
    });

    document.getElementById('btn-manage-pillars').addEventListener('click', () => {
      this.handlers.onOpenPillarEditor();
    });

    document.getElementById('btn-broadcast').addEventListener('click', () => {
      const input = document.getElementById('broadcast-input');
      const text = input.value.trim();
      if (!text) return;
      this.network.sendTeacherCommand('broadcast_msg', { text });
      this.showBanner(`📢 Guru: ${text}`);
      input.value = '';
    });

    document.getElementById('btn-export-csv').addEventListener('click', () => this._exportCSV());
  }

  updateOnlineUsers(users) {
    this.onlineUsers = users;
    document.getElementById('online-box').textContent = `👥 Online: ${users.length}`;

    const students = users
      .filter((u) => u.role === 'student')
      .sort((a, b) => (b.score || 0) - (a.score || 0));

    this.leaderboardList.innerHTML = students.length
      ? students.map((s, idx) => `<li><span>${idx + 1}. ${s.name}</span><b>⭐ ${s.score || 0}</b></li>`).join('')
      : '<li>Belum ada siswa masuk</li>';
  }

  showBanner(text) {
    this.banner.textContent = text;
    this.banner.classList.remove('hidden');
    clearTimeout(this.bannerTimeout);
    this.bannerTimeout = setTimeout(() => {
      this.banner.classList.add('hidden');
    }, 6000);
  }

  _exportCSV() {
    const students = this.onlineUsers.filter((u) => u.role === 'student');
    let csv = 'Nama Siswa,Karakter,Skor\n';
    students.forEach((s) => {
      csv += `"${s.name}","${s.gender}",${s.score || 0}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Rekap-Nilai-EduVenture.csv';
    a.click();
  }
}