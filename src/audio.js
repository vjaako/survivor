import { AUDIO_CONFIG, SETTINGS_CONFIG } from "./config.js";
import { MusicEngine } from "./music.js";

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = Boolean(AUDIO_CONFIG.defaultMuted);
    this.volume = SETTINGS_CONFIG.defaultVolume;
    this.musicMuted = Boolean(AUDIO_CONFIG.defaultMuted);
    this.musicVolume = SETTINGS_CONFIG.defaultMusicVolume ?? 0.7;
    this.unlocked = false;
    this.appHidden = false;
    this.lastPlayed = new Map();
    this.xpStreak = 0;
    this.lastXpAt = 0;
    this.noiseBuffer = null;
    this.activeSfxVoices = 0;
    this.maxSfxVoices = 28;

    this.music = new MusicEngine();
    this.desiredMusic = {
      trackId: "menu_stanza",
      intensity: "ambient",
      ducked: false,
      paused: false,
    };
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

  syncMusicSettings() {
    try {
      this.music.setVolume(this.musicVolume);
      this.music.setMuted(this.musicMuted);
      this._syncMusicPlayback(false);
    } catch {
      // Virhesuojattu
    }
  }

  _syncMusicPlayback(forceImmediate = false) {
    if (!this.unlocked || !this.ctx) return;
    const d = this.desiredMusic;
    const shouldPause = this.appHidden || Boolean(d.paused);

    this.music.attachContext(this.ctx);
    this.music.setVolume(this.musicVolume);
    this.music.setMuted(this.musicMuted);
    this.music.setDucked(Boolean(d.ducked));

    if (!this.music.playing) {
      if (!shouldPause && !this.musicMuted && this.musicVolume > 0.0001) {
        this.music.start(d.trackId, d.intensity);
        this.music.setDucked(Boolean(d.ducked));
      }
      return;
    }

    this.music.setTrack(d.trackId, Boolean(forceImmediate));
    this.music.setIntensity(d.intensity, Boolean(forceImmediate));
    this.music.setPaused(shouldPause);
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
        this._ensureNoiseBuffer();
        this.music.attachContext(this.ctx);
      }

      if (!this.appHidden && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }

      const firstUnlock = !this.unlocked;
      this.unlocked = true;
      if (firstUnlock || !this.music.playing) {
        this._syncMusicPlayback(firstUnlock);
      }
      return true;
    } catch {
      return false;
    }
  }

  applySettings({ muted, volume, musicMuted, musicVolume } = {}) {
    if (typeof muted === "boolean") {
      this.muted = muted;
    }
    if (typeof volume === "number" && Number.isFinite(volume)) {
      this.volume = Math.max(0, Math.min(1, Math.round(volume * 100) / 100));
    }
    if (typeof musicMuted === "boolean") {
      this.musicMuted = musicMuted;
    }
    if (typeof musicVolume === "number" && Number.isFinite(musicVolume)) {
      this.musicVolume = Math.max(0, Math.min(1, Math.round(musicVolume * 100) / 100));
    }
    this.syncMasterGain();
    this.syncMusicSettings();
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

  setMusicMuted(flag) {
    this.musicMuted = Boolean(flag);
    this.syncMusicSettings();
  }

  isMusicMuted() {
    return this.musicMuted;
  }

  setMusicVolume(vol) {
    const num = Number(vol);
    if (!Number.isFinite(num)) return this.musicVolume;
    this.musicVolume = Math.max(0, Math.min(1, Math.round(num * 100) / 100));
    this.syncMusicSettings();
    return this.musicVolume;
  }

  getMusicVolume() {
    return this.musicVolume;
  }

  isAllMuted() {
    const sfxOff = this.muted || this.volume <= 0;
    const musicOff = this.musicMuted || this.musicVolume <= 0;
    return sfxOff && musicOff;
  }

  syncMusicState({ trackId, intensity, ducked, paused, immediate = false } = {}) {
    if (typeof trackId === "string" && trackId) {
      this.desiredMusic.trackId = trackId;
    }
    if (typeof intensity === "string" && intensity) {
      this.desiredMusic.intensity = intensity;
    }
    if (typeof ducked === "boolean") {
      this.desiredMusic.ducked = ducked;
    }
    if (typeof paused === "boolean") {
      this.desiredMusic.paused = paused;
    }
    this._syncMusicPlayback(immediate);
  }

  setAppHidden(hidden) {
    const next = Boolean(hidden);
    if (this.appHidden === next) return;
    this.appHidden = next;
    try {
      if (next) {
        this.music.setPaused(true);
        if (this.ctx && this.ctx.state === "running") {
          this.ctx.suspend().catch(() => {});
        }
      } else {
        if (this.ctx && this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        this._syncMusicPlayback(false);
      }
    } catch {
      // Virhesuojattu
    }
  }

  getMusicStatus() {
    const t = this.music.getTrack();
    return {
      trackId: this.music.trackId,
      trackName: t.name,
      intensity: this.music.intensity,
      pendingTrackId: this.music.pendingTrackId,
      pendingIntensity: this.music.pendingIntensity,
      playing: this.music.playing,
      paused: this.music.paused,
      ducked: this.music.ducked,
      musicMuted: this.musicMuted,
      musicVolume: this.musicVolume,
      sfxMuted: this.muted,
      sfxVolume: this.volume,
      activeVoices: this.music.activeVoices,
      activeSfxVoices: this.activeSfxVoices,
    };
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

  _ensureNoiseBuffer() {
    if (this.noiseBuffer || !this.ctx) return this.noiseBuffer;
    const sr = this.ctx.sampleRate;
    const len = Math.max(256, Math.floor(sr * 1.0));
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let seed = 0x53465831;
    for (let i = 0; i < len; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      data[i] = ((seed >>> 0) / 0xffffffff) * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  _registerSfxVoice(primarySource, nodeList) {
    this.activeSfxVoices += 1;
    let cleaned = false;
    primarySource.onended = () => {
      if (cleaned) return;
      cleaned = true;
      primarySource.onended = null;
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      for (let i = 0; i < nodeList.length; i++) {
        try {
          nodeList[i].disconnect();
        } catch {
          // Safe cleanup
        }
      }
      nodeList.length = 0;
    };
  }

  tone({
    type = "triangle",
    startFreq = 440,
    endFreq = 220,
    duration = 0.06,
    volume = 0.25,
    delay = 0,
  }) {
    if (this.activeSfxVoices >= this.maxSfxVoices) return;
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

      this._registerSfxVoice(osc, [osc, gain]);
      osc.start(t0);
      osc.stop(t1 + 0.01);
    } catch {
      // Äänisynteesi ei koskaan kaada peliä
    }
  }

  noiseBurst({ duration = 0.06, volume = 0.14, filterFreq = 1800, delay = 0 }) {
    if (this.activeSfxVoices >= this.maxSfxVoices) return;
    try {
      const buffer = this._ensureNoiseBuffer();
      if (!buffer) return;
      const dur = Math.max(0.02, Math.min(0.92, duration));

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = filterFreq;
      filter.Q.value = 1.4;

      const gain = this.ctx.createGain();
      const t0 = this.ctx.currentTime + delay;
      const t1 = t0 + dur;
      gain.gain.setValueAtTime(Math.max(0.001, volume), t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      const maxOffset = Math.max(0, buffer.duration - dur - 0.02);
      const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

      this._registerSfxVoice(src, [src, filter, gain]);
      src.start(t0, offset, dur + 0.01);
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

  playUiError() {
    if (!this.canPlay("ui:error", 80)) return;
    this.tone({
      type: "sawtooth",
      startFreq: 190,
      endFreq: 135,
      duration: 0.075,
      volume: 0.16,
    });
    this.tone({
      type: "sawtooth",
      startFreq: 155,
      endFreq: 115,
      duration: 0.08,
      volume: 0.14,
      delay: 0.06,
    });
  }

  playMetaBuy() {
    if (!this.canPlay("meta:buy", 70)) return;
    const notes = [587.33, 880.0, 1174.66];
    notes.forEach((n, idx) => {
      this.tone({
        type: idx === 2 ? "sine" : "triangle",
        startFreq: n,
        endFreq: n * 1.03,
        duration: idx === 2 ? 0.14 : 0.07,
        volume: idx === 2 ? 0.22 : 0.18,
        delay: idx * 0.045,
      });
    });
  }

  playMetaRefund() {
    if (!this.canPlay("meta:refund", 140)) return;
    const notes = [880.0, 659.25, 523.25, 659.25];
    notes.forEach((n, idx) => {
      this.tone({
        type: "triangle",
        startFreq: n,
        endFreq: n * 0.98,
        duration: idx === 3 ? 0.14 : 0.07,
        volume: 0.18,
        delay: idx * 0.055,
      });
    });
  }

  playStageAlert(kind = "stage") {
    if (!this.canPlay(`stage:${kind}`, 350)) return;

    if (kind === "formation") {
      this.tone({
        type: "sawtooth",
        startFreq: 310,
        endFreq: 245,
        duration: 0.09,
        volume: 0.17,
      });
      this.tone({
        type: "sawtooth",
        startFreq: 370,
        endFreq: 290,
        duration: 0.11,
        volume: 0.19,
        delay: 0.11,
      });
      return;
    }

    this.tone({
      type: "triangle",
      startFreq: 440,
      endFreq: 554.37,
      duration: 0.08,
      volume: 0.15,
    });
    this.tone({
      type: "sine",
      startFreq: 659.25,
      endFreq: 783.99,
      duration: 0.11,
      volume: 0.16,
      delay: 0.07,
    });
  }

  playVictory() {
    if (!this.canPlay("victory", 500)) return;
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 987.77, 1318.51, 1567.98];
    fanfare.forEach((n, idx) => {
      const isLast = idx === fanfare.length - 1;
      this.tone({
        type: idx % 2 === 0 ? "triangle" : "sine",
        startFreq: n,
        endFreq: n * 1.015,
        duration: isLast ? 0.42 : 0.13,
        volume: isLast ? 0.28 : 0.21,
        delay: idx * 0.075,
      });
    });
    this.tone({
      type: "sine",
      startFreq: 261.63,
      endFreq: 523.25,
      duration: 0.52,
      volume: 0.2,
      delay: 0.06,
    });
  }

  playShoot(weaponId) {
    // --- Perusaseet ---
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
      return;
    }

    // --- Evoluoidut aseet ---
    if (weaponId === "overload") {
      if (!this.canPlay("shoot:overload", 48)) return;
      const jitter = 0.95 + Math.random() * 0.1;
      this.tone({
        type: "sawtooth",
        startFreq: 860 * jitter,
        endFreq: 360 * jitter,
        duration: 0.055,
        volume: 0.17,
      });
      this.tone({
        type: "triangle",
        startFreq: 1280 * jitter,
        endFreq: 640 * jitter,
        duration: 0.04,
        volume: 0.11,
        delay: 0.015,
      });
      return;
    }

    if (weaponId === "plasma_ring") {
      if (!this.canPlay("shoot:plasma_ring", 70)) return;
      this.tone({
        type: "sine",
        startFreq: 560,
        endFreq: 980,
        duration: 0.055,
        volume: 0.15,
      });
      this.tone({
        type: "triangle",
        startFreq: 840,
        endFreq: 1320,
        duration: 0.045,
        volume: 0.1,
        delay: 0.01,
      });
      return;
    }

    if (weaponId === "thunderstorm") {
      if (!this.canPlay("shoot:thunderstorm", 100)) return;
      this.tone({
        type: "square",
        startFreq: 1320,
        endFreq: 240,
        duration: 0.12,
        volume: 0.16,
      });
      this.tone({
        type: "triangle",
        startFreq: 140,
        endFreq: 52,
        duration: 0.16,
        volume: 0.24,
        delay: 0.02,
      });
      this.noiseBurst({ duration: 0.12, volume: 0.2, filterFreq: 2900 });
      return;
    }

    if (weaponId === "supernova") {
      if (!this.canPlay("shoot:supernova", 110)) return;
      this.tone({
        type: "triangle",
        startFreq: 190,
        endFreq: 40,
        duration: 0.22,
        volume: 0.34,
      });
      this.tone({
        type: "sine",
        startFreq: 660,
        endFreq: 220,
        duration: 0.16,
        volume: 0.16,
        delay: 0.02,
      });
      this.noiseBurst({ duration: 0.14, volume: 0.14, filterFreq: 750 });
      return;
    }

    if (weaponId === "annihilator") {
      if (!this.canPlay("shoot:annihilator", 90)) return;
      this.tone({
        type: "sawtooth",
        startFreq: 1480,
        endFreq: 260,
        duration: 0.14,
        volume: 0.19,
      });
      this.tone({
        type: "square",
        startFreq: 420,
        endFreq: 130,
        duration: 0.13,
        volume: 0.14,
        delay: 0.015,
      });
      this.noiseBurst({ duration: 0.09, volume: 0.16, filterFreq: 3400 });
      return;
    }

    if (weaponId === "corrosion_storm") {
      if (!this.canPlay("shoot:corrosion_storm", 110)) return;
      this.tone({
        type: "sine",
        startFreq: 190,
        endFreq: 470,
        duration: 0.13,
        volume: 0.18,
      });
      this.noiseBurst({ duration: 0.15, volume: 0.16, filterFreq: 1100, delay: 0.02 });
    }
  }

  playFieldItem(itemId) {
    if (itemId === "heal") {
      this.playHeal();
      return;
    }

    if (itemId === "magnet_pulse") {
      if (!this.canPlay("field:magnet", 220)) return;
      const notes = [330, 494, 659, 988];
      notes.forEach((n, idx) => {
        this.tone({
          type: idx % 2 === 0 ? "sine" : "triangle",
          startFreq: n,
          endFreq: n * 1.18,
          duration: 0.11,
          volume: 0.2,
          delay: idx * 0.05,
        });
      });
      return;
    }

    if (itemId === "emp_bomb") {
      if (!this.canPlay("field:emp", 250)) return;
      this.tone({
        type: "triangle",
        startFreq: 175,
        endFreq: 36,
        duration: 0.32,
        volume: 0.36,
      });
      this.tone({
        type: "sawtooth",
        startFreq: 1320,
        endFreq: 185,
        duration: 0.24,
        volume: 0.18,
        delay: 0.015,
      });
      this.noiseBurst({ duration: 0.22, volume: 0.22, filterFreq: 1800 });
      return;
    }

    if (itemId === "overdrive") {
      if (!this.canPlay("field:overdrive", 220)) return;
      const notes = [440, 587.33, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this.tone({
          type: "sawtooth",
          startFreq: n,
          endFreq: n * 1.08,
          duration: 0.09,
          volume: 0.16,
          delay: idx * 0.045,
        });
      });
    }
  }

  playVerseSurge(clearedProjectiles = 0) {
    if (!this.canPlay("surge:cast", 160)) return;

    // 1. Tiukka matala paineisku (sub-thump)
    this.tone({
      type: "sine",
      startFreq: 115.0,
      endFreq: 38.0,
      duration: 0.21,
      volume: 0.3,
    });

    // 2. Suodatettu säeaalto-suhahdus (alaspäin pyyhkäisevä bandpass, nollavuotoinen)
    if (this.activeSfxVoices < this.maxSfxVoices) {
      try {
        const buffer = this._ensureNoiseBuffer();
        if (buffer) {
          const dur = 0.24;
          const t0 = this.ctx.currentTime;
          const t1 = t0 + dur;

          const src = this.ctx.createBufferSource();
          src.buffer = buffer;

          const filter = this.ctx.createBiquadFilter();
          filter.type = "bandpass";
          filter.Q.value = 1.6;
          filter.frequency.setValueAtTime(2400, t0);
          filter.frequency.exponentialRampToValueAtTime(340, t1);

          const gain = this.ctx.createGain();
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.24, t0 + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0001, t1);

          src.connect(filter);
          filter.connect(gain);
          gain.connect(this.masterGain);

          const maxOffset = Math.max(0, buffer.duration - dur - 0.02);
          const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

          this._registerSfxVoice(src, [src, filter, gain]);
          src.start(t0, offset, dur + 0.01);
        }
      } catch {
        // Virhesuojattu
      }
    }

    // 3. Tumma, ontto kvinttiresonanssi (ei ylös taittuvaa "poing"-säveltä)
    this.tone({
      type: "triangle",
      startFreq: 146.83,
      endFreq: 145.5,
      duration: 0.26,
      volume: 0.14,
      delay: 0.01,
    });
    this.tone({
      type: "sine",
      startFreq: 220.0,
      endFreq: 218.5,
      duration: 0.24,
      volume: 0.11,
      delay: 0.015,
    });

    // 4. Ammusten särkymisen kirkas lasimainen napsahdus
    if (clearedProjectiles > 0) {
      this.noiseBurst({ duration: 0.06, volume: 0.14, filterFreq: 3600, delay: 0.025 });
      this.tone({
        type: "triangle",
        startFreq: 659.25,
        endFreq: 656.0,
        duration: 0.09,
        volume: 0.1,
        delay: 0.03,
      });
    }
  }

  playSurgeReady() {
    if (!this.canPlay("surge:ready", 450)) return;
    this.tone({
      type: "triangle",
      startFreq: 440.0,
      endFreq: 440.0,
      duration: 0.05,
      volume: 0.065,
    });
    this.tone({
      type: "sine",
      startFreq: 659.25,
      endFreq: 659.25,
      duration: 0.085,
      volume: 0.075,
      delay: 0.045,
    });
  }

  playEvolution() {
    if (!this.canPlay("evolution", 350)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((n, idx) => {
      this.tone({
        type: idx % 2 === 0 ? "triangle" : "sine",
        startFreq: n,
        endFreq: n * 1.04,
        duration: idx === notes.length - 1 ? 0.28 : 0.13,
        volume: idx === notes.length - 1 ? 0.28 : 0.22,
        delay: idx * 0.06,
      });
    });
    this.tone({
      type: "sine",
      startFreq: 261.63,
      endFreq: 523.25,
      duration: 0.34,
      volume: 0.18,
      delay: 0.04,
    });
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

  playChargerDash() {
    if (!this.canPlay("enemy:charger", 120)) return;
    this.tone({
      type: "sawtooth",
      startFreq: 220,
      endFreq: 520,
      duration: 0.11,
      volume: 0.15,
    });
    this.noiseBurst({ duration: 0.08, volume: 0.1, filterFreq: 1500 });
  }

  playSplit() {
    if (!this.canPlay("enemy:split", 90)) return;
    this.tone({
      type: "triangle",
      startFreq: 310,
      endFreq: 140,
      duration: 0.07,
      volume: 0.2,
    });
    this.tone({
      type: "sine",
      startFreq: 460,
      endFreq: 690,
      duration: 0.06,
      volume: 0.14,
      delay: 0.04,
    });
    this.noiseBurst({ duration: 0.07, volume: 0.12, filterFreq: 1300 });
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

  playShieldUp() {
    if (!this.canPlay("boss:shield_up", 300)) return;
    const notes = [293.66, 440.0, 587.33];
    notes.forEach((n, idx) => {
      this.tone({
        type: "triangle",
        startFreq: n,
        endFreq: n * 1.06,
        duration: 0.14,
        volume: 0.22,
        delay: idx * 0.06,
      });
    });
  }

  playShieldBreak() {
    if (!this.canPlay("boss:shield_break", 300)) return;
    this.tone({
      type: "triangle",
      startFreq: 180,
      endFreq: 42,
      duration: 0.28,
      volume: 0.34,
    });
    const notes = [880.0, 659.25, 1046.5];
    notes.forEach((n, idx) => {
      this.tone({
        type: "sine",
        startFreq: n,
        endFreq: n * 1.08,
        duration: 0.12,
        volume: 0.2,
        delay: idx * 0.045,
      });
    });
    this.noiseBurst({ duration: 0.18, volume: 0.2, filterFreq: 2200 });
  }

  playBossAttack(kind = "radial") {
    const minGap = kind === "spiral" ? 110 : 200;
    if (!this.canPlay(`boss:atk:${kind}`, minGap)) return;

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

    if (kind === "spiral") {
      this.tone({
        type: "sine",
        startFreq: 540,
        endFreq: 270,
        duration: 0.12,
        volume: 0.18,
      });
      this.tone({
        type: "triangle",
        startFreq: 810,
        endFreq: 405,
        duration: 0.09,
        volume: 0.1,
        delay: 0.02,
      });
      return;
    }

    if (kind === "pulse") {
      this.tone({
        type: "sine",
        startFreq: 135,
        endFreq: 340,
        duration: 0.16,
        volume: 0.24,
      });
      this.tone({
        type: "square",
        startFreq: 620,
        endFreq: 160,
        duration: 0.14,
        volume: 0.16,
        delay: 0.08,
      });
      this.noiseBurst({ duration: 0.12, volume: 0.14, filterFreq: 2100, delay: 0.06 });
      return;
    }

    if (kind === "slam") {
      this.tone({
        type: "triangle",
        startFreq: 120,
        endFreq: 34,
        duration: 0.28,
        volume: 0.36,
      });
      this.noiseBurst({ duration: 0.2, volume: 0.2, filterFreq: 520 });
      return;
    }

    if (kind === "volley") {
      this.tone({
        type: "sawtooth",
        startFreq: 290,
        endFreq: 85,
        duration: 0.18,
        volume: 0.24,
      });
      this.noiseBurst({ duration: 0.11, volume: 0.16, filterFreq: 1350 });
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

  playCoin() {
    if (!this.canPlay("coin", 70)) return;
    this.tone({
      type: "triangle",
      startFreq: 987.77,
      endFreq: 1020,
      duration: 0.065,
      volume: 0.24,
    });
    this.tone({
      type: "sine",
      startFreq: 1318.51,
      endFreq: 1350,
      duration: 0.16,
      volume: 0.26,
      delay: 0.055,
    });
    this.tone({
      type: "triangle",
      startFreq: 1975.53,
      endFreq: 1975.53,
      duration: 0.11,
      volume: 0.11,
      delay: 0.06,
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

  playAchievement() {
    if (!this.canPlay("achievement", 220)) return;
    const notes = [659.25, 880.0, 1046.5, 1318.51, 1567.98];
    notes.forEach((n, idx) => {
      const isLast = idx === notes.length - 1;
      this.tone({
        type: isLast ? "sine" : "triangle",
        startFreq: n,
        endFreq: n * 1.02,
        duration: isLast ? 0.28 : 0.09,
        volume: isLast ? 0.24 : 0.17,
        delay: idx * 0.052,
      });
    });
    this.tone({
      type: "sine",
      startFreq: 329.63,
      endFreq: 659.25,
      duration: 0.34,
      volume: 0.14,
      delay: 0.04,
    });
  }
}
