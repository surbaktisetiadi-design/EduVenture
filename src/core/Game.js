import * as THREE from 'three';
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
    this.lastNetworkSync = 0;
    this.visitedPillars = new Set();
    this.liveQuizCache = {};

    this.hud = new HudUI(this.network, {
      onEmote: (text, isRaiseHand) => this._handleEmote(text, isRaiseHand),
      onChat: (text) => this.network.sendChat(text),
      onSummonStudents: () => this._summonStudents(),
      onOpenPillarEditor: () => this._openPillarEditor(),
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
    this._setupInteractionModals();

    this.gameLoop = new GameLoop(
      (dt) => this.update(dt),
      () => this.render()
    );
  }

  start() {
    this.gameLoop.start();
  }

  async _startMultiplayerSession(roomCode, userMeta) {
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

    this.playerController = new PlayerController(this.localPlayer, this.input);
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
    });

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
      }
    }

    for (const id of this.playerManager.players.keys()) {
      if (id !== this.network.localId && !activeIds.has(id)) {
        this.playerManager.removePlayer(id);
      }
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
    if (payload.cmdType === 'broadcast_msg') {
      this.hud.showBanner(`📢 Guru: ${payload.text}`);
    } else if (payload.cmdType === 'start_live_quiz') {
      const topic = payload.topic || 'Matematika';
      const idx = payload.questionIndex ?? 0;
      this.hud.showBanner(`⚡ Kuis Live (${topic}) dimulai oleh Guru!`);
      await this._openLiveQuizQuestion(topic, idx);
    } else if (payload.cmdType === 'next_live_quiz') {
      const topic = payload.topic || 'Matematika';
      const idx = payload.questionIndex ?? 0;
      this.hud.showBanner(`⏭️ Guru melanjutkan ke Soal ${idx + 1}!`);
      await this._openLiveQuizQuestion(topic, idx);
    } else if (payload.cmdType === 'end_live_quiz') {
      document.getElementById('quiz-modal')?.classList.add('hidden');
      document.getElementById('quiz-wait-notice')?.classList.add('hidden');
      this.hud.showBanner('🏁 Kuis Serentak telah diakhiri oleh Guru!');
    } else if (payload.cmdType === 'pillars_updated' && payload.pillars) {
      this.sceneFactory.knowledgeHallModel?.updatePillarsData(payload.pillars);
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
        this.hud.showBanner(`💎 Kristal Ilmu (+25 Poin): ${orb.fact}`);
        this._addScore(25);
      });

      this._checkInteractions();
      this._renderMinimap();

      this.lastNetworkSync += dt;
      if (this.lastNetworkSync >= 0.08) {
        this.network.sendMovement(this.localPlayer.getNetworkState());
        this.lastNetworkSync = 0;
      }
    } else {
      const t = performance.now() * 0.0002;
      this.renderer.camera.position.set(Math.sin(t) * 32, 16, Math.cos(t) * 32);
      this.renderer.camera.lookAt(0, 2, -6);
      this.sceneFactory.update(dt, new THREE.Vector3(0, 0, 22));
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
    const scale = 1.25; // 1 meter dunia = 1.25 px di radar

    ctx.clearRect(0, 0, w, h);

    // Latar radar
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.fill();

    // Garis sumbu jalan utama
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, 8);
    ctx.lineTo(cx, h - 8);
    ctx.moveTo(8, cy);
    ctx.lineTo(w - 8, cy);
    ctx.stroke();

    // Titik gedung penting
    const landmarks = [
      { pos: gameConfig.buildings.knowledgeHall.position, color: '#38bdf8', r: 5 },
      { pos: gameConfig.buildings.house.position, color: '#f97316', r: 4 },
      { pos: gameConfig.buildings.museum.position, color: '#a855f7', r: 4 },
      { pos: gameConfig.buildings.gazebo.position, color: '#22c55e', r: 3.5 },
      { pos: gameConfig.buildings.pond.position, color: '#0ea5e9', r: 3.5 },
    ];
    for (const lm of landmarks) {
      const mx = cx + lm.pos.x * scale;
      const mz = cy + lm.pos.z * scale;
      ctx.fillStyle = lm.color;
      ctx.beginPath();
      ctx.arc(mx, mz, lm.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pemain lain (Guru merah, Siswa biru muda)
    for (const [id, p] of this.playerManager.players.entries()) {
      if (id === this.network.localId) continue;
      const px = cx + p.position.x * scale;
      const pz = cy + p.position.z * scale;
      ctx.fillStyle = p.role === 'teacher' ? '#ef4444' : '#60a5fa';
      ctx.beginPath();
      ctx.arc(px, pz, p.role === 'teacher' ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Posisi pemain lokal (Panah hijau terang)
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
          }
          found = { ...zone, prompt: promptText };
          break;
        }
      }
    }

    this.activeInteraction = found;
    if (found) {
      locEl.textContent = `📍 Dekat ${found.label}`;
      promptEl.textContent = found.prompt;
      promptEl.classList.remove('hidden');
      btnInteract.classList.remove('hidden');
    } else {
      locEl.textContent =
        pos.y > 2.2
          ? '📍 Lantai 2 Museum EduVenture'
          : '📍 Taman EduVenture 3D';
      promptEl.classList.add('hidden');
      btnInteract.classList.add('hidden');
    }
  }

  async _openLiveQuizQuestion(topic, questionIndex) {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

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
    });
  }

  _renderQuizModal({ title, progressText, item, isLiveControlled }) {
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

    item.options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.className = 'quiz-option-btn';
      btn.textContent = `${String.fromCharCode(65 + idx)}. ${opt}`;
      btn.onclick = () => {
        if (idx === item.answer) {
          quizFeedback.style.color = '#16a34a';
          quizFeedback.textContent = '✅ Benar sekali! +100 Poin Edukasi!';
          this._addScore(100);
        } else {
          quizFeedback.style.color = '#dc2626';
          quizFeedback.textContent = `❌ Kurang tepat. Jawaban yang benar: ${item.options[item.answer]}`;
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

  _setupInteractionModals() {
    const quizModal = document.getElementById('quiz-modal');
    const closeQuiz = document.getElementById('close-quiz');

    const infoModal = document.getElementById('info-modal');
    const infoTitle = document.getElementById('info-title');
    const infoBody = document.getElementById('info-body');
    const closeInfo = document.getElementById('close-info');
    const okInfo = document.getElementById('ok-info');

    const webModal = document.getElementById('web-modal');
    const closeWebModal = document.getElementById('close-web-modal');
    const iframe = document.getElementById('subject-iframe');

    const pillarEditorModal = document.getElementById('pillar-editor-modal');
    const closePillarEditor = document.getElementById('close-pillar-editor');
    const savePillarsBtn = document.getElementById('save-pillars-btn');

    const promptEl = document.getElementById('interact-prompt');
    const btnInteract = document.getElementById('btn-interact');

    const handleInteract = () => {
      if (!this.activeInteraction) return;
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }

      if (this.activeInteraction.type === 'quiz') {
        this._openQuizByTopic(this.activeInteraction.topic);
      } else if (this.activeInteraction.type === 'webpage') {
        this._openSubjectWebModal(this.activeInteraction);
      } else {
        infoTitle.textContent = this.activeInteraction.title || this.activeInteraction.label;
        infoBody.textContent = this.activeInteraction.body || '';
        infoModal.classList.remove('hidden');
      }
    };

    this.eventBus.on('interact', handleInteract);
    promptEl.addEventListener('click', handleInteract);
    btnInteract.addEventListener('click', handleInteract);
    closeQuiz.addEventListener('click', () => quizModal.classList.add('hidden'));
    closeInfo.addEventListener('click', () => infoModal.classList.add('hidden'));
    okInfo.addEventListener('click', () => infoModal.classList.add('hidden'));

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