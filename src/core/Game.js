import * as THREE from 'three';
import * as XLSX from 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';
import { gameConfig } from '../config/gameConfig.js';
import { EventBus } from './EventBus.js';
import { ServiceLocator } from './ServiceLocator.js';
import { GameLoop } from './GameLoop.js';
import { InputManager } from '../input/InputManager.js';
import { Renderer } from '../rendering/Renderer.js';
import { SceneFactory } from '../rendering/SceneFactory.js';
import { LocalPlayer } from '../entities/LocalPlayer.js';
import { RemotePlayer } from '../entities/RemotePlayer.js';
import { PlayerManager } from '../managers/PlayerManager.js';
import { PlayerController } from '../controllers/PlayerController.js';
import { CameraController } from '../controllers/CameraController.js';
import { NetworkManager } from '../network/NetworkManager.js';
import { LobbyUI } from '../ui/LobbyUI.js';
import { HudUI } from '../ui/HudUI.js';
import { ShopAndChatUI } from '../ui/ShopAndChatUI.js';
import { SoundEffects } from '../audio/SoundEffects.js';
import { AmbientAudio } from '../audio/AmbientAudio.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.eventBus = new EventBus();
    this.services = new ServiceLocator();

    this.renderer = new Renderer(canvas);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(gameConfig.world.fogColor);
    this.scene.fog = new THREE.Fog(
      gameConfig.world.fogColor,
      gameConfig.world.fogNear,
      gameConfig.world.fogFar
    );

    this.input = new InputManager(canvas, this.eventBus);
    this.sceneFactory = new SceneFactory(this.scene);
    this.worldData = this.sceneFactory.buildWorld();

    this.playerManager = new PlayerManager(this.scene);
    this.localPlayer = null;
    this.playerController = null;
    this.cameraController = null;

    this.network = new NetworkManager();
    this.sound = new SoundEffects();
    this.ambientAudio = new AmbientAudio(this.sound);
    this.lastNetworkSync = 0;
    this.visitedPillars = new Set();
    this.liveQuizCache = {};
    this.currentQuizSessionId = null;
    this.currentPresentation = null;
    this.ownedAccessories = [];
    this.equippedAccessory = null;
    this.championUnlocked = false;
    this.teamScores = { red: 0, blue: 0, green: 0, yellow: 0 };
    this.seenQuizAnswers = new Set();
    this.currentTimeOfDay = 'day';

    // Status Misi Eksplorasi
    this.missions = {
      pillarsOpened: 0,
      orbsCollected: 0,
      visitedMuseumUpper: false,
      visitedObservatory: false,
      rewardClaimed: false,
    };

    this.hud = new HudUI(this.network, {
      onEmote: (text, isRaiseHand) => this._handleEmote(text, isRaiseHand),
      onChat: (text) => this.network.sendChat(text),
      onSummonStudents: () => this._summonStudents(),
      onOpenPillarEditor: () => this._openPillarEditor(),
      onOpenQuizEditor: () => this._openQuizEditor(),
      onShowPodium: (topStudents) => this._showPodiumModal(topStudents),
      onAssignTeams: (assignments) => this._handleTeamAssignments(assignments),
      onOpenQuizAnalytics: (sessionId) => this._openQuizAnalytics(sessionId),
      onPresentMedia: (title, url) => this._presentMedia(title, url),
      onStopPresentation: () => this._stopPresentation(),
      onLiveQuizStarted: (sessionId) => {
        this.currentQuizSessionId = sessionId;
        this.seenQuizAnswers.clear();
        this.teamScores = { red: 0, blue: 0, green: 0, yellow: 0 };
        this.hud.updateTeamScores(this.teamScores);
      },
    }, this.sound);

    this.shopAndChat = new ShopAndChatUI(this.network, {
      onOpenShop: () => this._openAccessoryShop(),
      onAccessoryAction: (accessory, owned, equipped) =>
        this._handleAccessoryAction(accessory, owned, equipped),
      getShopState: () => this._getShopState(),
    });

    this.lobby = new LobbyUI(this.network, (roomCode, userMeta) => {
      this._startMultiplayerSession(roomCode, userMeta);
    });

    this.services.register('eventBus', this.eventBus);
    this.services.register('input', this.input);
    this.services.register('renderer', this.renderer);
    this.services.register('playerManager', this.playerManager);

    this.score = 0;
    this.activeInteraction = null;
    this.interactionRaycaster = new THREE.Raycaster();
    this._setupInteractionModals();
    this._setupTimeOfDayControl();
    this._renderMissionWidget();

    this.gameLoop = new GameLoop(
      (dt) => this.update(dt),
      () => this.render()
    );
  }

  start() {
    this.gameLoop.start();
  }

  _setupTimeOfDayControl() {
    const timeSelect = document.getElementById('time-of-day-select');
    if (!timeSelect) return;

    timeSelect.addEventListener('change', () => {
      const mode = timeSelect.value;
      this.currentTimeOfDay = mode;
      this.sceneFactory.setTimeOfDay(mode);
      if (this.localPlayer?.role === 'teacher') {
        this.network.sendTeacherCommand('change_time', { mode });
        const label = timeSelect.options[timeSelect.selectedIndex]?.text || mode;
        this.hud.showBanner(`🌤️ Guru mengubah suasana waktu kelas menjadi: ${label}`);
      }
    });
  }

  _renderMissionWidget() {
    const listEl = document.getElementById('mission-list');
    if (!listEl) return;

    const m = this.missions;
    const tasks = [
      {
        done: m.pillarsOpened >= 3,
        text: `Buka 3 Pilar Mapel (${Math.min(3, m.pillarsOpened)}/3)`,
      },
      {
        done: m.orbsCollected >= 2,
        text: `Ambil 2 Kristal Ilmu (${Math.min(2, m.orbsCollected)}/2)`,
      },
      {
        done: m.visitedMuseumUpper,
        text: 'Naik ke Lantai 2 Museum',
      },
      {
        done: m.visitedObservatory,
        text: 'Kunjungi Observatorium Tata Surya',
      },
    ];

    listEl.innerHTML = tasks
      .map(
        (t) =>
          `<li style="color: ${t.done ? '#4ade80' : '#e2e8f0'}; text-decoration: ${t.done ? 'line-through' : 'none'};">${t.done ? '✅' : '⬜'} ${t.text}</li>`
      )
      .join('');

    if (!m.rewardClaimed && tasks.every((t) => t.done)) {
      m.rewardClaimed = true;
      this.sound.play('mission');
      this._addScore(150);
      this.hud.showBanner('🏆 Selamat! Seluruh Misi Eksplorasi selesai (+150 Poin Bonus)!');
    }
  }

  async _startMultiplayerSession(roomCode, userMeta) {
    this.network.roomCode = roomCode.toUpperCase();
    if (userMeta.role === 'student') {
      const inventory = await this.network.fetchStudentInventory(userMeta.name);
      this.ownedAccessories = inventory.owned;
      this.equippedAccessory = inventory.equipped;
      userMeta.accessory = inventory.equipped;
      userMeta.teamId = await this.network.fetchTeamAssignment(userMeta.name);
    }

    const spawnOffset = {
      x: gameConfig.player.spawnPosition.x + (Math.random() - 0.5) * 4,
      y: gameConfig.player.spawnPosition.y,
      z: gameConfig.player.spawnPosition.z + (Math.random() - 0.5) * 3,
    };

    this.score = userMeta.score || 0;
    document.getElementById('score-val').textContent = String(this.score);

    this.localPlayer = new LocalPlayer(
      this.network.localId,
      userMeta.name,
      spawnOffset,
      this.worldData,
      userMeta
    );
    this.playerManager.addPlayer(this.localPlayer, true);

    this.playerController = new PlayerController(this.localPlayer, this.input, this.sound);
    this.cameraController = new CameraController(
      this.renderer.camera,
      this.localPlayer,
      this.input,
      this.worldData.cameraObstacles
    );

    this.input.enabled = true;
    this.hud.init(roomCode, userMeta);

    const pillars = await this.network.fetchKnowledgePillars();
    this.sceneFactory.knowledgeHallModel?.updatePillarsData(pillars);
    this.hud.populatePillarBroadcastSelect(pillars);

    await this.network.connect(roomCode, userMeta, {
      onPresenceSync: (users) => this._syncRemotePlayers(users),
      onRemoteMove: (payload) => {
        const remote = this.playerManager.getPlayer(payload.id);
        if (remote) remote.applyNetworkState(payload);
      },
      onChatReceived: (payload) => {
        const target = this.playerManager.getPlayer(payload.id);
        if (target) target.showSpeechBubble(payload.text);
      },
      onTeacherCommand: (payload) => this._handleTeacherCommand(payload),
      onClassChat: (payload) => this.shopAndChat.addChatMessage(payload),
      onQuizAnswer: (payload) => this._handleQuizAnswer(payload),
    });

    this.shopAndChat.loadChatMessages(await this.network.fetchRecentClassChat());
    this.hud.updateLocalTeam(userMeta.teamId);
    const activePresentation = await this.network.fetchActivePresentation();
    if (activePresentation) {
      this._openTheaterPresentation({
        title: activePresentation.title,
        sourceUrl: activePresentation.source_url,
        startedAt: activePresentation.started_at,
      });
    }

    if (this.score > 0) {
      await this.network.updateScore(this.score);
    }
  }

  _syncRemotePlayers(users) {
    this.hud.updateOnlineUsers(users);
    const activeIds = new Set();

    for (const user of users) {
      if (user.id === this.network.localId) continue;
      activeIds.add(user.id);

      const existing = this.playerManager.getPlayer(user.id);
      if (!existing) {
        const remote = new RemotePlayer(user.id, user);
        this.playerManager.addPlayer(remote, false);
      } else {
        existing.updateNameTag(user.score || 0);
        existing.equipAccessory(user.accessory || null);
      }
    }

    for (const id of this.playerManager.players.keys()) {
      if (id !== this.network.localId && !activeIds.has(id)) {
        this.playerManager.removePlayer(id);
      }
    }
  }

  async _handleTeamAssignments(assignments) {
    const teamId = assignments?.[this.network.localId] || null;
    await this.network.updatePlayerMeta({ teamId });
    this.teamScores = { red: 0, blue: 0, green: 0, yellow: 0 };
    this.hud.updateTeamScores(this.teamScores);
    this.hud.updateLocalTeam(teamId);
  }

  _getShopState() {
    return {
      score: this.score,
      owned: this.ownedAccessories,
      equipped: this.equippedAccessory,
      observatoryUnlocked: this.missions.visitedObservatory,
      championUnlocked: this.championUnlocked,
    };
  }

  _openAccessoryShop() {
    if (this.localPlayer?.role !== 'student') {
      this.hud.showBanner('Toko Aksesoris tersedia untuk akun siswa.');
      return;
    }
    this.shopAndChat.setShopState(this._getShopState());
  }

  async _handleAccessoryAction(accessory, owned, equipped) {
    if (this.localPlayer?.role !== 'student') {
      return { message: 'Hanya siswa yang dapat menggunakan toko.' };
    }
    const unlocked = owned ||
      accessory.id === 'graduation_cap' ||
      (accessory.id === 'astronaut_helmet' && this.missions.visitedObservatory) ||
      (accessory.id === 'champion_crown' && this.championUnlocked);
    if (!unlocked) return { message: 'Selesaikan misi yang tertera untuk membuka aksesoris ini.' };

    let nextOwned = [...this.ownedAccessories];
    let nextEquipped;
    if (equipped) {
      nextEquipped = null;
    } else if (owned) {
      nextEquipped = accessory.id;
    } else {
      if (this.score < accessory.price) return { message: 'Poinmu belum cukup untuk menukar aksesoris ini.' };
      nextOwned.push(accessory.id);
      nextEquipped = accessory.id;
    }

    const saved = await this.network.saveStudentInventory(
      this.localPlayer.name,
      nextOwned,
      nextEquipped
    );
    if (!saved) return { message: 'Aksesoris gagal disimpan. Coba lagi setelah memeriksa koneksi.' };

    this.ownedAccessories = nextOwned;
    this.equippedAccessory = nextEquipped;
    this.localPlayer.equipAccessory(nextEquipped);
    await this.network.updatePlayerMeta({ accessory: nextEquipped });
    if (!owned && !equipped) await this._addScore(-accessory.price);
    return { message: nextEquipped ? `${accessory.name} dipakai!` : 'Aksesoris dilepas.' };
  }

  async _openQuizAnalytics(sessionId) {
    const modal = document.getElementById('quiz-analytics-modal');
    const title = document.getElementById('quiz-analytics-title');
    const summary = document.getElementById('quiz-analytics-summary');
    const list = document.getElementById('quiz-analytics-list');
    const select = document.getElementById('quiz-session-select');
    const sessions = await this.network.fetchRecentQuizSessions();
    select.replaceChildren();
    summary.replaceChildren();
    list.replaceChildren();
    if (!sessions.length) {
      title.textContent = 'Belum ada riwayat sesi. Pastikan migrasi Supabase v6 sudah dijalankan.';
      modal.classList.remove('hidden');
      return;
    }

    sessions.forEach((session) => {
      const option = document.createElement('option');
      option.value = session.id;
      option.textContent = `${session.topic} • ${new Date(session.started_at).toLocaleString('id-ID')}`;
      select.append(option);
    });
    select.value = sessions.some((session) => session.id === sessionId)
      ? sessionId
      : sessions[0].id;
    modal.classList.remove('hidden');
    await this._renderQuizAnalytics(select.value);
  }

  async _renderQuizAnalytics(sessionId) {
    const modal = document.getElementById('quiz-analytics-modal');
    const title = document.getElementById('quiz-analytics-title');
    const summary = document.getElementById('quiz-analytics-summary');
    const list = document.getElementById('quiz-analytics-list');
    const analytics = await this.network.fetchQuizAnalytics(sessionId);
    summary.replaceChildren();
    list.replaceChildren();
    if (!analytics?.session) {
      title.textContent = 'Riwayat sesi tidak dapat dimuat.';
      return;
    }

    const session = analytics.session;
    title.textContent = `${session.topic} • ${new Date(session.started_at).toLocaleString('id-ID')}`;
    const scoreHeading = document.createElement('strong');
    scoreHeading.textContent = 'Skor sesi';
    const teamScores = document.createElement('p');
    teamScores.textContent = `Tim — Merah: ${analytics.teamScores.red}, Biru: ${analytics.teamScores.blue}, Hijau: ${analytics.teamScores.green}, Kuning: ${analytics.teamScores.yellow}`;
    summary.append(scoreHeading, teamScores);
    if (analytics.students.length) {
      const studentScores = document.createElement('p');
      studentScores.textContent = analytics.students
        .map((student) => `${student.name}: ${student.score} poin`)
        .join(' • ');
      summary.append(studentScores);
    }
    if (!analytics.questions.length) {
      list.textContent = 'Belum ada jawaban siswa yang tercatat.';
    } else {
      analytics.questions.forEach((question) => {
        const row = document.createElement('article');
        row.className = 'quiz-analytics-item';
        const prompt = document.createElement('strong');
        prompt.textContent = `Soal ${question.questionIndex + 1}: ${question.questionText}`;
        const totals = document.createElement('p');
        totals.textContent = `${question.incorrect} dari ${question.total} jawaban salah`;
        row.append(prompt, totals);
        list.append(row);
      });
    }
    modal.classList.remove('hidden');
  }

  async _presentMedia(titleInput, urlInput) {
    if (this.localPlayer?.role !== 'teacher') {
      return { message: 'Hanya guru yang dapat memulai presentasi.' };
    }
    const title = titleInput.slice(0, 80) || 'Materi Pembelajaran';
    const sourceUrl = this._normalizePresentationUrl(urlInput);
    if (!sourceUrl) {
      return { message: 'Masukkan URL YouTube atau Google Slides yang valid (HTTPS).' };
    }
    const presentation = { title, sourceUrl, startedAt: new Date().toISOString() };
    const saved = await this.network.saveActivePresentation(title, sourceUrl);
    if (!saved) {
      return {
        message: 'Presentasi gagal disimpan. Periksa migrasi dan hak akses tabel class_presentations di Supabase.',
      };
    }

    this.currentPresentation = presentation;
    this.network.sendTeacherCommand('theater_show', { presentation });
    this._openTheaterPresentation(presentation);
    return { message: 'Presentasi sedang ditayangkan ke seluruh kelas.' };
  }

  async _stopPresentation() {
    if (this.localPlayer?.role !== 'teacher') {
      return { message: 'Hanya guru yang dapat menghentikan presentasi.' };
    }
    const cleared = await this.network.clearActivePresentation();
    if (!cleared) return { message: 'Presentasi gagal dihentikan di Supabase.' };
    this.currentPresentation = null;
    this.network.sendTeacherCommand('theater_stop');
    this._closeTheaterPresentation();
    return { message: 'Presentasi dihentikan.' };
  }

  _normalizePresentationUrl(input) {
    try {
      const url = new URL(input);
      if (url.protocol !== 'https:') return null;
      const host = url.hostname.toLowerCase();
      if (host === 'youtu.be') {
        const videoId = url.pathname.slice(1).split('/')[0];
        return /^[\w-]{11}$/.test(videoId)
          ? `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`
          : null;
      }
      if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com') {
        const videoId =
          url.searchParams.get('v') ||
          url.pathname.match(/^\/embed\/([\w-]{11})$/)?.[1];
        return videoId && /^[\w-]{11}$/.test(videoId)
          ? `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`
          : null;
      }
      if (host === 'www.youtube-nocookie.com' && /^\/embed\/[\w-]{11}$/.test(url.pathname)) {
        url.searchParams.set('autoplay', '1');
        return url.href;
      }
      if (host === 'docs.google.com' && /^\/presentation\/d\/[\w-]+(?:\/(?:embed|edit|present|pub))?\/?$/.test(url.pathname)) {
        const presentationId = url.pathname.match(/^\/presentation\/d\/([\w-]+)/)?.[1];
        return presentationId ? `https://docs.google.com/presentation/d/${presentationId}/embed` : null;
      }
      return null;
    } catch (error) {
      if (error instanceof TypeError) return null;
      throw error;
    }
  }

  _openTheaterPresentation(presentation) {
    if (!presentation?.sourceUrl) return;
    const normalizedUrl = this._normalizePresentationUrl(presentation.sourceUrl);
    if (!normalizedUrl) {
      this.hud.showBanner('⚠️ URL presentasi tidak valid; hanya YouTube dan Google Slides HTTPS yang didukung.');
      return;
    }
    const synchronizedUrl = new URL(normalizedUrl);
    if (synchronizedUrl.hostname === 'www.youtube-nocookie.com') {
      const startTime = new Date(presentation.startedAt || presentation.started_at || Date.now()).getTime();
      const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
      synchronizedUrl.searchParams.set('start', String(elapsedSeconds));
    }
    this.currentPresentation = { ...presentation, sourceUrl: synchronizedUrl.href };
    this.sceneFactory.theaterScreen?.setPresentation(presentation.title);
    document.getElementById('theater-modal-title').textContent = `📽️ ${presentation.title}`;
    document.getElementById('theater-modal-status').textContent =
      `Dimulai ${new Date(presentation.startedAt || presentation.started_at || Date.now()).toLocaleTimeString('id-ID')}`;
    document.getElementById('theater-iframe').src = synchronizedUrl.href;
    document.getElementById('theater-modal').classList.remove('hidden');
  }

  _closeTheaterPresentation() {
    document.getElementById('theater-modal').classList.add('hidden');
    document.getElementById('theater-iframe').src = 'about:blank';
    this.sceneFactory.theaterScreen?.setPresentation(
      'Layar Presentasi EduVenture',
      'Guru dapat menayangkan materi di sini'
    );
  }

  _handleQuizAnswer(payload) {
    if (!payload?.answerId || this.seenQuizAnswers.has(payload.answerId)) return;
    this.seenQuizAnswers.add(payload.answerId);
    if (payload.correct && payload.teamId && Object.hasOwn(this.teamScores, payload.teamId)) {
      this.teamScores[payload.teamId] += payload.points || 100;
      this.hud.updateTeamScores(this.teamScores);
    }
  }

  _handleEmote(text, isRaiseHand) {
    if (!this.localPlayer) return;
    this.localPlayer.isRaisingHand = isRaiseHand;
    this.network.sendChat(text);
    if (isRaiseHand) {
      setTimeout(() => {
        if (this.localPlayer) this.localPlayer.isRaisingHand = false;
      }, 5000);
    }
  }

  _summonStudents() {
    if (!this.localPlayer) return;
    const pos = this.localPlayer.position;
    this.network.sendTeacherCommand('summon', { x: pos.x, z: pos.z });
    this.hud.showBanner('📣 Memanggil seluruh siswa ke lokasimu...');
  }

  async _handleTeacherCommand(payload) {
    if (payload.cmdType === 'assign_teams') {
      await this._handleTeamAssignments(payload.assignments || {});
      this.hud.showBanner('🧩 Pembagian Tim Kuis Live telah diperbarui!');
    } else if (payload.cmdType === 'theater_show') {
      this.currentPresentation = payload.presentation;
      this._openTheaterPresentation(payload.presentation);
    } else if (payload.cmdType === 'theater_stop') {
      this.currentPresentation = null;
      this._closeTheaterPresentation();
    } else if (payload.cmdType === 'broadcast_msg') {
      this.hud.showBanner(`📢 Guru: ${payload.text}`);
    } else if (payload.cmdType === 'change_time') {
      const mode = payload.mode || 'day';
      this.currentTimeOfDay = mode;
      this.sceneFactory.setTimeOfDay(mode);
      const timeSelect = document.getElementById('time-of-day-select');
      if (timeSelect) timeSelect.value = mode;
      this.hud.showBanner('🌤️ Suasana waktu diperbarui oleh Guru!');
    } else if (payload.cmdType === 'open_pillar_web') {
      const pillars = this.sceneFactory.knowledgeHallModel?.pillarsData || [];
      const target = pillars.find((p) => p.pillar_index === payload.pillarIndex);
      if (target) {
        if (document.pointerLockElement) document.exitPointerLock();
        this._openSubjectWebModal({
          pillarIndex: target.pillar_index,
          subjectName: target.subject_name,
          description: target.description,
          webUrl: target.web_url,
        });
      }
    } else if (payload.cmdType === 'start_live_quiz') {
      const topic = payload.topic || 'Matematika';
      const idx = payload.questionIndex ?? 0;
      this.currentQuizSessionId = payload.sessionId || null;
      this.seenQuizAnswers.clear();
      this.teamScores = { red: 0, blue: 0, green: 0, yellow: 0 };
      this.hud.updateTeamScores(this.teamScores);
      this.liveQuizCache = {};
      this.hud.showBanner(`⚡ Kuis Live (${topic}) dimulai oleh Guru!`);
      await this._openLiveQuizQuestion(topic, idx, payload.sessionId);
    } else if (payload.cmdType === 'next_live_quiz') {
      const topic = payload.topic || 'Matematika';
      const idx = payload.questionIndex ?? 0;
      this.hud.showBanner(`⏭️ Guru melanjutkan ke Soal ${idx + 1}!`);
      await this._openLiveQuizQuestion(topic, idx, payload.sessionId);
    } else if (payload.cmdType === 'end_live_quiz') {
      document.getElementById('quiz-modal')?.classList.add('hidden');
      document.getElementById('quiz-wait-notice')?.classList.add('hidden');
      if (this.localPlayer?.role === 'teacher') {
        await this.network.finishQuizSession(this.currentQuizSessionId);
      }
      this.hud.showBanner('🏁 Kuis Serentak telah diakhiri oleh Guru!');
      if (payload.topStudents?.length) {
        this._showPodiumModal(payload.topStudents);
      }
    } else if (payload.cmdType === 'pillars_updated' && payload.pillars) {
      this.sceneFactory.knowledgeHallModel?.updatePillarsData(payload.pillars);
      this.hud.populatePillarBroadcastSelect(payload.pillars);
      this.hud.showBanner('🏛️ Guru memperbarui link materi di Gedung Pilar Pengetahuan!');
    } else if (payload.cmdType === 'summon' && this.localPlayer?.role === 'student') {
      this.localPlayer.position.set(
        payload.x + (Math.random() - 0.5) * 3,
        0,
        payload.z + 2 + Math.random() * 2
      );
      this.hud.showBanner('📣 Guru memanggilmu untuk berkumpul!');
    }
  }

  _showPodiumModal(topStudents) {
    this.sound.play('podium');
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    const modal = document.getElementById('podium-modal');
    const container = document.getElementById('podium-container');
    if (!modal || !container) return;

    const first = topStudents[0] || { name: '-', score: 0 };
    const second = topStudents[1] || { name: '-', score: 0 };
    const third = topStudents[2] || { name: '-', score: 0 };
    container.replaceChildren();
    [
      { student: second, rank: 2, medal: '🥈', className: 'podium-2' },
      { student: first, rank: 1, medal: '🥇', className: 'podium-1' },
      { student: third, rank: 3, medal: '🥉', className: 'podium-3' },
    ].forEach(({ student, rank, medal, className }) => {
      const step = document.createElement('div');
      step.className = `podium-step ${className}`;
      const medalEl = document.createElement('div');
      medalEl.className = 'podium-medal';
      medalEl.textContent = medal;
      const nameEl = document.createElement('div');
      nameEl.className = 'podium-name';
      nameEl.textContent = student.name || '-';
      const scoreEl = document.createElement('div');
      scoreEl.className = 'podium-score';
      scoreEl.textContent = `⭐ ${Number(student.score) || 0}`;
      const rankEl = document.createElement('div');
      rankEl.className = 'podium-bar';
      rankEl.textContent = String(rank);
      step.append(medalEl, nameEl, scoreEl, rankEl);
      container.append(step);
    });

    modal.classList.remove('hidden');
    if (first.id === this.network.localId) {
      void this._awardChampionCrown();
    }
  }

  async _awardChampionCrown() {
    this.championUnlocked = true;
    if (this.localPlayer?.role === 'student' && !this.ownedAccessories.includes('champion_crown')) {
      const owned = [...this.ownedAccessories, 'champion_crown'];
      const saved = await this.network.saveStudentInventory(
        this.localPlayer.name,
        owned,
        'champion_crown'
      );
      if (saved) {
        this.ownedAccessories = owned;
        this.equippedAccessory = 'champion_crown';
        this.localPlayer.equipAccessory('champion_crown');
        await this.network.updatePlayerMeta({ accessory: 'champion_crown' });
        this.hud.showBanner('👑 Juara kelas! Mahkota Juara gratis telah dipasang.');
        return;
      }
    }
    this.hud.showBanner('👑 Juara kelas! Mahkota Juara terbuka di Toko Aksesoris.');
  }

  async _addScore(points) {
    this.score += points;
    document.getElementById('score-val').textContent = String(this.score);
    LobbyUI.updateSavedScore(this.score);
    if (this.localPlayer) {
      this.localPlayer.updateNameTag(this.score);
      await this.network.updateScore(this.score);
    }
  }

  update(dt) {
    if (this.localPlayer && this.cameraController && this.playerController) {
      this.cameraController.update(dt);
      this.playerController.update(dt, this.cameraController.yaw);
      this.playerManager.update(dt);

      this.sceneFactory.update(dt, this.localPlayer.position, (orb) => {
        this.sound.play('crystal');
        this.hud.showBanner(`💎 Kristal Ilmu (+25 Poin): ${orb.fact}`);
        this._addScore(25);
        this.missions.orbsCollected += 1;
        this._renderMissionWidget();
      });
      this.ambientAudio.update(dt, this.localPlayer.position, this.currentTimeOfDay);

      this._checkInteractions();
      this._renderMinimap();

      this.lastNetworkSync += dt;
      if (this.lastNetworkSync >= 0.08) {
        this.network.sendMovement(this.localPlayer.getNetworkState());
        this.lastNetworkSync = 0;
      }
    } else {
      const t = performance.now() * 0.0002;
      this.renderer.camera.position.set(Math.sin(t) * 42, 20, Math.cos(t) * 42);
      this.renderer.camera.lookAt(0, 2, -6);
      this.sceneFactory.update(dt, new THREE.Vector3(0, 0, 38));
    }

    this.input.endFrame();
  }

  render() {
    this.renderer.render(this.scene);
  }

  _renderMinimap() {
    const mapCanvas = document.getElementById('minimap-canvas');
    if (!mapCanvas || !this.localPlayer) return;
    const ctx = mapCanvas.getContext('2d');
    const w = mapCanvas.width;
    const h = mapCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    // Skala radar disesuaikan dengan peta baru (+/- 82m)
    const scale = 0.78;

    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx, 8);
    ctx.lineTo(cx, h - 8);
    ctx.moveTo(8, cy);
    ctx.lineTo(w - 8, cy);
    ctx.stroke();

    const landmarks = [
      { pos: gameConfig.buildings.knowledgeHall.position, color: '#38bdf8', r: 4.5 },
      { pos: gameConfig.buildings.house.position, color: '#f97316', r: 3.8 },
      { pos: gameConfig.buildings.museum.position, color: '#a855f7', r: 3.8 },
      { pos: gameConfig.buildings.observatory.position, color: '#818cf8', r: 4.2 },
      { pos: gameConfig.buildings.gazebo.position, color: '#22c55e', r: 3.2 },
      { pos: gameConfig.buildings.pond.position, color: '#0ea5e9', r: 3.5 },
      { pos: gameConfig.buildings.amphitheater.position, color: '#f59e0b', r: 3.4 },
      { pos: gameConfig.buildings.sortingStation.position, color: '#22c55e', r: 3.5 },
    ];
    for (const lm of landmarks) {
      const mx = cx + lm.pos.x * scale;
      const mz = cy + lm.pos.z * scale;
      ctx.fillStyle = lm.color;
      ctx.beginPath();
      ctx.arc(mx, mz, lm.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const [id, p] of this.playerManager.players.entries()) {
      if (id === this.network.localId) continue;
      const px = cx + p.position.x * scale;
      const pz = cy + p.position.z * scale;
      ctx.fillStyle = p.role === 'teacher' ? '#ef4444' : '#60a5fa';
      ctx.beginPath();
      ctx.arc(px, pz, p.role === 'teacher' ? 4.2 : 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    const lx = cx + this.localPlayer.position.x * scale;
    const lz = cy + this.localPlayer.position.z * scale;
    ctx.save();
    ctx.translate(lx, lz);
    ctx.rotate(-this.localPlayer.rotationY);
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(-4, -4);
    ctx.lineTo(4, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _checkInteractions() {
    const pos = this.localPlayer.position;
    const locEl = document.getElementById('location-box');
    const promptEl = document.getElementById('interact-prompt');
    const btnInteract = document.getElementById('btn-interact');

    // Pelacakan misi lokasi otomatis
    if (pos.y > 2.2 && !this.missions.visitedMuseumUpper) {
      this.missions.visitedMuseumUpper = true;
      this._renderMissionWidget();
    }
    const obsPos = gameConfig.buildings.observatory?.position;
    if (obsPos && !this.missions.visitedObservatory) {
      if (Math.hypot(pos.x - obsPos.x, pos.z - obsPos.z) <= 7.5) {
        this.missions.visitedObservatory = true;
        this._renderMissionWidget();
      }
    }

    let found = null;

    for (const npc of this.worldData.npcs) {
      const dist = Math.hypot(pos.x - npc.position.x, pos.z - npc.position.z);
      if (dist <= 3.3) {
        found = {
          type: 'info',
          label: npc.name,
          title: `💬 ${npc.name}`,
          body: npc.dialog,
          prompt: `Tekan [E] atau Ketuk untuk Bicara dengan ${npc.name}`,
        };
        break;
      }
    }

    if (!found) {
      for (const zone of this.worldData.interactionZones) {
        const dist = Math.hypot(pos.x - zone.x, pos.z - zone.z);
        if (dist <= zone.radius) {
          let promptText = `Tekan [E] atau Ketuk untuk Membaca ${zone.label}`;
          if (zone.type === 'quiz') {
            promptText = `Tekan [E] atau Ketuk untuk Kuis ${zone.topic}`;
          } else if (zone.type === 'webpage') {
            promptText = `Tekan [E] atau Ketuk untuk Membuka Web Mapel: ${zone.subjectName}`;
          } else if (zone.type === 'knowledge') {
            promptText = 'Klik atau ketuk Matahari dan planet untuk membaca pengetahuan';
          } else if (zone.type === 'sorting') {
            promptText = 'Tekan [E], lalu klik sampah dan tempat sampah untuk memilahnya';
          } else if (zone.type === 'theater') {
            promptText = 'Tekan [E] untuk membuka presentasi kelas';
          }
          found = { ...zone, prompt: promptText };
          break;
        }
      }
    }

    this.activeInteraction = found;
    if (!found || found.type !== 'sorting') {
      document.getElementById('sorting-hud').classList.add('hidden');
    }
    if (found) {
      locEl.textContent = `📍 Dekat ${found.label}`;
      promptEl.textContent = found.prompt;
      promptEl.classList.remove('hidden');
      btnInteract.classList.remove('hidden');
    } else {
      if (pos.y > 2.2) {
        locEl.textContent = '📍 Lantai 2 Museum EduVenture';
      } else if (obsPos && Math.hypot(pos.x - obsPos.x, pos.z - obsPos.z) <= 8) {
        locEl.textContent = '📍 Observatorium Tata Surya';
      } else {
        locEl.textContent = '📍 Taman EduVenture 3D';
      }
      promptEl.classList.add('hidden');
      btnInteract.classList.add('hidden');
    }
  }

  _handleWorldClick(event) {
    if (!this.localPlayer) return;

    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const pointer = document.pointerLockElement === this.canvas
      ? new THREE.Vector2(0, 0)
      : new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      );
    this.interactionRaycaster.setFromCamera(pointer, this.renderer.camera);

    if (this.activeInteraction?.type === 'sorting') {
      const result = this.sceneFactory.sortingGame?.handleClick(this.interactionRaycaster);
      if (result) event.preventDefault();
      this._handleSortingResult(result);
      return;
    }

    if (this.activeInteraction?.type !== 'knowledge') return;
    const knowledge = this.sceneFactory.observatoryModel?.pick(this.interactionRaycaster);
    if (!knowledge) return;

    event.preventDefault();
    this.sound.play('ui');
    if (knowledge.position) this.cameraController?.focusOn(knowledge.position, 3.2);
    this._showInfoModal(`🔭 ${knowledge.title}`, knowledge.body, knowledge.facts);
  }

  _handleSortingResult(result) {
    const status = document.getElementById('sorting-status');
    if (!result) return;
    if (result.type === 'selected') {
      status.textContent = `${result.name} dipilih. Klik tempat sampah yang tepat.`;
    } else if (result.type === 'select-first') {
      status.textContent = 'Klik objek sampah terlebih dahulu.';
    } else if (result.type === 'incorrect') {
      this.sound.play('incorrect');
      status.textContent = `${result.name} bukan untuk tempat sampah itu. Coba lagi.`;
    } else if (result.type === 'correct') {
      this.sound.play('correct');
      this._addScore(20);
      status.textContent = result.completed
        ? '🎉 Semua sampah terpilah! Tekan [E] untuk bermain lagi.'
        : `Benar! ${result.sortedCount}/${result.total} objek telah dipilah. (+20 poin)`;
      if (result.completed) this.hud.showBanner('♻️ Laboratorium selesai! Semua sampah terpilah dengan benar.');
    }
  }

  _showInfoModal(title, body, facts = null) {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    document.getElementById('info-title').textContent = title;
    document.getElementById('info-body').textContent = body;
    const factsEl = document.getElementById('planet-facts');
    factsEl.replaceChildren();
    if (facts) {
      factsEl.classList.remove('hidden');
      [
        `Diameter: ${Number(facts.diameterKm).toLocaleString('id-ID')} km`,
        `Jarak rata-rata dari Matahari: ${facts.orbitalDistanceAu} AU`,
        `Jumlah satelit: ${facts.satellites}`,
      ].forEach((text) => {
        const item = document.createElement('p');
        item.textContent = text;
        factsEl.append(item);
      });
    } else {
      factsEl.classList.add('hidden');
    }
    document.getElementById('info-modal').classList.remove('hidden');
  }

  async _openLiveQuizQuestion(topic, questionIndex, sessionId = this.currentQuizSessionId) {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.currentQuizSessionId = sessionId || null;
    this.currentQuizTopic = topic;

    if (!this.liveQuizCache[topic]) {
      this.liveQuizCache[topic] = await this.network.fetchQuizzesByTopic(topic);
    }
    const list = this.liveQuizCache[topic] || [];
    if (!list.length) return;

    const safeIndex = Math.min(questionIndex, list.length - 1);
    const item = list[safeIndex];

    this._renderQuizModal({
      title: `⚡ Kuis Live: ${topic}`,
      progressText: `Soal ${safeIndex + 1} dari ${list.length} (Dipandu Guru)`,
      item,
      isLiveControlled: true,
      questionIndex: safeIndex,
    });
  }

  async _openQuizByTopic(topic) {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    const list = await this.network.fetchQuizzesByTopic(topic);
    if (!list.length) return;

    const item = list[Math.floor(Math.random() * list.length)];
    this._renderQuizModal({
      title: `Kuis ${topic}`,
      progressText: 'Latihan Mandiri',
      item,
      isLiveControlled: false,
      questionIndex: 0,
    });
  }

  _renderQuizModal({ title, progressText, item, isLiveControlled, questionIndex }) {
    const quizModal = document.getElementById('quiz-modal');
    const quizTitle = document.getElementById('quiz-title');
    const progressBadge = document.getElementById('quiz-progress-badge');
    const quizQuestion = document.getElementById('quiz-question');
    const quizOptions = document.getElementById('quiz-options');
    const quizFeedback = document.getElementById('quiz-feedback');
    const waitNotice = document.getElementById('quiz-wait-notice');

    quizTitle.textContent = title;
    if (progressBadge) progressBadge.textContent = progressText;
    quizQuestion.textContent = item.q;
    quizFeedback.textContent = '';
    quizOptions.innerHTML = '';
    if (waitNotice) waitNotice.classList.add('hidden');

    (item.options || []).forEach((opt, idx) => {
      if (!opt) return;
      const btn = document.createElement('button');
      btn.className = 'quiz-option-btn';
      btn.textContent = `${String.fromCharCode(65 + idx)}. ${opt}`;
      btn.onclick = () => {
        const isCorrect = idx === item.answer;
        if (isCorrect) {
          this.sound.play('correct');
          quizFeedback.style.color = '#16a34a';
          quizFeedback.textContent = '✅ Benar sekali! +100 Poin Edukasi!';
          this._addScore(100);
        } else {
          this.sound.play('incorrect');
          quizFeedback.style.color = '#dc2626';
          quizFeedback.textContent = `❌ Kurang tepat. Jawaban yang benar: ${String.fromCharCode(65 + item.answer)}. ${item.options[item.answer]}`;
        }
        if (isLiveControlled && this.localPlayer?.role === 'student') {
          const answerId = `${this.currentQuizSessionId || this.currentQuizTopic}:${questionIndex}:${this.network.localId}`;
          const answerPayload = {
            answerId,
            playerId: this.network.localId,
            playerName: this.localPlayer.name,
            teamId: this.network.userMeta?.teamId || null,
            correct: isCorrect,
            points: isCorrect ? 100 : 0,
          };
          if (this.currentQuizSessionId) {
            void this.network.recordQuizAnswer({
              sessionId: this.currentQuizSessionId,
              questionIndex,
              questionText: item.q,
              answerIndex: idx,
              isCorrect,
            });
          }
          this._handleQuizAnswer(answerPayload);
          void this.network.sendQuizAnswerEvent(answerPayload);
        }
        Array.from(quizOptions.children).forEach((b) => (b.disabled = true));
        if (isLiveControlled && waitNotice) {
          waitNotice.classList.remove('hidden');
        }
      };
      quizOptions.appendChild(btn);
    });

    quizModal.classList.remove('hidden');
  }

  _openSubjectWebModal(zone) {
    const webModal = document.getElementById('web-modal');
    const titleEl = document.getElementById('web-modal-title');
    const descEl = document.getElementById('web-modal-desc');
    const extLink = document.getElementById('web-external-link');
    const iframe = document.getElementById('subject-iframe');

    titleEl.textContent = `🏛️ ${zone.subjectName}`;
    descEl.textContent = zone.description || 'Materi Pembelajaran Interaktif';
    extLink.href = zone.webUrl;
    iframe.src = zone.webUrl;

    webModal.classList.remove('hidden');

    if (!this.visitedPillars.has(zone.pillarIndex)) {
      this.visitedPillars.add(zone.pillarIndex);
      this._addScore(15);
      this.missions.pillarsOpened = this.visitedPillars.size;
      this._renderMissionWidget();
      this.hud.showBanner(`📖 Membuka Materi ${zone.subjectName} (+15 Poin Literasi)`);
    }
  }

  _openPillarEditor() {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    const modal = document.getElementById('pillar-editor-modal');
    const listEl = document.getElementById('pillar-editor-list');
    const statusEl = document.getElementById('pillar-editor-status');
    statusEl.textContent = '';

    const pillars = this.sceneFactory.knowledgeHallModel?.pillarsData || [];
    listEl.innerHTML = pillars
      .map(
        (p) => `
      <div class="pillar-editor-item" data-idx="${p.pillar_index}">
        <label>Pilar ${p.pillar_index + 1} - Nama Mata Pelajaran</label>
        <input type="text" class="pe-subject" value="${p.subject_name}" />
        <label>Deskripsi Singkat</label>
        <input type="text" class="pe-desc" value="${p.description || ''}" />
        <label>URL Halaman Web Mapel (https://...)</label>
        <input type="url" class="pe-url" value="${p.web_url}" />
      </div>
    `
      )
      .join('');

    modal.classList.remove('hidden');
  }

  _getAvailableQuizTopics() {
    const pillars =
      this.sceneFactory.knowledgeHallModel?.pillarsData ||
      gameConfig.buildings.knowledgeHall.defaultPillars;
    const topics = pillars.map((p) => p.subject_name);
    Object.keys(gameConfig.quizzes || {}).forEach((t) => {
      if (!topics.includes(t)) topics.push(t);
    });
    return topics;
  }

  _populateQuizEditorTopics(selectedTopic = '') {
    const topicSelect = document.getElementById('qe-topic');
    if (!topicSelect) return;
    const topics = this._getAvailableQuizTopics();
    if (selectedTopic && !topics.includes(selectedTopic)) {
      topics.push(selectedTopic);
    }
    topicSelect.innerHTML = topics
      .map((t) => `<option value="${t}">${t}</option>`)
      .join('');
    if (selectedTopic) {
      topicSelect.value = selectedTopic;
    }
  }

  async _openQuizEditor() {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    const modal = document.getElementById('quiz-editor-modal');
    this._populateQuizEditorTopics();
    this._resetQuizEditorForm();
    modal.classList.remove('hidden');
    await this._refreshQuizEditorList();
  }

  _resetQuizEditorForm() {
    document.getElementById('qe-form-title').textContent = '➕ Tambah Soal Baru';
    document.getElementById('qe-id').value = '';
    document.getElementById('qe-question').value = '';
    document.getElementById('qe-opt-0').value = '';
    document.getElementById('qe-opt-1').value = '';
    document.getElementById('qe-opt-2').value = '';
    document.getElementById('qe-opt-3').value = '';
    document.getElementById('qe-opt-4').value = '';
    document.getElementById('qe-answer').value = '0';
    document.getElementById('qe-status').textContent = '';
    document.getElementById('qe-cancel-edit').classList.add('hidden');
  }

  async _refreshQuizEditorList() {
    const listEl = document.getElementById('qe-list');
    const countBadge = document.getElementById('qe-count-badge');
    listEl.innerHTML = '<p style="font-size: 13px; color: #64748b;">Memuat daftar soal...</p>';

    const rows = await this.network.fetchAllDatabaseQuizzes();
    if (countBadge) countBadge.textContent = `${rows.length} soal`;

    if (!rows.length) {
      listEl.innerHTML =
        '<p style="font-size: 13px; color: #64748b;">Belum ada soal tersimpan di database Supabase. Tambahkan secara manual di atas atau impor dari file Excel/CSV!</p>';
      return;
    }

    listEl.innerHTML = rows
      .map((row) => {
        const optsHtml = (row.options || [])
          .map((opt, i) => {
            const isCorrect = i === row.answer_index;
            return `<span style="display:inline-block; margin-right:8px; font-size:11px; color:${isCorrect ? '#15803d' : '#475569'}; font-weight:${isCorrect ? '700' : '400'};">${String.fromCharCode(65 + i)}. ${opt}</span>`;
          })
          .join('');

        return `
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
        <div style="font-size: 13px;">
          <span style="background: #dbeafe; color: #1d4ed8; font-weight: 700; padding: 2px 7px; border-radius: 6px; font-size: 11px;">${row.topic}</span>
          <p style="font-weight: 600; margin: 5px 0;">${row.question}</p>
          <div style="margin-top: 2px;">${optsHtml}</div>
        </div>
        <div style="display: flex; gap: 4px; flex-shrink: 0;">
          <button class="mini-btn btn-blue qe-edit-btn" data-id="${row.id}" type="button">Edit</button>
          <button class="mini-btn qe-del-btn" data-id="${row.id}" style="background: #dc2626;" type="button">Hapus</button>
        </div>
      </div>
    `;
      })
      .join('');

    listEl.querySelectorAll('.qe-edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = rows.find((r) => String(r.id) === btn.dataset.id);
        if (!item) return;
        document.getElementById('qe-form-title').textContent = '✏️ Edit Soal Terpilih';
        document.getElementById('qe-id').value = item.id;
        this._populateQuizEditorTopics(item.topic);
        document.getElementById('qe-question').value = item.question;
        document.getElementById('qe-opt-0').value = item.options?.[0] || '';
        document.getElementById('qe-opt-1').value = item.options?.[1] || '';
        document.getElementById('qe-opt-2').value = item.options?.[2] || '';
        document.getElementById('qe-opt-3').value = item.options?.[3] || '';
        document.getElementById('qe-opt-4').value = item.options?.[4] || '';
        document.getElementById('qe-answer').value = String(item.answer_index ?? 0);
        document.getElementById('qe-cancel-edit').classList.remove('hidden');
      });
    });

    listEl.querySelectorAll('.qe-del-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await this.network.deleteQuizQuestion(btn.dataset.id);
        if (ok) {
          this.liveQuizCache = {};
          await this._refreshQuizEditorList();
        }
      });
    });
  }

  _downloadQuizExcelTemplate() {
    const topics = this._getAvailableQuizTopics();
    const sampleTopic1 = topics[0] || 'Matematika';
    const sampleTopic2 = topics[1] || 'IPA & Sains';

    const rows = [
      {
        topik: sampleTopic1,
        pertanyaan: 'Berapakah hasil dari 12 x 5 + 10?',
        pilihan_a: '60',
        pilihan_b: '65',
        pilihan_c: '70',
        pilihan_d: '75',
        pilihan_e: '80',
        kunci_jawaban: 'C',
      },
      {
        topik: sampleTopic2,
        pertanyaan: 'Perubahan wujud benda dari gas menjadi cair disebut...',
        pilihan_a: 'Menguap',
        pilihan_b: 'Mencair',
        pilihan_c: 'Menyublim',
        pilihan_d: 'Mengembun',
        pilihan_e: 'Membeku',
        kunci_jawaban: 'D',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet['!cols'] = [
      { wch: 24 },
      { wch: 48 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 15 },
    ];

    const infoTopics = topics.map((t, idx) => ({
      nomor_pilar: idx + 1,
      nama_topik_valid: t,
    }));
    const topicSheet = XLSX.utils.json_to_sheet(infoTopics);
    topicSheet['!cols'] = [{ wch: 14 }, { wch: 30 }];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template_Soal');
    XLSX.utils.book_append_sheet(workbook, topicSheet, 'Daftar_Topik_Pilar');

    XLSX.writeFile(workbook, 'Template-Bank-Soal-EduVenture.xlsx');
  }

  async _exportQuizzes(format = 'xlsx') {
    const statusEl = document.getElementById('qe-status');
    statusEl.style.color = '#2563eb';
    statusEl.textContent = 'Menyiapkan data ekspor...';

    const dbRows = await this.network.fetchAllDatabaseQuizzes();
    if (!dbRows.length) {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = '⚠️ Belum ada soal di database untuk diekspor.';
      return;
    }

    const formatted = dbRows.map((r) => ({
      topik: r.topic || '',
      pertanyaan: r.question || '',
      pilihan_a: r.options?.[0] || '',
      pilihan_b: r.options?.[1] || '',
      pilihan_c: r.options?.[2] || '',
      pilihan_d: r.options?.[3] || '',
      pilihan_e: r.options?.[4] || '',
      kunci_jawaban: String.fromCharCode(65 + (r.answer_index ?? 0)),
    }));

    const worksheet = XLSX.utils.json_to_sheet(formatted);
    worksheet['!cols'] = [
      { wch: 24 },
      { wch: 48 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 15 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Bank_Soal');

    if (format === 'csv') {
      XLSX.writeFile(workbook, 'Bank-Soal-EduVenture.csv', { bookType: 'csv' });
    } else {
      XLSX.writeFile(workbook, 'Bank-Soal-EduVenture.xlsx');
    }

    statusEl.style.color = '#16a34a';
    statusEl.textContent = `✅ ${formatted.length} soal berhasil diekspor ke format ${format.toUpperCase()}!`;
  }

  async _handleQuizFileImport(file) {
    if (!file) return;
    const statusEl = document.getElementById('qe-status');
    statusEl.style.color = '#2563eb';
    statusEl.textContent = `Membaca file "${file.name}"...`;

    try {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

      if (!rawRows.length) {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = '⚠️ File kosong atau tidak memiliki baris data.';
        return;
      }

      const defaultTopic = this._getAvailableQuizTopics()[0] || 'Matematika';
      const validItems = [];

      rawRows.forEach((row) => {
        const normalized = {};
        Object.keys(row).forEach((k) => {
          normalized[k.trim().toLowerCase().replace(/\s+/g, '_')] = String(row[k]).trim();
        });

        const question = normalized.pertanyaan || normalized.question || normalized.soal || '';
        const optA = normalized.pilihan_a || normalized.opsi_a || normalized.a || '';
        const optB = normalized.pilihan_b || normalized.opsi_b || normalized.b || '';
        const optC = normalized.pilihan_c || normalized.opsi_c || normalized.c || '';
        const optD = normalized.pilihan_d || normalized.opsi_d || normalized.d || '';
        const optE = normalized.pilihan_e || normalized.opsi_e || normalized.e || '';

        if (!question || !optA || !optB || !optC || !optD || !optE) return;

        const topic = normalized.topik || normalized.topic || normalized.mapel || defaultTopic;
        const keyRaw = (normalized.kunci_jawaban || normalized.kunci || normalized.answer || 'A').toUpperCase();
        const letterMap = { A: 0, B: 1, C: 2, D: 3, E: 4, '0': 0, '1': 1, '2': 2, '3': 3, '4': 4 };
        const answer_index = letterMap[keyRaw] ?? 0;

        validItems.push({
          topic,
          question,
          options: [optA, optB, optC, optD, optE],
          answer_index,
        });
      });

      if (!validItems.length) {
        statusEl.style.color = '#dc2626';
        statusEl.textContent =
          '⚠️ Tidak ada baris valid. Pastikan kolom topik, pertanyaan, pilihan_a sampai pilihan_e, dan kunci_jawaban (A-E) terisi lengkap.';
        return;
      }

      statusEl.textContent = `Menyimpan ${validItems.length} soal ke Supabase...`;
      const ok = await this.network.bulkInsertQuizQuestions(validItems);

      if (ok) {
        this.liveQuizCache = {};
        statusEl.style.color = '#16a34a';
        statusEl.textContent = `✅ Berhasil mengimpor ${validItems.length} soal dari "${file.name}"!`;
        await this._refreshQuizEditorList();
      } else {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = '❌ Gagal menyimpan soal ke database Supabase.';
      }
    } catch (err) {
      console.error('Error impor soal:', err);
      statusEl.style.color = '#dc2626';
      statusEl.textContent = '❌ File tidak dapat dibaca. Pastikan formatnya .xlsx atau .csv yang valid.';
    }
  }

  _setupInteractionModals() {
    const infoModal = document.getElementById('info-modal');
    const quizModal = document.getElementById('quiz-modal');
    const closeQuiz = document.getElementById('close-quiz');

    const podiumModal = document.getElementById('podium-modal');
    document.getElementById('close-podium')?.addEventListener('click', () => podiumModal?.classList.add('hidden'));
    document.getElementById('ok-podium')?.addEventListener('click', () => podiumModal?.classList.add('hidden'));

    const closeInfo = document.getElementById('close-info');
    const okInfo = document.getElementById('ok-info');

    const webModal = document.getElementById('web-modal');
    const closeWebModal = document.getElementById('close-web-modal');
    const iframe = document.getElementById('subject-iframe');

    const pillarEditorModal = document.getElementById('pillar-editor-modal');
    const closePillarEditor = document.getElementById('close-pillar-editor');
    const savePillarsBtn = document.getElementById('save-pillars-btn');

    const quizEditorModal = document.getElementById('quiz-editor-modal');
    document.getElementById('close-quiz-editor')?.addEventListener('click', () => quizEditorModal?.classList.add('hidden'));
    document.getElementById('qe-cancel-edit')?.addEventListener('click', () => this._resetQuizEditorForm());

    document.getElementById('qe-download-template')?.addEventListener('click', () => {
      this._downloadQuizExcelTemplate();
    });

    document.getElementById('qe-export-xlsx')?.addEventListener('click', () => {
      this._exportQuizzes('xlsx');
    });

    document.getElementById('qe-export-csv')?.addEventListener('click', () => {
      this._exportQuizzes('csv');
    });

    const importInput = document.getElementById('qe-import-file');
    if (importInput) {
      importInput.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (file) {
          await this._handleQuizFileImport(file);
          importInput.value = '';
        }
      });
    }

    document.getElementById('qe-save-btn')?.addEventListener('click', async () => {
      const id = document.getElementById('qe-id').value;
      const topic = document.getElementById('qe-topic').value;
      const question = document.getElementById('qe-question').value.trim();
      const options = [
        document.getElementById('qe-opt-0').value.trim(),
        document.getElementById('qe-opt-1').value.trim(),
        document.getElementById('qe-opt-2').value.trim(),
        document.getElementById('qe-opt-3').value.trim(),
        document.getElementById('qe-opt-4').value.trim(),
      ];
      const answer_index = Number(document.getElementById('qe-answer').value);
      const statusEl = document.getElementById('qe-status');

      if (!question || options.some((o) => !o)) {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = '⚠️ Pertanyaan dan semua pilihan A sampai E wajib diisi!';
        return;
      }

      statusEl.style.color = '#2563eb';
      statusEl.textContent = 'Menyimpan soal ke Supabase...';

      const ok = await this.network.saveQuizQuestion({
        id: id || null,
        topic,
        question,
        options,
        answer_index,
      });

      if (ok) {
        this.liveQuizCache = {};
        this._resetQuizEditorForm();
        statusEl.style.color = '#16a34a';
        statusEl.textContent = '✅ Soal berhasil disimpan ke database!';
        await this._refreshQuizEditorList();
      } else {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = '❌ Gagal menyimpan soal. Periksa izin RLS tabel quiz_questions di Supabase.';
      }
    });

    const promptEl = document.getElementById('interact-prompt');
    const btnInteract = document.getElementById('btn-interact');

    const handleInteract = () => {
      if (!this.activeInteraction) return;
      this.sound.play('ui');
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }

      if (this.activeInteraction.type === 'quiz') {
        this._openQuizByTopic(this.activeInteraction.topic);
      } else if (this.activeInteraction.type === 'webpage') {
        this._openSubjectWebModal(this.activeInteraction);
      } else if (this.activeInteraction.type === 'sorting') {
        this.sceneFactory.sortingGame?.interact();
        document.getElementById('sorting-hud').classList.remove('hidden');
        document.getElementById('sorting-status').textContent =
          this.sceneFactory.sortingGame?.completed
            ? 'Selesai! Tekan [E] untuk memulai lagi.'
            : 'Klik objek sampah, lalu tempat sampah yang sesuai.';
      } else if (this.activeInteraction.type === 'theater') {
        if (this.currentPresentation) {
          this._openTheaterPresentation(this.currentPresentation);
        } else {
          this.hud.showBanner('Belum ada materi yang ditayangkan oleh Guru.');
        }
      } else {
        this._showInfoModal(
          this.activeInteraction.title || this.activeInteraction.label,
          this.activeInteraction.body || ''
        );
      }
    };

    this.eventBus.on('worldclick', (event) => this._handleWorldClick(event));
    this.eventBus.on('interact', handleInteract);
    promptEl.addEventListener('click', handleInteract);
    btnInteract.addEventListener('click', handleInteract);
    closeQuiz.addEventListener('click', () => quizModal.classList.add('hidden'));
    const closeInfoModal = () => {
      infoModal.classList.add('hidden');
      this.cameraController?.clearFocus();
    };
    closeInfo.addEventListener('click', closeInfoModal);
    okInfo.addEventListener('click', closeInfoModal);

    document.getElementById('close-theater-modal')?.addEventListener('click', () => {
      document.getElementById('theater-modal').classList.add('hidden');
      document.getElementById('theater-iframe').src = 'about:blank';
    });
    document.getElementById('quiz-session-select')?.addEventListener('change', (event) => {
      void this._renderQuizAnalytics(event.target.value);
    });

    closeWebModal.addEventListener('click', () => {
      webModal.classList.add('hidden');
      iframe.src = 'about:blank';
    });

    closePillarEditor.addEventListener('click', () => {
      pillarEditorModal.classList.add('hidden');
    });

    savePillarsBtn.addEventListener('click', async () => {
      const items = document.querySelectorAll('.pillar-editor-item');
      const currentPillars = this.sceneFactory.knowledgeHallModel?.pillarsData || [];
      const updated = [];

      items.forEach((el) => {
        const idx = Number(el.dataset.idx);
        updated.push({
          pillar_index: idx,
          subject_name: el.querySelector('.pe-subject').value.trim() || `Mapel ${idx + 1}`,
          description: el.querySelector('.pe-desc').value.trim(),
          web_url: el.querySelector('.pe-url').value.trim() || 'https://id.wikipedia.org',
          accent_color: currentPillars[idx]?.accent_color || '#2563eb',
        });
      });

      const statusEl = document.getElementById('pillar-editor-status');
      statusEl.style.color = '#2563eb';
      statusEl.textContent = 'Menyimpan ke Supabase...';

      const ok = await this.network.saveKnowledgePillars(updated);
      if (ok) {
        this.sceneFactory.knowledgeHallModel?.updatePillarsData(updated);
        this.hud.populatePillarBroadcastSelect(updated);
        statusEl.style.color = '#16a34a';
        statusEl.textContent = '✅ Berhasil disimpan & diperbarui untuk seluruh kelas!';
        setTimeout(() => pillarEditorModal.classList.add('hidden'), 1200);
      } else {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = '❌ Gagal menyimpan. Pastikan tabel knowledge_pillars sudah dibuat di Supabase.';
      }
    });
  }
}