import { AUDIO_CONFIG, SETTINGS_CONFIG } from "./config.js";

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = Boolean(AUDIO_CONFIG.defaultMuted);
    this.volume = SETTINGS_CONFIG.defaultVolume;
    this.unlocked = false;
    this.lastPlayed = new Map();
    this.xpStreak = 0;
    this.lastXpAt = 0;
  }

  getEffectiveMasterGain() {
    return this.muted ? 0 : AUDIO_CONFIG.masterVolume * this.volume;
  }

  syncMasterGain() {
    try {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setValueAtTime(
          this.getEffectiveMasterGain(),
          this.ctx.currentTime
        );
      }
    } catch {
      // Virhesuojattu
    }
  }

  unlock() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.getEffectiveMasterGain();
        this.masterGain.connect(this.ctx.destination);
      }

      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }

      this.unlocked = true;
      return true;
    } catch {
      return false;
    }
  }

  applySettings({ muted, volume } = {}) {
    if (typeof muted === "boolean") {
      this.muted = muted;
    }
    if (typeof volume === "number" && Number.isFinite(volume)) {
      this.volume = Math.max(0, Math.min(1, Math.round(volume * 100) / 100));
    }
    this.syncMasterGain();
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    this.syncMasterGain();
  }

  toggleMute() {
    this.unlock();
    this.setMuted(!this.muted);
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  setVolume(vol) {
    const num = Number(vol);
    if (!Number.isFinite(num)) return this.volume;
    this.volume = Math.max(0, Math.min(1, Math.round(num * 100) / 100));
    this.syncMasterGain();
    return this.volume;
  }

  getVolume() {
    return this.volume;
  }

  canPlay(key, minGapMs = 45) {
    if (this.muted || this.volume <= 0 || !this.ctx || !this.masterGain) return false;
    if (this.ctx.state === "suspended") return false;

    const now = performance.now();
    const prev = this.lastPlayed.get(key) || 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  tone({
    type = "triangle",
    startFreq = 440,
    endFreq = 220,
    duration = 0.06,
    volume = 0.25,
    delay = 0,
  }) {
    try {
      const t0 = this.ctx.currentTime + delay;
      const t1 = t0 + Math.max(0.015, duration);

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, startFreq), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t1);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(Math.max(0.001, volume), t0 + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(t0);
      osc.stop(t1 + 0.01);
    } catch {
      // Äänisynteesi ei koskaan kaada peliä
    }
  }

  noiseBurst({ duration = 0.06, volume = 0.14, filterFreq = 1800, delay = 0 }) {
    try {
      const sampleRate = this.ctx.sampleRate;
      const frameCount = Math.max(64, Math.floor(sampleRate * duration));
      const buffer = this.ctx.createBuffer(1, frameCount, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frameCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = filterFreq;
      filter.Q.value = 1.4;

      const gain = this.ctx.createGain();
      const t0 = this.ctx.currentTime + delay;
      const t1 = t0 + duration;
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      src.start(t0);
      src.stop(t1 + 0.01);
    } catch {
      // Virhesuojattu
    }
  }

  playUiClick() {
    if (!this.canPlay("ui:click", 35)) return;
    this.tone({
      type: "triangle",
      startFreq: 660,
      endFreq: 480,
      duration: 0.032,
      volume: 0.16,
    });
  }

  playShoot(weaponId) {
    if (weaponId === "pulse") {
      if (!this.canPlay("shoot:pulse", 55)) return;
      const jitter = 0.94 + Math.random() * 0.12;
      this.tone({
        type: "triangle",
        startFreq: 560 * jitter,
        endFreq: 270 * jitter,
        duration: 0.048,
        volume: 0.17,
      });
      return;
    }

    if (weaponId === "orbit") {
      if (!this.canPlay("shoot:orbit", 85)) return;
      this.tone({
        type: "sine",
        startFreq: 420,
        endFreq: 660,
        duration: 0.045,
        volume: 0.13,
      });
      return;
    }

    if (weaponId === "lightning") {
      if (!this.canPlay("shoot:lightning", 90)) return;
      this.tone({
        type: "square",
        startFreq: 1050,
        endFreq: 310,
        duration: 0.085,
        volume: 0.14,
      });
      this.noiseBurst({ duration: 0.075, volume: 0.16, filterFreq: 2600 });
      return;
    }

    if (weaponId === "shockwave") {
      if (!this.canPlay("shoot:shockwave", 110)) return;
      this.tone({
        type: "triangle",
        startFreq: 155,
        endFreq: 48,
        duration: 0.15,
        volume: 0.32,
      });
      this.noiseBurst({ duration: 0.09, volume: 0.1, filterFreq: 550 });
      return;
    }

    if (weaponId === "lance") {
      if (!this.canPlay("shoot:lance", 80)) return;
      this.tone({
        type: "sawtooth",
        startFreq: 1180,
        endFreq: 340,
        duration: 0.095,
        volume: 0.16,
      });
      this.noiseBurst({ duration: 0.06, volume: 0.12, filterFreq: 2900 });
      return;
    }

    if (weaponId === "acid") {
      if (!this.canPlay("shoot:acid", 110)) return;
      this.tone({
        type: "sine",
        startFreq: 240,
        endFreq: 390,
        duration: 0.09,
        volume: 0.15,
      });
      this.noiseBurst({ duration: 0.1, volume: 0.12, filterFreq: 1400, delay: 0.02 });
    }
  }

  playEnemyShoot() {
    if (!this.canPlay("enemy:shoot", 110)) return;
    this.tone({
      type: "sawtooth",
      startFreq: 420,
      endFreq: 180,
      duration: 0.07,
      volume: 0.11,
    });
  }

  playBossWarning() {
    if (!this.canPlay("boss:warn", 800)) return;
    for (let i = 0; i < 3; i++) {
      this.tone({
        type: "sawtooth",
        startFreq: 220,
        endFreq: 165,
        duration: 0.18,
        volume: 0.24,
        delay: i * 0.28,
      });
    }
  }

  playBossAttack(kind = "radial") {
    if (!this.canPlay(`boss:atk:${kind}`, 200)) return;
    if (kind === "charge") {
      this.tone({
        type: "sawtooth",
        startFreq: 140,
        endFreq: 320,
        duration: 0.22,
        volume: 0.26,
      });
      this.noiseBurst({ duration: 0.16, volume: 0.15, filterFreq: 900 });
      return;
    }
    this.tone({
      type: "square",
      startFreq: 260,
      endFreq: 90,
      duration: 0.18,
      volume: 0.22,
    });
  }

  playChestOpen() {
    if (!this.canPlay("chest:open", 300)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((n, idx) => {
      this.tone({
        type: "triangle",
        startFreq: n,
        endFreq: n * 1.03,
        duration: 0.13,
        volume: 0.24,
        delay: idx * 0.06,
      });
    });
  }

  playHit(material = "flesh") {
    if (!this.canPlay(`hit:${material}`, 48)) return;

    if (material === "armored") {
      this.tone({
        type: "triangle",
        startFreq: 1220,
        endFreq: 1680,
        duration: 0.045,
        volume: 0.15,
      });
      return;
    }

    if (material === "energy") {
      this.tone({
        type: "sawtooth",
        startFreq: 720,
        endFreq: 420,
        duration: 0.045,
        volume: 0.12,
      });
      return;
    }

    this.tone({
      type: "sine",
      startFreq: 210,
      endFreq: 110,
      duration: 0.038,
      volume: 0.15,
    });
  }

  playKill(material = "flesh") {
    if (!this.canPlay("kill", 42)) return;
    const jitter = 0.92 + Math.random() * 0.16;

    if (material === "armored") {
      this.tone({
        type: "square",
        startFreq: 340 * jitter,
        endFreq: 95,
        duration: 0.11,
        volume: 0.18,
      });
      this.noiseBurst({ duration: 0.08, volume: 0.14, filterFreq: 1200 });
      return;
    }

    if (material === "energy") {
      this.tone({
        type: "sine",
        startFreq: 880 * jitter,
        endFreq: 240,
        duration: 0.09,
        volume: 0.16,
      });
      return;
    }

    this.tone({
      type: "triangle",
      startFreq: 280 * jitter,
      endFreq: 95,
      duration: 0.065,
      volume: 0.18,
    });
  }

  playXp() {
    if (!this.canPlay("xp", 38)) return;
    const now = performance.now();
    if (now - this.lastXpAt < 450) {
      this.xpStreak = Math.min(8, this.xpStreak + 1);
    } else {
      this.xpStreak = 0;
    }
    this.lastXpAt = now;

    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
    const freq = scale[this.xpStreak % scale.length];

    this.tone({
      type: "sine",
      startFreq: freq,
      endFreq: freq * 1.12,
      duration: 0.055,
      volume: 0.14,
    });
  }

  playHeal() {
    if (!this.canPlay("heal", 120)) return;
    this.tone({ type: "sine", startFreq: 523.25, endFreq: 587.33, duration: 0.08, volume: 0.2 });
    this.tone({ type: "sine", startFreq: 659.25, endFreq: 783.99, duration: 0.12, volume: 0.22, delay: 0.07 });
  }

  playPlayerHurt() {
    if (!this.canPlay("hurt", 160)) return;
    this.tone({
      type: "sawtooth",
      startFreq: 195,
      endFreq: 72,
      duration: 0.15,
      volume: 0.28,
    });
  }

  playLevelUp() {
    if (!this.canPlay("levelup", 250)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone({
        type: "triangle",
        startFreq: n,
        endFreq: n * 1.02,
        duration: 0.11,
        volume: 0.22,
        delay: idx * 0.065,
      });
    });
  }

  playGameOver() {
    if (!this.canPlay("gameover", 400)) return;
    const notes = [329.63, 261.63, 174.61];
    notes.forEach((n, idx) => {
      this.tone({
        type: "sawtooth",
        startFreq: n,
        endFreq: n * 0.92,
        duration: 0.2,
        volume: 0.22,
        delay: idx * 0.14,
      });
    });
  }
}