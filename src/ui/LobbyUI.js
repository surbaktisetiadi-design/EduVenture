const SESSION_KEY = 'eduventure_v5_session';

export class LobbyUI {
  constructor(networkManager, onJoinSuccess) {
    this.network = networkManager;
    this.onJoinSuccess = onJoinSuccess;
    this.selectedRole = 'student';

    this.overlay = document.getElementById('lobby-overlay');
    this.tabStudent = document.getElementById('tab-student');
    this.tabTeacher = document.getElementById('tab-teacher');
    this.studentFields = document.getElementById('student-fields');
    this.teacherFields = document.getElementById('teacher-fields');
    this.errorMsg = document.getElementById('lobby-error');
    this.btnJoin = document.getElementById('btn-join-world');

    this.savedSessionBox = document.getElementById('saved-session-box');
    this.savedSessionText = document.getElementById('saved-session-text');
    this.btnResume = document.getElementById('btn-resume-session');
    this.btnClearSession = document.getElementById('btn-clear-session');

    this._bindEvents();
    this._checkSavedSession();
    this._setupOrientationWatcher();
  }

  _bindEvents() {
    this.tabStudent.addEventListener('click', () => this._switchTab('student'));
    this.tabTeacher.addEventListener('click', () => this._switchTab('teacher'));
    this.btnJoin.addEventListener('click', () => this._handleJoin());

    if (this.btnResume) {
      this.btnResume.addEventListener('click', () => this._resumeSavedSession());
    }
    if (this.btnClearSession) {
      this.btnClearSession.addEventListener('click', () => {
        LobbyUI.clearSession();
        this.savedSessionBox.classList.add('hidden');
      });
    }
  }

  static getSavedSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  static saveSession(roomCode, userMeta) {
    try {
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          roomCode,
          userMeta,
          savedAt: Date.now(),
        })
      );
    } catch (e) {
      console.warn('Gagal menyimpan sesi:', e);
    }
  }

  static updateSavedScore(newScore) {
    const session = LobbyUI.getSavedSession();
    if (session && session.userMeta) {
      session.userMeta.score = newScore;
      LobbyUI.saveSession(session.roomCode, session.userMeta);
    }
  }

  static clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  _checkSavedSession() {
    const session = LobbyUI.getSavedSession();
    if (!session || !session.roomCode || !session.userMeta) return;

    const { roomCode, userMeta } = session;
    document.getElementById('room-code').value = roomCode;

    if (userMeta.role === 'student') {
      this._switchTab('student');
      document.getElementById('student-name').value = userMeta.name || '';
      const genderRadio = document.querySelector(`input[name="gender"][value="${userMeta.gender}"]`);
      if (genderRadio) genderRadio.checked = true;
      const uniformSelect = document.getElementById('shirt-color');
      const savedUniform = Array.from(uniformSelect.options).find(
        (option) => option.value === userMeta.uniform
      );
      const legacyUniform = Array.from(uniformSelect.options).find(
        (option) => option.dataset.shirtColor === userMeta.shirtColor
      );
      if (savedUniform || legacyUniform) {
        uniformSelect.value = (savedUniform || legacyUniform).value;
      }
    } else {
      this._switchTab('teacher');
      document.getElementById('teacher-name').value = userMeta.name || '';
    }

    if (this.savedSessionBox && this.savedSessionText) {
      const roleLabel = userMeta.role === 'teacher' ? 'Guru' : `Siswa (⭐ ${userMeta.score || 0})`;
      const name = document.createElement('strong');
      name.textContent = userMeta.name;
      const room = document.createElement('strong');
      room.textContent = roomCode.toUpperCase();
      this.savedSessionText.replaceChildren(
        'Sesi terakhir ditemukan: ',
        name,
        ` • ${roleLabel} di Ruang `,
        room
      );
      this.savedSessionBox.classList.remove('hidden');
    }
  }

  async _resumeSavedSession() {
    const session = LobbyUI.getSavedSession();
    if (!session) return;

    await this.enterFullscreenAndLandscape();
    this.overlay.classList.add('hidden');
    this.onJoinSuccess(session.roomCode, session.userMeta);
  }

  async enterFullscreenAndLandscape() {
    try {
      const docEl = document.documentElement;
      if (!document.fullscreenElement) {
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen();
        } else if (docEl.webkitRequestFullscreen) {
          await docEl.webkitRequestFullscreen();
        }
      }
    } catch (err) {
      console.warn('Fullscreen tidak diizinkan otomatis:', err);
    }

    try {
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape');
      }
    } catch (err) {
      console.warn('Kunci orientasi landscape tidak didukung browser ini:', err);
    }

    this._checkMobileOrientation();
  }

  _setupOrientationWatcher() {
    window.addEventListener('resize', () => this._checkMobileOrientation());
    window.addEventListener('orientationchange', () => this._checkMobileOrientation());
  }

  _checkMobileOrientation() {
    const warn = document.getElementById('orientation-warning');
    if (!warn) return;
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const isPortrait = window.innerHeight > window.innerWidth;
    if (isTouchDevice && isPortrait && this.overlay.classList.contains('hidden')) {
      warn.classList.remove('hidden');
    } else {
      warn.classList.add('hidden');
    }
  }

  _switchTab(role) {
    this.selectedRole = role;
    this.errorMsg.classList.add('hidden');
    if (role === 'student') {
      this.tabStudent.classList.add('active');
      this.tabTeacher.classList.remove('active');
      this.studentFields.classList.remove('hidden');
      this.teacherFields.classList.add('hidden');
    } else {
      this.tabTeacher.classList.add('active');
      this.tabStudent.classList.remove('active');
      this.teacherFields.classList.remove('hidden');
      this.studentFields.classList.add('hidden');
    }
  }

  _showError(text) {
    this.errorMsg.textContent = text;
    this.errorMsg.classList.remove('hidden');
  }

  async _handleJoin() {
    const roomCode = document.getElementById('room-code').value.trim();
    if (!roomCode) return this._showError('Kode ruangan kelas wajib diisi!');

    this.btnJoin.disabled = true;
    this.btnJoin.textContent = 'Menghubungkan ke Kelas...';

    if (this.selectedRole === 'student') {
      const name = document.getElementById('student-name').value.trim();
      if (!name) {
        this._resetButton();
        return this._showError('Masukkan nama panggilanmu dulu ya!');
      }
      const gender = document.querySelector('input[name="gender"]:checked').value;
      const uniform = document.getElementById('shirt-color').selectedOptions[0];
      const shirtColor = uniform.dataset.shirtColor;
      const pantsColor = uniform.dataset.pantsColor;

      const saved = LobbyUI.getSavedSession();
      const restoredScore =
        saved &&
        saved.roomCode.toUpperCase() === roomCode.toUpperCase() &&
        saved.userMeta?.name?.toLowerCase() === name.toLowerCase() &&
        saved.userMeta?.role === 'student'
          ? saved.userMeta.score || 0
          : 0;

      const userMeta = {
        name,
        role: 'student',
        gender,
        uniform: uniform.value,
        shirtColor,
        pantsColor,
        score: restoredScore,
      };

      await this.enterFullscreenAndLandscape();
      LobbyUI.saveSession(roomCode, userMeta);
      this.overlay.classList.add('hidden');
      this.onJoinSuccess(roomCode, userMeta);
    } else {
      const inputName = document.getElementById('teacher-name').value.trim();
      const token = document.getElementById('teacher-token').value.trim();
      if (!token) {
        this._resetButton();
        return this._showError('Masukkan Token Guru terlebih dahulu!');
      }

      const check = await this.network.verifyTeacherToken(token);
      if (!check.valid) {
        this._resetButton();
        return this._showError('Token Guru tidak valid atau sudah nonaktif!');
      }

      const userMeta = {
        name: inputName || check.defaultName || 'Pak/Bu Guru',
        role: 'teacher',
        gender: 'male',
        shirtColor: '#c2a36b',
        pantsColor: '#6b4f35',
        score: 0,
      };

      await this.enterFullscreenAndLandscape();
      LobbyUI.saveSession(roomCode, userMeta);
      this.overlay.classList.add('hidden');
      this.onJoinSuccess(roomCode, userMeta);
    }
  }

  _resetButton() {
    this.btnJoin.disabled = false;
    this.btnJoin.textContent = 'Masuk ke Dunia 3D (Full Screen) 🚀';
  }
}