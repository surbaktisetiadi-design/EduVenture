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

    this._bindEvents();
  }

  _bindEvents() {
    this.tabStudent.addEventListener('click', () => this._switchTab('student'));
    this.tabTeacher.addEventListener('click', () => this._switchTab('teacher'));
    this.btnJoin.addEventListener('click', () => this._handleJoin());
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
      const shirtColor = document.getElementById('shirt-color').value;

      this.overlay.classList.add('hidden');
      this.onJoinSuccess(roomCode, {
        name,
        role: 'student',
        gender,
        shirtColor,
        score: 0,
      });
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

      this.overlay.classList.add('hidden');
      this.onJoinSuccess(roomCode, {
        name: inputName || check.defaultName || 'Pak/Bu Guru',
        role: 'teacher',
        gender: 'male',
        shirtColor: '#1e293b',
        score: 0,
      });
    }
  }

  _resetButton() {
    this.btnJoin.disabled = false;
    this.btnJoin.textContent = 'Masuk ke Dunia 3D 🚀';
  }
}
