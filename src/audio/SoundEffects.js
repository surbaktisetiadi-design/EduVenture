const SOUND_SETTING_KEY = 'eduventure-sound-enabled';

export class SoundEffects {
  constructor() {
    this.context = null;
    this.noiseBuffer = null;
    this.enabled = this._readEnabledSetting();

    document.addEventListener('pointerdown', () => this.unlock(), true);
    document.addEventListener('keydown', () => this.unlock(), true);
    document.addEventListener(
      'click',
      (event) => {
        const control = event.target.closest?.('button, select, [role="button"]');
        if (
          !control ||
          control.id === 'btn-sound-toggle' ||
          control.id === 'btn-interact' ||
          control.classList.contains('quiz-option-btn')
        ) {
          return;
        }
        this.play('ui');
      },
      true
    );
  }

  _readEnabledSetting() {
    try {
      return localStorage.getItem(SOUND_SETTING_KEY) !== 'false';
    } catch {
      return true;
    }
  }

  _saveEnabledSetting() {
    try {
      localStorage.setItem(SOUND_SETTING_KEY, String(this.enabled));
    } catch {
      // Sound still works when browser storage is unavailable.
    }
  }

  async unlock() {
    if (!this.enabled) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!this.context) {
      try {
        this.context = new AudioContextClass();
      } catch {
        return;
      }
    }
    if (this.context.state === 'suspended') {
      try {
        await this.context.resume();
      } catch {
        // The next user gesture can retry if the browser blocks audio.
      }
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this._saveEnabledSetting();
    if (this.enabled) this.unlock();
    return this.enabled;
  }

  toggle() {
    return this.setEnabled(!this.enabled);
  }

  play(effect) {
    if (!this.enabled || !this.context) return;
    if (this.context.state === 'suspended') {
      this.unlock().then(() => {
        if (this.enabled && this.context?.state === 'running') this._playEffect(effect);
      });
      return;
    }
    if (this.context.state !== 'running') return;

    this._playEffect(effect);
  }

  _playEffect(effect) {
    if (effect === 'footstep') {
      this._playFootstep();
    } else if (effect === 'jump') {
      this._playTone(300, 490, 0.11, 0.055, 'triangle');
    } else if (effect === 'ui') {
      this._playTone(590, 650, 0.045, 0.025, 'sine');
    } else if (effect === 'crystal') {
      this._playTone(760, 1180, 0.2, 0.055, 'sine');
    } else if (effect === 'correct') {
      this._playToneSequence([660, 830, 1040], 0.085, 0.045);
    } else if (effect === 'incorrect') {
      this._playTone(230, 160, 0.16, 0.035, 'triangle');
    } else if (effect === 'mission') {
      this._playToneSequence([523, 659, 784, 1047], 0.12, 0.05);
    } else if (effect === 'podium') {
      this._playToneSequence([523, 659, 784, 1047, 1319], 0.15, 0.055);
    } else if (effect === 'bird') {
      this._playToneSequence([1480, 1860, 1660], 0.055, 0.012);
    } else if (effect === 'cricket') {
      this._playToneSequence([3300, 3450, 3300, 3450], 0.045, 0.008);
    }
  }

  _playTone(startFrequency, endFrequency, duration, volume, type) {
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(startFrequency, now);
    oscillator.frequency.linearRampToValueAtTime(endFrequency, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  _playToneSequence(frequencies, noteDuration, volume) {
    const now = this.context.currentTime;
    frequencies.forEach((frequency, index) => {
      const start = now + index * noteDuration;
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + noteDuration * 0.9);
      oscillator.connect(gain);
      gain.connect(this.context.destination);
      oscillator.start(start);
      oscillator.stop(start + noteDuration);
    });
  }

  _playFootstep() {
    if (!this.noiseBuffer) {
      const frameCount = Math.ceil(this.context.sampleRate * 0.045);
      this.noiseBuffer = this.context.createBuffer(1, frameCount, this.context.sampleRate);
      const channel = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < frameCount; i += 1) {
        channel[i] = Math.random() * 2 - 1;
      }
    }

    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = this.noiseBuffer;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.context.destination);
    source.start(now);
    source.stop(now + 0.045);
  }
}
