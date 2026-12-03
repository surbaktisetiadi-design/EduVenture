import { gameConfig } from '../config/gameConfig.js';

export class AmbientAudio {
  constructor(soundEffects, config = gameConfig) {
    this.soundEffects = soundEffects;
    this.config = config;
    this.waterSource = null;
    this.waterGain = null;
    this.waterBuffer = null;
    this.birdTimer = 1.5;
    this.cricketTimer = 0.5;
  }

  update(dt, playerPosition, timeOfDay) {
    const context = this.soundEffects.context;
    if (!context) return;

    this._ensureWaterLoop(context);

    const fountain = this.config.fountain.position;
    const pond = this.config.buildings.pond.position;
    const fountainDistance = Math.hypot(playerPosition.x - fountain.x, playerPosition.z - fountain.z);
    const pondDistance = Math.hypot(playerPosition.x - pond.x, playerPosition.z - pond.z);
    const waterProximity = Math.max(
      this._proximity(fountainDistance, 4, 25),
      this._proximity(pondDistance, 5, 24)
    );
    const isEnabled = this.soundEffects.enabled && context.state === 'running';
    const targetVolume = isEnabled ? waterProximity * 0.018 : 0;
    this.waterGain.gain.setTargetAtTime(targetVolume, context.currentTime, 0.4);

    if (!isEnabled) return;

    if (timeOfDay === 'night') {
      this.cricketTimer -= dt;
      if (this.cricketTimer <= 0) {
        this.soundEffects.play('cricket');
        this.cricketTimer = 1.8 + Math.random() * 1.6;
      }
    } else if (waterProximity > 0) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.soundEffects.play('bird');
        this.birdTimer = 3.2 + Math.random() * 4.5;
      }
    }
  }

  _ensureWaterLoop(context) {
    if (this.waterSource) return;

    const frameCount = context.sampleRate * 2;
    this.waterBuffer = context.createBuffer(1, frameCount, context.sampleRate);
    const samples = this.waterBuffer.getChannelData(0);
    for (let i = 0; i < frameCount; i += 1) {
      samples[i] = (Math.random() * 2 - 1) * 0.35;
    }

    this.waterSource = context.createBufferSource();
    this.waterSource.buffer = this.waterBuffer;
    this.waterSource.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    this.waterGain = context.createGain();
    this.waterGain.gain.value = 0;
    this.waterSource.connect(filter);
    filter.connect(this.waterGain);
    this.waterGain.connect(context.destination);
    this.waterSource.start();
  }

  _proximity(distance, near, far) {
    return 1 - Math.max(0, Math.min(1, (distance - near) / (far - near)));
  }
}
