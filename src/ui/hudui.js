export class HudUI {
  constructor(networkManager, handlers) {
    this.network = networkManager;
    this.handlers = handlers;
    this.onlineUsers = [];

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

    document.getElementById('btn-summon').addEventListener('click', () => {
      this.handlers.onSummonStudents();
    });

    document.getElementById('btn-live-quiz').addEventListener('click', () => {
      this.network.sendTeacherCommand('start_live_quiz');
      this.showBanner('⚡ Kuis Serentak dimulai untuk seluruh kelas!');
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
