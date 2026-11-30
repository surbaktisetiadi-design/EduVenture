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
    this.liveQuizTotal = 3;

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
      this.populatePillarBroadcastSelect(gameConfig.buildings.knowledgeHall.defaultPillars);
    }
  }

  populatePillarBroadcastSelect(pillars) {
    if (!pillars) return;
    const select = document.getElementById('broadcast-pillar-select');
    if (select) {
      select.innerHTML = pillars
        .map((p) => `<option value="${p.pillar_index}">Pilar ${p.pillar_index + 1}: ${p.subject_name}</option>`)
        .join('');
    }

    const quizTopicSelect = document.getElementById('live-quiz-topic');
    if (quizTopicSelect) {
      const topics = pillars.map((p) => p.subject_name);
      Object.keys(gameConfig.quizzes || {}).forEach((t) => {
        if (!topics.includes(t)) topics.push(t);
      });
      quizTopicSelect.innerHTML = topics
        .map((t) => `<option value="${t}">Topik: ${t}</option>`)
        .join('');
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

    document.getElementById('btn-manage-pillars').addEventListener('click', () => {
      this.handlers.onOpenPillarEditor();
    });

    const btnManageQuizzes = document.getElementById('btn-manage-quizzes');
    if (btnManageQuizzes) {
      btnManageQuizzes.addEventListener('click', () => {
        this.handlers.onOpenQuizEditor();
      });
    }

    const btnBroadcastPillar = document.getElementById('btn-broadcast-pillar');
    if (btnBroadcastPillar) {
      btnBroadcastPillar.addEventListener('click', () => {
        const select = document.getElementById('broadcast-pillar-select');
        const pillarIndex = Number(select?.value || 0);
        this.network.sendTeacherCommand('open_pillar_web', { pillarIndex });
        this.showBanner(`🌐 Membuka web Pilar ${pillarIndex + 1} di layar seluruh siswa!`);
      });
    }

    const btnStartQuiz = document.getElementById('btn-live-quiz');
    const btnNextQuiz = document.getElementById('btn-next-quiz');
    const btnEndQuiz = document.getElementById('btn-end-quiz');
    const topicSelect = document.getElementById('live-quiz-topic');
    const statusLabel = document.getElementById('live-quiz-status');

    btnStartQuiz.addEventListener('click', async () => {
      this.liveQuizTopic = topicSelect ? topicSelect.value : 'Matematika';
      const questions = await this.network.fetchQuizzesByTopic(this.liveQuizTopic);
      if (!questions.length) {
        this.showBanner(`⚠️ Belum ada soal untuk topik "${this.liveQuizTopic}". Tambahkan dulu di Kelola Soal Kuis!`);
        return;
      }

      this.liveQuizActive = true;
      this.liveQuizIndex = 0;
      this.liveQuizTotal = questions.length;

      this.network.sendTeacherCommand('start_live_quiz', {
        topic: this.liveQuizTopic,
        questionIndex: 0,
        totalQuestions: this.liveQuizTotal,
      });

      btnStartQuiz.classList.add('hidden');
      btnNextQuiz.classList.remove('hidden');
      btnEndQuiz.classList.remove('hidden');
      if (topicSelect) topicSelect.disabled = true;

      statusLabel.classList.remove('hidden');
      statusLabel.textContent = `📌 Soal 1 dari ${this.liveQuizTotal} (${this.liveQuizTopic}) sedang tampil di siswa`;
      this.showBanner(`⚡ Kuis Live (${this.liveQuizTopic}) Soal 1 dimulai!`);
    });

    btnNextQuiz.addEventListener('click', () => {
      if (this.liveQuizIndex + 1 >= this.liveQuizTotal) {
        this.showBanner('ℹ️ Ini sudah soal terakhir. Tekan "Akhiri" untuk menampilkan Podium.');
        return;
      }

      this.liveQuizIndex += 1;
      this.network.sendTeacherCommand('next_live_quiz', {
        topic: this.liveQuizTopic,
        questionIndex: this.liveQuizIndex,
        totalQuestions: this.liveQuizTotal,
      });

      const currentNum = this.liveQuizIndex + 1;
      statusLabel.textContent = `📌 Soal ${currentNum} dari ${this.liveQuizTotal} (${this.liveQuizTopic}) sedang tampil di siswa`;
      if (currentNum >= this.liveQuizTotal) {
        btnNextQuiz.textContent = '✅ Soal Terakhir';
      }
      this.showBanner(`⏭️ Guru melanjutkan ke Soal ${currentNum}!`);
    });

    btnEndQuiz.addEventListener('click', () => {
      this.liveQuizActive = false;
      this.liveQuizIndex = 0;

      const topStudents = this.onlineUsers
        .filter((u) => u.role === 'student')
        .sort((a, b) => (b.score || 0) - (a.score || 0))
        .slice(0, 3)
        .map((s) => ({ name: s.name, score: s.score || 0 }));

      this.network.sendTeacherCommand('end_live_quiz', {
        topic: this.liveQuizTopic,
        topStudents,
      });

      btnStartQuiz.classList.remove('hidden');
      btnNextQuiz.classList.add('hidden');
      btnNextQuiz.textContent = '⏭️ Soal Selanjutnya';
      btnEndQuiz.classList.add('hidden');
      if (topicSelect) topicSelect.disabled = false;
      statusLabel.classList.add('hidden');

      this.handlers.onShowPodium(topStudents);
      this.showBanner('🏁 Kuis Serentak selesai! Podium juara ditampilkan.');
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