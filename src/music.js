// src/music.js
// Procedural Web Audio synthesizer & dynamic 3-layer music engine for Sing Them Under
// Zero external audio assets, zero node leaks, deterministic-safe (never touches sim.rng)

const MIDI_TO_HZ = (m) => 440 * Math.pow(2, (m - 69) / 12);
const MUSIC_MASTER_SCALE = 0.28;

export const TRACK_REGISTRY = {
  menu_stanza: {
    id: "menu_stanza",
    name: "MENU // SILENT STANZA",
    subtitle: "Calm Verse Standby",
    bpm: 84,
    bars: 8,
    stepsPerBar: 16,
    baseGain: 0.68,
    hasIntensity: false,
    delayTimeSteps: 3,
    delayFeedback: 0.42,
    delayCutoff: 2100,
    busDelaySends: { arp: 0.35, lead: 0.55, counter: 0.35, glitch: 0.35 },
    chords: [
      { step: 0, pad: [50, 57, 60, 64], bass: 50, arp: [62, 69, 72, 76] },
      { step: 16, pad: null, bass: 50, arp: [62, 65, 69, 76] },
      { step: 32, pad: [53, 57, 60, 64], bass: 41, arp: [65, 69, 72, 76] },
      { step: 48, pad: null, bass: 41, arp: [65, 69, 74, 72] },
      { step: 64, pad: [48, 55, 62, 64], bass: 48, arp: [60, 67, 74, 76] },
      { step: 80, pad: null, bass: 48, arp: [60, 67, 72, 74] },
      { step: 96, pad: [45, 52, 57, 62], bass: 45, arp: [64, 69, 74, 76] },
      { step: 112, pad: [45, 52, 55, 60], bass: 45, arp: [64, 67, 72, 74] },
    ],
    bells: {
      0: [81, 6, 0.34], 6: [77, 5, 0.28], 12: [76, 6, 0.30],
      16: [74, 8, 0.32], 26: [69, 5, 0.22],
      32: [72, 6, 0.30], 38: [76, 5, 0.28], 44: [81, 6, 0.34],
      48: [79, 8, 0.30], 58: [76, 5, 0.24],
      64: [79, 6, 0.32], 70: [74, 5, 0.26], 76: [76, 6, 0.28],
      80: [72, 8, 0.30], 90: [67, 6, 0.22],
      96: [81, 6, 0.32], 102: [76, 5, 0.26], 108: [74, 6, 0.28],
      112: [76, 6, 0.30], 120: [74, 8, 0.24],
    },
  },

  act1_circuit: {
    id: "act1_circuit",
    name: "ACT I // RUNIC CIRCUIT",
    subtitle: "Enigmatic Glitch-Verse",
    bpm: 122,
    bars: 8,
    stepsPerBar: 16,
    baseGain: 0.90,
    hasIntensity: true,
    delayTimeSteps: 3,
    delayFeedback: 0.36,
    delayCutoff: 2050,
    busDelaySends: { arp: 0.36, lead: 0.50, counter: 0.38, glitch: 0.36 },
    barChords: [
      { root: 38, pad: [53, 57, 60, 64], seq: [50, 57, 53, 60, 64, 57, 62, 60] },
      { root: 39, pad: [51, 55, 62, 69], seq: [51, 58, 55, 62, 69, 62, 58, 55] },
      { root: 41, pad: [53, 57, 64, 71], seq: [53, 60, 57, 64, 71, 64, 60, 57] },
      { root: 42, pad: [57, 59, 61, 66], seq: [54, 59, 57, 61, 66, 61, 59, 57] },
      { root: 38, pad: [53, 57, 60, 64], seq: [50, 57, 60, 64, 57, 62, 65, 60] },
      { root: 43, pad: [55, 58, 62, 69], seq: [55, 58, 62, 65, 69, 62, 58, 65] },
      { root: 39, pad: [55, 58, 62, 69], seq: [51, 55, 58, 62, 69, 62, 67, 58] },
      { root: 45, pad: [55, 58, 61, 64], seq: [52, 55, 58, 61, 64, 67, 61, 58] },
    ],
    ambientBells: {
      0: [64, 6, 0.32], 11: [60, 5, 0.25],
      19: [69, 6, 0.30], 29: [62, 5, 0.26],
      35: [71, 6, 0.30], 45: [64, 5, 0.26],
      51: [66, 7, 0.33], 64: [64, 6, 0.31],
      83: [69, 6, 0.31], 92: [62, 5, 0.26],
      99: [67, 6, 0.32], 112: [64, 6, 0.32], 122: [61, 5, 0.28],
    },
    counter: {
      3: [[57, 64], 1.8, 0.58], 11: [[60, 65], 1.6, 0.56],
      19: [[55, 62], 1.8, 0.60], 28: [[58, 69], 1.6, 0.58],
      35: [[57, 64], 1.8, 0.60], 44: [[60, 71], 1.6, 0.58],
      51: [[57, 66], 2.0, 0.64], 60: [[59, 64], 1.5, 0.58],
      67: [[57, 64], 1.8, 0.60], 75: [[60, 67], 1.6, 0.58],
      83: [[58, 65], 1.8, 0.62], 92: [[62, 69], 1.6, 0.58],
      99: [[55, 62], 1.8, 0.62], 108: [[58, 67], 1.6, 0.60],
      115: [[55, 61], 1.6, 0.65], 122: [[58, 64], 1.5, 0.64], 125: [[58, 67], 2.0, 0.70],
    },
  },

  act2_loom: {
    id: "act2_loom",
    name: "ACT II // LOOM OF GLASS",
    subtitle: "Polyrhythmic Clockwork",
    bpm: 128,
    bars: 8,
    stepsPerBar: 16,
    baseGain: 0.90,
    hasIntensity: true,
    delayTimeSteps: 3,
    delayFeedback: 0.37,
    delayCutoff: 2050,
    busDelaySends: { arp: 0.38, lead: 0.46, counter: 0.38, glitch: 0.36 },
    barChords: [
      { root: 42, pad: [57, 61, 64, 68], pulse: [54, 61, 57, 64, 61, 57], glass: [66, 68, 73, 64] },
      { root: 42, pad: [57, 62, 66, 68], pulse: [54, 62, 57, 66, 62, 57], glass: [68, 73, 66, 62] },
      { root: 43, pad: [59, 61, 66, 69], pulse: [55, 61, 59, 66, 61, 59], glass: [66, 69, 73, 71] },
      { root: 40, pad: [55, 59, 62, 66], pulse: [52, 59, 55, 62, 66, 59], glass: [66, 64, 71, 62] },
      { root: 42, pad: [57, 61, 64, 68], pulse: [54, 61, 57, 64, 68, 61], glass: [68, 66, 73, 64] },
      { root: 45, pad: [57, 61, 63, 68], pulse: [57, 63, 61, 68, 63, 61], glass: [68, 73, 75, 68] },
      { root: 39, pad: [54, 57, 61, 64], pulse: [51, 57, 54, 61, 64, 57], glass: [69, 64, 73, 66] },
      { root: 37, pad: [53, 57, 59, 62], pulse: [49, 57, 53, 62, 59, 53], glass: [65, 69, 71, 74] },
    ],
    signals: {
      0: [68, 3.5, 0.36], 6: [64, 2.5, 0.28],
      19: [68, 4.0, 0.38], 26: [62, 2.5, 0.28],
      32: [66, 3.0, 0.36], 35: [61, 3.0, 0.34],
      51: [66, 3.5, 0.34], 58: [59, 2.5, 0.28],
      64: [68, 3.0, 0.38], 70: [66, 2.5, 0.30],
      80: [63, 4.0, 0.38], 86: [68, 3.0, 0.34],
      99: [64, 3.5, 0.36], 106: [61, 2.5, 0.30],
      112: [62, 3.0, 0.40], 118: [57, 2.5, 0.34], 124: [59, 2.5, 0.36],
    },
    counter: {
      3: [[57, 64], 1.6, 0.56], 11: [[61, 68], 1.8, 0.60],
      22: [[62, 68], 1.8, 0.62], 30: [[57, 66], 1.5, 0.58],
      35: [[61, 66], 1.8, 0.62], 43: [[59, 69], 1.6, 0.58],
      54: [[59, 66], 1.8, 0.60], 62: [[55, 62], 1.4, 0.56],
      67: [[61, 68], 1.8, 0.62], 75: [[57, 64], 1.6, 0.58],
      83: [[61, 68], 1.8, 0.64], 91: [[63, 68], 1.8, 0.64],
      99: [[57, 64], 1.8, 0.62], 107: [[54, 61], 1.6, 0.60],
      115: [[53, 62], 1.6, 0.66], 122: [[57, 62], 1.5, 0.64], 125: [[59, 65], 2.0, 0.70],
    },
    ambientBells: {
      0: [68, 6, 0.34], 12: [64, 5, 0.26],
      19: [66, 6, 0.32], 28: [62, 5, 0.28],
      35: [73, 6, 0.32], 44: [66, 5, 0.28],
      54: [71, 6, 0.30], 64: [68, 6, 0.34],
      80: [75, 6, 0.32], 92: [68, 5, 0.28],
      102: [69, 6, 0.32], 112: [65, 5, 0.32], 122: [62, 6, 0.28],
    },
  },

  act3_vault: {
    id: "act3_vault",
    name: "ACT III // SUB-VERSE VAULT",
    subtitle: "Subterranean Data Monolith",
    bpm: 126,
    bars: 8,
    stepsPerBar: 16,
    baseGain: 0.90,
    hasIntensity: true,
    delayTimeSteps: 3,
    delayFeedback: 0.38,
    delayCutoff: 1900,
    busDelaySends: { arp: 0.36, lead: 0.50, counter: 0.40, glitch: 0.38 },
    barChords: [
      { root: 36, pad: [51, 55, 58, 62], seq: [48, 55, 51, 58, 55, 62, 51, 58] },
      { root: 37, pad: [53, 56, 61, 67], seq: [49, 56, 53, 61, 56, 67, 53, 60] },
      { root: 44, pad: [51, 56, 60, 62], seq: [51, 56, 60, 62, 56, 60, 51, 62] },
      { root: 42, pad: [54, 58, 60, 65], seq: [54, 58, 60, 65, 58, 60, 54, 65] },
      { root: 36, pad: [51, 55, 58, 62], seq: [48, 55, 58, 62, 51, 58, 55, 60] },
      { root: 39, pad: [54, 58, 61, 65], seq: [51, 58, 54, 61, 58, 65, 54, 61] },
      { root: 41, pad: [53, 56, 60, 64], seq: [53, 56, 60, 64, 56, 60, 53, 64] },
      { root: 43, pad: [53, 56, 59, 63], seq: [50, 56, 53, 59, 56, 63, 59, 53] },
    ],
    ambientBells: {
      0: [62, 6, 0.32], 12: [58, 5, 0.24],
      19: [67, 6, 0.30], 29: [61, 5, 0.26],
      35: [62, 6, 0.32], 46: [60, 5, 0.26],
      51: [65, 7, 0.34], 64: [62, 6, 0.30],
      83: [65, 6, 0.32], 92: [61, 5, 0.26],
      99: [64, 6, 0.34], 112: [63, 6, 0.34], 122: [59, 5, 0.28],
    },
    counter: {
      0: [[51, 58], 2.0, 0.60], 10: [[55, 62], 1.8, 0.58],
      18: [[56, 61], 1.8, 0.62], 28: [[53, 67], 1.8, 0.60],
      35: [[56, 62], 2.0, 0.62], 44: [[51, 60], 1.6, 0.58],
      50: [[54, 60], 2.2, 0.66], 60: [[58, 65], 1.6, 0.60],
      64: [[51, 58], 2.0, 0.62], 74: [[55, 62], 1.8, 0.60],
      82: [[54, 61], 2.0, 0.64], 92: [[58, 65], 1.6, 0.60],
      98: [[56, 64], 2.0, 0.66], 108: [[53, 60], 1.6, 0.62],
      114: [[56, 63], 1.8, 0.68], 122: [[53, 59], 1.5, 0.66], 125: [[56, 63], 2.0, 0.72],
    },
  },
};

const DEFAULT_KANTELE_SCALE_HZ = new Float32Array([
  523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0,
]);

function _buildBarScaleHz(ch, prevPad) {
  const pcs = [];
  const addPc = (midi) => {
    if (!Number.isFinite(midi)) return;
    const pc = ((Math.round(midi) % 12) + 12) % 12;
    if (!pcs.includes(pc)) pcs.push(pc);
  };

  addPc(ch.root);
  addPc(ch.bass);
  const pad = Array.isArray(ch.pad) && ch.pad.length > 0 ? ch.pad : prevPad;
  if (Array.isArray(pad)) {
    for (let i = 0; i < pad.length; i++) addPc(pad[i]);
  }
  const extras = [ch.arp, ch.glass, ch.seq, ch.pulse];
  for (let e = 0; e < extras.length && pcs.length < 5; e++) {
    const arr = extras[e];
    if (!Array.isArray(arr)) continue;
    for (let i = 0; i < arr.length && pcs.length < 5; i++) {
      addPc(arr[i]);
    }
  }
  if (pcs.length === 0) return DEFAULT_KANTELE_SCALE_HZ;

  const out = new Float32Array(10);
  let count = 0;
  for (let midi = 70; midi <= 95 && count < 10; midi++) {
    if (pcs.includes(midi % 12)) {
      out[count++] = MIDI_TO_HZ(midi);
    }
  }
  while (count < 10) {
    out[count] = count > 0 ? out[count - 1] : DEFAULT_KANTELE_SCALE_HZ[count];
    count++;
  }
  return out;
}

export const TRACK_HARMONY = {};
for (const [trackId, track] of Object.entries(TRACK_REGISTRY)) {
  const list = Array.isArray(track.barChords)
    ? track.barChords
    : Array.isArray(track.chords)
      ? track.chords
      : [];
  const bars = [];
  let lastPad = null;
  for (let i = 0; i < list.length; i++) {
    const ch = list[i];
    if (Array.isArray(ch.pad) && ch.pad.length > 0) lastPad = ch.pad;
    bars.push(_buildBarScaleHz(ch, lastPad));
  }
  TRACK_HARMONY[trackId] = bars;
}

export class MusicEngine {
  constructor(existingCtx = null) {
    this.ctx = existingCtx;
    this.ownsContext = !existingCtx;
    this.initialized = false;

    this.trackId = "menu_stanza";
    this.intensity = "ambient";
    this.pendingIntensity = null;
    this.pendingTrackId = null;

    this.playing = false;
    this.paused = false;
    this.muted = false;
    this.ducked = false;

    this.volume = 0.7;
    this.bpmOverride = null;

    this.stepIndex = 0;
    this.nextNoteTime = 0;
    this.schedulerTimer = null;
    this.scheduleAheadTime = 0.11;
    this.lookaheadMs = 25;

    this.activeVoices = 0;
    this.maxVoices = 44;
    this._playheadCap = 32;
    this._playheadRing = Array.from({ length: 32 }, () => ({
      time: 0,
      step: 0,
      bar: 0,
      stepInBar: 0,
      stepsPerBar: 16,
      bars: 8,
      intensity: "ambient",
      trackId: "menu_stanza",
    }));
    this._playheadHead = 0;
    this._playheadCount = 0;
    this._starting = false;
    this._startToken = 0;
    this._lastTrackSyncKey = "";
    this._lastMasterState = null;

    this.layerMutes = {
      pad: false,
      bass: false,
      arp: false,
      lead: false,
      counter: false,
      drums: false,
      glitch: false,
    };

    this.nodes = null;
    this.noiseBuffer = null;
  }

  attachContext(existingCtx) {
    if (!existingCtx || this.initialized) return;
    this.ctx = existingCtx;
    this.ownsContext = false;
  }

  init() {
    if (this.initialized) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }

    const ctx = this.ctx;

    const musicSum = ctx.createGain();
    musicSum.gain.value = 1.0;

    const duckFilter = ctx.createBiquadFilter();
    duckFilter.type = "lowpass";
    duckFilter.frequency.value = 18000;
    duckFilter.Q.value = 0.7;

    const duckGain = ctx.createGain();
    duckGain.gain.value = 1.0;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.16;

    musicSum.connect(duckFilter);
    duckFilter.connect(duckGain);
    duckGain.connect(masterGain);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    // Shared Ping-Pong Delay bus with highpass DC/mud protection
    const delayIn = ctx.createGain();
    delayIn.gain.value = 1.0;

    const delayHp = ctx.createBiquadFilter();
    delayHp.type = "highpass";
    delayHp.frequency.value = 150;

    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = 2200;

    const delayL = ctx.createDelay(1.5);
    const delayR = ctx.createDelay(1.5);

    const delayFb = ctx.createGain();
    delayFb.gain.value = 0.30;

    const panL = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const panR = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panL && panR) {
      panL.pan.value = -0.65;
      panR.pan.value = 0.65;
    }

    const delayWet = ctx.createGain();
    delayWet.gain.value = 0.34;

    delayIn.connect(delayHp);
    delayHp.connect(delayFilter);
    delayFilter.connect(delayL);
    delayL.connect(delayR);
    delayR.connect(delayFb);
    delayFb.connect(delayHp);

    if (panL && panR) {
      delayL.connect(panL);
      delayR.connect(panR);
      panL.connect(delayWet);
      panR.connect(delayWet);
    } else {
      delayL.connect(delayWet);
      delayR.connect(delayWet);
    }
    delayWet.connect(musicSum);

    const buses = {};
    const busSends = {};
    for (const key of Object.keys(this.layerMutes)) {
      const g = ctx.createGain();
      g.gain.value = 1.0;
      g.connect(musicSum);
      buses[key] = g;

      if (key === "arp" || key === "lead" || key === "counter" || key === "glitch") {
        const s = ctx.createGain();
        s.gain.value = 0.35;
        g.connect(s);
        s.connect(delayIn);
        busSends[key] = s;
      }
    }

    const hatClosedHp = ctx.createBiquadFilter();
    hatClosedHp.type = "highpass";
    hatClosedHp.frequency.value = 8200;
    hatClosedHp.connect(buses.drums);

    const hatOpenHp = ctx.createBiquadFilter();
    hatOpenHp.type = "highpass";
    hatOpenHp.frequency.value = 6800;
    hatOpenHp.connect(buses.drums);

    const snareHp = ctx.createBiquadFilter();
    snareHp.type = "highpass";
    snareHp.frequency.value = 1200;
    snareHp.connect(buses.drums);

    const snareRoboBp = ctx.createBiquadFilter();
    snareRoboBp.type = "bandpass";
    snareRoboBp.frequency.value = 2400;
    snareRoboBp.Q.value = 3.5;
    snareRoboBp.connect(buses.drums);

    const bellLeadLp = ctx.createBiquadFilter();
    bellLeadLp.type = "lowpass";
    bellLeadLp.frequency.value = 2700;
    bellLeadLp.connect(buses.lead);

    const bellCounterLp = ctx.createBiquadFilter();
    bellCounterLp.type = "lowpass";
    bellCounterLp.frequency.value = 2500;
    bellCounterLp.connect(buses.counter);

    const glassArpLp = ctx.createBiquadFilter();
    glassArpLp.type = "lowpass";
    glassArpLp.frequency.value = 2900;
    glassArpLp.connect(buses.arp);

    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 1.5);
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let seed = 0x56455831;
    for (let i = 0; i < len; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      data[i] = ((seed >>> 0) / 0xffffffff) * 2 - 1;
    }
    this.noiseBuffer = buf;

    this.nodes = {
      musicSum,
      duckFilter,
      duckGain,
      masterGain,
      compressor,
      delayIn,
      delayHp,
      delayL,
      delayR,
      delayFilter,
      delayFb,
      delayWet,
      buses,
      busSends,
      hatClosedHp,
      hatOpenHp,
      snareHp,
      snareRoboBp,
      bellLeadLp,
      bellCounterLp,
      glassArpLp,
    };

    this.initialized = true;
    this._syncTrackParams();
    this._applyMasterParams(true);
  }

  _registerVoice(primarySource, nodeList) {
    this.activeVoices++;
    let cleaned = false;
    primarySource.onended = () => {
      if (cleaned) return;
      cleaned = true;
      primarySource.onended = null;
      this.activeVoices = Math.max(0, this.activeVoices - 1);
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

  isAudible() {
    return !this.muted && this.volume > 0.0001;
  }

  getTrack() {
    return TRACK_REGISTRY[this.trackId] || TRACK_REGISTRY.menu_stanza;
  }

  getEffectiveBpm() {
    return this.bpmOverride || this.getTrack().bpm;
  }

  getStepDuration() {
    return 60 / this.getEffectiveBpm() / 4;
  }

  _clearPlayhead() {
    this._playheadHead = 0;
    this._playheadCount = 0;
  }

  _pushPlayhead(time, step, stepsPerBar, bars) {
    const cap = this._playheadCap;
    if (this._playheadCount >= cap) {
      this._playheadHead = (this._playheadHead + 1) % cap;
      this._playheadCount = cap - 1;
    }
    const idx = (this._playheadHead + this._playheadCount) % cap;
    const slot = this._playheadRing[idx];
    slot.time = time;
    slot.step = step;
    slot.bar = Math.floor(step / stepsPerBar);
    slot.stepInBar = step % stepsPerBar;
    slot.stepsPerBar = stepsPerBar;
    slot.bars = bars;
    slot.intensity = this.intensity;
    slot.trackId = this.trackId;
    this._playheadCount += 1;
  }

  getPlayhead() {
    if (!this.playing || !this.ctx || this._playheadCount === 0) return null;
    const now = this.ctx.currentTime;
    const cap = this._playheadCap;
    const ring = this._playheadRing;
    while (this._playheadCount > 1) {
      const nextIdx = (this._playheadHead + 1) % cap;
      if (ring[nextIdx].time <= now) {
        this._playheadHead = nextIdx;
        this._playheadCount -= 1;
      } else {
        break;
      }
    }
    return ring[this._playheadHead];
  }

  getHarmonicScaleHz(fallbackTrackId = null) {
    const ph = this.playing && !this.paused && this.isAudible() ? this.getPlayhead() : null;
    const tId = (ph && ph.trackId) || fallbackTrackId || this.trackId || "act1_circuit";
    const bars = TRACK_HARMONY[tId] || TRACK_HARMONY.act1_circuit;
    if (!bars || bars.length === 0) return DEFAULT_KANTELE_SCALE_HZ;
    const barIdx = ph ? ph.bar % bars.length : 0;
    return bars[barIdx] || DEFAULT_KANTELE_SCALE_HZ;
  }

  _syncTrackParams(force = false) {
    if (!this.initialized) return;
    const t = this.getTrack();
    const bpm = this.getEffectiveBpm();
    const syncKey = `${t.id}:${bpm}`;
    if (!force && syncKey === this._lastTrackSyncKey) return;
    this._lastTrackSyncKey = syncKey;

    const stepDur = this.getStepDuration();
    const dt = Math.min(1.2, Math.max(0.08, stepDur * (t.delayTimeSteps || 3)));
    const now = this.ctx.currentTime;
    this.nodes.delayL.delayTime.setTargetAtTime(dt, now, 0.05);
    this.nodes.delayR.delayTime.setTargetAtTime(dt * 1.03, now, 0.05);
    this.nodes.delayFb.gain.setTargetAtTime(t.delayFeedback ?? 0.3, now, 0.05);
    this.nodes.delayFilter.frequency.setTargetAtTime(t.delayCutoff ?? 2200, now, 0.05);

    const sends = t.busDelaySends || {};
    for (const [key, gainNode] of Object.entries(this.nodes.busSends)) {
      gainNode.gain.setTargetAtTime(sends[key] ?? 0.35, now, 0.05);
    }
  }

  _applyMasterParams(immediate = false) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const t = this.getTrack();
    const silent = !this.playing || this.paused || this.muted || this.volume <= 0.0001;
    const targetMaster = silent
      ? 0.0001
      : Math.max(0.0001, this.volume * (t.baseGain ?? 0.85) * MUSIC_MASTER_SCALE);
    const targetDuckGain = this.ducked ? 0.34 : 1.0;
    const targetDuckFreq = this.ducked ? 680 : 18000;

    const prev = this._lastMasterState;
    if (immediate || !prev || Math.abs(prev.master - targetMaster) > 1e-5) {
      if (immediate) {
        this.nodes.masterGain.gain.setValueAtTime(targetMaster, now);
      } else {
        this.nodes.masterGain.gain.setTargetAtTime(targetMaster, now, 0.06);
      }
    }
    if (immediate || !prev || Math.abs(prev.duckGain - targetDuckGain) > 1e-5) {
      if (immediate) {
        this.nodes.duckGain.gain.setValueAtTime(targetDuckGain, now);
      } else {
        this.nodes.duckGain.gain.setTargetAtTime(targetDuckGain, now, 0.08);
      }
    }
    if (immediate || !prev || Math.abs(prev.duckFreq - targetDuckFreq) > 1e-3) {
      if (immediate) {
        this.nodes.duckFilter.frequency.setValueAtTime(targetDuckFreq, now);
      } else {
        this.nodes.duckFilter.frequency.setTargetAtTime(targetDuckFreq, now, 0.08);
      }
    }

    const prevMutes = prev?.mutes || {};
    const nextMutes = {};
    for (const [k, bus] of Object.entries(this.nodes.buses)) {
      const m = Boolean(this.layerMutes[k]);
      nextMutes[k] = m;
      if (immediate || prevMutes[k] !== m) {
        bus.gain.setTargetAtTime(m ? 0.0001 : 1.0, now, 0.025);
      }
    }

    this._lastMasterState = {
      master: targetMaster,
      duckGain: targetDuckGain,
      duckFreq: targetDuckFreq,
      mutes: nextMutes,
    };
  }

  async start(trackId = null, intensity = null) {
    this.init();
    if (!this.initialized) return;
    if (trackId && TRACK_REGISTRY[trackId]) {
      this.trackId = trackId;
      this.bpmOverride = null;
      this.pendingTrackId = null;
    }
    if (intensity && ["ambient", "action", "high"].includes(intensity)) {
      this.intensity = intensity;
      this.pendingIntensity = null;
    }
    if (this._starting) return;
    this._starting = true;
    const token = ++this._startToken;
    this.paused = false;
    try {
      if (this.ctx.state !== "running" && typeof this.ctx.resume === "function") {
        try {
          await this.ctx.resume();
        } catch {
          // Ignore browser autoplay block until next gesture
        }
      }
      if (token !== this._startToken) return;

      this.stepIndex = 0;
      this._clearPlayhead();
      this.nextNoteTime = this.ctx.currentTime + 0.06;

      if (!this.playing) {
        this.playing = true;
        if (this.schedulerTimer) clearInterval(this.schedulerTimer);
        this.schedulerTimer = setInterval(() => this._scheduler(), this.lookaheadMs);
      }

      this._syncTrackParams();
      this._applyMasterParams(false);
    } finally {
      this._starting = false;
    }
  }

  stop() {
    this._startToken += 1;
    this.playing = false;
    this.paused = false;
    this._clearPlayhead();
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.initialized) {
      const now = this.ctx.currentTime;
      this.nodes.masterGain.gain.setTargetAtTime(0.0001, now, 0.04);
      if (this._lastMasterState) {
        this._lastMasterState.master = 0.0001;
      }
    }
  }

  setPaused(isPaused) {
    const next = Boolean(isPaused);
    if (this.paused === next) return;
    this.paused = next;
    if (!next && this.playing && this.initialized) {
      this.nextNoteTime = this.ctx.currentTime + 0.06;
    }
    this._applyMasterParams(false);
  }

  setMuted(isMuted) {
    const next = Boolean(isMuted);
    if (this.muted === next) return;
    const wasAudible = this.isAudible();
    this.muted = next;
    if (!wasAudible && this.isAudible() && this.playing && this.initialized) {
      this.nextNoteTime = this.ctx.currentTime + 0.06;
    }
    this._applyMasterParams(false);
  }

  setDucked(isDucked) {
    const next = Boolean(isDucked);
    if (this.ducked === next) return;
    this.ducked = next;
    this._applyMasterParams(false);
  }

  setVolume(v) {
    const num = Number(v);
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(0, Math.min(1, num));
    if (Math.abs(clamped - this.volume) < 1e-4) return;
    const wasAudible = this.isAudible();
    this.volume = clamped;
    if (!wasAudible && this.isAudible() && this.playing && this.initialized) {
      this.nextNoteTime = this.ctx.currentTime + 0.06;
    }
    this._applyMasterParams(false);
  }

  setBpm(bpm) {
    this.bpmOverride = bpm;
    this._syncTrackParams();
  }

  setTrack(trackId, immediate = false) {
    if (!TRACK_REGISTRY[trackId]) return;
    if (this.trackId === trackId) {
      this.pendingTrackId = null;
      return;
    }

    if (!this.playing || immediate || !this.isAudible()) {
      this.trackId = trackId;
      this.bpmOverride = null;
      this.stepIndex = 0;
      this._clearPlayhead();
      this.pendingTrackId = null;
      if (this.initialized) {
        this.nextNoteTime = this.ctx.currentTime + 0.06;
      }
      this._syncTrackParams();
      this._applyMasterParams(false);
    } else {
      this.pendingTrackId = trackId;
    }
  }

  setIntensity(level, immediate = false) {
    if (!["ambient", "action", "high"].includes(level)) return;
    if (this.intensity === level) {
      this.pendingIntensity = null;
      return;
    }

    if (!this.playing || immediate || !this.isAudible()) {
      this.intensity = level;
      this.pendingIntensity = null;
    } else {
      this.pendingIntensity = level;
    }
  }

  setLayerMute(layer, muted) {
    if (layer in this.layerMutes) {
      this.layerMutes[layer] = Boolean(muted);
      this._applyMasterParams(false);
    }
  }

  _scheduler() {
    if (!this.playing || this.paused || !this.isAudible() || !this.ctx) return;
    if (this.ctx.state !== "running") return;

    const now = this.ctx.currentTime;
    if (this.nextNoteTime < now - 0.12) {
      this.nextNoteTime = now + 0.04;
    }

    let scheduledThisTick = 0;
    while (this.nextNoteTime < now + this.scheduleAheadTime && scheduledThisTick < 2) {
      this._scheduleStep(this.stepIndex, this.nextNoteTime);
      const track = this.getTrack();
      const totalSteps = track.bars * (track.stepsPerBar || 16);
      this.stepIndex = (this.stepIndex + 1) % totalSteps;
      this.nextNoteTime += this.getStepDuration();
      scheduledThisTick++;
    }
  }

  _scheduleStep(step, time) {
    const curStepsPerBar = this.getTrack().stepsPerBar || 16;
    if (this.pendingTrackId && step % curStepsPerBar === 0) {
      this.trackId = this.pendingTrackId;
      this.pendingTrackId = null;
      this.bpmOverride = null;
      this.stepIndex = 0;
      step = 0;
      this._syncTrackParams();
      this._applyMasterParams(false);
    }

    const track = this.getTrack();
    const stepsPerBar = track.stepsPerBar || 16;
    const intensityQuant = stepsPerBar === 12 ? 6 : 4;

    let justEscalated = false;
    if (this.pendingIntensity && step % intensityQuant === 0) {
      if (this.pendingIntensity === "high" && this.intensity !== "high") {
        justEscalated = true;
      }
      this.intensity = this.pendingIntensity;
      this.pendingIntensity = null;
    }

    const stepDur = this.getStepDuration();

    this._pushPlayhead(time, step, stepsPerBar, track.bars);

    if (track.id === "menu_stanza") {
      this._playMenuStep(track, step, time, stepDur);
    } else if (track.id === "act1_circuit") {
      this._playAct1Step(track, step, time, stepDur, justEscalated);
    } else if (track.id === "act2_loom") {
      this._playAct2Step(track, step, time, stepDur, justEscalated);
    } else if (track.id === "act3_vault") {
      this._playAct3Step(track, step, time, stepDur, justEscalated);
    } else if (track.id === "act4_frost_fen") {
      this._playAct4Step(track, step, time, stepDur, justEscalated);
    } else if (track.id === "act5_frost_loom") {
      this._playAct5Step(track, step, time, stepDur, justEscalated);
    } else if (track.id === "act6_forge_hearth") {
      this._playAct6Step(track, step, time, stepDur, justEscalated);
    } else if (track.id === "act7_tuoni_river") {
      this._playAct7Step(track, step, time, stepDur, justEscalated);
    } else if (track.id === "act8_abyssal_pike") {
      this._playAct8Step(track, step, time, stepDur, justEscalated);
    } else if (track.id === "act9_broken_sampo") {
      this._playAct9Step(track, step, time, stepDur, justEscalated);
    }
  }

  // =========================================================================
  // TRACK 0: MENU // SILENT STANZA
  // =========================================================================
  _playMenuStep(track, step, time, stepDur) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const ch = track.chords[bar];

    if (s === 0 && ch.pad) {
      this._synthPad(time, ch.pad, stepDur * 32, 0.16, 820, 0);
    }

    if (s === 0) {
      this._synthBass(time, ch.bass, stepDur * 14, 0.24, 0.15, true, false);
    }

    const arpSteps = [0, 3, 6, 10, 14];
    const arpIdx = arpSteps.indexOf(s);
    if (arpIdx !== -1) {
      const note = ch.arp[(arpIdx + bar) % ch.arp.length];
      this._synthClockArp(time, note, stepDur * 1.4, 0.13, 0.28, 1, false);
    }

    const bell = track.bells[step];
    if (bell) {
      this._synthFmBell(time, bell[0], stepDur * bell[1], bell[2], 3.0, 2.2, "lead");
    }

    if (s === 4 || s === 12) {
      this._synthHat(time, 0.045, false);
    }
    if (bar === 7 && s === 14) {
      this._synthGlitch(time, 74, stepDur * 1.2, 0.08, 3);
    }
  }

  // =========================================================================
  // TRACK 1: ACT I // RUNIC CIRCUIT (Ambient without Arp, Action, High Action)
  // =========================================================================
  _playAct1Step(track, step, time, stepDur, justEscalated) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const ch = track.barChords[bar];
    const lvl = this.intensity;
    const isAmb = lvl === "ambient";
    const isAct = lvl === "action";
    const isHigh = lvl === "high";

    if (justEscalated) {
      this._synthGlitch(time, ch.root + 36, stepDur * 2.0, 0.34, 4);
    }

    if (s === 0) {
      const padVol = isAmb ? 0.22 : isAct ? 0.16 : 0.14;
      const padCut = isAmb ? 1050 : isAct ? 1420 : 1760;
      this._synthPad(time, ch.pad, stepDur * 16, padVol, padCut, isHigh ? stepDur : 0);
    }

    // Ambient arp intentionally omitted
    if (isAct) {
      if (s !== 4 && s !== 9 && s !== 15) {
        const note = ch.seq[(s + bar) % ch.seq.length];
        const accent = s === 0 || s === 3 || s === 6 || s === 10 || s === 13;
        const cut = accent ? 1380 : 780;
        const vel = accent ? 0.27 : 0.16;
        const stutter = s === 14 && bar % 2 === 1 ? 2 : 1;
        this._synthCircuitSeq(time, note, stepDur * 0.90, vel, cut, stutter);
      }
    } else if (isHigh) {
      const note = ch.seq[(s + bar * 2) % ch.seq.length];
      const accent = s % 3 === 0 || s === 10 || s === 14;
      const cut = accent ? 1820 : 1020;
      const vel = accent ? 0.29 : 0.18;
      const stutter = s === 6 || s === 14 ? 3 : s === 10 && bar % 2 === 0 ? 2 : 1;
      this._synthCircuitSeq(time, note, stepDur * 0.84, vel, cut, stutter);
    }

    if (isAmb) {
      if (s === 0) {
        this._synthSubPulse(time, ch.root, stepDur * 10.0, 0.21);
      }
    } else if (isAct) {
      if (s === 0 || s === 6 || s === 10) {
        this._synthSubPulse(time, ch.root, stepDur * (s === 6 ? 2.8 : 4.0), 0.26);
      }
    } else {
      if (s === 0 || s === 3 || s === 6 || s === 10 || s === 14) {
        this._synthSubPulse(time, ch.root, stepDur * 2.1, 0.29);
      }
    }

    if (isAmb) {
      const bell = track.ambientBells[step];
      if (bell) {
        this._synthFmBell(time, bell[0], stepDur * bell[1], bell[2], 2.0, 1.8, "lead");
      }
    }

    if (isHigh) {
      const cnt = track.counter[step];
      if (cnt) {
        const [notes, durSteps, vel] = cnt;
        for (let i = 0; i < notes.length; i++) {
          this._synthFmBell(time + i * 0.015, notes[i], stepDur * durSteps, vel * 0.48, 2.0, 2.6, "counter");
        }
      }
    }

    if (isAmb) {
      if (s === 0) this._synthKick(time, 0.21, false);
      if (s === 2 || s === 6 || s === 10 || s === 14) {
        this._synthHat(time, s === 6 || s === 14 ? 0.095 : 0.055, false);
      }
      if (s === 15 && bar % 2 === 1) {
        this._synthHat(time, 0.07, false);
      }
      if (s === 3 || s === 11) {
        this._synthMetalClick(time, 640 + (bar % 4) * 95, 0.13);
      }
      if (bar % 2 === 1 && s === 14) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.1, 0.13, 3);
      }
    } else if (isAct) {
      if (s === 0 || s === 6 || s === 10 || (bar % 2 === 1 && s === 14)) {
        this._synthKick(time, s === 0 ? 0.68 : 0.54, true);
      }
      if (s === 4 || s === 12) {
        this._synthSnare(time, 0.46, false);
      }
      if (s === 15) {
        this._synthSnare(time, 0.24, true);
      }
      if (s === 3 || s === 9 || s === 13) {
        this._synthMetalClick(time, 700 + ((s + bar) % 5) * 90, 0.18);
      }
      if (s % 2 === 0) {
        this._synthHat(time, s % 4 === 2 ? 0.19 : 0.10, s === 14 && bar % 2 === 0);
      }
      if (s === 11 && bar % 2 === 1) {
        this._synthHat(time, 0.15, false);
        this._synthHat(time + stepDur * 0.5, 0.12, false);
      }
      if (s === 7 && bar % 2 === 0) {
        this._synthGlitch(time, ch.root + 24, stepDur * 0.9, 0.20, 3);
      }
      if ((bar === 1 || bar === 5) && s === 14) {
        this._synthGlitch(time, ch.root + 29, stepDur * 1.5, 0.24, 3);
      }
      if ((bar === 3 || bar === 7) && s === 13) {
        this._synthGlitch(time, ch.root + 31, stepDur * 2.1, 0.28, 4);
      }
    } else {
      if (s === 0 || s === 3 || s === 6 || s === 10 || s === 12 || s === 14) {
        this._synthKick(time, s === 0 || s === 12 ? 0.78 : 0.56, true);
      }
      if (s === 4 || s === 12) {
        this._synthSnare(time, 0.58, false);
      }
      if (s === 7 || s === 15) {
        this._synthSnare(time, 0.27, true);
        this._synthSnare(time + stepDur * 0.5, 0.21, true);
      }
      if (s === 2 || s === 5 || s === 9 || s === 13 || s === 14) {
        this._synthMetalClick(time, 740 + ((s + bar * 2) % 6) * 110, 0.23);
      }
      this._synthHat(time, s % 4 === 2 ? 0.22 : 0.12, s === 10);
      if (s === 6 || s === 14) {
        this._synthHat(time + stepDur * 0.5, 0.17, false);
      }
      if (s === 7 && bar % 2 === 1) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.0, 0.25, 3);
      }
      if ((bar === 1 || bar === 5) && s === 14) {
        this._synthGlitch(time, ch.root + 29, stepDur * 1.6, 0.29, 4);
      }
      if (bar === 3 && (s === 12 || s === 14)) {
        this._synthGlitch(time, ch.root + 31, stepDur * 1.5, 0.31, 4);
      }
      if (bar === 7 && s >= 12 && s % 2 === 0) {
        this._synthSnare(time, 0.44, true);
        this._synthGlitch(time, 62 + (s - 12) * 3, stepDur * 1.2, 0.34, 4);
      }
    }
  }

  // =========================================================================
  // TRACK 2: ACT II // LOOM OF GLASS (No Bass across all 3 layers)
  // =========================================================================
  _playAct2Step(track, step, time, stepDur, justEscalated) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const ch = track.barChords[bar];
    const lvl = this.intensity;
    const isAmb = lvl === "ambient";
    const isAct = lvl === "action";
    const isHigh = lvl === "high";

    if (justEscalated) {
      this._synthGlitch(time, ch.root + 31, stepDur * 2.0, 0.34, 4);
    }

    if (s === 0) {
      const padVol = isAmb ? 0.22 : isAct ? 0.15 : 0.13;
      const padCut = isAmb ? 1100 : isAct ? 1480 : 1850;
      this._synthPad(time, ch.pad, stepDur * 16, padVol, padCut, isHigh ? stepDur : 0);
    }

    if (isAmb) {
      if (s === 0 || s === 3 || s === 6 || s === 9 || s === 12) {
        const note = ch.glass[(Math.floor(s / 3) + bar) % ch.glass.length];
        this._synthGlassPluck(time, note, stepDur * 2.4, 0.22, 2.0, "arp");
      }
    } else if (isAct) {
      const isAccent = s % 3 === 0;
      if (s !== 7 && s !== 13) {
        const note = ch.pulse[(s + bar) % ch.pulse.length];
        const cutoff = isAccent ? 1450 : 880;
        const vel = isAccent ? 0.28 : 0.17;
        const stutter = s === 15 && bar % 2 === 1 ? 2 : 1;
        this._synthLoomPulse(time, note, stepDur * 0.90, vel, cutoff, stutter);
      }
      if (s === 11 && bar % 2 === 0) {
        this._synthGlassPluck(time, ch.glass[bar % ch.glass.length], stepDur * 1.8, 0.18, 2.5, "arp");
      }
    } else {
      const isAccent = s % 3 === 0;
      const note = ch.pulse[(s + bar * 2) % ch.pulse.length];
      const cutoff = isAccent ? 1950 : 1150;
      const vel = isAccent ? 0.31 : 0.20;
      const stutter = s === 6 || s === 14 ? 3 : s === 11 && bar % 2 === 1 ? 2 : 1;
      this._synthLoomPulse(time, note, stepDur * 0.85, vel, cutoff, stutter);

      if (s === 3 || s === 9 || s === 15) {
        const gNote = ch.glass[(Math.floor(s / 3) + bar) % ch.glass.length];
        this._synthGlassPluck(time, gNote, stepDur * 1.3, 0.21, 2.5, "arp");
      }
    }

    if (isAmb) {
      const bell = track.ambientBells[step];
      if (bell) {
        this._synthFmBell(time, bell[0], stepDur * bell[1], bell[2], 2.5, 1.9, "lead");
      }
    } else if (isAct) {
      const sig = track.signals[step];
      if (sig) {
        this._synthGlassPluck(time, sig[0], stepDur * sig[1], sig[2], 2.0, "lead");
      }
    }

    if (isHigh) {
      const cnt = track.counter[step];
      if (cnt) {
        const [notes, durSteps, vel] = cnt;
        for (let i = 0; i < notes.length; i++) {
          this._synthFmBell(time + i * 0.015, notes[i], stepDur * durSteps, vel * 0.48, 2.5, 2.6, "counter");
        }
      }
    }

    if (isAmb) {
      if (s === 0) this._synthKick(time, 0.24, false);
      if (s === 3 || s === 9 || s === 15) this._synthMetalClick(time, 620 + s * 28, 0.13);
      if (s === 6 || s === 14) this._synthHat(time, 0.075, false);
      if (bar % 2 === 1 && s === 14) this._synthGlitch(time, ch.root + 24, stepDur * 1.1, 0.13, 3);
    } else if (isAct) {
      if (s === 0 || s === 4 || s === 8 || s === 11 || (bar % 2 === 1 && s === 14)) {
        this._synthKick(time, s === 0 || s === 8 ? 0.66 : 0.52, false);
      }
      if (s === 4 || s === 12) {
        this._synthSnare(time, 0.44, false);
      }
      if (s === 15 && bar % 2 === 0) {
        this._synthSnare(time, 0.24, true);
      }
      if (s === 3 || s === 6 || s === 9 || s === 15) {
        this._synthMetalClick(time, 700 + ((s + bar * 2) % 6) * 95, 0.18);
      }
      if (s % 2 === 0) {
        this._synthHat(time, s % 4 === 2 ? 0.19 : 0.10, s === 10 && bar % 2 === 0);
      }
      if (s === 13 && bar % 2 === 1) {
        this._synthHat(time, 0.14, false);
        this._synthHat(time + stepDur * 0.5, 0.12, false);
      }
      if (s === 7 && bar % 2 === 0) {
        this._synthGlitch(time, ch.root + 24, stepDur * 0.9, 0.19, 3);
      }
      if ((bar === 1 || bar === 5) && s === 14) {
        this._synthGlitch(time, ch.root + 28, stepDur * 1.5, 0.23, 3);
      }
      if ((bar === 3 || bar === 7) && s === 13) {
        this._synthGlitch(time, ch.root + 31, stepDur * 2.1, 0.27, 4);
      }
    } else {
      if (s === 0 || s === 4 || s === 7 || s === 8 || s === 11 || s === 12 || (bar % 2 === 1 && s === 14)) {
        this._synthKick(time, s === 0 || s === 8 || s === 12 ? 0.78 : 0.56, true);
      }
      if (s === 4 || s === 12) {
        this._synthSnare(time, 0.58, false);
      }
      if (s === 7 || s === 15) {
        this._synthSnare(time, 0.28, true);
        this._synthSnare(time + stepDur * 0.5, 0.22, true);
      }
      if (s % 3 === 0 || s === 14) {
        this._synthMetalClick(time, 740 + ((s + bar * 3) % 6) * 120, 0.23);
      }
      this._synthHat(time, s % 4 === 2 ? 0.23 : 0.12, s === 10);
      if (s === 6 || s === 14) {
        this._synthHat(time + stepDur * 0.5, 0.18, false);
      }
      if (s === 7 && bar % 2 === 1) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.0, 0.25, 3);
      }
      if ((bar === 1 || bar === 5) && s === 14) {
        this._synthGlitch(time, ch.root + 28, stepDur * 1.6, 0.29, 4);
      }
      if (bar === 3 && (s === 12 || s === 14)) {
        this._synthGlitch(time, ch.root + 31, stepDur * 1.5, 0.31, 4);
      }
      if (bar === 7 && s >= 12 && s % 2 === 0) {
        this._synthSnare(time, 0.44, true);
        this._synthGlitch(time, 61 + (s - 12) * 3, stepDur * 1.2, 0.34, 4);
      }
    }
  }

  // =========================================================================
  // TRACK 3: ACT III // SUB-VERSE VAULT
  // =========================================================================
  _playAct3Step(track, step, time, stepDur, justEscalated) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const ch = track.barChords[bar];
    const lvl = this.intensity;
    const isAmb = lvl === "ambient";
    const isAct = lvl === "action";
    const isHigh = lvl === "high";

    if (justEscalated) {
      this._synthGlitch(time, ch.root + 36, stepDur * 2.2, 0.36, 4);
    }

    if (s === 0) {
      const padVol = isAmb ? 0.23 : isAct ? 0.16 : 0.14;
      const padCut = isAmb ? 980 : isAct ? 1320 : 1680;
      this._synthPad(time, ch.pad, stepDur * 16, padVol, padCut, isHigh ? stepDur : 0);
    }

    if (isAmb) {
      if (s === 0 || s === 6 || s === 11) {
        const note = ch.seq[(Math.floor(s / 3) + bar) % ch.seq.length] + 12;
        this._synthGlassPluck(time, note, stepDur * 2.6, 0.19, 2.5, "arp");
      }
    } else if (isAct) {
      if (s !== 4 && s !== 11 && s !== 15) {
        const note = ch.seq[(s + bar) % ch.seq.length];
        const accent = s === 0 || s === 6 || s === 10 || s === 12;
        const cut = accent ? 1280 : 720;
        const vel = accent ? 0.28 : 0.17;
        const stutter = s === 14 && bar % 2 === 1 ? 2 : 1;
        this._synthVaultSeq(time, note, stepDur * 0.92, vel, cut, stutter);
      }
    } else {
      const note = ch.seq[(s + bar * 2) % ch.seq.length];
      const accent = s % 4 === 0 || s === 6 || s === 14;
      const cut = accent ? 1750 : 960;
      const vel = accent ? 0.30 : 0.19;
      const stutter = s === 6 || s === 14 ? 3 : s === 10 && bar % 2 === 0 ? 2 : 1;
      this._synthVaultSeq(time, note, stepDur * 0.85, vel, cut, stutter);
    }

    if (isAmb) {
      if (s === 0) {
        this._synthSubPulse(time, ch.root, stepDur * 10.0, 0.22);
      }
    } else if (isAct) {
      if (s === 0 || s === 10) {
        this._synthSubPulse(time, ch.root, stepDur * 4.5, 0.28);
      }
    } else {
      if (s === 0 || s === 6 || s === 10 || s === 14) {
        this._synthSubPulse(time, ch.root, stepDur * 2.2, 0.30);
      }
    }

    if (isAmb) {
      const bell = track.ambientBells[step];
      if (bell) {
        this._synthFmBell(time, bell[0], stepDur * bell[1], bell[2], 2.0, 1.8, "lead");
      }
    }

    if (isHigh) {
      const cnt = track.counter[step];
      if (cnt) {
        const [notes, durSteps, vel] = cnt;
        for (let i = 0; i < notes.length; i++) {
          this._synthFmBell(time + i * 0.016, notes[i], stepDur * durSteps, vel * 0.50, 2.0, 2.8, "counter");
        }
      }
    }

    if (isAmb) {
      if (s === 0) this._synthKick(time, 0.22, false);
      if (s === 2 || s === 6 || s === 10 || s === 14) {
        this._synthHat(time, s === 6 || s === 14 ? 0.095 : 0.055, false);
      }
      if (s === 15 && bar % 2 === 0) {
        this._synthHat(time, 0.07, false);
      }
      if (s === 5 || s === 13) {
        this._synthMetalClick(time, 520 + (bar % 4) * 85, 0.12);
      }
      if (bar % 2 === 1 && s === 14) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.1, 0.13, 3);
      }
    } else if (isAct) {
      if (s === 0 || s === 3 || s === 8 || s === 10 || (bar % 2 === 1 && s === 14)) {
        this._synthKick(time, s === 0 || s === 8 ? 0.72 : 0.54, true);
      }
      if (s === 4 || s === 12) {
        this._synthSnare(time, 0.48, false);
      }
      if (s === 15) {
        this._synthSnare(time, 0.24, true);
      }
      if (s === 2 || s === 7 || s === 13) {
        this._synthMetalClick(time, 560 + ((s + bar) % 5) * 95, 0.19);
      }
      if (s % 2 === 0) {
        this._synthHat(time, s % 4 === 2 ? 0.19 : 0.11, s === 14 && bar % 2 === 0);
      }
      if (s === 11 && bar % 2 === 1) {
        this._synthHat(time, 0.15, false);
        this._synthHat(time + stepDur * 0.5, 0.12, false);
      }
      if (s === 7 && bar % 2 === 0) {
        this._synthGlitch(time, ch.root + 24, stepDur * 0.95, 0.21, 3);
      }
      if ((bar === 1 || bar === 5) && s === 14) {
        this._synthGlitch(time, ch.root + 27, stepDur * 1.5, 0.25, 3);
      }
      if ((bar === 3 || bar === 7) && s === 13) {
        this._synthGlitch(time, ch.root + 31, stepDur * 2.2, 0.29, 4);
      }
    } else {
      if (s === 0 || s === 3 || s === 6 || s === 8 || s === 10 || s === 12 || s === 14) {
        this._synthKick(time, s === 0 || s === 8 || s === 12 ? 0.80 : 0.58, true);
      }
      if (s === 4 || s === 12) {
        this._synthSnare(time, 0.60, false);
      }
      if (s === 7 || s === 15) {
        this._synthSnare(time, 0.28, true);
        this._synthSnare(time + stepDur * 0.5, 0.22, true);
      }
      if (s === 2 || s === 5 || s === 9 || s === 13 || s === 14) {
        this._synthMetalClick(time, 600 + ((s + bar * 2) % 6) * 115, 0.24);
      }
      this._synthHat(time, s % 4 === 2 ? 0.23 : 0.13, s === 10);
      if (s === 6 || s === 14) {
        this._synthHat(time + stepDur * 0.5, 0.18, false);
      }
      if (s === 7 && bar % 2 === 1) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.0, 0.26, 3);
      }
      if ((bar === 1 || bar === 5) && s === 14) {
        this._synthGlitch(time, ch.root + 27, stepDur * 1.6, 0.30, 4);
      }
      if (bar === 3 && (s === 12 || s === 14)) {
        this._synthGlitch(time, ch.root + 31, stepDur * 1.5, 0.32, 4);
      }
      if (bar === 7 && s >= 12 && s % 2 === 0) {
        this._synthSnare(time, 0.45, true);
        this._synthGlitch(time, 60 + (s - 12) * 3, stepDur * 1.2, 0.35, 4);
      }
    }
  }

  // =========================================================================
  // TRACK 4: ACT IV // FROST FEN (5/4 — 20 steps/bar, 3+2 Iron-Peat March)
  // =========================================================================
  _playAct4Step(track, step, time, stepDur, justEscalated) {
    const spb = track.stepsPerBar || 20;
    const bar = Math.floor(step / spb);
    const s = step % spb;
    const ch = track.barChords[bar];
    const lvl = this.intensity;
    const isAmb = lvl === "ambient";
    const isAct = lvl === "action";
    const isHigh = lvl === "high";

    if (justEscalated) {
      this._synthGlitch(time, ch.root + 36, stepDur * 2.2, 0.36, 4);
    }

    if (s === 0) {
      const padVol = isAmb ? 0.23 : isAct ? 0.16 : 0.14;
      const padCut = isAmb ? 940 : isAct ? 1300 : 1680;
      this._synthPad(time, ch.pad, stepDur * spb, padVol, padCut, isHigh ? stepDur : 0);
    }

    if (isAmb) {
      if (s === 0 || s === 6 || s === 12 || s === 16) {
        const note = ch.seq[(Math.floor(s / 4) + bar) % ch.seq.length] + 12;
        this._synthGlassPluck(time, note, stepDur * 2.6, 0.18, 2.0, "arp");
      }
    } else if (isAct) {
      if (s !== 4 && s !== 11 && s !== 15 && s !== 19) {
        const note = ch.seq[(s + bar) % ch.seq.length];
        const accent = s === 0 || s === 3 || s === 6 || s === 10 || s === 12 || s === 16;
        const cut = accent ? 1320 : 740;
        const vel = accent ? 0.28 : 0.17;
        const stutter = s === 18 && bar % 2 === 1 ? 2 : 1;
        this._synthFrostSeq(time, note, stepDur * 0.90, vel, cut, stutter);
      }
    } else {
      const note = ch.seq[(s + bar * 2) % ch.seq.length];
      const accent = s === 0 || s === 3 || s === 6 || s === 8 || s === 12 || s === 16 || s === 18;
      const cut = accent ? 1760 : 980;
      const vel = accent ? 0.30 : 0.19;
      const stutter = s === 6 || s === 18 ? 3 : ((s === 10 && bar % 2 === 0) || (s === 14 && bar % 2 === 1)) ? 2 : 1;
      this._synthFrostSeq(time, note, stepDur * 0.85, vel, cut, stutter);
    }

    if (isAmb) {
      if (s === 0) {
        this._synthSubPulse(time, ch.root, stepDur * 11.0, 0.22);
      } else if (s === 12 && bar % 2 === 1) {
        this._synthSubPulse(time, ch.root, stepDur * 6.0, 0.16);
      }
    } else if (isAct) {
      if (s === 0 || s === 10 || s === 12) {
        this._synthSubPulse(time, ch.root, stepDur * (s === 10 ? 2.0 : 4.2), 0.27);
      }
    } else {
      if (s === 0 || s === 6 || s === 10 || s === 12 || s === 16) {
        this._synthSubPulse(time, ch.root, stepDur * 2.2, 0.30);
      }
    }

    if (isAmb) {
      const bell = track.ambientBells[step];
      if (bell) {
        this._synthFmBell(time, bell[0], stepDur * bell[1], bell[2], 2.0, 1.7, "lead");
      }
    }

    if (isHigh) {
      const cnt = track.counter[step];
      if (cnt) {
        const [notes, durSteps, vel] = cnt;
        for (let i = 0; i < notes.length; i++) {
          this._synthFmBell(time + i * 0.016, notes[i], stepDur * durSteps, vel * 0.49, 2.0, 2.7, "counter");
        }
      }
    }

    if (isAmb) {
      if (s === 0) this._synthKick(time, 0.22, false);
      if (s === 12 && bar % 2 === 1) this._synthKick(time, 0.15, false);
      if (s === 2 || s === 6 || s === 10 || s === 14 || s === 18) {
        this._synthHat(time, s === 6 || s === 14 ? 0.095 : 0.055, false);
      }
      if (s === 19 && bar % 2 === 1) {
        this._synthHat(time, 0.07, false);
      }
      if (s === 4 || s === 16) {
        this._synthMetalClick(time, 540 + (bar % 4) * 90, 0.12);
      }
      if (bar % 2 === 1 && s === 18) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.1, 0.13, 3);
      }
    } else if (isAct) {
      if (s === 0 || s === 3 || s === 8 || s === 10 || s === 16 || (bar % 2 === 1 && s === 18)) {
        this._synthKick(time, s === 0 || s === 8 || s === 16 ? 0.72 : 0.54, true);
      }
      if (s === 4 || s === 12) {
        this._synthSnare(time, 0.48, false);
      }
      if (s === 19) {
        this._synthSnare(time, 0.25, true);
      }
      if (s === 2 || s === 7 || s === 14 || s === 17) {
        this._synthMetalClick(time, 580 + ((s + bar) % 5) * 95, 0.19);
      }
      if (s % 2 === 0) {
        this._synthHat(time, s % 4 === 2 ? 0.19 : 0.11, s === 18 && bar % 2 === 0);
      }
      if (s === 11 && bar % 2 === 1) {
        this._synthHat(time, 0.15, false);
        this._synthHat(time + stepDur * 0.5, 0.12, false);
      }
      if (s === 9 && bar % 2 === 0) {
        this._synthGlitch(time, ch.root + 24, stepDur * 0.95, 0.21, 3);
      }
      if ((bar === 1 || bar === 5) && s === 18) {
        this._synthGlitch(time, ch.root + 28, stepDur * 1.5, 0.25, 3);
      }
      if ((bar === 3 || bar === 7) && s === 17) {
        this._synthGlitch(time, ch.root + 31, stepDur * 2.2, 0.29, 4);
      }
    } else {
      if (s === 0 || s === 3 || s === 6 || s === 8 || s === 10 || s === 12 || s === 16 || s === 18) {
        this._synthKick(time, s === 0 || s === 8 || s === 16 ? 0.80 : 0.58, true);
      }
      if (s === 4 || s === 12) {
        this._synthSnare(time, 0.60, false);
      }
      if (s === 7 || s === 15 || s === 19) {
        this._synthSnare(time, 0.27, true);
        this._synthSnare(time + stepDur * 0.5, 0.21, true);
      }
      if (s === 2 || s === 5 || s === 9 || s === 13 || s === 17 || s === 18) {
        this._synthMetalClick(time, 620 + ((s + bar * 2) % 6) * 115, 0.24);
      }
      this._synthHat(time, s % 4 === 2 ? 0.23 : 0.13, s === 10 || s === 18);
      if (s === 6 || s === 14) {
        this._synthHat(time + stepDur * 0.5, 0.18, false);
      }
      if (s === 9 && bar % 2 === 1) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.0, 0.26, 3);
      }
      if ((bar === 1 || bar === 5) && s === 18) {
        this._synthGlitch(time, ch.root + 28, stepDur * 1.6, 0.30, 4);
      }
      if (bar === 3 && (s === 16 || s === 18)) {
        this._synthGlitch(time, ch.root + 31, stepDur * 1.5, 0.32, 4);
      }
      if (bar === 7 && s >= 14 && s % 2 === 0) {
        this._synthSnare(time, 0.45, true);
        this._synthGlitch(time, 62 + (s - 14) * 2, stepDur * 1.2, 0.35, 4);
      }
    }
  }

  // =========================================================================
  // TRACK 5: ACT V // FROST LOOM (5/4 — 20 steps/bar, 2+3 Mirror Clockwork, No Bass)
  // =========================================================================
  _playAct5Step(track, step, time, stepDur, justEscalated) {
    const spb = track.stepsPerBar || 20;
    const bar = Math.floor(step / spb);
    const s = step % spb;
    const ch = track.barChords[bar];
    const lvl = this.intensity;
    const isAmb = lvl === "ambient";
    const isAct = lvl === "action";
    const isHigh = lvl === "high";

    if (justEscalated) {
      this._synthGlitch(time, ch.root + 31, stepDur * 2.0, 0.35, 4);
    }

    if (s === 0) {
      const padVol = isAmb ? 0.22 : isAct ? 0.15 : 0.13;
      const padCut = isAmb ? 1080 : isAct ? 1460 : 1820;
      this._synthPad(time, ch.pad, stepDur * spb, padVol, padCut, isHigh ? stepDur : 0);
    }

    if (isAmb) {
      if (s % 4 === 0 || (bar % 2 === 1 && s === 14)) {
        const note = ch.glass[(Math.floor(s / 4) + bar) % ch.glass.length];
        this._synthGlassPluck(time, note, stepDur * 2.5, 0.21, 2.5, "arp");
      }
    } else if (isAct) {
      if (s !== 5 && s !== 11 && s !== 17) {
        const note = ch.pulse[(s + bar) % ch.pulse.length];
        const isAccent = s === 0 || s === 3 || s === 6 || s === 8 || s === 12 || s === 15 || s === 18;
        const cutoff = isAccent ? 1480 : 860;
        const vel = isAccent ? 0.28 : 0.17;
        const stutter = s === 19 && bar % 2 === 1 ? 2 : 1;
        this._synthLoomPulse(time, note, stepDur * 0.90, vel, cutoff, stutter);
      }
      if ((s === 8 && bar % 2 === 0) || (s === 14 && bar % 2 === 1)) {
        const gNote = ch.glass[(Math.floor(s / 4) + bar) % ch.glass.length];
        this._synthGlassPluck(time, gNote, stepDur * 1.9, 0.18, 2.5, "arp");
      }
    } else {
      const note = ch.pulse[(s + bar * 2) % ch.pulse.length];
      const isAccent = s % 4 === 0 || s === 6 || s === 14 || s === 18;
      const cutoff = isAccent ? 1940 : 1120;
      const vel = isAccent ? 0.31 : 0.20;
      const stutter = s === 6 || s === 18 ? 3 : ((s === 11 && bar % 2 === 1) || (s === 15 && bar % 2 === 0)) ? 2 : 1;
      this._synthLoomPulse(time, note, stepDur * 0.85, vel, cutoff, stutter);

      if (s === 3 || s === 8 || s === 13 || s === 18) {
        const gNote = ch.glass[(Math.floor(s / 4) + bar) % ch.glass.length];
        this._synthGlassPluck(time, gNote, stepDur * 1.35, 0.21, 2.5, "arp");
      }
    }

    if (isAmb) {
      const bell = track.ambientBells[step];
      if (bell) {
        this._synthFmBell(time, bell[0], stepDur * bell[1], bell[2], 2.5, 1.8, "lead");
      }
    } else if (isAct) {
      const sig = track.signals[step];
      if (sig) {
        this._synthGlassPluck(time, sig[0], stepDur * sig[1], sig[2], 2.0, "lead");
      }
    }

    if (isHigh) {
      const cnt = track.counter[step];
      if (cnt) {
        const [notes, durSteps, vel] = cnt;
        for (let i = 0; i < notes.length; i++) {
          this._synthFmBell(time + i * 0.015, notes[i], stepDur * durSteps, vel * 0.48, 2.5, 2.6, "counter");
        }
      }
    }

    if (isAmb) {
      if (s === 0) this._synthKick(time, 0.22, false);
      if (s === 3 || s === 8 || s === 11 || s === 16 || s === 19) {
        this._synthMetalClick(time, 620 + s * 22, 0.13);
      }
      if (s === 6 || s === 10 || s === 14 || s === 18) {
        this._synthHat(time, 0.075, false);
      }
      if (bar % 2 === 1 && s === 18) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.1, 0.13, 3);
      }
    } else if (isAct) {
      if (s === 0 || s === 6 || s === 8 || s === 14 || s === 17 || (bar % 2 === 1 && s === 19)) {
        this._synthKick(time, s === 0 || s === 8 ? 0.68 : 0.52, false);
      }
      if (s === 4 || s === 12) {
        this._synthSnare(time, 0.45, false);
      }
      if ((s === 16 && bar % 2 === 0) || (s === 19 && bar % 2 === 1)) {
        this._synthSnare(time, 0.24, true);
      }
      if (s === 3 || s === 7 || s === 10 || s === 15 || s === 18) {
        this._synthMetalClick(time, 700 + ((s + bar * 2) % 6) * 95, 0.18);
      }
      if (s % 2 === 0) {
        this._synthHat(time, s % 4 === 2 ? 0.19 : 0.10, s === 10 && bar % 2 === 0);
      }
      if (s === 15 && bar % 2 === 1) {
        this._synthHat(time, 0.14, false);
        this._synthHat(time + stepDur * 0.5, 0.12, false);
      }
      if (s === 7 && bar % 2 === 0) {
        this._synthGlitch(time, ch.root + 24, stepDur * 0.9, 0.19, 3);
      }
      if ((bar === 1 || bar === 5) && s === 18) {
        this._synthGlitch(time, ch.root + 28, stepDur * 1.5, 0.23, 3);
      }
      if ((bar === 3 || bar === 7) && s === 17) {
        this._synthGlitch(time, ch.root + 31, stepDur * 2.1, 0.27, 4);
      }
    } else {
      if (s === 0 || s === 4 || s === 6 || s === 8 || s === 11 || s === 14 || s === 16 || s === 18) {
        this._synthKick(time, s === 0 || s === 8 || s === 16 ? 0.78 : 0.56, true);
      }
      if (s === 4 || s === 12) {
        this._synthSnare(time, 0.58, false);
      }
      if (s === 7 || s === 15 || s === 19) {
        this._synthSnare(time, 0.28, true);
        this._synthSnare(time + stepDur * 0.5, 0.22, true);
      }
      if (s === 2 || s === 5 || s === 8 || s === 11 || s === 14 || s === 17 || s === 19) {
        this._synthMetalClick(time, 740 + ((s + bar * 3) % 6) * 120, 0.23);
      }
      this._synthHat(time, s % 4 === 2 ? 0.23 : 0.12, s === 10 || s === 18);
      if (s === 6 || s === 14) {
        this._synthHat(time + stepDur * 0.5, 0.18, false);
      }
      if (s === 7 && bar % 2 === 1) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.0, 0.25, 3);
      }
      if ((bar === 1 || bar === 5) && s === 18) {
        this._synthGlitch(time, ch.root + 28, stepDur * 1.6, 0.29, 4);
      }
      if (bar === 3 && (s === 16 || s === 18)) {
        this._synthGlitch(time, ch.root + 31, stepDur * 1.5, 0.31, 4);
      }
      if (bar === 7 && s >= 14 && s % 2 === 0) {
        this._synthSnare(time, 0.44, true);
        this._synthGlitch(time, 63 + (s - 14) * 2, stepDur * 1.2, 0.34, 4);
      }
    }
  }

  // =========================================================================
  // TRACK 6: ACT VI // TWIN HEARTH (5/4 — 20 steps/bar, Twin 5/8+5/8 Anvil)
  // =========================================================================
  _playAct6Step(track, step, time, stepDur, justEscalated) {
    const spb = track.stepsPerBar || 20;
    const bar = Math.floor(step / spb);
    const s = step % spb;
    const ch = track.barChords[bar];
    const lvl = this.intensity;
    const isAmb = lvl === "ambient";
    const isAct = lvl === "action";
    const isHigh = lvl === "high";

    if (justEscalated) {
      this._synthGlitch(time, ch.root + 36, stepDur * 2.2, 0.36, 4);
      this._synthAnvilHit(time, 360, 0.28);
    }

    if (s === 0) {
      const padVol = isAmb ? 0.23 : isAct ? 0.16 : 0.14;
      const padCut = isAmb ? 920 : isAct ? 1280 : 1660;
      this._synthPad(time, ch.pad, stepDur * spb, padVol, padCut, isHigh ? stepDur : 0);
    }

    if (isAmb) {
      if (s === 0 || s === 6 || s === 10 || s === 16) {
        const note = ch.seq[(Math.floor(s / 3) + bar) % ch.seq.length] + 12;
        this._synthGlassPluck(time, note, stepDur * 2.5, 0.17, 2.0, "arp");
      }
    } else if (isAct) {
      if (s !== 4 && s !== 9 && s !== 14 && s !== 19) {
        const note = ch.seq[(s + bar) % ch.seq.length];
        const accent = s === 0 || s === 3 || s === 6 || s === 10 || s === 13 || s === 16;
        const cut = accent ? 1280 : 700;
        const vel = accent ? 0.28 : 0.17;
        const stutter = s === 18 && bar % 2 === 1 ? 2 : 1;
        this._synthForgeSeq(time, note, stepDur * 0.90, vel, cut, stutter);
      }
    } else {
      const note = ch.seq[(s + bar * 2) % ch.seq.length];
      const accent = s === 0 || s === 3 || s === 6 || s === 10 || s === 13 || s === 16 || s === 18;
      const cut = accent ? 1720 : 940;
      const vel = accent ? 0.30 : 0.19;
      const stutter = s === 6 || s === 16 ? 3 : ((s === 10 && bar % 2 === 0) || (s === 18 && bar % 2 === 1)) ? 2 : 1;
      this._synthForgeSeq(time, note, stepDur * 0.85, vel, cut, stutter);
    }

    if (isAmb) {
      if (s === 0) {
        this._synthSubPulse(time, ch.root, stepDur * 9.5, 0.22);
      } else if (s === 10 && bar % 2 === 1) {
        this._synthSubPulse(time, ch.root, stepDur * 7.5, 0.17);
      }
    } else if (isAct) {
      if (s === 0 || s === 6 || s === 10 || s === 16) {
        const heavy = s === 0 || s === 10;
        this._synthSubPulse(time, ch.root, stepDur * (heavy ? 4.2 : 2.4), heavy ? 0.28 : 0.23);
      }
    } else {
      if (s === 0 || s === 3 || s === 6 || s === 10 || s === 13 || s === 16 || s === 18) {
        this._synthSubPulse(time, ch.root, stepDur * 2.1, 0.30);
      }
    }

    if (isAmb) {
      const bell = track.ambientBells[step];
      if (bell) {
        this._synthFmBell(time, bell[0], stepDur * bell[1], bell[2], 2.0, 1.8, "lead");
      }
    }

    if (isHigh) {
      const cnt = track.counter[step];
      if (cnt) {
        const [notes, durSteps, vel] = cnt;
        for (let i = 0; i < notes.length; i++) {
          this._synthFmBell(time + i * 0.016, notes[i], stepDur * durSteps, vel * 0.50, 2.0, 2.8, "counter");
        }
      }
    }

    if (isAmb) {
      if (s === 0) this._synthKick(time, 0.22, false);
      if (s === 10 && bar % 2 === 1) this._synthKick(time, 0.16, false);
      if (s === 2 || s === 6 || s === 10 || s === 14 || s === 18) {
        this._synthHat(time, s === 6 || s === 16 ? 0.09 : 0.055, false);
      }
      if (s === 19 && bar % 2 === 1) {
        this._synthHat(time, 0.07, false);
      }
      if (s === 6) {
        this._synthAnvilHit(time, 330 + (bar % 4) * 18, 0.13);
      } else if (s === 16) {
        this._synthAnvilHit(time, 440 + (bar % 4) * 20, 0.11);
      }
      if (bar % 2 === 1 && s === 18) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.1, 0.13, 3);
      }
    } else if (isAct) {
      if (s === 0 || s === 3 || s === 8 || s === 10 || s === 16 || s === 18) {
        this._synthKick(time, s === 0 || s === 10 ? 0.74 : 0.56, true);
      }
      if (s === 4 || s === 14) {
        this._synthSnare(time, 0.50, false);
      }
      if ((s === 9 && bar % 2 === 0) || s === 19) {
        this._synthSnare(time, 0.25, true);
      }
      if (s === 6) {
        this._synthAnvilHit(time, 330 + (bar % 4) * 22, 0.22);
      } else if (s === 16) {
        this._synthAnvilHit(time, 465 + (bar % 4) * 26, 0.21);
      }
      if (s === 2 || s === 12 || s === 17) {
        this._synthMetalClick(time, 560 + ((s + bar) % 5) * 95, 0.16);
      }
      if (s % 2 === 0) {
        this._synthHat(time, s % 4 === 2 ? 0.19 : 0.11, s === 18 && bar % 2 === 0);
      }
      if (s === 11 && bar % 2 === 1) {
        this._synthHat(time, 0.15, false);
        this._synthHat(time + stepDur * 0.5, 0.12, false);
      }
      if (s === 8 && bar % 2 === 0) {
        this._synthGlitch(time, ch.root + 24, stepDur * 0.95, 0.21, 3);
      }
      if ((bar === 1 || bar === 5) && s === 18) {
        this._synthGlitch(time, ch.root + 28, stepDur * 1.5, 0.25, 3);
      }
      if ((bar === 3 || bar === 7) && s === 17) {
        this._synthGlitch(time, ch.root + 31, stepDur * 2.2, 0.29, 4);
      }
    } else {
      if (s === 0 || s === 3 || s === 6 || s === 8 || s === 10 || s === 13 || s === 16 || s === 18) {
        this._synthKick(time, s === 0 || s === 10 ? 0.82 : 0.60, true);
      }
      if (s === 4 || s === 14) {
        this._synthSnare(time, 0.62, false);
      }
      if (s === 9 || s === 19) {
        this._synthSnare(time, 0.28, true);
        this._synthSnare(time + stepDur * 0.5, 0.22, true);
      }
      if (s === 2) {
        this._synthAnvilHit(time, 310 + (bar % 4) * 18, 0.22);
      } else if (s === 6) {
        this._synthAnvilHit(time, 345 + (bar % 4) * 24, 0.28);
      } else if (s === 12) {
        this._synthAnvilHit(time, 430 + (bar % 4) * 22, 0.22);
      } else if (s === 16) {
        this._synthAnvilHit(time, 485 + (bar % 4) * 28, 0.27);
      }
      if (s === 5 || s === 7 || s === 15 || s === 17) {
        this._synthMetalClick(time, 600 + ((s + bar * 2) % 6) * 110, 0.22);
      }
      this._synthHat(time, s % 4 === 2 ? 0.23 : 0.13, s === 8 || s === 18);
      if (s === 6 || s === 16) {
        this._synthHat(time + stepDur * 0.5, 0.18, false);
      }
      if (s === 8 && bar % 2 === 1) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.0, 0.26, 3);
      }
      if ((bar === 1 || bar === 5) && s === 18) {
        this._synthGlitch(time, ch.root + 28, stepDur * 1.6, 0.30, 4);
      }
      if (bar === 3 && (s === 16 || s === 18)) {
        this._synthGlitch(time, ch.root + 31, stepDur * 1.5, 0.32, 4);
      }
      if (bar === 7 && s >= 14 && s % 2 === 0) {
        this._synthSnare(time, 0.46, true);
        this._synthAnvilHit(time, 420 + (s - 14) * 35, 0.24);
        this._synthGlitch(time, 61 + (s - 14) * 2, stepDur * 1.2, 0.35, 4);
      }
    }
  }

  // =========================================================================
  // TRACK 7: ACT VII // TUONI RIVER (6/8 — 12 steps/bar, Half-Time Noir)
  // =========================================================================
  _playAct7Step(track, step, time, stepDur, justEscalated) {
    const spb = track.stepsPerBar || 12;
    const bar = Math.floor(step / spb);
    const s = step % spb;
    const ch = track.barChords[bar];
    const lvl = this.intensity;
    const isAmb = lvl === "ambient";
    const isAct = lvl === "action";
    const isHigh = lvl === "high";

    if (justEscalated) {
      this._synthGlitch(time, ch.root + 36, stepDur * 2.2, 0.34, 4);
    }

    if (s === 0) {
      const padVol = isAmb ? 0.24 : isAct ? 0.16 : 0.14;
      const padCut = isAmb ? 860 : isAct ? 1240 : 1620;
      this._synthPad(time, ch.pad, stepDur * spb, padVol, padCut, isHigh ? stepDur * 1.5 : 0);
    }

    if (isAmb) {
      if (s === 0 || s === 6 || (bar % 2 === 1 && s === 9)) {
        const note = ch.seq[(Math.floor(s / 3) + bar) % ch.seq.length] + 12;
        this._synthGlassPluck(time, note, stepDur * 2.8, 0.17, 2.0, "arp");
      }
    } else if (isAct) {
      if (s !== 3 && s !== 7 && s !== 11) {
        const note = ch.seq[(s + bar) % ch.seq.length];
        const accent = s === 0 || s === 4 || s === 6 || s === 10;
        const cut = accent ? 1180 : 660;
        const vel = accent ? 0.28 : 0.17;
        const stutter = s === 10 && bar % 2 === 1 ? 2 : 1;
        this._synthRiverSeq(time, note, stepDur * 0.94, vel, cut, stutter);
      }
    } else {
      const note = ch.seq[(s + bar * 2) % ch.seq.length];
      const accent = s === 0 || s === 4 || s === 6 || s === 8 || s === 10;
      const cut = accent ? 1640 : 880;
      const vel = accent ? 0.30 : 0.19;
      const stutter = s === 4 || s === 10 ? 3 : s === 8 && bar % 2 === 0 ? 2 : 1;
      this._synthRiverSeq(time, note, stepDur * 0.88, vel, cut, stutter);
    }

    if (isAmb) {
      if (s === 0) {
        this._synthSubPulse(time, ch.root, stepDur * 9.5, 0.22);
      }
    } else if (isAct) {
      if (s === 0 || s === 8) {
        this._synthSubPulse(time, ch.root, stepDur * (s === 0 ? 5.2 : 3.2), s === 0 ? 0.29 : 0.23);
      }
    } else {
      if (s === 0 || s === 4 || s === 8 || s === 10) {
        this._synthSubPulse(time, ch.root, stepDur * (s === 0 ? 3.2 : 1.9), s === 0 || s === 8 ? 0.30 : 0.24);
      }
    }

    if (isAmb) {
      const bell = track.ambientBells[step];
      if (bell) {
        this._synthFmBell(time, bell[0], stepDur * bell[1], bell[2], 2.0, 1.6, "lead");
      }
    }

    if (isHigh) {
      const cnt = track.counter[step];
      if (cnt) {
        const [notes, durSteps, vel] = cnt;
        for (let i = 0; i < notes.length; i++) {
          this._synthFmBell(time + i * 0.018, notes[i], stepDur * durSteps, vel * 0.49, 2.0, 2.6, "counter");
        }
      }
    }

    if (isAmb) {
      if (s === 0) this._synthKick(time, 0.23, false);
      if (s === 2 || s === 4 || s === 8 || s === 10) {
        this._synthHat(time, s === 4 || s === 10 ? 0.085 : 0.05, false);
      }
      if (s === 9) {
        this._synthMetalClick(time, 490 + (bar % 4) * 75, 0.12);
      }
      if (bar % 2 === 1 && s === 10) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.1, 0.12, 3);
      }
    } else if (isAct) {
      if (s === 0 || s === 4 || (bar % 2 === 1 && s === 10)) {
        this._synthKick(time, s === 0 ? 0.76 : 0.56, true);
      }
      if (s === 6) {
        this._synthSnare(time, 0.52, false);
      }
      if (s === 11 || (bar % 2 === 1 && s === 3)) {
        this._synthSnare(time, 0.24, true);
      }
      if (s === 3 || s === 9) {
        this._synthMetalClick(time, 520 + ((s + bar) % 5) * 85, 0.18);
      }
      if (s % 2 === 0) {
        this._synthHat(time, s === 2 || s === 8 ? 0.17 : 0.11, s === 10 && bar % 2 === 0);
      }
      if (s === 9 && bar % 2 === 1) {
        this._synthHat(time, 0.14, false);
        this._synthHat(time + stepDur * 0.5, 0.11, false);
      }
      if (s === 5 && bar % 2 === 0) {
        this._synthGlitch(time, ch.root + 24, stepDur * 0.9, 0.20, 3);
      }
      if ((bar === 1 || bar === 5) && s === 10) {
        this._synthGlitch(time, ch.root + 27, stepDur * 1.4, 0.24, 3);
      }
      if ((bar === 3 || bar === 7) && s === 9) {
        this._synthGlitch(time, ch.root + 31, stepDur * 2.0, 0.28, 4);
      }
    } else {
      if (s === 0 || s === 2 || s === 4 || s === 8 || s === 10) {
        this._synthKick(time, s === 0 || s === 8 ? 0.82 : 0.58, true);
      }
      if (s === 6) {
        this._synthSnare(time, 0.62, false);
      }
      if (s === 5 || s === 11) {
        this._synthSnare(time, 0.27, true);
        this._synthSnare(time + stepDur * 0.5, 0.21, true);
      }
      if (s === 1 || s === 3 || s === 7 || s === 9 || s === 10) {
        this._synthMetalClick(time, 560 + ((s + bar * 2) % 6) * 105, 0.23);
      }
      this._synthHat(time, s % 2 === 0 ? 0.21 : 0.12, s === 4 || s === 10);
      if (s === 4 || s === 10) {
        this._synthHat(time + stepDur * 0.5, 0.17, false);
      }
      if (s === 5 && bar % 2 === 1) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.0, 0.26, 3);
      }
      if ((bar === 1 || bar === 5) && s === 10) {
        this._synthGlitch(time, ch.root + 27, stepDur * 1.5, 0.30, 4);
      }
      if (bar === 3 && (s === 8 || s === 10)) {
        this._synthGlitch(time, ch.root + 31, stepDur * 1.4, 0.32, 4);
      }
      if (bar === 7 && s >= 8 && s % 2 === 0) {
        this._synthSnare(time, 0.45, true);
        this._synthGlitch(time, 58 + (s - 8) * 3, stepDur * 1.2, 0.35, 4);
      }
    }
  }

  // =========================================================================
  // TRACK 8: ACT VIII // ABYSSAL PIKE (5/4 — 20 steps/bar, Tritone Glitch)
  // =========================================================================
  _playAct8Step(track, step, time, stepDur, justEscalated) {
    const spb = track.stepsPerBar || 20;
    const bar = Math.floor(step / spb);
    const s = step % spb;
    const ch = track.barChords[bar];
    const lvl = this.intensity;
    const isAmb = lvl === "ambient";
    const isAct = lvl === "action";
    const isHigh = lvl === "high";

    if (justEscalated) {
      this._synthGlitch(time, ch.root + 30, stepDur * 2.4, 0.38, 5);
    }

    if (s === 0) {
      const padVol = isAmb ? 0.22 : isAct ? 0.15 : 0.13;
      const padCut = isAmb ? 940 : isAct ? 1320 : 1720;
      this._synthPad(time, ch.pad, stepDur * spb, padVol, padCut, isHigh ? stepDur : 0);
    }

    if (isAmb) {
      if (s === 0 || s === 6 || s === 12 || s === 16) {
        const note = ch.seq[(Math.floor(s / 3) + bar) % ch.seq.length] + 12;
        this._synthGlassPluck(time, note, stepDur * 2.4, 0.18, 2.5, "arp");
      }
    } else if (isAct) {
      if (s !== 5 && s !== 11 && s !== 15 && s !== 19) {
        const note = ch.seq[(s + bar) % ch.seq.length];
        const accent = s === 0 || s === 3 || s === 6 || s === 9 || s === 12 || s === 16;
        const cut = accent ? 1360 : 720;
        const vel = accent ? 0.28 : 0.17;
        const stutter = s === 18 ? 2 : (s === 9 && bar % 2 === 1 ? 2 : 1);
        this._synthAbyssSeq(time, note, stepDur * 0.90, vel, cut, stutter);
      }
    } else {
      const note = ch.seq[(s + bar * 2) % ch.seq.length];
      const accent = s === 0 || s === 3 || s === 6 || s === 9 || s === 12 || s === 16 || s === 18;
      const cut = accent ? 1820 : 960;
      const vel = accent ? 0.30 : 0.19;
      const stutter = s === 6 || s === 14 || s === 18 ? 3 : (s === 9 || s === 16 ? 2 : 1);
      this._synthAbyssSeq(time, note, stepDur * 0.84, vel, cut, stutter);
    }

    if (isAmb) {
      if (s === 0) {
        this._synthSubPulse(time, ch.root, stepDur * 10.0, 0.22);
      } else if (s === 12 && bar % 2 === 1) {
        this._synthSubPulse(time, ch.root, stepDur * 5.5, 0.16);
      }
    } else if (isAct) {
      if (s === 0 || s === 12 || s === 16) {
        this._synthSubPulse(time, ch.root, stepDur * (s === 0 ? 5.0 : 2.8), s === 0 || s === 12 ? 0.28 : 0.23);
      }
    } else {
      if (s === 0 || s === 4 || s === 8 || s === 12 || s === 16 || s === 18) {
        this._synthSubPulse(time, ch.root, stepDur * 2.0, s === 0 || s === 12 ? 0.30 : 0.25);
      }
    }

    if (isAmb) {
      const bell = track.ambientBells[step];
      if (bell) {
        this._synthFmBell(time, bell[0], stepDur * bell[1], bell[2], 2.0, 1.8, "lead");
      }
    }

    if (isHigh) {
      const cnt = track.counter[step];
      if (cnt) {
        const [notes, durSteps, vel] = cnt;
        for (let i = 0; i < notes.length; i++) {
          this._synthFmBell(time + i * 0.015, notes[i], stepDur * durSteps, vel * 0.50, 2.0, 2.8, "counter");
        }
      }
    }

    if (isAmb) {
      if (s === 0) this._synthKick(time, 0.22, false);
      if (s === 12 && bar % 2 === 1) this._synthKick(time, 0.16, false);
      if (s === 2 || s === 6 || s === 10 || s === 14 || s === 18) {
        this._synthHat(time, s === 6 || s === 14 ? 0.095 : 0.055, false);
      }
      if (s === 4 || s === 11 || s === 17) {
        this._synthMetalClick(time, 590 + ((s + bar) % 5) * 90, 0.14);
      }
      if (s === 9 && bar % 2 === 0) {
        this._synthGlitch(time, ch.root + 18, stepDur * 0.85, 0.14, 3);
      }
      if (bar % 2 === 1 && s === 18) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.1, 0.16, 4);
      }
    } else if (isAct) {
      if (s === 0 || s === 3 || s === 8 || s === 12 || s === 16 || (bar % 2 === 1 && s === 18)) {
        this._synthKick(time, s === 0 || s === 12 ? 0.74 : 0.55, true);
      }
      if (s === 6 || s === 14) {
        this._synthSnare(time, 0.50, false);
      }
      if (s === 11 || s === 19) {
        this._synthSnare(time, 0.26, true);
      }
      if (s === 2 || s === 5 || s === 9 || s === 13 || s === 17) {
        this._synthMetalClick(time, 610 + ((s + bar * 2) % 6) * 100, 0.20);
      }
      if (s % 2 === 0) {
        this._synthHat(time, s % 4 === 2 ? 0.20 : 0.11, s === 10 || (s === 18 && bar % 2 === 0));
      }
      if (s === 15 && bar % 2 === 1) {
        this._synthHat(time, 0.15, false);
        this._synthHat(time + stepDur * 0.5, 0.12, false);
      }
      if (s === 4 && bar % 2 === 1) {
        this._synthGlitch(time, ch.root + 18, stepDur * 0.85, 0.22, 3);
      }
      if (s === 10 && bar % 2 === 0) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.0, 0.24, 4);
      }
      if ((bar === 1 || bar === 5) && s === 18) {
        this._synthGlitch(time, ch.root + 30, stepDur * 1.4, 0.28, 4);
      }
      if ((bar === 3 || bar === 7) && s === 17) {
        this._synthGlitch(time, ch.root + 30, stepDur * 2.1, 0.31, 5);
      }
    } else {
      if (s === 0 || s === 3 || s === 8 || s === 10 || s === 12 || s === 16 || s === 18) {
        this._synthKick(time, s === 0 || s === 12 ? 0.82 : 0.60, true);
      }
      if (s === 6 || s === 14) {
        this._synthSnare(time, 0.62, false);
      }
      if (s === 5 || s === 11 || s === 19) {
        this._synthSnare(time, 0.28, true);
        this._synthSnare(time + stepDur * 0.5, 0.22, true);
      }
      if (s === 2 || s === 4 || s === 7 || s === 9 || s === 13 || s === 15 || s === 17) {
        this._synthMetalClick(time, 640 + ((s + bar * 3) % 6) * 115, 0.25);
      }
      this._synthHat(time, s % 4 === 2 ? 0.23 : 0.13, s === 10 || s === 18);
      if (s === 6 || s === 14 || s === 18) {
        this._synthHat(time + stepDur * 0.5, 0.18, false);
      }
      if (s === 4 || (s === 10 && bar % 2 === 1)) {
        this._synthGlitch(time, ch.root + 18, stepDur * 0.9, 0.27, 4);
      }
      if (s === 13 && bar % 2 === 0) {
        this._synthGlitch(time, ch.root + 24, stepDur * 0.95, 0.28, 4);
      }
      if ((bar === 1 || bar === 5) && s === 18) {
        this._synthGlitch(time, ch.root + 30, stepDur * 1.5, 0.32, 5);
      }
      if (bar === 3 && (s === 16 || s === 18)) {
        this._synthGlitch(time, ch.root + 30, stepDur * 1.4, 0.34, 5);
      }
      if (bar === 7 && s >= 14 && s % 2 === 0) {
        this._synthSnare(time, 0.46, true);
        this._synthGlitch(time, 59 + (s - 14) * 2, stepDur * 1.2, 0.36, 5);
      }
    }
  }

  // =========================================================================
  // TRACK 9: ACT IX // THE BROKEN SAMPO (4/4 — 16 steps/bar, Climax Monolith)
  // =========================================================================
  _playAct9Step(track, step, time, stepDur, justEscalated) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const ch = track.barChords[bar];
    const lvl = this.intensity;
    const isAmb = lvl === "ambient";
    const isAct = lvl === "action";
    const isHigh = lvl === "high";

    if (justEscalated) {
      this._synthGlitch(time, ch.root + 36, stepDur * 2.2, 0.38, 4);
      this._synthAnvilHit(time, 390, 0.28);
    }

    if (s === 0) {
      const padVol = isAmb ? 0.23 : isAct ? 0.16 : 0.14;
      const padCut = isAmb ? 960 : isAct ? 1360 : 1760;
      this._synthPad(time, ch.pad, stepDur * 16, padVol, padCut, isHigh ? stepDur : 0);
    }

    if (isAmb) {
      if (s === 0 || s === 6 || s === 11) {
        const note = ch.seq[(Math.floor(s / 3) + bar) % ch.seq.length] + 12;
        this._synthGlassPluck(time, note, stepDur * 2.6, 0.18, 2.5, "arp");
      }
    } else if (isAct) {
      if (s !== 4 && s !== 9 && s !== 15) {
        const note = ch.seq[(s + bar) % ch.seq.length];
        const accent = s === 0 || s === 3 || s === 6 || s === 10 || s === 12;
        const cut = accent ? 1380 : 760;
        const vel = accent ? 0.28 : 0.17;
        const stutter = s === 14 && bar % 2 === 1 ? 2 : 1;
        this._synthSampoSeq(time, note, stepDur * 0.90, vel, cut, stutter);
      }
    } else {
      const note = ch.seq[(s + bar * 2) % ch.seq.length];
      const accent = s % 4 === 0 || s === 6 || s === 10 || s === 14;
      const cut = accent ? 1860 : 1000;
      const vel = accent ? 0.30 : 0.19;
      const stutter = s === 6 || s === 14 ? 3 : ((s === 10 && bar % 2 === 0) || (s === 3 && bar % 2 === 1)) ? 2 : 1;
      this._synthSampoSeq(time, note, stepDur * 0.84, vel, cut, stutter);
    }

    if (isAmb) {
      if (s === 0) {
        this._synthSubPulse(time, ch.root, stepDur * 10.0, 0.22);
      }
    } else if (isAct) {
      if (s === 0 || s === 6 || s === 10) {
        this._synthSubPulse(time, ch.root, stepDur * (s === 6 ? 2.6 : 4.2), s === 0 ? 0.28 : 0.24);
      }
    } else {
      if (s === 0 || s === 3 || s === 6 || s === 10 || s === 14) {
        this._synthSubPulse(time, ch.root, stepDur * 2.0, s === 0 || s === 10 ? 0.30 : 0.26);
      }
    }

    if (isAmb) {
      const bell = track.ambientBells[step];
      if (bell) {
        this._synthFmBell(time, bell[0], stepDur * bell[1], bell[2], 2.5, 1.8, "lead");
      }
    }

    if (isHigh) {
      const cnt = track.counter[step];
      if (cnt) {
        const [notes, durSteps, vel] = cnt;
        for (let i = 0; i < notes.length; i++) {
          this._synthFmBell(time + i * 0.014, notes[i], stepDur * durSteps, vel * 0.52, 2.0, 2.9, "counter");
        }
      }
    }

    if (isAmb) {
      if (s === 0) this._synthKick(time, 0.23, false);
      if (s === 2 || s === 6 || s === 10 || s === 14) {
        this._synthHat(time, s === 6 || s === 14 ? 0.095 : 0.055, false);
      }
      if (s === 15 && bar % 2 === 0) {
        this._synthHat(time, 0.07, false);
      }
      if (s === 5 || s === 13) {
        this._synthMetalClick(time, 560 + (bar % 4) * 90, 0.13);
      }
      if (s === 10 && bar % 2 === 0) {
        this._synthAnvilHit(time, 340 + (bar % 4) * 20, 0.11);
      }
      if (bar % 2 === 1 && s === 14) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.1, 0.14, 3);
      }
    } else if (isAct) {
      if (s === 0 || s === 3 || s === 6 || s === 10 || (bar % 2 === 1 && s === 14)) {
        this._synthKick(time, s === 0 || s === 10 ? 0.74 : 0.56, true);
      }
      if (s === 4 || s === 12) {
        this._synthSnare(time, 0.50, false);
      }
      if (s === 15) {
        this._synthSnare(time, 0.25, true);
      } else if (s === 7 && bar % 2 === 1) {
        this._synthSnare(time, 0.20, true);
      }
      if (s === 6) {
        this._synthAnvilHit(time, 340 + (bar % 4) * 24, 0.20);
      } else if (s === 14 && bar % 2 === 1) {
        this._synthAnvilHit(time, 460 + (bar % 4) * 24, 0.18);
      }
      if (s === 2 || s === 9 || s === 13) {
        this._synthMetalClick(time, 580 + ((s + bar) % 5) * 95, 0.19);
      }
      if (s % 2 === 0) {
        this._synthHat(time, s % 4 === 2 ? 0.20 : 0.11, s === 14 && bar % 2 === 0);
      }
      if (s === 11 && bar % 2 === 1) {
        this._synthHat(time, 0.15, false);
        this._synthHat(time + stepDur * 0.5, 0.12, false);
      }
      if (s === 7 && bar % 2 === 0) {
        this._synthGlitch(time, ch.root + 24, stepDur * 0.95, 0.22, 3);
      }
      if ((bar === 1 || bar === 5) && s === 14) {
        this._synthGlitch(time, ch.root + 27, stepDur * 1.5, 0.26, 3);
      }
      if ((bar === 3 || bar === 7) && s === 13) {
        this._synthGlitch(time, ch.root + 31, stepDur * 2.2, 0.30, 4);
      }
    } else {
      if (s === 0 || s === 3 || s === 6 || s === 8 || s === 10 || s === 12 || s === 14) {
        this._synthKick(time, s === 0 || s === 8 || s === 12 ? 0.82 : 0.60, true);
      }
      if (s === 4 || s === 12) {
        this._synthSnare(time, 0.62, false);
      }
      if (s === 7 || s === 15) {
        this._synthSnare(time, 0.28, true);
        this._synthSnare(time + stepDur * 0.5, 0.22, true);
      }
      if (s === 2) {
        this._synthAnvilHit(time, 320 + (bar % 4) * 20, 0.22);
      } else if (s === 6) {
        this._synthAnvilHit(time, 360 + (bar % 4) * 24, 0.27);
      } else if (s === 14) {
        this._synthAnvilHit(time, 485 + (bar % 4) * 26, 0.25);
      }
      if (s === 5 || s === 9 || s === 11 || s === 13) {
        this._synthMetalClick(time, 640 + ((s + bar * 2) % 6) * 115, 0.24);
      }
      this._synthHat(time, s % 4 === 2 ? 0.23 : 0.13, s === 10);
      if (s === 6 || s === 14) {
        this._synthHat(time + stepDur * 0.5, 0.18, false);
      }
      if (s === 7 && bar % 2 === 1) {
        this._synthGlitch(time, ch.root + 24, stepDur * 1.0, 0.27, 3);
      }
      if ((bar === 1 || bar === 5) && s === 14) {
        this._synthGlitch(time, ch.root + 27, stepDur * 1.6, 0.31, 4);
      }
      if (bar === 3 && (s === 12 || s === 14)) {
        this._synthGlitch(time, ch.root + 31, stepDur * 1.5, 0.33, 4);
      }
      if (bar === 7 && s >= 12 && s % 2 === 0) {
        this._synthSnare(time, 0.46, true);
        this._synthAnvilHit(time, 440 + (s - 12) * 40, 0.25);
        this._synthGlitch(time, 63 + (s - 12) * 3, stepDur * 1.2, 0.36, 5);
      }
    }
  }

  // =========================================================================
  // ZERO-LEAK SYNTHESIS VOICES
  // =========================================================================
  _synthSampoSeq(time, midi, dur, vel, cutoff = 1200, stutterCount = 1) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const slice = dur / stutterCount;
    const endTime = time + dur + 0.035;

    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "sine";
    mod.frequency.setValueAtTime(freq * 3.0, time);

    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.5, time);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 4.5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);

    for (let i = 0; i < stutterCount; i++) {
      const t0 = time + i * slice;
      const d = stutterCount > 1 ? slice * 0.78 : dur;
      const safeDecay = Math.max(0.012, Math.min(d, slice * 0.90));
      const safeAtk = Math.min(0.004, safeDecay * 0.25);
      const peak = Math.max(0.001, vel * (i === 0 ? 1.0 : 0.78) * 0.27);

      filter.frequency.setValueAtTime(cutoff, t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.22), t0 + Math.max(0.012, safeDecay * 0.86));

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + safeAtk);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDecay);

      mg.gain.setValueAtTime(Math.max(1, freq * 1.45), t0);
      mg.gain.exponentialRampToValueAtTime(0.5, t0 + Math.max(0.006, Math.min(0.022, safeDecay * 0.65)));
    }

    mod.connect(mg);
    mg.connect(osc.frequency);
    osc.connect(filter);
    filter.connect(env);
    env.connect(this.nodes.buses.arp);

    this._registerVoice(osc, [osc, mod, mg, filter, env]);
    osc.start(time);
    mod.start(time);
    osc.stop(endTime);
    mod.stop(endTime);
  }

  _synthRiverSeq(time, midi, dur, vel, cutoff = 1100, stutterCount = 1) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const slice = dur / stutterCount;
    const endTime = time + dur + 0.04;

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "sine";
    mod.frequency.setValueAtTime(freq * 1.5, time);

    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.5, time);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 3.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);

    for (let i = 0; i < stutterCount; i++) {
      const t0 = time + i * slice;
      const d = stutterCount > 1 ? slice * 0.80 : dur;
      const safeDecay = Math.max(0.014, Math.min(d, slice * 0.92));
      const safeAtk = Math.min(0.006, safeDecay * 0.25);
      const peak = Math.max(0.001, vel * (i === 0 ? 1.0 : 0.78) * 0.29);

      filter.frequency.setValueAtTime(cutoff, t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(180, cutoff * 0.22), t0 + Math.max(0.014, safeDecay * 0.88));

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + safeAtk);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDecay);

      mg.gain.setValueAtTime(freq * 1.25, t0);
      mg.gain.exponentialRampToValueAtTime(0.5, t0 + Math.max(0.006, Math.min(0.024, safeDecay * 0.65)));
    }

    mod.connect(mg);
    mg.connect(osc.frequency);
    osc.connect(filter);
    filter.connect(env);
    env.connect(this.nodes.buses.arp);

    this._registerVoice(osc, [osc, mod, mg, filter, env]);
    osc.start(time);
    mod.start(time);
    osc.stop(endTime);
    mod.stop(endTime);
  }

  _synthAbyssSeq(time, midi, dur, vel, cutoff = 1200, stutterCount = 1) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const slice = dur / stutterCount;
    const endTime = time + dur + 0.03;

    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "triangle";
    mod.frequency.setValueAtTime(freq * 1.414, time);

    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.5, time);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 4.3;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);

    for (let i = 0; i < stutterCount; i++) {
      const t0 = time + i * slice;
      const d = stutterCount > 1 ? slice * 0.78 : dur;
      const safeDecay = Math.max(0.012, Math.min(d, slice * 0.90));
      const safeAtk = Math.min(0.004, safeDecay * 0.25);
      const peak = Math.max(0.001, vel * (i === 0 ? 1.0 : 0.78) * 0.26);

      filter.frequency.setValueAtTime(cutoff, t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(190, cutoff * 0.22), t0 + Math.max(0.012, safeDecay * 0.85));

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + safeAtk);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDecay);

      mg.gain.setValueAtTime(freq * 1.55, t0);
      mg.gain.exponentialRampToValueAtTime(0.5, t0 + Math.max(0.006, Math.min(0.020, safeDecay * 0.65)));
    }

    mod.connect(mg);
    mg.connect(osc.frequency);
    osc.connect(filter);
    filter.connect(env);
    env.connect(this.nodes.buses.arp);

    this._registerVoice(osc, [osc, mod, mg, filter, env]);
    osc.start(time);
    mod.start(time);
    osc.stop(endTime);
    mod.stop(endTime);
  }

  _synthForgeSeq(time, midi, dur, vel, cutoff = 1150, stutterCount = 1) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const slice = dur / stutterCount;
    const endTime = time + dur + 0.03;

    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "triangle";
    mod.frequency.setValueAtTime(freq * 1.5, time);

    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.5, time);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 4.4;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);

    for (let i = 0; i < stutterCount; i++) {
      const t0 = time + i * slice;
      const d = stutterCount > 1 ? slice * 0.78 : dur;
      const safeDecay = Math.max(0.012, Math.min(d, slice * 0.90));
      const safeAtk = Math.min(0.004, safeDecay * 0.25);
      const peak = Math.max(0.001, vel * (i === 0 ? 1.0 : 0.78) * 0.25);

      filter.frequency.setValueAtTime(cutoff, t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(190, cutoff * 0.22), t0 + Math.max(0.012, safeDecay * 0.85));

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + safeAtk);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDecay);

      mg.gain.setValueAtTime(freq * 1.4, t0);
      mg.gain.exponentialRampToValueAtTime(0.5, t0 + Math.max(0.006, Math.min(0.022, safeDecay * 0.65)));
    }

    mod.connect(mg);
    mg.connect(osc.frequency);
    osc.connect(filter);
    filter.connect(env);
    env.connect(this.nodes.buses.arp);

    this._registerVoice(osc, [osc, mod, mg, filter, env]);
    osc.start(time);
    mod.start(time);
    osc.stop(endTime);
    mod.stop(endTime);
  }

  _synthAnvilHit(time, freq, vel) {
    if (this.activeVoices >= this.maxVoices - 4) return;
    const ctx = this.ctx;
    const endTime = time + 0.145;

    const car = ctx.createOscillator();
    car.type = "triangle";
    car.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "sine";
    mod.frequency.setValueAtTime(freq * 2.41, time);

    const mg = ctx.createGain();
    mg.gain.setValueAtTime(Math.max(1, freq * 2.2), time);
    mg.gain.exponentialRampToValueAtTime(0.5, time + 0.065);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(Math.max(0.001, vel * 0.30), time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.135);

    mod.connect(mg);
    mg.connect(car.frequency);
    car.connect(env);
    env.connect(this.nodes.buses.drums);

    this._registerVoice(car, [car, mod, mg, env]);
    car.start(time);
    mod.start(time);
    car.stop(endTime);
    mod.stop(endTime);
  }

  _synthFrostSeq(time, midi, dur, vel, cutoff = 1150, stutterCount = 1) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const slice = dur / stutterCount;
    const endTime = time + dur + 0.03;

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "sine";
    mod.frequency.setValueAtTime(freq * 2.5, time);

    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.5, time);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 4.0;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);

    for (let i = 0; i < stutterCount; i++) {
      const t0 = time + i * slice;
      const d = stutterCount > 1 ? slice * 0.78 : dur;
      const safeDecay = Math.max(0.012, Math.min(d, slice * 0.90));
      const safeAtk = Math.min(0.004, safeDecay * 0.25);
      const peak = Math.max(0.001, vel * (i === 0 ? 1.0 : 0.78) * 0.30);

      filter.frequency.setValueAtTime(cutoff, t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(210, cutoff * 0.25), t0 + Math.max(0.012, safeDecay * 0.85));

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + safeAtk);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDecay);

      mg.gain.setValueAtTime(freq * 1.45, t0);
      mg.gain.exponentialRampToValueAtTime(0.5, t0 + Math.max(0.006, Math.min(0.022, safeDecay * 0.65)));
    }

    mod.connect(mg);
    mg.connect(osc.frequency);
    osc.connect(filter);
    filter.connect(env);
    env.connect(this.nodes.buses.arp);

    this._registerVoice(osc, [osc, mod, mg, filter, env]);
    osc.start(time);
    mod.start(time);
    osc.stop(endTime);
    mod.stop(endTime);
  }
  _synthCircuitSeq(time, midi, dur, vel, cutoff = 1250, stutterCount = 1) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const slice = dur / stutterCount;
    const endTime = time + dur + 0.03;

    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "sine";
    mod.frequency.setValueAtTime(freq * 2.0, time);

    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.5, time);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 3.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);

    for (let i = 0; i < stutterCount; i++) {
      const t0 = time + i * slice;
      const d = stutterCount > 1 ? slice * 0.78 : dur;
      const safeDecay = Math.max(0.012, Math.min(d, slice * 0.90));
      const safeAtk = Math.min(0.004, safeDecay * 0.25);
      const peak = Math.max(0.001, vel * (i === 0 ? 1.0 : 0.78) * 0.26);

      filter.frequency.setValueAtTime(cutoff, t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, cutoff * 0.26), t0 + Math.max(0.012, safeDecay * 0.85));

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + safeAtk);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDecay);

      mg.gain.setValueAtTime(freq * 1.15, t0);
      mg.gain.exponentialRampToValueAtTime(0.5, t0 + Math.max(0.006, Math.min(0.020, safeDecay * 0.65)));
    }

    mod.connect(mg);
    mg.connect(osc.frequency);
    osc.connect(filter);
    filter.connect(env);
    env.connect(this.nodes.buses.arp);

    this._registerVoice(osc, [osc, mod, mg, filter, env]);
    osc.start(time);
    mod.start(time);
    osc.stop(endTime);
    mod.stop(endTime);
  }

  _synthSubPulse(time, midi, dur, vel) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const endTime = time + dur + 0.06;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, time);

    const env = ctx.createGain();
    const peak = Math.max(0.001, vel * 0.46);
    const atk = Math.min(0.035, dur * 0.25);
    const hold = Math.max(atk + 0.01, dur * 0.65);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + atk);
    env.gain.setValueAtTime(peak * 0.80, time + hold);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.04);

    osc.connect(env);
    env.connect(this.nodes.buses.bass);

    this._registerVoice(osc, [osc, env]);
    osc.start(time);
    osc.stop(endTime);
  }

  _synthVaultSeq(time, midi, dur, vel, cutoff = 1100, stutterCount = 1) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const slice = dur / stutterCount;
    const endTime = time + dur + 0.03;

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "square";
    mod.frequency.setValueAtTime(freq * 1.5, time);

    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.5, time);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 4.2;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);

    for (let i = 0; i < stutterCount; i++) {
      const t0 = time + i * slice;
      const d = stutterCount > 1 ? slice * 0.78 : dur;
      const safeDecay = Math.max(0.012, Math.min(d, slice * 0.90));
      const safeAtk = Math.min(0.004, safeDecay * 0.25);
      const peak = Math.max(0.001, vel * (i === 0 ? 1.0 : 0.78) * 0.30);

      filter.frequency.setValueAtTime(cutoff, t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.24), t0 + Math.max(0.012, safeDecay * 0.85));

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + safeAtk);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDecay);

      mg.gain.setValueAtTime(freq * 1.35, t0);
      mg.gain.exponentialRampToValueAtTime(0.5, t0 + Math.max(0.006, Math.min(0.024, safeDecay * 0.65)));
    }

    mod.connect(mg);
    mg.connect(osc.frequency);
    osc.connect(filter);
    filter.connect(env);
    env.connect(this.nodes.buses.arp);

    this._registerVoice(osc, [osc, mod, mg, filter, env]);
    osc.start(time);
    mod.start(time);
    osc.stop(endTime);
    mod.stop(endTime);
  }

  _synthLoomPulse(time, midi, dur, vel, cutoff = 1200, stutterCount = 1) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const slice = dur / stutterCount;
    const endTime = time + dur + 0.03;

    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "sine";
    mod.frequency.setValueAtTime(freq * 2.0, time);

    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.5, time);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 3.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);

    for (let i = 0; i < stutterCount; i++) {
      const t0 = time + i * slice;
      const d = stutterCount > 1 ? slice * 0.78 : dur;
      const safeDecay = Math.max(0.012, Math.min(d, slice * 0.90));
      const safeAtk = Math.min(0.004, safeDecay * 0.25);
      const peak = Math.max(0.001, vel * (i === 0 ? 1.0 : 0.78) * 0.28);

      filter.frequency.setValueAtTime(cutoff, t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, cutoff * 0.26), t0 + Math.max(0.012, safeDecay * 0.85));

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + safeAtk);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDecay);

      mg.gain.setValueAtTime(freq * 1.1, t0);
      mg.gain.exponentialRampToValueAtTime(0.5, t0 + Math.max(0.006, Math.min(0.020, safeDecay * 0.65)));
    }

    mod.connect(mg);
    mg.connect(osc.frequency);
    osc.connect(filter);
    filter.connect(env);
    env.connect(this.nodes.buses.arp);

    this._registerVoice(osc, [osc, mod, mg, filter, env]);
    osc.start(time);
    mod.start(time);
    osc.stop(endTime);
    mod.stop(endTime);
  }

  _synthGlassPluck(time, midi, dur, vel, modRatio = 2.0, busKey = "arp") {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const endTime = time + dur + 0.08;

    const carrier = ctx.createOscillator();
    carrier.type = "sine";
    carrier.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "triangle";
    mod.frequency.setValueAtTime(freq * modRatio, time);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(Math.max(1, freq * 1.9), time);
    modGain.gain.exponentialRampToValueAtTime(0.5, time + Math.min(dur, 0.14));

    const env = ctx.createGain();
    const peak = Math.max(0.001, vel * 0.30);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.05);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    const target = busKey === "lead" ? this.nodes.bellLeadLp : this.nodes.glassArpLp;
    env.connect(target);

    this._registerVoice(carrier, [carrier, mod, modGain, env]);
    carrier.start(time);
    mod.start(time);
    carrier.stop(endTime);
    mod.stop(endTime);
  }

  _synthClockArp(time, midi, dur, vel, bright = 0.5, stutterCount = 1, metallic = false) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const slice = dur / stutterCount;
    const endTime = time + dur + 0.03;

    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, time);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 3.0 + bright * 2.4;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);

    const nodes = [osc, filter, env];
    let mod = null;
    let mg = null;
    if (metallic) {
      mod = ctx.createOscillator();
      mod.type = "sine";
      mod.frequency.setValueAtTime(freq * 2.5, time);
      mg = ctx.createGain();
      mg.gain.setValueAtTime(0.5, time);
      mod.connect(mg);
      mg.connect(osc.frequency);
      nodes.push(mod, mg);
    }

    const startCut = 750 + bright * 2900;
    const endCut = 300 + bright * 520;

    for (let i = 0; i < stutterCount; i++) {
      const t0 = time + i * slice;
      const d = stutterCount > 1 ? slice * 0.78 : dur;
      const safeDecay = Math.max(0.01, Math.min(d, slice * 0.90));
      const safeCutDecay = Math.max(0.01, Math.min(d * 0.85, slice * 0.88));
      const safeAtk = Math.min(0.004, safeDecay * 0.25);
      const peak = Math.max(0.001, vel * (i === 0 ? 1.0 : 0.78) * 0.25);

      filter.frequency.setValueAtTime(startCut, t0);
      filter.frequency.exponentialRampToValueAtTime(endCut, t0 + safeCutDecay);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + safeAtk);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDecay);

      if (mg) {
        const modDecay = Math.max(0.006, Math.min(0.022, safeDecay * 0.7));
        mg.gain.setValueAtTime(freq * 1.4, t0);
        mg.gain.exponentialRampToValueAtTime(0.5, t0 + modDecay);
      }
    }

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.nodes.buses.arp);

    this._registerVoice(osc, nodes);
    osc.start(time);
    osc.stop(endTime);
    if (mod) {
      mod.start(time);
      mod.stop(endTime);
    }
  }

  _synthFmBell(time, midi, dur, vel, ratio = 3.0, modIndex = 2.5, busKey = "lead") {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const endTime = time + dur + 0.14;

    const carrier = ctx.createOscillator();
    carrier.type = "sine";
    carrier.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "sine";
    mod.frequency.setValueAtTime(freq * ratio, time);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(Math.max(1, freq * modIndex), time);
    modGain.gain.exponentialRampToValueAtTime(0.5, time + Math.min(dur, 0.24));

    const env = ctx.createGain();
    const peak = Math.max(0.001, vel * 0.28);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.11);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    const target = busKey === "counter" ? this.nodes.bellCounterLp : this.nodes.bellLeadLp;
    env.connect(target);

    this._registerVoice(carrier, [carrier, mod, modGain, env]);
    carrier.start(time);
    mod.start(time);
    carrier.stop(endTime);
    mod.stop(endTime);
  }

  _synthBass(time, midi, dur, vel, grit = 0.5, soft = false, robotic = false) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const freq = MIDI_TO_HZ(midi);
    const endTime = time + dur + 0.05;

    const sub = ctx.createOscillator();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(freq, time);

    const saw = ctx.createOscillator();
    saw.type = "sawtooth";
    saw.frequency.setValueAtTime(freq, time);
    saw.detune.setValueAtTime(4, time);

    const sawGain = ctx.createGain();
    sawGain.gain.value = soft ? 0.25 : robotic ? 0.72 : 0.55;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    const cut = 260 + grit * (robotic ? 2100 : 1450);
    filter.frequency.setValueAtTime(cut, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(160, cut * 0.30), time + Math.min(dur, 0.20));
    filter.Q.value = (robotic ? 4.2 : 1.5) + grit * 2.0;

    const env = ctx.createGain();
    const peak = Math.max(0.001, vel * 0.44);
    const atk = soft ? Math.min(0.04, dur * 0.3) : 0.006;
    const hold = Math.max(atk + 0.004, dur * 0.72);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + atk);
    env.gain.setValueAtTime(peak * 0.78, time + hold);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.035);

    const nodes = [sub, saw, sawGain, filter, env];
    let mod = null;
    if (robotic) {
      mod = ctx.createOscillator();
      mod.type = "sine";
      mod.frequency.setValueAtTime(freq * 2.0, time);
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(freq * 2.4, time);
      mg.gain.exponentialRampToValueAtTime(0.5, time + Math.min(dur, 0.09));
      mod.connect(mg);
      mg.connect(saw.frequency);
      nodes.push(mod, mg);
    }

    sub.connect(filter);
    saw.connect(sawGain);
    sawGain.connect(filter);
    filter.connect(env);
    env.connect(this.nodes.buses.bass);

    this._registerVoice(sub, nodes);
    sub.start(time);
    saw.start(time);
    sub.stop(endTime);
    saw.stop(endTime);
    if (mod) {
      mod.start(time);
      mod.stop(Math.min(endTime, time + 0.11));
    }
  }

  _synthPad(time, midis, dur, vel, cutoff = 900, gateStepDur = 0) {
    const ctx = this.ctx;
    const endTime = time + dur + 0.20;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff * 0.58, time);
    filter.frequency.linearRampToValueAtTime(cutoff, time + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(cutoff * 0.55, time + dur);
    filter.Q.value = 1.2;

    const env = ctx.createGain();
    const peak = Math.max(0.001, (vel / midis.length) * 0.80);
    const atk = Math.min(0.45, dur * 0.22);
    const relStart = Math.max(atk + 0.05, dur - 0.35);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + atk);
    env.gain.setValueAtTime(peak * 0.88, time + relStart);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.16);

    filter.connect(env);
    const nodes = [filter, env];

    if (gateStepDur > 0) {
      const gate = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(1 / (gateStepDur * 2), time);
      gate.gain.setValueAtTime(0.76, time);
      lfoGain.gain.setValueAtTime(0.24, time);
      lfo.connect(lfoGain);
      lfoGain.connect(gate.gain);
      env.connect(gate);
      gate.connect(this.nodes.buses.pad);
      lfo.start(time);
      lfo.stop(endTime);
      nodes.push(gate, lfo, lfoGain);
    } else {
      env.connect(this.nodes.buses.pad);
    }

    let lastOsc = null;
    for (let i = 0; i < midis.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(MIDI_TO_HZ(midis[i]), time);
      osc.detune.setValueAtTime((i - 1.5) * 6, time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(endTime);
      nodes.push(osc);
      lastOsc = osc;
    }

    if (lastOsc) {
      this._registerVoice(lastOsc, nodes);
    }
  }

  _synthMetalClick(time, freq, vel) {
    if (this.activeVoices >= this.maxVoices - 4) return;
    const ctx = this.ctx;
    const endTime = time + 0.048;

    const car = ctx.createOscillator();
    car.type = "sine";
    car.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "square";
    mod.frequency.setValueAtTime(freq * 2.76, time);

    const mg = ctx.createGain();
    mg.gain.setValueAtTime(freq * 3.2, time);
    mg.gain.exponentialRampToValueAtTime(1, time + 0.030);

    const env = ctx.createGain();
    env.gain.setValueAtTime(Math.max(0.001, vel * 0.24), time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.040);

    mod.connect(mg);
    mg.connect(car.frequency);
    car.connect(env);
    env.connect(this.nodes.snareRoboBp);

    this._registerVoice(car, [car, mod, mg, env]);
    car.start(time);
    mod.start(time);
    car.stop(endTime);
    mod.stop(endTime);
  }

  _synthKick(time, vel, punchy = false) {
    const ctx = this.ctx;
    const endTime = time + 0.20;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(punchy ? 165 : 135, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.055);
    osc.frequency.exponentialRampToValueAtTime(34, time + 0.16);

    const env = ctx.createGain();
    env.gain.setValueAtTime(Math.max(0.001, vel * 0.72), time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.185);

    osc.connect(env);
    env.connect(this.nodes.buses.drums);

    this._registerVoice(osc, [osc, env]);
    osc.start(time);
    osc.stop(endTime);
  }

  _synthSnare(time, vel, robotic = false) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const peak = Math.max(0.001, vel * 0.42);
    const nDur = robotic ? 0.075 : 0.135;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(peak, time);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, time + nDur);

    src.connect(nEnv);
    nEnv.connect(robotic ? this.nodes.snareRoboBp : this.nodes.snareHp);

    const body = ctx.createOscillator();
    body.type = "triangle";
    body.frequency.setValueAtTime(robotic ? 290 : 210, time);
    body.frequency.exponentialRampToValueAtTime(110, time + 0.045);

    const bEnv = ctx.createGain();
    bEnv.gain.setValueAtTime(peak * 0.65, time);
    bEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);

    body.connect(bEnv);
    bEnv.connect(this.nodes.buses.drums);

    this._registerVoice(src, [src, nEnv, body, bEnv]);
    src.start(time, (time * 3.7) % 1.0, nDur + 0.02);
    body.start(time);
    body.stop(time + 0.07);
  }

  _synthHat(time, vel, open = false) {
    if (this.activeVoices >= this.maxVoices - 4) return;
    const ctx = this.ctx;
    const dur = open ? 0.095 : 0.028;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const env = ctx.createGain();
    env.gain.setValueAtTime(Math.max(0.001, vel * 0.34), time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(env);
    env.connect(open ? this.nodes.hatOpenHp : this.nodes.hatClosedHp);

    this._registerVoice(src, [src, env]);
    src.start(time, (time * 5.3) % 1.0, dur + 0.015);
  }

  _synthGlitch(time, midi, dur, vel, bursts = 3) {
    if (this.activeVoices >= this.maxVoices) return;
    const ctx = this.ctx;
    const baseFreq = MIDI_TO_HZ(midi);
    const slice = dur / bursts;
    const endTime = time + dur + 0.02;

    const osc = ctx.createOscillator();
    osc.type = "square";

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 2.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);

    for (let i = 0; i < bursts; i++) {
      const t0 = time + i * slice;
      const mult = i % 2 === 0 ? 1.0 : 1.5;
      const peak = Math.max(0.001, vel * 0.25 * (1 - i * 0.12));

      osc.frequency.setValueAtTime(baseFreq * mult, t0);
      osc.frequency.setValueAtTime(baseFreq * mult * 0.5, t0 + slice * 0.45);
      bp.frequency.setValueAtTime(1900 + i * 550, t0);

      env.gain.setValueAtTime(peak, t0);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + slice * 0.80);
    }

    osc.connect(bp);
    bp.connect(env);
    env.connect(this.nodes.buses.glitch);

    this._registerVoice(osc, [osc, bp, env]);
    osc.start(time);
    osc.stop(endTime);
  }
}