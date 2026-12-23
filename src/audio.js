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
    this._iosPrimed = false;
    this.appHidden = false;
    this.lastPlayed = new Map();

    this.xpStreak = 0;
    this.lastXpAt = 0;
    this.uiClickStep = 0;
    this.kanteleNoteIdx = 0;
    this.choirChordIdx = 0;
    this.noiseBuffer = null;
    this.activeSfxVoices = 0;
    this.maxSfxVoices = 28;
    this._eggMusicSilenced = false;
    this._eggSilenceTimer = null;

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
    const shouldPause = this.appHidden || Boolean(d.paused) || Boolean(this._eggMusicSilenced);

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

  _primeIosUnlock() {
    if (this._iosPrimed || !this.ctx) return;
    try {
      const buf = this.ctx.createBuffer(1, 1, Math.max(8000, this.ctx.sampleRate || 44100));
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.onended = () => {
        src.onended = null;
        try {
          src.disconnect();
        } catch {
          // Safe cleanup
        }
      };
      src.start(0);
      this._iosPrimed = true;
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
        this._ensureNoiseBuffer();
        this.music.attachContext(this.ctx);
      }

      if (!this.appHidden && this.ctx.state !== "running" && typeof this.ctx.resume === "function") {
        const res = this.ctx.resume();
        if (res && typeof res.then === "function") {
          res
            .then(() => {
              if (!this.appHidden && (!this.music.playing || this.music.paused)) {
                this._syncMusicPlayback(false);
              }
            })
            .catch(() => {});
        }
      }
      this._primeIosUnlock();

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
        if (this.ctx && this.ctx.state !== "running" && typeof this.ctx.resume === "function") {
          const res = this.ctx.resume();
          if (res && typeof res.then === "function") {
            res
              .then(() => {
                if (!this.appHidden) {
                  this._syncMusicPlayback(false);
                }
              })
              .catch(() => {});
          }
        }
        this._syncMusicPlayback(false);
      }
    } catch {
      // Virhesuojattu
    }
  }

  getMusicStatus() {
    const t = this.music.getTrack();
    const stepsPerBar = t.stepsPerBar || 16;
    return {
      trackId: this.music.trackId,
      trackName: t.name,
      stepsPerBar,
      meter: stepsPerBar === 20 ? "5/4" : stepsPerBar === 12 ? "6/8" : "4/4",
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
    if (this.ctx.state !== "running") return false;

    const now = performance.now();
    const prev = this.lastPlayed.get(key);
    if (prev !== undefined && now - prev < minGapMs) return false;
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
    priority = false,
  }) {
    const cap = priority ? this.maxSfxVoices + 6 : this.maxSfxVoices;
    if (this.activeSfxVoices >= cap) return;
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
      this._registerSfxVoice(osc, [osc, gain]);
    } catch {
      // Äänisynteesi ei koskaan kaada peliä
    }
  }

  // Nollavuotoinen 2-operaattorinen FM-ääni (kantele, seppä-alasin, suopyörre, Tuonelan kuoro)
  fmPluck({
    carrierFreq = 440,
    endFreq = null,
    modRatio = 2.0,
    modIndex = 2.0,
    duration = 0.18,
    volume = 0.2,
    delay = 0,
    carrierType = "sine",
    modType = "sine",
    priority = false,
  }) {
    const cap = priority ? this.maxSfxVoices + 6 : this.maxSfxVoices - 1;
    if (this.activeSfxVoices >= cap) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const dur = Math.max(0.025, duration);
      const t1 = t0 + dur;
      const cStart = Math.max(20, carrierFreq);
      const cEnd = Math.max(20, endFreq == null ? cStart : endFreq);

      const carrier = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      const outGain = this.ctx.createGain();

      carrier.type = carrierType;
      mod.type = modType;
      carrier.frequency.setValueAtTime(cStart, t0);
      if (Math.abs(cEnd - cStart) > 0.5) {
        carrier.frequency.exponentialRampToValueAtTime(cEnd, t1);
      }

      mod.frequency.setValueAtTime(Math.max(20, cStart * modRatio), t0);
      if (Math.abs(cEnd - cStart) > 0.5) {
        mod.frequency.exponentialRampToValueAtTime(Math.max(20, cEnd * modRatio), t1);
      }

      const modPeak = Math.max(1, cStart * modIndex);
      modGain.gain.setValueAtTime(modPeak, t0);
      modGain.gain.exponentialRampToValueAtTime(0.5, t0 + dur * 0.68);

      outGain.gain.setValueAtTime(0.0001, t0);
      outGain.gain.linearRampToValueAtTime(Math.max(0.001, volume), t0 + 0.005);
      outGain.gain.exponentialRampToValueAtTime(0.0001, t1);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(outGain);
      outGain.connect(this.masterGain);

      mod.start(t0);
      carrier.start(t0);
      mod.stop(t1 + 0.015);
      carrier.stop(t1 + 0.015);
      this._registerSfxVoice(carrier, [carrier, mod, modGain, outGain]);
    } catch {
      // Virhesuojattu
    }
  }

  noiseBurst({ duration = 0.06, volume = 0.14, filterFreq = 1800, delay = 0, priority = false }) {
    const cap = priority ? this.maxSfxVoices + 6 : this.maxSfxVoices;
    if (this.activeSfxVoices >= cap) return;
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

      src.start(t0, offset, dur + 0.01);
      this._registerSfxVoice(src, [src, filter, gain]);
    } catch {
      // Virhesuojattu
    }
  }

  playUiClick(variant = "nav") {
    if (!this.canPlay("ui:click", 32)) return;

    if (variant === "back") {
      this.fmPluck({
        carrierFreq: 587.33,
        endFreq: 440.0,
        modRatio: 2.0,
        modIndex: 0.9,
        duration: 0.058,
        volume: 0.115,
      });
      this.tone({
        type: "triangle",
        startFreq: 330,
        endFreq: 245,
        duration: 0.026,
        volume: 0.065,
      });
      return;
    }

    if (variant === "confirm") {
      this.fmPluck({
        carrierFreq: 587.33,
        endFreq: 590.0,
        modRatio: 2.0,
        modIndex: 1.15,
        duration: 0.078,
        volume: 0.13,
      });
      this.fmPluck({
        carrierFreq: 880.0,
        endFreq: 884.0,
        modRatio: 2.0,
        modIndex: 1.0,
        duration: 0.098,
        volume: 0.115,
        delay: 0.028,
      });
      return;
    }

    if (variant === "toggle") {
      this.fmPluck({
        carrierFreq: 783.99,
        endFreq: 778.0,
        modRatio: 2.5,
        modIndex: 1.25,
        duration: 0.044,
        volume: 0.115,
      });
      this.noiseBurst({ duration: 0.02, volume: 0.035, filterFreq: 3800 });
      return;
    }

    const note = this.uiClickStep === 0 ? 587.33 : 659.25;
    this.uiClickStep = (this.uiClickStep + 1) & 1;
    this.fmPluck({
      carrierFreq: note,
      endFreq: note * 0.994,
      modRatio: 2.0,
      modIndex: 1.0,
      duration: 0.048,
      volume: 0.11,
    });
    this.tone({
      type: "triangle",
      startFreq: 1320,
      endFreq: 880,
      duration: 0.018,
      volume: 0.045,
    });
  }

  playUiError() {
    if (!this.canPlay("ui:error", 85)) return;
    this.fmPluck({
      carrierFreq: 207.65,
      endFreq: 164.81,
      modRatio: 2.41,
      modIndex: 1.8,
      duration: 0.075,
      volume: 0.13,
      carrierType: "triangle",
    });
    this.fmPluck({
      carrierFreq: 164.81,
      endFreq: 130.81,
      modRatio: 2.41,
      modIndex: 1.6,
      duration: 0.09,
      volume: 0.12,
      delay: 0.06,
      carrierType: "triangle",
    });
  }

  playMetaBuy() {
    if (!this.canPlay("meta:buy", 70)) return;
    const notes = [587.33, 880.0, 1174.66];
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      this.fmPluck({
        carrierFreq: n,
        endFreq: n * 1.006,
        modRatio: 2.0,
        modIndex: i === 2 ? 1.35 : 1.75,
        duration: i === 2 ? 0.2 : 0.11,
        volume: i === 2 ? 0.175 : 0.145,
        delay: i * 0.042,
      });
    }
    this.tone({
      type: "sine",
      startFreq: 293.66,
      endFreq: 293.66,
      duration: 0.19,
      volume: 0.11,
    });
  }

  playMetaRefund() {
    if (!this.canPlay("meta:refund", 140)) return;
    const notes = [880.0, 659.25, 523.25, 587.33];
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      this.fmPluck({
        carrierFreq: n,
        endFreq: n * 0.992,
        modRatio: 2.0,
        modIndex: 1.15,
        duration: i === 3 ? 0.19 : 0.095,
        volume: 0.14,
        delay: i * 0.05,
      });
    }
  }

  playRiteUnsealed(sealIndex = 0, { delay = 0 } = {}) {
    if (!this.canPlay("rite:unsealed", 700)) return;
    const d0 = Math.max(0, Number(delay) || 0);
    const idx = Math.max(0, Math.min(4, Math.floor(Number(sealIndex) || 0)));
    const topNote = idx >= 4 ? 1174.66 : idx >= 2 ? 1046.5 : 880.0;
    const chord = [293.66, 440.0, 523.25, 659.25, topNote];

    this.tone({
      type: "sine",
      startFreq: 146.83,
      endFreq: 73.42,
      duration: 0.72,
      volume: 0.24,
      delay: d0,
    });
    this.fmPluck({
      carrierFreq: 293.66,
      endFreq: 290.0,
      modRatio: 2.76,
      modIndex: 2.8,
      duration: 0.34,
      volume: 0.15,
      delay: d0,
    });
    this._playFilteredSweep({
      startFreq: 380,
      endFreq: 2200,
      duration: 0.36,
      volume: 0.11,
      q: 2.0,
      delay: d0 + 0.02,
    });
    for (let i = 0; i < chord.length; i++) {
      const n = chord[i];
      this.fmPluck({
        carrierFreq: n,
        endFreq: n * 1.005,
        modRatio: 2.0,
        modIndex: 1.65 - i * 0.12,
        duration: 0.42 + i * 0.08,
        volume: 0.145 - i * 0.012,
        delay: d0 + 0.06 + i * 0.068,
      });
    }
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
      return;
    }

    // --- v1.6a: 4 uutta asetta + 4 evoluutiota (omat Kalevala-syntikat) ---
    if (weaponId === "kantele_string") {
      if (!this.canPlay("shoot:kantele_string", 120)) return;
      const scale = [293.66, 329.63, 349.23, 392.0, 440.0]; // 5-kielinen kantele (D-molli)
      const note = scale[this.kanteleNoteIdx % scale.length];
      this.kanteleNoteIdx = (this.kanteleNoteIdx + 1) % scale.length;
      this.fmPluck({
        carrierFreq: note,
        endFreq: note * 0.996,
        modRatio: 2.0,
        modIndex: 1.75,
        duration: 0.26,
        volume: 0.22,
      });
      this.tone({
        type: "triangle",
        startFreq: note * 2,
        endFreq: note * 1.99,
        duration: 0.08,
        volume: 0.09,
      });
      this.noiseBurst({ duration: 0.022, volume: 0.07, filterFreq: 3500 });
      return;
    }

    if (weaponId === "kantele_pluck") {
      if (!this.canPlay("shoot:kantele_pluck", 125)) return;
      const scale = [587.33, 659.25, 698.46, 783.99, 880.0];
      const note = scale[this.kanteleNoteIdx % scale.length];
      this.kanteleNoteIdx = (this.kanteleNoteIdx + 1) % scale.length;
      this.fmPluck({
        carrierFreq: note,
        modRatio: 3.0,
        modIndex: 1.15,
        duration: 0.11,
        volume: 0.12,
      });
      return;
    }

    if (weaponId === "pikebone_harp") {
      if (!this.canPlay("shoot:pikebone_harp", 150)) return;
      const scale = [293.66, 329.63, 349.23, 392.0, 440.0, 523.25];
      const idx = this.kanteleNoteIdx % scale.length;
      this.kanteleNoteIdx = (this.kanteleNoteIdx + 1) % scale.length;
      const root = scale[idx];
      const third = scale[(idx + 2) % scale.length] * (idx + 2 >= scale.length ? 2 : 1);
      const chord = [root, third, root * 2];
      for (let i = 0; i < chord.length; i++) {
        this.fmPluck({
          carrierFreq: chord[i],
          endFreq: chord[i] * 1.004,
          modRatio: 2.0,
          modIndex: 2.2,
          duration: 0.28,
          volume: 0.18 - i * 0.02,
          delay: i * 0.028,
        });
      }
      return;
    }

    if (weaponId === "pikebone_strum") {
      if (!this.canPlay("shoot:pikebone_strum", 140)) return;
      const scale = [587.33, 659.25, 698.46, 783.99, 880.0, 1046.5];
      const idx = this.kanteleNoteIdx % scale.length;
      this.kanteleNoteIdx = (this.kanteleNoteIdx + 1) % scale.length;
      const n1 = scale[idx];
      const n2 = scale[(idx + 2) % scale.length];
      this.fmPluck({
        carrierFreq: n1,
        modRatio: 2.0,
        modIndex: 1.5,
        duration: 0.13,
        volume: 0.12,
      });
      this.fmPluck({
        carrierFreq: n2,
        modRatio: 2.0,
        modIndex: 1.2,
        duration: 0.12,
        volume: 0.1,
        delay: 0.026,
      });
      return;
    }

    if (weaponId === "mire_well") {
      if (!this.canPlay("shoot:mire_well", 140)) return;
      // Syvä, ontto vedenalainen imupyörre + suokupla
      this.fmPluck({
        carrierFreq: 210,
        endFreq: 74,
        modRatio: 1.5,
        modIndex: 1.9,
        duration: 0.23,
        volume: 0.23,
      });
      this.tone({
        type: "sine",
        startFreq: 95,
        endFreq: 225,
        duration: 0.13,
        volume: 0.16,
        delay: 0.06,
      });
      this.noiseBurst({ duration: 0.15, volume: 0.12, filterFreq: 520 });
      return;
    }

    if (weaponId === "abyssal_singularity") {
      if (!this.canPlay("shoot:abyssal_singularity", 150)) return;
      this.fmPluck({
        carrierFreq: 160,
        endFreq: 52,
        modRatio: 1.414,
        modIndex: 2.6,
        duration: 0.29,
        volume: 0.25,
      });
      this.tone({
        type: "sine",
        startFreq: 540,
        endFreq: 240,
        duration: 0.18,
        volume: 0.12,
        delay: 0.035,
      });
      this.noiseBurst({ duration: 0.17, volume: 0.14, filterFreq: 440 });
      return;
    }

    if (weaponId === "abyssal_eat") {
      if (!this.canPlay("shoot:abyssal_eat", 90)) return;
      this.tone({
        type: "sine",
        startFreq: 350,
        endFreq: 1180,
        duration: 0.055,
        volume: 0.13,
      });
      return;
    }

    if (weaponId === "abyssal_detonate") {
      if (!this.canPlay("shoot:abyssal_detonate", 140)) return;
      this.tone({
        type: "sine",
        startFreq: 180,
        endFreq: 36,
        duration: 0.28,
        volume: 0.34,
      });
      this.fmPluck({
        carrierFreq: 660,
        endFreq: 220,
        modRatio: 2.75,
        modIndex: 3.1,
        duration: 0.22,
        volume: 0.19,
        delay: 0.02,
      });
      this.noiseBurst({ duration: 0.16, volume: 0.17, filterFreq: 1450 });
      return;
    }

    if (weaponId === "forge_anvil") {
      if (!this.canPlay("shoot:forge_anvil", 130)) return;
      // Ilmarisen sepän alasin: epäharmoninen metallikilahdus + raskas rautajysähdys
      this.fmPluck({
        carrierFreq: 987.77,
        endFreq: 980,
        modRatio: 2.76,
        modIndex: 3.5,
        duration: 0.28,
        volume: 0.22,
      });
      this.tone({
        type: "triangle",
        startFreq: 175,
        endFreq: 62,
        duration: 0.14,
        volume: 0.24,
      });
      this.noiseBurst({ duration: 0.032, volume: 0.14, filterFreq: 4400 });
      return;
    }

    if (weaponId === "forge_strike") {
      if (!this.canPlay("shoot:forge_strike", 95)) return;
      this.fmPluck({
        carrierFreq: 784.0,
        endFreq: 765.0,
        modRatio: 2.76,
        modIndex: 2.2,
        duration: 0.095,
        volume: 0.13,
      });
      return;
    }

    if (weaponId === "forge_strike_stoked") {
      if (!this.canPlay("shoot:forge_strike_stoked", 85)) return;
      this.fmPluck({
        carrierFreq: 1174.66,
        endFreq: 1164.0,
        modRatio: 2.76,
        modIndex: 3.0,
        duration: 0.125,
        volume: 0.16,
      });
      this.tone({
        type: "triangle",
        startFreq: 225,
        endFreq: 95,
        duration: 0.055,
        volume: 0.11,
      });
      return;
    }

    if (weaponId === "sampo_mill") {
      if (!this.canPlay("shoot:sampo_mill", 160)) return;
      this.fmPluck({
        carrierFreq: 587.33,
        endFreq: 584.0,
        modRatio: 2.5,
        modIndex: 3.2,
        duration: 0.34,
        volume: 0.23,
      });
      this.tone({
        type: "sine",
        startFreq: 880.0,
        endFreq: 884.0,
        duration: 0.26,
        volume: 0.14,
        delay: 0.03,
      });
      this.tone({
        type: "triangle",
        startFreq: 145,
        endFreq: 48,
        duration: 0.2,
        volume: 0.26,
      });
      return;
    }

    if (weaponId === "sampo_strike") {
      if (!this.canPlay("shoot:sampo_strike", 85)) return;
      this.fmPluck({
        carrierFreq: 1046.5,
        endFreq: 1036.0,
        modRatio: 2.5,
        modIndex: 2.4,
        duration: 0.105,
        volume: 0.15,
      });
      return;
    }

    if (weaponId === "sampo_pulse") {
      if (!this.canPlay("shoot:sampo_pulse", 150)) return;
      this.tone({
        type: "triangle",
        startFreq: 165,
        endFreq: 44,
        duration: 0.25,
        volume: 0.31,
      });
      this.fmPluck({
        carrierFreq: 523.25,
        modRatio: 2.0,
        modIndex: 2.2,
        duration: 0.34,
        volume: 0.2,
      });
      this.tone({
        type: "sine",
        startFreq: 783.99,
        endFreq: 786.0,
        duration: 0.26,
        volume: 0.15,
        delay: 0.03,
      });
      this.tone({
        type: "sine",
        startFreq: 1046.5,
        endFreq: 1052.0,
        duration: 0.24,
        volume: 0.13,
        delay: 0.06,
      });
      return;
    }

    if (weaponId === "soul_tether") {
      if (!this.canPlay("shoot:soul_tether", 140)) return;
      // Aavemainen Tuonelan kuoroharmonia + kylmä henkäys
      this.fmPluck({
        carrierFreq: 349.23,
        endFreq: 329.63,
        modRatio: 1.5,
        modIndex: 0.95,
        duration: 0.29,
        volume: 0.18,
      });
      this.tone({
        type: "sine",
        startFreq: 523.25,
        endFreq: 493.88,
        duration: 0.25,
        volume: 0.13,
        delay: 0.03,
      });
      this.noiseBurst({ duration: 0.12, volume: 0.08, filterFreq: 2100 });
      return;
    }

    if (weaponId === "soul_echo") {
      if (!this.canPlay("shoot:soul_echo", 145)) return;
      this.tone({
        type: "sine",
        startFreq: 659.25,
        endFreq: 587.33,
        duration: 0.075,
        volume: 0.1,
      });
      this.tone({
        type: "triangle",
        startFreq: 987.77,
        endFreq: 880.0,
        duration: 0.06,
        volume: 0.07,
        delay: 0.015,
      });
      return;
    }

    if (weaponId === "choir_of_tuoni") {
      if (!this.canPlay("shoot:choir_of_tuoni", 160)) return;
      this.fmPluck({
        carrierFreq: 293.66,
        endFreq: 290.0,
        modRatio: 2.0,
        modIndex: 1.15,
        duration: 0.34,
        volume: 0.19,
      });
      this.tone({
        type: "sine",
        startFreq: 349.23,
        endFreq: 346.0,
        duration: 0.32,
        volume: 0.14,
        delay: 0.03,
      });
      this.tone({
        type: "sine",
        startFreq: 659.25,
        endFreq: 654.0,
        duration: 0.28,
        volume: 0.11,
        delay: 0.06,
      });
      this.noiseBurst({ duration: 0.16, volume: 0.09, filterFreq: 2300 });
      return;
    }

    if (weaponId === "tuoni_hop") {
      if (!this.canPlay("shoot:tuoni_hop", 90)) return;
      this.tone({
        type: "sine",
        startFreq: 587.33,
        endFreq: 1174.66,
        duration: 0.085,
        volume: 0.14,
      });
      this.fmPluck({
        carrierFreq: 880.0,
        endFreq: 1318.51,
        modRatio: 2.0,
        modIndex: 1.4,
        duration: 0.095,
        volume: 0.12,
        delay: 0.02,
      });
      return;
    }

    // --- v1.8a: 20 uniikkia Tier-3 Sampo Reforge -ääntä + erikoistapahtumat (0-vuoto FM) ---
    if (weaponId === "overload_rail") {
      if (!this.canPlay("shoot:overload_rail", 58)) return;
      this.fmPluck({
        carrierFreq: 1567.98,
        endFreq: 420,
        modRatio: 2.5,
        modIndex: 2.8,
        duration: 0.095,
        volume: 0.2,
      });
      this.tone({
        type: "triangle",
        startFreq: 210,
        endFreq: 72,
        duration: 0.08,
        volume: 0.2,
      });
      this.noiseBurst({ duration: 0.032, volume: 0.12, filterFreq: 4200 });
      return;
    }

    if (weaponId === "overload_nova") {
      if (!this.canPlay("shoot:overload_nova", 60)) return;
      this.fmPluck({
        carrierFreq: 698.46,
        endFreq: 293.66,
        modRatio: 2.0,
        modIndex: 1.9,
        duration: 0.08,
        volume: 0.18,
      });
      this.tone({
        type: "sine",
        startFreq: 1046.5,
        endFreq: 587.33,
        duration: 0.06,
        volume: 0.11,
        delay: 0.015,
      });
      return;
    }

    if (weaponId === "overload_nova_boom") {
      if (!this.canPlay("shoot:overload_nova_boom", 95)) return;
      this.tone({
        type: "triangle",
        startFreq: 165,
        endFreq: 46,
        duration: 0.16,
        volume: 0.26,
      });
      this.fmPluck({
        carrierFreq: 880.0,
        endFreq: 440.0,
        modRatio: 2.5,
        modIndex: 2.4,
        duration: 0.13,
        volume: 0.15,
        delay: 0.01,
      });
      this.noiseBurst({ duration: 0.075, volume: 0.12, filterFreq: 2100 });
      return;
    }

    if (weaponId === "plasma_ring_bastion") {
      if (!this.canPlay("shoot:plasma_ring_bastion", 95)) return;
      this.fmPluck({
        carrierFreq: 392.0,
        endFreq: 382.0,
        modRatio: 2.76,
        modIndex: 2.9,
        duration: 0.14,
        volume: 0.17,
      });
      this.tone({
        type: "triangle",
        startFreq: 145,
        endFreq: 82,
        duration: 0.09,
        volume: 0.16,
      });
      return;
    }

    if (weaponId === "plasma_ring_saw") {
      if (!this.canPlay("shoot:plasma_ring_saw", 75)) return;
      this.fmPluck({
        carrierFreq: 1318.51,
        endFreq: 1760.0,
        modRatio: 3.0,
        modIndex: 1.6,
        duration: 0.065,
        volume: 0.14,
      });
      return;
    }

    if (weaponId === "plasma_ring_saw_pulse") {
      if (!this.canPlay("shoot:plasma_ring_saw_pulse", 130)) return;
      this._playFilteredSweep({
        startFreq: 680,
        endFreq: 3200,
        duration: 0.15,
        volume: 0.16,
        q: 2.2,
      });
      this.fmPluck({
        carrierFreq: 1046.5,
        endFreq: 1567.98,
        modRatio: 2.0,
        modIndex: 1.8,
        duration: 0.16,
        volume: 0.17,
      });
      return;
    }

    if (weaponId === "thunderstorm_monolith") {
      if (!this.canPlay("shoot:thunderstorm_monolith", 120)) return;
      this.tone({
        type: "square",
        startFreq: 1920,
        endFreq: 260,
        duration: 0.11,
        volume: 0.18,
      });
      this.fmPluck({
        carrierFreq: 1180,
        endFreq: 210,
        modRatio: 4.5,
        modIndex: 5.5,
        duration: 0.17,
        volume: 0.22,
        carrierType: "sawtooth",
        modType: "square",
      });
      this.tone({
        type: "triangle",
        startFreq: 125,
        endFreq: 36,
        duration: 0.22,
        volume: 0.28,
        delay: 0.015,
      });
      this.noiseBurst({ duration: 0.09, volume: 0.22, filterFreq: 3800 });
      this.noiseBurst({ duration: 0.08, volume: 0.17, filterFreq: 5400, delay: 0.032 });
      return;
    }

    if (weaponId === "thunderstorm_conduit") {
      if (!this.canPlay("shoot:thunderstorm_conduit", 80)) return;
      this.fmPluck({
        carrierFreq: 1480,
        endFreq: 520,
        modRatio: 2.5,
        modIndex: 2.1,
        duration: 0.08,
        volume: 0.16,
      });
      this.noiseBurst({ duration: 0.055, volume: 0.14, filterFreq: 3600 });
      return;
    }

    if (weaponId === "thunderstorm_conduit_exec") {
      if (!this.canPlay("shoot:thunderstorm_conduit_exec", 100)) return;
      this.fmPluck({
        carrierFreq: 1567.98,
        endFreq: 2093.0,
        modRatio: 2.0,
        modIndex: 1.8,
        duration: 0.12,
        volume: 0.18,
      });
      this.tone({
        type: "sine",
        startFreq: 2349.32,
        endFreq: 2360.0,
        duration: 0.1,
        volume: 0.11,
        delay: 0.025,
      });
      return;
    }

    if (weaponId === "supernova_quake") {
      if (!this.canPlay("shoot:supernova_quake", 150)) return;
      this.tone({
        type: "triangle",
        startFreq: 112,
        endFreq: 28,
        duration: 0.34,
        volume: 0.36,
      });
      this.fmPluck({
        carrierFreq: 220,
        endFreq: 65,
        modRatio: 2.76,
        modIndex: 3.6,
        duration: 0.26,
        volume: 0.22,
      });
      this.noiseBurst({ duration: 0.18, volume: 0.18, filterFreq: 480 });
      return;
    }

    if (weaponId === "supernova_echo") {
      if (!this.canPlay("shoot:supernova_echo", 140)) return;
      // Molskahtava pinta-isku + ylös kimmottava vesikupla + pehmeä roiske
      this.tone({
        type: "sine",
        startFreq: 155,
        endFreq: 64,
        duration: 0.065,
        volume: 0.24,
      });
      this.tone({
        type: "sine",
        startFreq: 135,
        endFreq: 520,
        duration: 0.12,
        volume: 0.24,
        delay: 0.022,
      });
      this.tone({
        type: "sine",
        startFreq: 260,
        endFreq: 740,
        duration: 0.095,
        volume: 0.15,
        delay: 0.068,
      });
      this._playFilteredSweep({
        startFreq: 1850,
        endFreq: 560,
        duration: 0.16,
        volume: 0.17,
        q: 1.2,
        delay: 0.015,
      });
      return;
    }

    if (weaponId === "supernova_echo_rebound") {
      if (!this.canPlay("shoot:supernova_echo_rebound", 140)) return;
      this._playFilteredSweep({
        startFreq: 420,
        endFreq: 1950,
        duration: 0.19,
        volume: 0.18,
        q: 2.3,
      });
      this.tone({
        type: "sine",
        startFreq: 190,
        endFreq: 660,
        duration: 0.13,
        volume: 0.22,
        delay: 0.025,
      });
      this.tone({
        type: "sine",
        startFreq: 340,
        endFreq: 940,
        duration: 0.09,
        volume: 0.14,
        delay: 0.085,
      });
      return;
    }

    if (weaponId === "annihilator_horizon") {
      if (!this.canPlay("shoot:annihilator_horizon", 110)) return;
      this.fmPluck({
        carrierFreq: 1174.66,
        endFreq: 196.0,
        modRatio: 2.0,
        modIndex: 3.4,
        duration: 0.21,
        volume: 0.22,
      });
      this.tone({
        type: "triangle",
        startFreq: 146.83,
        endFreq: 44.0,
        duration: 0.22,
        volume: 0.26,
      });
      this.noiseBurst({ duration: 0.11, volume: 0.16, filterFreq: 3200 });
      return;
    }

    if (weaponId === "annihilator_cross") {
      if (!this.canPlay("shoot:annihilator_cross", 90)) return;
      this.fmPluck({
        carrierFreq: 1396.91,
        endFreq: 698.46,
        modRatio: 2.76,
        modIndex: 2.2,
        duration: 0.08,
        volume: 0.17,
      });
      this.fmPluck({
        carrierFreq: 1760.0,
        endFreq: 880.0,
        modRatio: 2.76,
        modIndex: 2.0,
        duration: 0.08,
        volume: 0.15,
        delay: 0.032,
      });
      this.noiseBurst({ duration: 0.05, volume: 0.11, filterFreq: 3900 });
      return;
    }

    if (weaponId === "corrosion_storm_permafrost") {
      if (!this.canPlay("shoot:corrosion_storm_permafrost", 130)) return;
      const notes = [880.0, 1318.51, 1760.0];
      for (let i = 0; i < notes.length; i++) {
        this.fmPluck({
          carrierFreq: notes[i],
          endFreq: notes[i] * 0.99,
          modRatio: 3.5,
          modIndex: 1.5,
          duration: 0.16,
          volume: 0.14 - i * 0.02,
          delay: i * 0.022,
        });
      }
      this.noiseBurst({ duration: 0.09, volume: 0.09, filterFreq: 4400 });
      return;
    }

    if (weaponId === "corrosion_storm_geyser") {
      if (!this.canPlay("shoot:corrosion_storm_geyser", 115)) return;
      this.fmPluck({
        carrierFreq: 180,
        endFreq: 420,
        modRatio: 1.5,
        modIndex: 2.1,
        duration: 0.12,
        volume: 0.19,
      });
      this.noiseBurst({ duration: 0.1, volume: 0.13, filterFreq: 980, delay: 0.02 });
      return;
    }

    if (weaponId === "corrosion_storm_geyser_erupt") {
      if (!this.canPlay("shoot:corrosion_storm_geyser_erupt", 120)) return;
      this.tone({
        type: "triangle",
        startFreq: 150,
        endFreq: 38,
        duration: 0.24,
        volume: 0.3,
      });
      this._playFilteredSweep({
        startFreq: 420,
        endFreq: 2100,
        duration: 0.18,
        volume: 0.18,
        q: 1.5,
      });
      return;
    }

    if (weaponId === "pikebone_harp_prism") {
      if (!this.canPlay("shoot:pikebone_harp_prism", 135)) return;
      const chords = [
        [293.66, 440.0, 587.33],   // Dm
        [349.23, 523.25, 698.46],  // F
        [392.0, 587.33, 783.99],   // Gm5
        [440.0, 659.25, 880.0],    // Am
        [329.63, 493.88, 659.25],  // Em5
      ];
      const chord = chords[this.kanteleNoteIdx % chords.length];
      this.kanteleNoteIdx = (this.kanteleNoteIdx + 1) % chords.length;
      for (let i = 0; i < chord.length; i++) {
        this.fmPluck({
          carrierFreq: chord[i],
          endFreq: chord[i] * 1.005,
          modRatio: 2.0,
          modIndex: 2.3,
          duration: 0.24,
          volume: 0.17 - i * 0.02,
          delay: i * 0.02,
        });
      }
      return;
    }

    if (weaponId === "pikebone_harp_whip") {
      if (!this.canPlay("shoot:pikebone_harp_whip", 110)) return;
      const scale = [293.66, 329.63, 349.23, 392.0, 440.0, 523.25];
      const idx = this.kanteleNoteIdx % scale.length;
      this.kanteleNoteIdx = (this.kanteleNoteIdx + 1) % scale.length;
      const root = scale[idx];
      const target = root * 2.0;
      this.fmPluck({
        carrierFreq: root,
        endFreq: target,
        modRatio: 3.0,
        modIndex: 2.3,
        duration: 0.17,
        volume: 0.2,
      });
      this.noiseBurst({ duration: 0.035, volume: 0.1, filterFreq: 3400 });
      return;
    }

    if (weaponId === "abyssal_singularity_maw") {
      if (!this.canPlay("shoot:abyssal_singularity_maw", 160)) return;
      this.fmPluck({
        carrierFreq: 118,
        endFreq: 38,
        modRatio: 1.414,
        modIndex: 3.2,
        duration: 0.34,
        volume: 0.28,
      });
      this._playFilteredSweep({
        startFreq: 1400,
        endFreq: 220,
        duration: 0.26,
        volume: 0.16,
        q: 2.2,
      });
      return;
    }

    if (weaponId === "abyssal_singularity_maw_detonate") {
      if (!this.canPlay("shoot:abyssal_singularity_maw_detonate", 150)) return;
      this.tone({
        type: "sine",
        startFreq: 145,
        endFreq: 28,
        duration: 0.34,
        volume: 0.36,
      });
      this.fmPluck({
        carrierFreq: 523.25,
        endFreq: 130.81,
        modRatio: 2.75,
        modIndex: 3.8,
        duration: 0.26,
        volume: 0.22,
      });
      this.noiseBurst({ duration: 0.18, volume: 0.19, filterFreq: 1200 });
      return;
    }

    if (weaponId === "abyssal_singularity_pulse") {
      if (!this.canPlay("shoot:abyssal_singularity_pulse", 120)) return;
      this.fmPluck({
        carrierFreq: 240,
        endFreq: 92,
        modRatio: 1.5,
        modIndex: 2.2,
        duration: 0.16,
        volume: 0.21,
      });
      return;
    }

    if (weaponId === "abyssal_singularity_pulse_detonate") {
      if (!this.canPlay("shoot:abyssal_singularity_pulse_detonate", 110)) return;
      this.tone({
        type: "triangle",
        startFreq: 210,
        endFreq: 54,
        duration: 0.18,
        volume: 0.28,
      });
      this.fmPluck({
        carrierFreq: 783.99,
        endFreq: 392.0,
        modRatio: 2.0,
        modIndex: 2.4,
        duration: 0.14,
        volume: 0.17,
      });
      return;
    }

    if (weaponId === "sampo_mill_monolith") {
      if (!this.canPlay("shoot:sampo_mill_monolith", 160)) return;
      this.tone({
        type: "triangle",
        startFreq: 120,
        endFreq: 38,
        duration: 0.25,
        volume: 0.3,
      });
      this.fmPluck({
        carrierFreq: 440.0,
        endFreq: 438.0,
        modRatio: 2.76,
        modIndex: 3.8,
        duration: 0.38,
        volume: 0.24,
      });
      this.tone({
        type: "sine",
        startFreq: 659.25,
        endFreq: 662.0,
        duration: 0.3,
        volume: 0.14,
        delay: 0.03,
      });
      return;
    }

    if (weaponId === "sampo_mill_monolith_pulse") {
      if (!this.canPlay("shoot:sampo_mill_monolith_pulse", 150)) return;
      this.tone({
        type: "triangle",
        startFreq: 135,
        endFreq: 34,
        duration: 0.3,
        volume: 0.34,
      });
      const chord = [440.0, 659.25, 880.0, 1318.51];
      for (let i = 0; i < chord.length; i++) {
        this.fmPluck({
          carrierFreq: chord[i],
          modRatio: 2.5,
          modIndex: 2.4,
          duration: 0.3,
          volume: 0.18 - i * 0.02,
          delay: i * 0.024,
        });
      }
      return;
    }

    if (weaponId === "sampo_mill_tithe") {
      if (!this.canPlay("shoot:sampo_mill_tithe", 140)) return;
      this._playFilteredSweep({
        startFreq: 380,
        endFreq: 2600,
        duration: 0.16,
        volume: 0.15,
        q: 1.4,
      });
      this.fmPluck({
        carrierFreq: 783.99,
        endFreq: 778.0,
        modRatio: 2.5,
        modIndex: 2.9,
        duration: 0.24,
        volume: 0.2,
      });
      return;
    }

    if (weaponId === "sampo_mill_tithe_pulse") {
      if (!this.canPlay("shoot:sampo_mill_tithe_pulse", 130)) return;
      this._playFilteredSweep({
        startFreq: 2800,
        endFreq: 520,
        duration: 0.2,
        volume: 0.19,
        q: 1.6,
      });
      this.fmPluck({
        carrierFreq: 880.0,
        endFreq: 1174.66,
        modRatio: 2.5,
        modIndex: 2.2,
        duration: 0.22,
        volume: 0.19,
      });
      return;
    }

    if (weaponId === "choir_of_tuoni_requiem") {
      if (!this.canPlay("shoot:choir_of_tuoni_requiem", 160)) return;
      const chords = [
        [220.0, 293.66, 329.63, 349.23],   // Dm(add9)/A
        [233.08, 293.66, 349.23, 440.0],   // Bbmaj7
        [196.0, 233.08, 293.66, 392.0],    // Gm(add9)
        [220.0, 293.66, 329.63, 466.16],   // A(b9/sus4)
      ];
      const chord = chords[this.choirChordIdx % chords.length];
      this.choirChordIdx = (this.choirChordIdx + 1) % chords.length;
      for (let i = 0; i < chord.length; i++) {
        this.fmPluck({
          carrierFreq: chord[i],
          endFreq: chord[i] * 0.993,
          modRatio: 1.5,
          modIndex: 1.1,
          duration: 0.38,
          volume: 0.17 - i * 0.02,
          delay: i * 0.025,
        });
      }
      return;
    }

    if (weaponId === "choir_of_tuoni_reaper") {
      if (!this.canPlay("shoot:choir_of_tuoni_reaper", 135)) return;
      this.fmPluck({
        carrierFreq: 493.88,
        endFreq: 739.99,
        modRatio: 2.0,
        modIndex: 1.6,
        duration: 0.18,
        volume: 0.17,
      });
      this.tone({
        type: "sine",
        startFreq: 987.77,
        endFreq: 1318.51,
        duration: 0.14,
        volume: 0.11,
        delay: 0.03,
      });
      return;
    }

    if (weaponId === "choir_of_tuoni_reaper_blast") {
      if (!this.canPlay("shoot:choir_of_tuoni_reaper_blast", 95)) return;
      this.fmPluck({
        carrierFreq: 739.99,
        endFreq: 1479.98,
        modRatio: 2.5,
        modIndex: 2.1,
        duration: 0.14,
        volume: 0.17,
      });
      this.noiseBurst({ duration: 0.065, volume: 0.12, filterFreq: 2800 });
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
      return;
    }

    if (itemId === "verse_shrine") {
      if (!this.canPlay("field:verse_shrine", 260)) return;
      const chord = [587.33, 739.99, 880.0, 1174.66];
      for (let i = 0; i < chord.length; i++) {
        this.fmPluck({
          carrierFreq: chord[i],
          endFreq: chord[i] * 1.005,
          modRatio: 2.0,
          modIndex: 2.1,
          duration: i === chord.length - 1 ? 0.36 : 0.22,
          volume: i === chord.length - 1 ? 0.21 : 0.15,
          delay: i * 0.042,
        });
      }
      this.tone({
        type: "sine",
        startFreq: 146.83,
        endFreq: 73.42,
        duration: 0.24,
        volume: 0.24,
      });
      this.noiseBurst({ duration: 0.16, volume: 0.14, filterFreq: 2400, delay: 0.02 });
      return;
    }

    if (itemId === "echo_mirror") {
      if (!this.canPlay("field:echo_mirror", 240)) return;
      const notes = [659.25, 987.77];
      for (let i = 0; i < notes.length; i++) {
        this.fmPluck({
          carrierFreq: notes[i],
          endFreq: notes[i] * 1.01,
          modRatio: 2.5,
          modIndex: 1.6,
          duration: 0.2,
          volume: 0.17,
          delay: i * 0.05,
        });
        this.fmPluck({
          carrierFreq: notes[i] * 1.5,
          endFreq: notes[i] * 1.505,
          modRatio: 2.0,
          modIndex: 1.1,
          duration: 0.18,
          volume: 0.11,
          delay: 0.075 + i * 0.055,
        });
      }
      return;
    }

    if (itemId === "sinking_anchor") {
      if (!this.canPlay("field:sinking_anchor", 260)) return;
      this.tone({
        type: "triangle",
        startFreq: 120.0,
        endFreq: 34.0,
        duration: 0.3,
        volume: 0.34,
      });
      this.fmPluck({
        carrierFreq: 311.13,
        endFreq: 296.0,
        modRatio: 2.76,
        modIndex: 3.4,
        duration: 0.32,
        volume: 0.2,
        delay: 0.015,
      });
      this.noiseBurst({ duration: 0.18, volume: 0.15, filterFreq: 620, delay: 0.02 });
      return;
    }

    if (itemId === "sampo_shard") {
      if (!this.canPlay("field:sampo_shard", 260)) return;
      const notes = [587.33, 739.99, 880.0, 1174.66];
      for (let i = 0; i < notes.length; i++) {
        this.fmPluck({
          carrierFreq: notes[i],
          endFreq: notes[i] * 1.006,
          modRatio: 2.5,
          modIndex: 1.9,
          duration: i === notes.length - 1 ? 0.34 : 0.18,
          volume: i === notes.length - 1 ? 0.2 : 0.15,
          delay: i * 0.038,
        });
      }
      this.tone({
        type: "sine",
        startFreq: 1760.0,
        endFreq: 1775.0,
        duration: 0.22,
        volume: 0.09,
        delay: 0.11,
      });
    }
  }

  playVerseShrineTick(step = 1) {
    if (!this.canPlay("shrine:tick", 170)) return;
    const scale = [440.0, 523.25, 659.25];
    const freq = scale[Math.max(0, Math.min(scale.length - 1, Math.floor(step) - 1))];
    this.fmPluck({
      carrierFreq: freq,
      endFreq: freq * 1.01,
      modRatio: 2.0,
      modIndex: 1.35,
      duration: 0.13,
      volume: 0.12,
    });
  }

  playEchoMirrorShot() {
    if (!this.canPlay("echo:shot", 115)) return;
    const jitter = 0.96 + Math.random() * 0.08;
    this.fmPluck({
      carrierFreq: 1046.5 * jitter,
      endFreq: 880.0 * jitter,
      modRatio: 2.0,
      modIndex: 1.1,
      duration: 0.055,
      volume: 0.085,
    });
  }

  playSinkingAnchorPulse() {
    if (!this.canPlay("anchor:pulse", 400)) return;
    this.fmPluck({
      carrierFreq: 110.0,
      endFreq: 68.0,
      modRatio: 1.5,
      modIndex: 1.2,
      duration: 0.16,
      volume: 0.11,
    });
  }

  _playFilteredSweep({
    startFreq = 2400,
    endFreq = 340,
    duration = 0.24,
    volume = 0.24,
    q = 1.6,
    delay = 0,
    priority = false,
  }) {
    const cap = priority ? this.maxSfxVoices + 6 : this.maxSfxVoices;
    if (this.activeSfxVoices >= cap) return;
    try {
      const buffer = this._ensureNoiseBuffer();
      if (!buffer) return;
      const dur = Math.max(0.04, Math.min(0.9, duration));
      const t0 = this.ctx.currentTime + delay;
      const t1 = t0 + dur;

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = q;
      filter.frequency.setValueAtTime(Math.max(40, startFreq), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t1);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(Math.max(0.001, volume), t0 + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      const maxOffset = Math.max(0, buffer.duration - dur - 0.02);
      const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

      src.start(t0, offset, dur + 0.01);
      this._registerSfxVoice(src, [src, filter, gain]);
    } catch {
      // Virhesuojattu
    }
  }

  playVerseSurge(clearedProjectiles = 0, variant = "standard") {
    if (!this.canPlay("surge:cast", 160)) return;

    // Ilmari — Anvil Slam (raskas rautajysähdys + epäharmoninen alasin-FM + ahjokipinä)
    if (variant === "forge_slam") {
      this.tone({
        type: "triangle",
        startFreq: 105.0,
        endFreq: 32.0,
        duration: 0.27,
        volume: 0.34,
      });
      this.fmPluck({
        carrierFreq: 698.46,
        endFreq: 685.0,
        modRatio: 2.76,
        modIndex: 4.0,
        duration: 0.32,
        volume: 0.22,
      });
      this.fmPluck({
        carrierFreq: 1046.5,
        endFreq: 1032.0,
        modRatio: 2.76,
        modIndex: 3.1,
        duration: 0.22,
        volume: 0.14,
        delay: 0.018,
      });
      this.noiseBurst({ duration: 0.14, volume: 0.16, filterFreq: 3200, delay: 0.01 });
      if (clearedProjectiles > 0) {
        this.fmPluck({
          carrierFreq: 1396.91,
          endFreq: 1380.0,
          modRatio: 2.5,
          modIndex: 2.4,
          duration: 0.12,
          volume: 0.12,
          delay: 0.035,
        });
      }
      return;
    }

    // Aino — Gale Stride (ylös leikkaava tuulisyöksy + hopeakielinen kantele-arpeggio)
    if (variant === "gale_dash") {
      this.tone({
        type: "sine",
        startFreq: 165.0,
        endFreq: 72.0,
        duration: 0.1,
        volume: 0.18,
      });
      this._playFilteredSweep({
        startFreq: 520,
        endFreq: 3400,
        duration: 0.2,
        volume: 0.21,
        q: 1.8,
      });
      const notes = [440.0, 587.33, 880.0];
      for (let i = 0; i < notes.length; i++) {
        this.fmPluck({
          carrierFreq: notes[i],
          endFreq: notes[i] * 1.006,
          modRatio: 2.0,
          modIndex: 1.6,
          duration: 0.22,
          volume: 0.16 - i * 0.015,
          delay: i * 0.024,
        });
      }
      if (clearedProjectiles > 0) {
        this.fmPluck({
          carrierFreq: 1174.66,
          endFreq: 1182.0,
          modRatio: 2.0,
          modIndex: 1.2,
          duration: 0.11,
          volume: 0.11,
          delay: 0.06,
        });
      }
      return;
    }

    // Lemmi — River Dirge (syvä Tuonelan virran sub-pulssi + laskeva kylmä kuoroharmonia)
    if (variant === "soul_dirge") {
      this.tone({
        type: "sine",
        startFreq: 82.41,
        endFreq: 41.2,
        duration: 0.34,
        volume: 0.3,
      });
      this.fmPluck({
        carrierFreq: 293.66,
        endFreq: 277.18,
        modRatio: 1.5,
        modIndex: 1.1,
        duration: 0.36,
        volume: 0.19,
        delay: 0.01,
      });
      this.fmPluck({
        carrierFreq: 349.23,
        endFreq: 329.63,
        modRatio: 1.5,
        modIndex: 1.0,
        duration: 0.34,
        volume: 0.15,
        delay: 0.032,
      });
      this._playFilteredSweep({
        startFreq: 1650,
        endFreq: 280,
        duration: 0.28,
        volume: 0.15,
        q: 1.4,
      });
      if (clearedProjectiles > 0) {
        this.tone({
          type: "sine",
          startFreq: 987.77,
          endFreq: 880.0,
          duration: 0.12,
          volume: 0.11,
          delay: 0.04,
        });
      }
      return;
    }

    // Väinö (standard) — 100% v1.5-baseline
    this.tone({
      type: "sine",
      startFreq: 115.0,
      endFreq: 38.0,
      duration: 0.21,
      volume: 0.3,
    });
    this._playFilteredSweep({
      startFreq: 2400,
      endFreq: 340,
      duration: 0.24,
      volume: 0.24,
      q: 1.6,
    });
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

  playSurgeChargeTick(step = 1, variant = "standard") {
    if (!this.canPlay("surge:charge", 140)) return;
    const idx = Math.max(0, Math.min(2, Math.floor(Number(step) || 1) - 1));
    const vols = [0.042, 0.054, 0.068];
    const vol = vols[idx];

    if (variant === "forge_slam") {
      const notes = [392.0, 440.0, 523.25];
      this.fmPluck({
        carrierFreq: notes[idx],
        endFreq: notes[idx] * 1.01,
        modRatio: 2.76,
        modIndex: 1.5 + idx * 0.2,
        duration: 0.075,
        volume: vol,
      });
      return;
    }

    if (variant === "gale_dash") {
      const notes = [440.0, 493.88, 523.25];
      this.fmPluck({
        carrierFreq: notes[idx],
        endFreq: notes[idx] * 1.012,
        modRatio: 2.0,
        modIndex: 1.0 + idx * 0.15,
        duration: 0.075,
        volume: vol,
      });
      return;
    }

    if (variant === "soul_dirge") {
      const notes = [246.94, 261.63, 293.66];
      this.fmPluck({
        carrierFreq: notes[idx],
        endFreq: notes[idx] * 1.008,
        modRatio: 1.5,
        modIndex: 0.8 + idx * 0.1,
        duration: 0.085,
        volume: vol,
      });
      return;
    }

    const notes = [329.63, 392.0, 440.0];
    this.tone({
      type: "sine",
      startFreq: notes[idx],
      endFreq: notes[idx] * 1.015,
      duration: 0.075,
      volume: vol,
    });
  }

  playSurgeReady(variant = "standard") {
    if (!this.canPlay("surge:ready", 450)) return;

    if (variant === "forge_slam") {
      this.fmPluck({
        carrierFreq: 587.33,
        modRatio: 2.76,
        modIndex: 2.0,
        duration: 0.08,
        volume: 0.095,
      });
      this.fmPluck({
        carrierFreq: 880.0,
        modRatio: 2.76,
        modIndex: 1.8,
        duration: 0.11,
        volume: 0.11,
        delay: 0.05,
      });
      return;
    }

    if (variant === "gale_dash") {
      this.fmPluck({
        carrierFreq: 587.33,
        modRatio: 2.0,
        modIndex: 1.3,
        duration: 0.08,
        volume: 0.09,
      });
      this.fmPluck({
        carrierFreq: 880.0,
        modRatio: 2.0,
        modIndex: 1.1,
        duration: 0.115,
        volume: 0.105,
        delay: 0.04,
      });
      return;
    }

    if (variant === "soul_dirge") {
      this.fmPluck({
        carrierFreq: 329.63,
        modRatio: 1.5,
        modIndex: 0.9,
        duration: 0.09,
        volume: 0.095,
      });
      this.fmPluck({
        carrierFreq: 493.88,
        modRatio: 1.5,
        modIndex: 0.85,
        duration: 0.13,
        volume: 0.11,
        delay: 0.055,
      });
      return;
    }

    this.tone({
      type: "triangle",
      startFreq: 440.0,
      endFreq: 440.0,
      duration: 0.06,
      volume: 0.085,
    });
    this.tone({
      type: "sine",
      startFreq: 659.25,
      endFreq: 659.25,
      duration: 0.105,
      volume: 0.105,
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

  playReforge() {
    if (!this.canPlay("reforge", 350)) return;
    // Syvä pronssialasin + nouseva Kalevala-kvinttisointu (erottuu selvästi Tier-2 evoluutiosta)
    this.tone({
      type: "triangle",
      startFreq: 110.0,
      endFreq: 36.71,
      duration: 0.34,
      volume: 0.34,
    });
    this.fmPluck({
      carrierFreq: 587.33,
      endFreq: 584.0,
      modRatio: 2.76,
      modIndex: 3.8,
      duration: 0.36,
      volume: 0.24,
    });
    const notes = [440.0, 587.33, 880.0, 1174.66, 1760.0];
    notes.forEach((n, idx) => {
      this.fmPluck({
        carrierFreq: n,
        endFreq: n * 1.008,
        modRatio: 2.0,
        modIndex: idx === notes.length - 1 ? 1.8 : 2.2,
        duration: idx === notes.length - 1 ? 0.38 : 0.18,
        volume: idx === notes.length - 1 ? 0.23 : 0.17,
        delay: 0.055 + idx * 0.06,
      });
    });
    this.noiseBurst({ duration: 0.08, volume: 0.14, filterFreq: 3800, delay: 0.01 });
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

  // --- v1.8a-2: Book III 3 uutta vihollisroolia (0-vuoto FM) ---
  playTetherSnap() {
    if (!this.canPlay("enemy:tether_snap", 110)) return;
    this.fmPluck({
      carrierFreq: 1120,
      endFreq: 310,
      modRatio: 3.1,
      modIndex: 2.8,
      duration: 0.11,
      volume: 0.17,
    });
    this.noiseBurst({ duration: 0.045, volume: 0.11, filterFreq: 3400 });
  }

  playBurrowDive() {
    if (!this.canPlay("enemy:burrow_dive", 120)) return;
    this._playFilteredSweep({
      startFreq: 1200,
      endFreq: 240,
      duration: 0.15,
      volume: 0.15,
      q: 1.5,
    });
    this.tone({
      type: "triangle",
      startFreq: 175,
      endFreq: 62,
      duration: 0.13,
      volume: 0.16,
    });
  }

  playBurrowAlert() {
    if (!this.canPlay("enemy:burrow_alert", 110)) return;
    this.fmPluck({
      carrierFreq: 660,
      endFreq: 990,
      modRatio: 2.0,
      modIndex: 1.5,
      duration: 0.085,
      volume: 0.15,
    });
  }

  playBurrowEmerge() {
    if (!this.canPlay("enemy:burrow_emerge", 110)) return;
    this._playFilteredSweep({
      startFreq: 320,
      endFreq: 2100,
      duration: 0.14,
      volume: 0.17,
      q: 1.4,
    });
    this.fmPluck({
      carrierFreq: 230,
      endFreq: 520,
      modRatio: 2.5,
      modIndex: 2.2,
      duration: 0.11,
      volume: 0.17,
    });
  }

  playShatterFuse() {
    if (!this.canPlay("enemy:shatter_fuse", 130)) return;
    this.fmPluck({
      carrierFreq: 340,
      endFreq: 760,
      modRatio: 2.76,
      modIndex: 2.4,
      duration: 0.16,
      volume: 0.16,
    });
    this.tone({
      type: "sawtooth",
      startFreq: 190,
      endFreq: 290,
      duration: 0.14,
      volume: 0.11,
      delay: 0.03,
    });
  }

  playShatterBlast() {
    if (!this.canPlay("enemy:shatter_blast", 140)) return;
    this.tone({
      type: "triangle",
      startFreq: 135,
      endFreq: 32,
      duration: 0.28,
      volume: 0.34,
    });
    this.fmPluck({
      carrierFreq: 520,
      endFreq: 120,
      modRatio: 2.76,
      modIndex: 3.8,
      duration: 0.22,
      volume: 0.22,
    });
    this.noiseBurst({ duration: 0.18, volume: 0.2, filterFreq: 1250 });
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
      volume: 0.32,
    });
    const notes = [880.0, 659.25, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      this.fmPluck({
        carrierFreq: n,
        endFreq: n * 1.03,
        modRatio: 2.5,
        modIndex: 2.1,
        duration: 0.15,
        volume: 0.17,
        delay: i * 0.042,
      });
    }
    this.noiseBurst({ duration: 0.18, volume: 0.19, filterFreq: 2400 });
  }

  playMirrorShieldBreak() {
    if (!this.canPlay("combat:mirror_break", 130)) return;
    if (this.activeSfxVoices >= this.maxSfxVoices - 5) return;
    this.fmPluck({
      carrierFreq: 1318.51,
      endFreq: 1046.5,
      modRatio: 3.5,
      modIndex: 2.0,
      duration: 0.095,
      volume: 0.13,
    });
    this.fmPluck({
      carrierFreq: 1760.0,
      endFreq: 1396.91,
      modRatio: 3.5,
      modIndex: 1.7,
      duration: 0.11,
      volume: 0.1,
      delay: 0.024,
    });
    this.noiseBurst({ duration: 0.075, volume: 0.11, filterFreq: 4600 });
  }

  playCritHit(heavy = false) {
    if (!this.canPlay("combat:crit", heavy ? 75 : 95)) return;
    if (this.activeSfxVoices >= this.maxSfxVoices - 7) return;
    const scale = this.music.getHarmonicScaleHz(this.desiredMusic.trackId);
    const freq = scale[heavy ? 8 : 7] || 1318.51;
    this.fmPluck({
      carrierFreq: freq,
      endFreq: freq * 1.015,
      modRatio: 3.0,
      modIndex: heavy ? 1.45 : 1.05,
      duration: heavy ? 0.08 : 0.058,
      volume: heavy ? 0.115 : 0.09,
    });
    if (heavy && this.activeSfxVoices < this.maxSfxVoices - 10) {
      this.noiseBurst({ duration: 0.022, volume: 0.045, filterFreq: 4200 });
    }
  }

  playArmorBreak() {
    if (!this.canPlay("combat:armor_break", 120)) return;
    if (this.activeSfxVoices >= this.maxSfxVoices - 5) return;
    this.fmPluck({
      carrierFreq: 860,
      endFreq: 390,
      modRatio: 2.76,
      modIndex: 3.1,
      duration: 0.115,
      volume: 0.145,
    });
    this.noiseBurst({ duration: 0.042, volume: 0.085, filterFreq: 3100 });
  }

  playMultiKill(tier = 1) {
    const t = Math.max(1, Math.min(3, Math.floor(Number(tier) || 1)));
    if (!this.canPlay("combat:multikill", t >= 3 ? 260 : 210)) return;
    if (this.activeSfxVoices >= this.maxSfxVoices - 4) return;

    const scale = this.music.getHarmonicScaleHz(this.desiredMusic.trackId);
    if (t === 1) {
      this.fmPluck({
        carrierFreq: scale[2],
        endFreq: scale[2] * 1.004,
        modRatio: 2.0,
        modIndex: 1.2,
        duration: 0.15,
        volume: 0.11,
      });
      this.fmPluck({
        carrierFreq: scale[5],
        endFreq: scale[5] * 1.004,
        modRatio: 2.0,
        modIndex: 1.05,
        duration: 0.16,
        volume: 0.085,
        delay: 0.032,
      });
      return;
    }

    if (t === 2) {
      this.tone({
        type: "sine",
        startFreq: 115,
        endFreq: 52,
        duration: 0.12,
        volume: 0.16,
      });
      const idxs = [1, 4, 7];
      for (let i = 0; i < idxs.length; i++) {
        const f = scale[idxs[i]];
        this.fmPluck({
          carrierFreq: f,
          endFreq: f * 1.005,
          modRatio: 2.0,
          modIndex: 1.35 - i * 0.12,
          duration: 0.21,
          volume: 0.12 - i * 0.015,
          delay: i * 0.03,
        });
      }
      return;
    }

    this.tone({
      type: "sine",
      startFreq: 130,
      endFreq: 44,
      duration: 0.18,
      volume: 0.2,
    });
    const idxs = [0, 4, 8];
    for (let i = 0; i < idxs.length; i++) {
      const f = scale[idxs[i]];
      this.fmPluck({
        carrierFreq: f,
        endFreq: f * 1.006,
        modRatio: 2.0,
        modIndex: 1.5 - i * 0.14,
        duration: 0.28,
        volume: 0.13 - i * 0.015,
        delay: i * 0.032,
      });
    }
    this._playFilteredSweep({
      startFreq: 520,
      endFreq: 2400,
      duration: 0.16,
      volume: 0.08,
      q: 1.8,
      delay: 0.015,
    });
  }

  playElkCrash() {
    if (!this.canPlay("boss:elk_crash", 260)) return;
    this.tone({
      type: "triangle",
      startFreq: 130,
      endFreq: 34,
      duration: 0.32,
      volume: 0.36,
    });
    this.fmPluck({
      carrierFreq: 440.0,
      endFreq: 185.0,
      modRatio: 2.76,
      modIndex: 3.8,
      duration: 0.34,
      volume: 0.24,
    });
    this.noiseBurst({ duration: 0.22, volume: 0.22, filterFreq: 1150 });
  }

  playBreakerPadBreak() {
    if (!this.canPlay("boss:breaker_pad", 160)) return;
    this.fmPluck({
      carrierFreq: 783.99,
      endFreq: 1174.66,
      modRatio: 2.5,
      modIndex: 1.9,
      duration: 0.18,
      volume: 0.2,
    });
    this.tone({
      type: "sine",
      startFreq: 1318.51,
      endFreq: 1567.98,
      duration: 0.14,
      volume: 0.15,
      delay: 0.035,
    });
    this.noiseBurst({ duration: 0.09, volume: 0.14, filterFreq: 3600 });
  }

  playTwinTether(phase = "windup") {
    if (!this.canPlay(`boss:twin_tether:${phase}`, 260)) return;
    if (phase === "active") {
      this.fmPluck({
        carrierFreq: 698.46,
        endFreq: 523.25,
        modRatio: 2.76,
        modIndex: 3.6,
        duration: 0.32,
        volume: 0.24,
      });
      this.tone({
        type: "sawtooth",
        startFreq: 210,
        endFreq: 140,
        duration: 0.24,
        volume: 0.18,
      });
      this.noiseBurst({ duration: 0.16, volume: 0.18, filterFreq: 2600 });
      return;
    }

    this.fmPluck({
      carrierFreq: 246.94,
      endFreq: 493.88,
      modRatio: 2.5,
      modIndex: 2.1,
      duration: 0.26,
      volume: 0.19,
    });
    this.tone({
      type: "triangle",
      startFreq: 370.0,
      endFreq: 554.37,
      duration: 0.22,
      volume: 0.14,
      delay: 0.04,
    });
  }

  playTwinEnrage() {
    if (!this.canPlay("boss:twin_enrage", 350)) return;
    this.tone({
      type: "sawtooth",
      startFreq: 155,
      endFreq: 48,
      duration: 0.38,
      volume: 0.3,
    });
    const chord = [349.23, 523.25, 698.46];
    for (let i = 0; i < chord.length; i++) {
      this.fmPluck({
        carrierFreq: chord[i],
        endFreq: chord[i] * 1.04,
        modRatio: 2.76,
        modIndex: 3.5,
        duration: 0.3,
        volume: 0.2 - i * 0.02,
        delay: i * 0.045,
      });
    }
    this.noiseBurst({ duration: 0.22, volume: 0.2, filterFreq: 1800, delay: 0.02 });
  }

  // --- v1.8b-1: Book III Pomot 7–8 (Black Swan & Abyssal Pike, 0-vuoto FM) ---
  playSwanCurrentShift() {
    if (!this.canPlay("boss:swan_current", 300)) return;
    this._playFilteredSweep({
      startFreq: 340,
      endFreq: 1900,
      duration: 0.3,
      volume: 0.2,
      q: 1.7,
    });
    this.fmPluck({
      carrierFreq: 196.0,
      endFreq: 146.83,
      modRatio: 1.5,
      modIndex: 1.6,
      duration: 0.34,
      volume: 0.21,
    });
  }

  playSwanDive() {
    if (!this.canPlay("boss:swan_dive", 300)) return;
    this._playFilteredSweep({
      startFreq: 1800,
      endFreq: 210,
      duration: 0.28,
      volume: 0.22,
      q: 1.5,
    });
    this.fmPluck({
      carrierFreq: 293.66,
      endFreq: 82.41,
      modRatio: 1.414,
      modIndex: 2.3,
      duration: 0.3,
      volume: 0.24,
    });
  }

  playSwanReveal() {
    if (!this.canPlay("boss:swan_reveal", 220)) return;
    const notes = [587.33, 880.0, 1174.66];
    for (let i = 0; i < notes.length; i++) {
      this.fmPluck({
        carrierFreq: notes[i],
        endFreq: notes[i] * 1.01,
        modRatio: 2.0,
        modIndex: 1.7,
        duration: 0.22,
        volume: 0.19 - i * 0.02,
        delay: i * 0.035,
      });
    }
    this.noiseBurst({ duration: 0.09, volume: 0.12, filterFreq: 3600, delay: 0.02 });
  }

  playPikeSpout() {
    if (!this.canPlay("boss:pike_spout", 240)) return;
    this.tone({
      type: "triangle",
      startFreq: 135,
      endFreq: 42,
      duration: 0.24,
      volume: 0.3,
    });
    this.fmPluck({
      carrierFreq: 185,
      endFreq: 310,
      modRatio: 1.5,
      modIndex: 2.4,
      duration: 0.22,
      volume: 0.21,
    });
    this.noiseBurst({ duration: 0.18, volume: 0.17, filterFreq: 860, delay: 0.02 });
  }

  playPikeCrash() {
    if (!this.canPlay("boss:pike_crash", 260)) return;
    this.tone({
      type: "triangle",
      startFreq: 120,
      endFreq: 30,
      duration: 0.34,
      volume: 0.36,
    });
    this.fmPluck({
      carrierFreq: 523.25,
      endFreq: 146.83,
      modRatio: 2.76,
      modIndex: 4.1,
      duration: 0.34,
      volume: 0.25,
    });
    this.noiseBurst({ duration: 0.22, volume: 0.22, filterFreq: 1450 });
  }

  // --- v1.8b-2: Boss 9 — The Broken Sampo (0-vuoto FM) ---
  playSampoPhase(phase = 2) {
    if (!this.canPlay(`boss:sampo_phase:${phase}`, 300)) return;
    const isFinal = phase >= 3;
    this.tone({
      type: "triangle",
      startFreq: isFinal ? 130.81 : 146.83,
      endFreq: isFinal ? 32.7 : 41.2,
      duration: 0.36,
      volume: 0.34,
    });
    const chord = isFinal
      ? [293.66, 440.0, 587.33, 880.0]
      : [246.94, 369.99, 493.88];
    for (let i = 0; i < chord.length; i++) {
      this.fmPluck({
        carrierFreq: chord[i],
        endFreq: chord[i] * 1.01,
        modRatio: 2.76,
        modIndex: isFinal ? 3.2 : 2.6,
        duration: 0.32,
        volume: 0.2 - i * 0.02,
        delay: i * 0.04,
      });
    }
    this.noiseBurst({ duration: 0.2, volume: 0.18, filterFreq: isFinal ? 2600 : 1800, delay: 0.02 });
  }

  playSampoSector() {
    if (!this.canPlay("boss:sampo_sector", 280)) return;
    this._playFilteredSweep({
      startFreq: 380,
      endFreq: 2400,
      duration: 0.28,
      volume: 0.21,
      q: 1.8,
    });
    this.fmPluck({
      carrierFreq: 220.0,
      endFreq: 164.81,
      modRatio: 2.5,
      modIndex: 2.8,
      duration: 0.28,
      volume: 0.22,
    });
  }

  playSampoTile(step = 1) {
    if (!this.canPlay("boss:sampo_tile", 180)) return;
    const roots = [440.0, 587.33, 880.0];
    const root = roots[Math.max(0, Math.min(roots.length - 1, Math.floor(step) - 1))];
    const chord = [root, root * 1.25, root * 1.5, root * 2.0];
    for (let i = 0; i < chord.length; i++) {
      this.fmPluck({
        carrierFreq: chord[i],
        endFreq: chord[i] * 1.006,
        modRatio: 2.0,
        modIndex: 1.9,
        duration: 0.26,
        volume: 0.2 - i * 0.02,
        delay: i * 0.032,
      });
    }
    this.noiseBurst({ duration: 0.1, volume: 0.14, filterFreq: 3400, delay: 0.02 });
  }

  playSampoSungUnder() {
    if (!this.canPlay("boss:sampo_sung_under", 400)) return;
    this.tone({
      type: "sine",
      startFreq: 146.83,
      endFreq: 29.14,
      duration: 0.55,
      volume: 0.36,
      priority: true,
    });
    const chord = [293.66, 440.0, 587.33, 880.0, 1174.66];
    for (let i = 0; i < chord.length; i++) {
      this.fmPluck({
        carrierFreq: chord[i],
        endFreq: chord[i] * 1.012,
        modRatio: 2.0,
        modIndex: 2.2,
        duration: 0.44,
        volume: 0.21 - i * 0.018,
        delay: i * 0.048,
        priority: true,
      });
    }
    this.noiseBurst({ duration: 0.26, volume: 0.18, filterFreq: 2200, delay: 0.03, priority: true });
  }

  playBossDefeated(archetype = "warden", { collapseOnly = false } = {}) {
    if (!this.canPlay("boss:defeated", 450)) return;
    const ethereal =
      archetype === "vortex" ||
      archetype === "weaver" ||
      archetype === "swan" ||
      archetype === "pike";

    // 1. Syvä maan alle vajoava romahdus + arkkityypin särähdys
    this.tone({
      type: "sine",
      startFreq: ethereal ? 148 : 132,
      endFreq: 28,
      duration: 0.44,
      volume: 0.34,
      priority: true,
    });
    this.fmPluck({
      carrierFreq: ethereal ? 520 : 390,
      endFreq: ethereal ? 140 : 96,
      modRatio: ethereal ? 2.5 : 2.76,
      modIndex: ethereal ? 3.0 : 3.8,
      duration: 0.34,
      volume: 0.22,
      priority: true,
    });
    this._playFilteredSweep({
      startFreq: ethereal ? 3200 : 2100,
      endFreq: 240,
      duration: 0.34,
      volume: 0.17,
      q: ethereal ? 2.1 : 1.4,
      delay: 0.015,
      priority: true,
    });

    if (collapseOnly) return;

    // 2. Asteikkosidottu kantele-ratkaisusointu kulloinkin soivan Act-biisin harmoniasta
    const scale = this.music.getHarmonicScaleHz(this.desiredMusic.trackId);
    const idxs = [0, 2, 4, 7];
    for (let i = 0; i < idxs.length; i++) {
      const f = scale[idxs[i]] || 587.33;
      const isLast = i === idxs.length - 1;
      this.fmPluck({
        carrierFreq: f,
        endFreq: f * 1.006,
        modRatio: 2.0,
        modIndex: isLast ? 1.35 : 1.75 - i * 0.1,
        duration: isLast ? 0.56 : 0.3 + i * 0.05,
        volume: isLast ? 0.19 : 0.155 - i * 0.008,
        delay: 0.14 + i * 0.072,
        priority: true,
      });
    }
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

  playXp(amount = 1) {
    if (!this.canPlay("xp", 42)) return;
    const now = performance.now();
    const gap = this.lastXpAt > 0 ? now - this.lastXpAt : 9999;
    if (gap < 540) {
      this.xpStreak = Math.min(9, this.xpStreak + 1);
    } else if (gap < 980) {
      this.xpStreak = Math.max(0, this.xpStreak - 2);
    } else {
      this.xpStreak = 0;
    }
    this.lastXpAt = now;

    const scale = this.music.getHarmonicScaleHz(this.desiredMusic.trackId);
    const idx = Math.min(scale.length - 1, this.xpStreak);
    const freq = scale[idx];
    const isBig = Number(amount) >= 5;
    const atCap = this.xpStreak >= scale.length - 1;

    if (this.activeSfxVoices >= this.maxSfxVoices - 6) {
      this.tone({
        type: "triangle",
        startFreq: freq,
        endFreq: freq * 1.004,
        duration: 0.065,
        volume: 0.1,
      });
      return;
    }

    this.fmPluck({
      carrierFreq: freq,
      endFreq: freq * 1.003,
      modRatio: 2.0,
      modIndex: isBig ? 1.5 : 1.12 + idx * 0.04,
      duration: isBig ? 0.145 : 0.095 + idx * 0.005,
      volume: (isBig ? 0.14 : 0.115) * (atCap ? 0.92 : 1.0),
    });

    if ((atCap || isBig) && this.activeSfxVoices < this.maxSfxVoices - 10) {
      const shimmer = Math.min(2400, freq * 1.5);
      this.tone({
        type: "sine",
        startFreq: shimmer,
        endFreq: shimmer * 1.004,
        duration: 0.08,
        volume: 0.045,
        delay: 0.018,
      });
    }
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

  // --- v1.9d-3: Easter egg -äänet (0-vuotoisia _registerSfxVoice-syntikoita) ---
  clearMusicSilence() {
    if (this._eggSilenceTimer !== null) {
      clearTimeout(this._eggSilenceTimer);
      this._eggSilenceTimer = null;
    }
    if (this._eggMusicSilenced) {
      this._eggMusicSilenced = false;
      this._syncMusicPlayback(false);
    }
  }

  silenceMusicBriefly(durationMs = 1150) {
    this.clearMusicSilence();
    this._eggMusicSilenced = true;
    try {
      this.music.setPaused(true);
    } catch {
      // Virhesuojattu
    }
    this._eggSilenceTimer = setTimeout(() => {
      this._eggSilenceTimer = null;
      this._eggMusicSilenced = false;
      this._syncMusicPlayback(false);
    }, Math.max(200, Math.floor(Number(durationMs) || 1150)));
  }

  playEggForbiddenStanza() {
    if (!this.canPlay("egg:stanza", 300)) return;
    const chord = [110.0, 146.83, 174.61];
    for (let i = 0; i < chord.length; i++) {
      const f = chord[i];
      this.fmPluck({
        carrierFreq: f,
        endFreq: f * 0.985,
        modRatio: 2.5,
        modIndex: 2.2 - i * 0.3,
        duration: 0.62,
        volume: 0.15 - i * 0.02,
        delay: i * 0.025,
        priority: true,
      });
    }
    this.tone({
      type: "sine",
      startFreq: 73.42,
      endFreq: 69.3,
      duration: 0.72,
      volume: 0.18,
      priority: true,
    });
  }

  playEggAnvilDouble() {
    if (!this.canPlay("egg:anvil_double", 350)) return;
    const hits = [0, 0.19];
    for (let i = 0; i < hits.length; i++) {
      const d = hits[i];
      const baseFreq = i === 0 ? 783.99 : 698.46;
      this.fmPluck({
        carrierFreq: baseFreq,
        endFreq: baseFreq * 0.99,
        modRatio: 2.76,
        modIndex: 4.1,
        duration: i === 1 ? 0.42 : 0.24,
        volume: i === 1 ? 0.23 : 0.19,
        delay: d,
        priority: true,
      });
      this.tone({
        type: "triangle",
        startFreq: i === 0 ? 145 : 125,
        endFreq: 42,
        duration: 0.16,
        volume: 0.25,
        delay: d,
        priority: true,
      });
      this.noiseBurst({
        duration: 0.036,
        volume: 0.14,
        filterFreq: 4200,
        delay: d,
        priority: true,
      });
    }
  }

  playEggPikeboneScale() {
    if (!this.canPlay("egg:pikebone", 450)) return;
    // Puhdas 5-kielisen kanteleen perussävelikko: D4–E4–F4–G4–A4
    const notes = [293.66, 329.63, 349.23, 392.0, 440.0];
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      const isLast = i === notes.length - 1;
      this.fmPluck({
        carrierFreq: n,
        endFreq: n * 1.002,
        modRatio: 2.0,
        modIndex: 1.55,
        duration: isLast ? 0.56 : 0.34,
        volume: isLast ? 0.19 : 0.16,
        delay: 0.08 + i * 0.145,
        priority: true,
      });
    }
  }

  playEggRunoBell() {
    if (!this.canPlay("egg:runo_bell", 500)) return;
    this.fmPluck({
      carrierFreq: 1174.66,
      endFreq: 1172.0,
      modRatio: 2.76,
      modIndex: 1.45,
      duration: 0.92,
      volume: 0.15,
      priority: true,
    });
    this.tone({
      type: "sine",
      startFreq: 587.33,
      endFreq: 587.33,
      duration: 0.85,
      volume: 0.09,
      delay: 0.02,
      priority: true,
    });
  }
}
