import {
  EVOLUTIONS,
  PALETTE,
  PARTICLE_CONFIG,
  REFORGES,
  VFX_CONFIG,
  VFX_MATERIALS,
  VFX_PATTERNS,
  VFX_RAMPS,
  WEAPONS,
} from "./config.js";

const TWO_PI = Math.PI * 2;
const DECAL_CAP = VFX_CONFIG.maxDecalCapacity || 900;
const DEFAULT_DECAL_GLYPHS = ["∙", ",", "·"];

function getRamp(rampId) {
  return VFX_RAMPS[rampId] || VFX_RAMPS.ice_cyan;
}

function getMaterial(matId) {
  return VFX_MATERIALS[matId] || VFX_MATERIALS.flesh;
}

function resolveWeaponVfx(impactStyle) {
  const r = REFORGES[impactStyle];
  if (r && r.vfx) return r.vfx;
  const w = WEAPONS[impactStyle];
  if (w && w.vfx) return w.vfx;
  const e = EVOLUTIONS[impactStyle];
  if (e && e.vfx) return e.vfx;
  return null;
}

export class ParticleManager {
  constructor() {
    this.list = [];
    this._pool = [];
    this.waves = [];
    this.sweeps = [];
    this.sequences = [];
    this._camFx = { shakeX: 0, shakeY: 0, rimColor: null, rimAlpha: 0 };

    this.quality = VFX_CONFIG.defaultQuality || "high";
    this.perfThrottle = 1.0;
    this.maxParticles = PARTICLE_CONFIG.maxParticles || 540;
    this.maxDecals = 560;
    this.despawnRadius = PARTICLE_CONFIG.despawnRadius || 70.0;
    this.overwriteCursor = 0;

    // O(1) rengaspuskuri maahan jääville, haalistuville taistelupärskeille (prio 1 + bgPrio 1)
    this.decalX = new Float32Array(DECAL_CAP);
    this.decalY = new Float32Array(DECAL_CAP);
    this.decalLife = new Float32Array(DECAL_CAP);
    this.decalMaxLife = new Float32Array(DECAL_CAP);
    this.decalCh = new Array(DECAL_CAP).fill(".");
    this.decalColor = new Array(DECAL_CAP).fill(PALETTE.terrain);
    this.decalFadeColor = new Array(DECAL_CAP).fill(PALETTE.terrainDim);
    this.decalBg = new Array(DECAL_CAP).fill("");
    this.decalCursor = 0;
    this.activeDecalCount = 0;

    // Multi-Kill Resonance -seuranta (puhtaasti visuaalinen, ei vaikuta simulaatioon)
    this.elapsedTime = 0;
    this._killTimes = new Float64Array(48);
    this._killCursor = 0;
    this._mkCooldowns = [0, 0, 0];
    this._frameImpactCount = 0;
    this._frameSpawnVfxCount = 0;

    // Mikro-tärinä ja TUI-reunavälähdys (luetaan main.js:ssä)
    this.shakeMag = 0;
    this.shakeDecay = 18.0;
    this.rimColor = null;
    this.rimAlpha = 0;
    this.rimDecay = 2.6;
    this._vseed = 0x9e3779b9;

    this.setQuality(this.quality);
  }

  _vrand() {
    let x = this._vseed | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this._vseed = x;
    return (x >>> 0) / 4294967296;
  }

  setQuality(quality = "high") {
    const preset = VFX_CONFIG.presets[quality] || VFX_CONFIG.presets.high;
    this.quality = VFX_CONFIG.presets[quality] ? quality : "high";
    this.preset = preset;
    this.maxParticles = preset.maxParticles;
    const prevMaxDecals = this.maxDecals;
    this.maxDecals = Math.min(DECAL_CAP, preset.maxDecals);
    if (this.maxDecals < prevMaxDecals) {
      this.decalLife.fill(0, this.maxDecals, prevMaxDecals);
    }
    while (this.list.length > this.maxParticles) {
      this._pool.push(this.list.pop());
      this.overwriteCursor = 0;
    }
    return this.quality;
  }

  setPerfThrottle(scale = 1.0) {
    this.perfThrottle = Math.max(0.35, Math.min(1.0, Number(scale) || 1.0));
  }

  _scaleCount(base, minCount = 1) {
    const mult = (this.preset?.particleMult ?? 1.0) * this.perfThrottle;
    return Math.max(minCount, Math.round(base * mult));
  }

  reset() {
    for (let i = 0; i < this.list.length; i++) {
      this._pool.push(this.list[i]);
    }
    this.list.length = 0;
    this.waves.length = 0;
    this.sweeps.length = 0;
    this.sequences.length = 0;
    this.overwriteCursor = 0;
    this.decalLife.fill(0);
    this.decalCursor = 0;
    this.activeDecalCount = 0;
    this.elapsedTime = 0;
    this._killTimes.fill(-999);
    this._killCursor = 0;
    this._mkCooldowns[0] = 0;
    this._mkCooldowns[1] = 0;
    this._mkCooldowns[2] = 0;
    this._frameImpactCount = 0;
    this._frameSpawnVfxCount = 0;
    this.shakeMag = 0;
    this.rimColor = null;
    this.rimAlpha = 0;
  }

  triggerShake(magnitude = 1.5) {
    const scale = this.preset?.shakeScale ?? 1.0;
    if (scale <= 0) return;
    this.shakeMag = Math.min(5.0, Math.max(this.shakeMag, magnitude * scale));
  }

  triggerRimFlash(color, alpha = 0.55) {
    if (!this.preset?.rimFlash || !color) return;
    this.rimColor = color;
    this.rimAlpha = Math.max(this.rimAlpha, Math.min(0.8, alpha));
  }

  consumeCameraFx(dt) {
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeMag > 0.08) {
      const a = Math.random() * TWO_PI;
      shakeX = Math.cos(a) * this.shakeMag;
      shakeY = Math.sin(a) * this.shakeMag;
      this.shakeMag = Math.max(0, this.shakeMag - this.shakeDecay * dt);
    } else {
      this.shakeMag = 0;
    }

    const rimColor = this.rimAlpha > 0.01 ? this.rimColor : null;
    const rimAlpha = this.rimAlpha;
    if (this.rimAlpha > 0) {
      this.rimAlpha = Math.max(0, this.rimAlpha - this.rimDecay * dt);
      if (this.rimAlpha <= 0.01) {
        this.rimAlpha = 0;
        this.rimColor = null;
      }
    }
    const out = this._camFx;
    out.shakeX = shakeX;
    out.shakeY = shakeY;
    out.rimColor = rimColor;
    out.rimAlpha = rimAlpha;
    return out;
  }

  _spawn(
    x, y, vx, vy, ax, ay, swirl, drag, life,
    prio, settlePrio, bold, bgColor, bgPrio,
    s0ch, s0col, s1ch, s1col, s2ch, s2col, sLen,
    s3ch = s2ch, s3col = s2col
  ) {
    const list = this.list;
    const len = list.length;
    let slot;
    if (len >= this.maxParticles) {
      const idx = this.overwriteCursor % len;
      this.overwriteCursor = idx + 1;
      slot = list[idx];
    } else if (this._pool.length > 0) {
      slot = this._pool.pop();
      list.push(slot);
    } else {
      slot = {};
      list.push(slot);
    }
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.ax = ax;
    slot.ay = ay;
    slot.swirl = swirl;
    slot.drag = drag;
    slot.life = life;
    slot.maxLife = life;
    slot.prio = prio;
    slot.settlePrio = settlePrio;
    slot.bold = bold;
    slot.bgColor = bgColor;
    slot.bgPrio = bgPrio;
    slot.s0ch = s0ch;
    slot.s0col = s0col;
    slot.s1ch = s1ch;
    slot.s1col = s1col;
    slot.s2ch = s2ch;
    slot.s2col = s2col;
    slot.s3ch = s3ch;
    slot.s3col = s3col;
    slot.sLen = sLen;
  }

  addParticle(p) {
    const st = p.stages;
    const sLen = st && st.length > 0 ? (st.length > 4 ? 4 : st.length) : 1;
    const s0 = st?.[0];
    const s1 = st?.[1] || s0;
    const s2 = st?.[2] || s1;
    const s3 = st?.[3] || s2;
    this._spawn(
      p.x, p.y,
      p.vx || 0, p.vy || 0,
      p.ax || 0, p.ay || 0,
      p.swirl || 0, p.drag ?? 6.0,
      p.life,
      p.prio ?? 7, p.settlePrio ?? null,
      !!p.bold, p.bgColor || null, p.bgPrio ?? 1,
      s0?.ch || "·", s0?.color || PALETTE.weaponIce,
      s1?.ch || "·", s1?.color || PALETTE.weaponIce,
      s2?.ch || "·", s2?.color || PALETTE.weaponIce,
      sLen,
      s3?.ch || "·", s3?.color || PALETTE.weaponIce
    );
  }

  // 0-GC dither-gradienttiroiske (▓ → ▒ → ░ → ·, vain VFX_RAMPS-värit, prio <= 5)
  _spawnDitherSplash(
    x, y, rampId,
    scale = 1.0,
    droplets = 4,
    prio = 5,
    settlePrio = 1,
    wideCross = false,
    coreBold = false,
    dirX = 0,
    dirY = 0,
    coneSpread = 0
  ) {
    const ramp = getRamp(rampId);
    const c0 = ramp.colors[0];
    const c1 = ramp.colors[1];
    const c2 = ramp.colors[2];
    const c3 = ramp.colors[3];
    const pCap = prio > 5 ? 5 : prio;

    this._spawn(
      x, y, 0, 0, 0, 0, 0, 6.0, 0.22 + 0.05 * scale,
      pCap, settlePrio, coreBold, null, 1,
      "▓", c0, "▒", c1, "░", c2, 4, "·", c3
    );

    if (wideCross) {
      const spd = 2.6 * scale;
      const life = 0.2 + 0.05 * scale;
      this._spawn(x + 0.65, y, spd, 0, 0, 0, 0, 7.5, life, pCap, settlePrio, false, null, 1, "▒", c1, "░", c2, "·", c3, 3);
      this._spawn(x - 0.65, y, -spd, 0, 0, 0, 0, 7.5, life, pCap, settlePrio, false, null, 1, "▒", c1, "░", c2, "·", c3, 3);
      this._spawn(x, y + 0.65, 0, spd, 0, 0, 0, 7.5, life, pCap, settlePrio, false, null, 1, "▒", c1, "░", c2, "·", c3, 3);
      this._spawn(x, y - 0.65, 0, -spd, 0, 0, 0, 7.5, life, pCap, settlePrio, false, null, 1, "▒", c1, "░", c2, "·", c3, 3);
    }

    const n = this._scaleCount(droplets, 1);
    const hasCone = coneSpread > 0 && dirX * dirX + dirY * dirY > 0.0001;
    const baseA = hasCone ? Math.atan2(dirY, dirX) : this._vrand() * TWO_PI;

    for (let i = 0; i < n; i++) {
      const a = hasCone
        ? baseA + (this._vrand() - 0.5) * coneSpread
        : baseA + (i / n) * TWO_PI + (this._vrand() - 0.5) * 0.48;
      const heavy = (i & 1) === 0;
      const spd = (heavy ? 3.8 + this._vrand() * 4.2 : 5.4 + this._vrand() * 5.6) * scale;
      const life = (heavy ? 0.24 : 0.19) + this._vrand() * 0.13;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      if (heavy) {
        this._spawn(
          x + cosA * 0.35, y + sinA * 0.35, cosA * spd, sinA * spd,
          0, 0, 0, 6.8, life, pCap, settlePrio, false, null, 1,
          "▓", c1, "▒", c2, "░", c3, 4, "·", c3
        );
      } else {
        this._spawn(
          x + cosA * 0.45, y + sinA * 0.45, cosA * spd, sinA * spd,
          0, 0, 0, 7.8, life, pCap, settlePrio, false, null, 1,
          "▒", c1, "░", c2, "·", c3, 3
        );
      }
    }
  }

  // O(1) maapärske / polttoarpi / riimujälki (prio 1 + valinnainen tumma bgPrio 1)
  addDecal(x, y, ch, color, fadeColor, bgColor = "", life = 7.5) {
    const cap = this.maxDecals;
    if (cap <= 0) return;
    const idx = this.decalCursor % cap;
    this.decalCursor = idx + 1;
    const wasDead = this.decalLife[idx] <= 0;
    const scaledLife = life * (this.preset?.decalLifeMult ?? 1.0);
    this.decalX[idx] = x;
    this.decalY[idx] = y;
    this.decalLife[idx] = scaledLife;
    this.decalMaxLife[idx] = scaledLife;
    this.decalCh[idx] = ch || "·";
    this.decalColor[idx] = color || PALETTE.terrain;
    this.decalFadeColor[idx] = fadeColor || PALETTE.terrainDim;
    this.decalBg[idx] = bgColor || "";
    if (wasDead && scaledLife > 0) this.activeDecalCount += 1;
  }

  spawnDecalCluster(x, y, rampId, glyphs, count = 4, radius = 1.6, useBg = true, dirX = 0, dirY = 0, life = 7.5) {
    const ramp = getRamp(rampId);
    const n = this._scaleCount(count, 1);
    const gList = glyphs && glyphs.length > 0 ? glyphs : DEFAULT_DECAL_GLYPHS;
    const hasDir = dirX * dirX + dirY * dirY > 0.0001;
    const baseAngle = hasDir ? Math.atan2(dirY, dirX) : 0;

    for (let i = 0; i < n; i++) {
      const a = hasDir
        ? baseAngle + (Math.random() - 0.5) * 1.1
        : Math.random() * TWO_PI;
      const dist = (0.2 + Math.random() * 0.8) * radius;
      const ch = gList[(i + Math.floor(Math.random() * gList.length)) % gList.length];
      // Maapärskeet pidetään aina hillittyinä (portaat 2–3), jotta hahmot ja ●-ammukset erottuvat täydellisesti
      const color = i % 3 === 0 ? ramp.colors[2] : ramp.colors[3];
      const bg = useBg && i < Math.ceil(n * 0.65) ? ramp.bg : "";
      this.addDecal(
        x + Math.cos(a) * dist,
        y + Math.sin(a) * dist,
        ch,
        color,
        PALETTE.terrainDim,
        bg,
        life * (0.75 + Math.random() * 0.5)
      );
    }
  }

  addWave(w) {
    const maxW = VFX_CONFIG.maxWaves || 24;
    if (this.waves.length >= maxW) {
      this.waves.shift();
    }
    this.waves.push({
      x: w.x,
      y: w.y,
      radius: w.startRadius ?? 1.0,
      endRadius: w.endRadius ?? 18.0,
      speed: w.speed ?? 38.0,
      ch: w.ch || "▒",
      color: w.color || PALETTE.weaponElectric,
      midCh: w.midCh || null,
      midColor: w.midColor || null,
      innerCh: w.innerCh || null,
      innerColor: w.innerColor || null,
      bgColor: w.bgColor || null,
      bgPrio: w.bgPrio ?? 1,
      prio: w.prio ?? 7,
      bold: !!w.bold,
      stepDensity: w.stepDensity ?? 1.8,
    });
  }

  // Kompositiopohjainen kuviogeneraattori kaikille 12 VFX_PATTERNS-tyypille
  spawnPattern(patternId, x, y, rampId = "ice_cyan", opts = {}) {
    const ramp = getRamp(rampId);
    const c0 = opts.colorOverride || ramp.colors[0];
    const c1 = ramp.colors[1];
    const c2 = ramp.colors[2];
    const c3 = ramp.colors[3];
    const scale = Math.max(0.6, Math.min(2.6, opts.scale ?? 1.0));
    const prio = opts.prio ?? 7;
    const settlePrio = opts.settlePrio ?? 2;
    const pat = VFX_PATTERNS[patternId] || VFX_PATTERNS.radial_burst;
    const glyphs = opts.glyphs || pat.glyphs;

    if (patternId === "expanding_ring" || patternId === "ground_wave_bg") {
      const isGround = patternId === "ground_wave_bg";
      this.addWave({
        x,
        y,
        startRadius: opts.startRadius ?? 0.8,
        endRadius: opts.endRadius ?? (isGround ? 4.2 * scale : 6.0 * scale),
        speed: opts.speed ?? (isGround ? 18 : 26),
        ch: glyphs[0] || "○",
        color: isGround ? c2 : c1,
        innerCh: glyphs[1] || "·",
        innerColor: isGround ? c3 : c2,
        bgColor: opts.bgPulse !== false ? ramp.bg : null,
        bgPrio: 1,
        prio: isGround ? 3 : prio,
        stepDensity: isGround ? 1.2 : 1.5,
      });
      return;
    }

    const gLen = glyphs.length;
    if (patternId === "implosion_pull") {
      const startR = opts.radius ?? 5.2 * scale;
      const count = this._scaleCount(opts.count ?? 10, 4);
      const sw = opts.swirl ?? 1.4;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TWO_PI + Math.random() * 0.25;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const r = startR * (0.75 + Math.random() * 0.35);
        const spd = (r / 0.34) * (0.9 + Math.random() * 0.2);
        this._spawn(
          x + cosA * r, y + sinA * r, -cosA * spd, -sinA * spd,
          0, 0, sw, 1.5, 0.34, prio, null, false, null, 1,
          glyphs[i % gLen], c0, glyphs[(i + 1) % gLen], c1, "·", c2, 3
        );
      }
      return;
    }

    if (patternId === "directional_cone") {
      const dirX = opts.dirX || 0;
      const dirY = opts.dirY || 0;
      const hasDir = dirX * dirX + dirY * dirY > 0.0001;
      const baseA = hasDir ? Math.atan2(dirY, dirX) : Math.random() * TWO_PI;
      const spread = opts.spread ?? 0.95;
      const count = this._scaleCount(opts.count ?? Math.round(5 * scale), 2);
      for (let i = 0; i < count; i++) {
        const a = baseA + (Math.random() - 0.5) * spread;
        const spd = (5.0 + Math.random() * 9.0) * scale;
        this._spawn(
          x, y, Math.cos(a) * spd, Math.sin(a) * spd,
          0, 0, 0, 7.5, 0.22 + Math.random() * 0.16, prio, 1, false, null, 1,
          glyphs[i % gLen], c0, glyphs[(i + 1) % gLen], c1, "·", c3, 3
        );
      }
      return;
    }

    if (patternId === "spiral_vortex") {
      const count = this._scaleCount(opts.count ?? Math.round(6 * scale), 3);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TWO_PI + Math.random() * 0.2;
        const spd = (4.5 + Math.random() * 5.0) * scale;
        this._spawn(
          x, y, Math.cos(a) * spd, Math.sin(a) * spd,
          0, 0, 4.2 * (i % 2 === 0 ? 1 : -1), 4.5, 0.28 + Math.random() * 0.14, prio, settlePrio, false, null, 1,
          glyphs[i % gLen], c0, glyphs[(i + 1) % gLen], c1, "·", c2, 3
        );
      }
      return;
    }

    if (patternId === "fountain_arc") {
      const count = this._scaleCount(opts.count ?? Math.round(5 * scale), 2);
      for (let i = 0; i < count; i++) {
        const vx = (Math.random() - 0.5) * 9.5 * scale;
        const vy = -(4.5 + Math.random() * 6.5) * scale;
        this._spawn(
          x, y, vx, vy,
          0, 24.0, 0, 2.2, 0.3 + Math.random() * 0.15, prio, 1, false, null, 1,
          glyphs[i % gLen], c0, glyphs[(i + 1) % gLen], c1, "·", c3, 3
        );
      }
      return;
    }

    if (patternId === "cross_star") {
      const arms = opts.arms ?? 4;
      const perArm = this._scaleCount(opts.perArm ?? 2, 1);
      const offset = opts.angleOffset ?? (Math.random() < 0.5 ? 0 : Math.PI / 4);
      this._spawn(
        x, y, 0, 0, 0, 0, 0, 6.0, 0.16, prio, null, true, null, 1,
        glyphs[3] || "★", c0, glyphs[2] || "✦", c1, "·", c1, 2
      );
      for (let arm = 0; arm < arms; arm++) {
        const a = offset + (arm / arms) * TWO_PI;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        for (let k = 0; k < perArm; k++) {
          const spd = (4.5 + k * 4.2) * scale;
          this._spawn(
            x, y, cosA * spd, sinA * spd,
            0, 0, 0, 7.0, 0.22 + k * 0.06, prio, settlePrio, false, null, 1,
            glyphs[k % gLen], c0, glyphs[(k + 1) % gLen], c1, "·", c2, 3
          );
        }
      }
      return;
    }

    if (patternId === "shatter_shards" || patternId === "verse_scatter") {
      const isVerse = patternId === "verse_scatter";
      const count = this._scaleCount(opts.count ?? Math.round((isVerse ? 8 : 6) * scale), 3);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TWO_PI + (Math.random() - 0.5) * 0.45;
        const spd = (5.0 + Math.random() * (isVerse ? 7.5 : 6.5)) * scale;
        const ch = glyphs[i % gLen];
        this._spawn(
          x, y, Math.cos(a) * spd, Math.sin(a) * spd,
          0, 0, 0, isVerse ? 4.2 : 6.5, (isVerse ? 0.38 : 0.28) + Math.random() * 0.16,
          prio, 1, isVerse && i % 2 === 0, null, 1,
          ch, c0, ch, i % 2 === 0 ? c1 : c2, "·", c3, 3
        );
      }
      return;
    }

    // Oletus: radial_burst / lightning_fork / orbit_ribbon
    const count = this._scaleCount(opts.count ?? Math.round(4 * scale), 2);
    const drag = patternId === "orbit_ribbon" ? 9.0 : 7.8;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TWO_PI + Math.random() * 0.5;
      const spd = (4.5 + Math.random() * 6.5) * scale;
      const ch = glyphs[i % gLen];
      this._spawn(
        x, y, Math.cos(a) * spd, Math.sin(a) * spd,
        0, 0, 0, drag, 0.16 + Math.random() * 0.12, prio, settlePrio, false, null, 1,
        ch, c0, glyphs[(i + 1) % gLen], c1, "·", c2, 3
      );
    }
  }

  // KERROS 1A: Datavetoinen, värikäs ase-/evoluutio-osumapurkaus (prio 5 — ei peitä vihollisia)
  spawnWeaponImpact(x, y, impactStyle = "pulse", powerScale = 1, colorOverride = null) {
    this._frameImpactCount += 1;
    const crowded = this._frameImpactCount > (VFX_CONFIG.frameImpactSoftCap || 8);
    const scale = Math.max(0.75, Math.min(1.8, powerScale)) * (crowded ? 0.55 : 1.0);

    const vfx = resolveWeaponVfx(impactStyle);
    const rampId = vfx?.ramp || "ice_cyan";
    const pattern = vfx?.impactPattern || "radial_burst";
    const isReforge = !!REFORGES[impactStyle];
    const isEvo = isReforge || !!EVOLUTIONS[impactStyle];
    const compressed = Boolean(vfx?.visualCompression);
    const ramp = getRamp(rampId);
    const heavyHit = isReforge || (isEvo && !compressed) || powerScale >= 1.3;

    // Ydin-välähdys + 4-portainen dither-jälki
    this._spawn(
      x, y, 0, 0, 0, 0, 0, 6.0, isEvo ? 0.16 : 0.12, 5, 2, heavyHit, null, 1,
      isReforge
        ? (REFORGES[impactStyle]?.icon || "❖")
        : isEvo
          ? (EVOLUTIONS[impactStyle]?.icon || "✦")
          : (WEAPONS[impactStyle]?.icon || "×"),
      colorOverride || ramp.colors[0],
      "▒", ramp.colors[1],
      "░", ramp.colors[2], 4,
      "·", ramp.colors[3]
    );

    if (!crowded) {
      this._spawnDitherSplash(
        x, y, rampId,
        compressed ? scale * 0.82 : scale,
        heavyHit ? 3 : 2,
        5, 2,
        heavyHit,
        false
      );
      this.spawnPattern(pattern, x, y, rampId, {
        scale: compressed ? scale * 0.78 : scale,
        count: compressed
          ? Math.max(1, Math.round(1 + scale * 0.35))
          : Math.max(1, Math.round((isEvo ? 2 : 1) + scale * 0.5)),
        colorOverride: colorOverride || ramp.colors[1],
        prio: 5,
        settlePrio: 2,
        bgPulse: false,
      });
    } else {
      const a = this._vrand() * TWO_PI;
      this._spawn(
        x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, Math.cos(a) * 3.4, Math.sin(a) * 3.4,
        0, 0, 0, 8.0, 0.15, 4, 1, false, null, 1,
        "▒", ramp.colors[1], "░", ramp.colors[2], "·", ramp.colors[3], 3
      );
    }

    // Kevyt asejälki maahan (ilman taustaruutua)
    if (vfx && !crowded && this._vrand() < (isEvo ? 0.35 : 0.16)) {
      this.addDecal(
        x + (this._vrand() - 0.5) * 0.8,
        y + (this._vrand() - 0.5) * 0.8,
        vfx.decalGlyph || "·",
        ramp.colors[3],
        PALETTE.terrainDim,
        "",
        isEvo ? 4.0 : 2.8
      );
    }
  }

  spawnProjectileClear(x, y) {
    this.spawnPattern("cross_star", x, y, "solar_gold", {
      scale: 0.75,
      arms: 4,
      perArm: 1,
      prio: 5,
      settlePrio: 2,
    });
  }

  // KERROS 1B: Hillitty maahuti (prio 1)
  spawnWeaponMiss(x, y, impactStyle = "pulse") {
    const ch =
      impactStyle === "shockwave" || impactStyle === "supernova"
        ? ","
        : impactStyle === "acid" || impactStyle === "corrosion_storm"
          ? ":"
          : "·";
    this._spawn(
      x, y, 0, 0, 0, 0, 0, 6.0, 0.18, 1, null, false, null, 1,
      ch, PALETTE.missDim, "·", PALETTE.terrain, "·", PALETTE.terrain, 2
    );
  }

  // KERROS 2A: Vihollisen materiaalireaktio osumassa (hillitty suunnatun ditherin kera, prio 4)
  spawnMaterialHit(x, y, material = "flesh", dirX = 0, dirY = 0) {
    if (this._frameImpactCount > (VFX_CONFIG.frameImpactSoftCap || 8)) return;
    const mat = getMaterial(material);
    const ramp = getRamp(mat.ramp);
    const hasDir = dirX * dirX + dirY * dirY > 0.0001;
    const baseA = hasDir ? Math.atan2(dirY, dirX) : this._vrand() * TWO_PI;
    const a = baseA + (this._vrand() - 0.5) * 0.85;
    const spd = 4.2 + this._vrand() * 3.8;
    this._spawn(
      x, y, Math.cos(a) * spd, Math.sin(a) * spd,
      0, 0, 0, 8.2, 0.17 + this._vrand() * 0.07,
      4, 1, false, null, 1,
      "▒", ramp.colors[1], "░", ramp.colors[2], "·", ramp.colors[3], 3
    );
    this.spawnPattern(mat.hitPattern, x, y, mat.ramp, {
      scale: 0.65,
      count: 1,
      dirX,
      dirY,
      colorOverride: ramp.colors[2],
      prio: 4,
      settlePrio: 1,
      bgPulse: false,
    });
  }

  // KERROS 2B: Vihollisen kuolemareaktio + dither-räjähdys + maapärske + Multi-Kill Resonance
  spawnMaterialDeath(x, y, material = "flesh", size = 1, dirX = 0, dirY = 0, isElite = false) {
    const mult = Math.max(1, Math.min(3, size));
    const mat = getMaterial(material);

    // 3x3-pomon kuolema käynnistää automaattisesti monivaiheisen supernovaketjun
    if (mult >= 3) {
      const seqRamp =
        material === "energy"
          ? "sakura_spark"
          : material === "crystalline"
            ? "frost_prism"
            : "bismuth_prism";
      this.spawnBossDeathSequence(x, y, seqRamp);
      return;
    }

    // Multi-Kill Resonance -laskuri
    this._recordVisualKill(x, y);

    // Kerrostettu dither-gradienttiroiske (prio 5 — ei koskaan peitä eläviä vihollisia tai ammuksia)
    const ramp = getRamp(mat.ramp);
    const scale = (mult === 2 ? 1.3 : 0.9) * (isElite ? 1.2 : 1.0);
    const bigUnit = isElite || mult === 2;
    this._spawnDitherSplash(
      x, y,
      isElite ? "solar_gold" : mat.ramp,
      bigUnit ? 1.35 : 0.92,
      bigUnit ? 6 : 3,
      5, 1,
      bigUnit,
      bigUnit,
      dirX, dirY,
      bigUnit ? 0 : 1.35
    );
    this.spawnPattern(mat.deathPattern, x, y, mat.ramp, {
      scale,
      count: Math.round((isElite ? 4 : 2) * mult),
      dirX,
      dirY,
      colorOverride: bigUnit ? ramp.colors[1] : ramp.colors[2],
      prio: 5,
      settlePrio: 1,
      bgPulse: false,
    });

    // Maapärskekerros: 1x1-perusvihollisilla ilman taustaruutua (säilyttää kontrastin)
    const useDecalBg = Boolean(mat.decalBg && bigUnit);
    const decalCount = Math.max(
      2,
      Math.round(mat.splatterCount * (mult === 2 ? 1.1 : 0.55))
    );
    this.spawnDecalCluster(
      x,
      y,
      mat.ramp,
      mat.decalGlyphs,
      decalCount,
      mult === 2 ? 2.2 : 1.4,
      useDecalBg,
      dirX,
      dirY,
      mat.decalLife * (bigUnit ? 0.85 : 0.65)
    );

    // Eliitin tai 2x2-vihollisen lisäspektaakkeli
    if (bigUnit) {
      this.spawnPattern("cross_star", x, y, isElite ? "solar_gold" : mat.ramp, {
        scale: 1.12,
        arms: 4,
        perArm: 1,
        prio: 5,
      });
      if (isElite) {
        this.triggerShake(1.4);
      }
    }
  }

  // Overkill-viuhka (kun yksittäinen isku ylittää loppu-HP:n >= 2x)
  spawnOverkillSplatter(x, y, dirX, dirY, rampId = "bismuth_prism", material = "flesh") {
    const mat = getMaterial(material);
    this._spawnDitherSplash(x, y, rampId, 1.25, 5, 5, 1, false, true, dirX, dirY, 0.78);
    this.spawnPattern("directional_cone", x, y, rampId, {
      scale: 1.15,
      count: 4,
      dirX,
      dirY,
      spread: 0.68,
      prio: 5,
      settlePrio: 1,
    });
    this.spawnDecalCluster(
      x + dirX * 1.4,
      y + dirY * 1.4,
      mat.ramp,
      mat.decalGlyphs,
      3,
      2.6,
      false,
      dirX,
      dirY,
      mat.decalLife * 0.75
    );
    this.triggerShake(0.85);
  }

  // Multi-Kill Resonance (automaattinen juhlaefekti massaparven niitossa)
  _recordVisualKill(x, y) {
    const now = this.elapsedTime;
    const times = this._killTimes;
    times[this._killCursor % times.length] = now;
    this._killCursor += 1;

    const win = VFX_CONFIG.multiKillWindowSec || 0.45;
    let recent = 0;
    for (let i = 0; i < times.length; i++) {
      if (now - times[i] <= win) recent++;
    }

    const tiers = VFX_CONFIG.multiKillTiers;
    for (let t = tiers.length - 1; t >= 0; t--) {
      const cfg = tiers[t];
      if (recent >= cfg.minKills && now >= this._mkCooldowns[t]) {
        this._mkCooldowns[t] = now + cfg.cooldown;
        this.spawnMultiKillBurst(x, y, cfg.tier);
        break;
      }
    }
  }

  spawnMultiKillBurst(x, y, tier = 1) {
    const tiers = VFX_CONFIG.multiKillTiers;
    let cfg = tiers[0];
    for (let i = 0; i < tiers.length; i++) {
      if (tiers[i].tier === tier) {
        cfg = tiers[i];
        break;
      }
    }
    const ramp = getRamp(cfg.ramp);

    this.addWave({
      x,
      y,
      startRadius: 0.9,
      endRadius: cfg.ringRadius,
      speed: 24 + tier * 7,
      ch: tier >= 3 ? "▓" : tier === 2 ? "▒" : "◦",
      color: ramp.colors[1],
      midCh: tier >= 2 ? "░" : null,
      midColor: ramp.colors[2],
      innerCh: "·",
      innerColor: ramp.colors[3],
      bgColor: null,
      bgPrio: 1,
      prio: 4,
      stepDensity: 1.15,
    });

    if (tier >= 2) {
      this._spawnDitherSplash(x, y, cfg.ramp, 1.15 + tier * 0.18, 4 + tier, 5, 1, true, tier >= 3);
      this.spawnPattern("verse_scatter", x, y, cfg.ramp, {
        scale: 0.95 + tier * 0.2,
        count: tier >= 3 ? 8 : 5,
        prio: 5,
      });
    }
    if (tier >= 3) {
      this.addWave({
        x,
        y,
        startRadius: 1.2,
        endRadius: cfg.ringRadius * 0.72,
        speed: 19,
        ch: "✦",
        color: PALETTE.goldBright,
        midCh: "▒",
        midColor: ramp.colors[1],
        bgColor: null,
        prio: 5,
        stepDensity: 0.9,
      });
      this.triggerRimFlash(ramp.colors[1], 0.42);
    }
    if (cfg.shake > 0) {
      this.triggerShake(cfg.shake);
    }
  }

  // 45 s vaihevaihdon ruudun yli pyyhkäisevä Unicode-säkeistöaalto
  spawnStageSweep(camX, camY, cols, rows, rampId = "ice_cyan") {
    const ramp = getRamp(rampId);
    if (this.sweeps.length >= (VFX_CONFIG.maxSweeps || 4)) {
      this.sweeps.shift();
    }
    this.sweeps.push({
      progress: 0,
      duration: 0.75,
      ramp,
      horizontal: Math.random() < 0.65,
    });
    this.triggerRimFlash(ramp.colors[1], 0.48);
  }

  // Muodostelman Warp-In -portaalikipinät
  spawnFormationWarp(x, y, rampId = "ember_amber") {
    this.spawnPattern("implosion_pull", x, y, rampId, {
      radius: 2.8,
      count: 4,
      prio: 5,
      glyphs: ["×", "+", "✦"],
    });
  }

  // Kevyt materialisoitumis-warp taustavihollisille ja saattajille (16:9-näkyvyys, prio 5, 0-GC)
  spawnEnemyWarp(x, y, enemy = null, cols = 50, rows = 34, playerX = 0, playerY = 0) {
    if (cols > 0 && rows > 0) {
      if (
        Math.abs(x - playerX) > cols * 0.5 + 3.5 ||
        Math.abs(y - playerY) > rows * 0.5 + 3.5
      ) {
        return;
      }
    }

    this._frameSpawnVfxCount += 1;
    const isElite = Boolean(enemy?.isElite);
    const size = enemy?.size || 1;
    const mat = getMaterial(enemy?.vfxMaterial || enemy?.material || "flesh");
    const rampId = isElite ? "solar_gold" : enemy?.vfxRamp || mat.ramp || "ember_amber";
    const ramp = getRamp(rampId);

    this._spawn(
      x, y, 0, 0, 0, 0, 0, 6.0, 0.2, 5, null, isElite || size >= 2, null, 1,
      "◌", ramp.colors[1], "+", ramp.colors[2], "·", ramp.colors[3], 3
    );

    if (this._frameSpawnVfxCount > 14 && !isElite) {
      return;
    }

    const startR = size >= 2 ? 2.7 : isElite ? 2.5 : 2.1;
    const count = this._scaleCount(isElite ? 5 : size >= 2 ? 4 : 3, 2);
    const g0 = isElite ? "✦" : "×";
    const baseA = Math.random() * TWO_PI;
    for (let i = 0; i < count; i++) {
      const a = baseA + (i / count) * TWO_PI + (Math.random() - 0.5) * 0.35;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const r = startR * (0.85 + Math.random() * 0.25);
      const spd = r / 0.24;
      this._spawn(
        x + cosA * r, y + sinA * r, -cosA * spd, -sinA * spd,
        0, 0, 1.4, 1.5, 0.24, 5, null, false, null, 1,
        g0, ramp.colors[1], "+", ramp.colors[2], "·", ramp.colors[3], 3
      );
    }
  }

  // Näyttävä materialisoitumis-warp pomolle
  spawnBossWarp(x, y, boss = null) {
    const rampId = boss?.vfxRamp || "solar_gold";
    const ramp = getRamp(rampId);
    this.addWave({
      x,
      y,
      startRadius: 7.5,
      endRadius: 1.5,
      speed: -24.0,
      ch: "▓",
      color: ramp.colors[1],
      innerCh: "◌",
      innerColor: ramp.colors[2],
      bgColor: ramp.bg,
      bgPrio: 1,
      prio: 6,
      stepDensity: 1.4,
    });
    this.spawnPattern("implosion_pull", x, y, rampId, {
      radius: 5.8,
      count: 14,
      swirl: 2.4,
      prio: 7,
      glyphs: ["✦", "×", "+"],
    });
    this.triggerShake(1.8);
    this.triggerRimFlash(ramp.colors[1], 0.42);
  }

  // Materialisoitumis-warp kenttäesineille, krediittikolikoille ja pomoarkulle
  spawnItemWarp(x, y, kind = "heal") {
    let rampId = "emerald_heal";
    let glyphs = ["+", "✦", "·"];
    let isMajor = false;

    if (kind === "magnet_pulse") {
      rampId = "runic_indigo";
      glyphs = ["◉", "◦", "·"];
    } else if (kind === "emp_bomb") {
      rampId = "plasma_violet";
      glyphs = ["*", "~", "·"];
    } else if (kind === "overdrive") {
      rampId = "ice_cyan";
      glyphs = ["»", "✦", "·"];
    } else if (kind === "credit_coin") {
      rampId = "solar_gold";
      glyphs = ["¢", "✦", "·"];
    } else if (kind === "verse_shrine") {
      rampId = "solar_gold";
      glyphs = ["▲", "✦", "·"];
      isMajor = true;
    } else if (kind === "echo_mirror") {
      rampId = "frost_prism";
      glyphs = ["◈", "◇", "·"];
    } else if (kind === "sinking_anchor") {
      rampId = "teal_echo";
      glyphs = ["╩", "≈", "·"];
      isMajor = true;
    } else if (kind === "sampo_shard") {
      rampId = "bismuth_prism";
      glyphs = ["✧", "✦", "¢"];
      isMajor = true;
    } else if (kind === "chest") {
      rampId = "solar_gold";
      glyphs = ["▣", "✦", "+"];
      isMajor = true;
    }

    const ramp = getRamp(rampId);
    this.spawnPattern("implosion_pull", x, y, rampId, {
      radius: isMajor ? 4.8 : 3.2,
      count: isMajor ? 10 : 6,
      swirl: isMajor ? 2.4 : 1.8,
      prio: 6,
      glyphs,
    });
    this.spawnPattern("cross_star", x, y, rampId, {
      scale: isMajor ? 1.15 : 0.8,
      arms: 4,
      perArm: 1,
      prio: 6,
    });
    if (isMajor) {
      this.addWave({
        x,
        y,
        startRadius: 5.2,
        endRadius: 1.0,
        speed: -18.0,
        ch: "✦",
        color: ramp.colors[1],
        bgColor: ramp.bg,
        bgPrio: 1,
        prio: 6,
        stepDensity: 1.1,
      });
    }
  }

  // Pomon HP-kynnysraivo (75 %, 50 %, 25 %)
  spawnBossThresholdPulse(x, y, pct = 0.5, rampId = "ember_amber") {
    const ramp = getRamp(rampId);
    this.addWave({
      x,
      y,
      startRadius: 1.8,
      endRadius: 12.5,
      speed: 30,
      ch: "▓",
      color: ramp.colors[1],
      innerCh: "░",
      innerColor: ramp.colors[2],
      bgColor: ramp.bg,
      bgPrio: 1,
      prio: 7,
      stepDensity: 1.5,
    });
    this.spawnPattern("shatter_shards", x, y, rampId, { scale: 1.5, count: 12, prio: 7 });
    this.triggerShake(2.4);
    this.triggerRimFlash(ramp.colors[1], 0.5);
  }

  // Pomon monivaiheinen 0.8 s kuolemaketju (imploosio -> sarjaräjähdykset -> supernova + valopilari)
  spawnBossDeathSequence(x, y, rampId = "bismuth_prism") {
    if (this.sequences.length >= (VFX_CONFIG.maxSequences || 6)) {
      this.sequences.shift();
    }
    this.sequences.push({
      x,
      y,
      rampId,
      elapsed: 0,
      duration: 0.82,
      burstsDone: 0,
      novaDone: false,
    });
    // Välitön sisäänpäin imeytyvä pulssi
    this.spawnPattern("implosion_pull", x, y, rampId, { radius: 8.5, count: 16, swirl: 2.5, prio: 7 });
    this.triggerShake(2.2);
  }

  spawnBossTelegraph(x, y, style = "default") {
    if (style === "charger") {
      this.spawnPattern("implosion_pull", x, y, "ember_amber", {
        radius: 1.6,
        count: 3,
        prio: 5,
        glyphs: ["!", "·"],
      });
      return;
    }

    if (style === "vortex") {
      this.spawnPattern("implosion_pull", x, y, "sakura_spark", {
        radius: 3.4,
        count: 10,
        swirl: 2.8,
        prio: 7,
        glyphs: ["¤", "~", "·"],
      });
      return;
    }

    if (style === "colossus") {
      this.spawnPattern("implosion_pull", x, y, "ember_amber", {
        radius: 3.4,
        count: 10,
        prio: 7,
        glyphs: ["▓", "!", "░"],
      });
      return;
    }

    this.spawnPattern("implosion_pull", x, y, "ember_amber", {
      radius: 2.6,
      count: 8,
      prio: 7,
      glyphs: ["!", "×", "·"],
    });
  }

  spawnBossChargeTrail(x, y) {
    for (let i = 0; i < 2; i++) {
      const ox = (Math.random() - 0.5) * 2.2;
      const oy = (Math.random() - 0.5) * 2.2;
      this._spawn(
        x + ox, y + oy, 0, 0, 0, 0, 0, 6.0, 0.28,
        5, 1, false, null, 1,
        "▒", PALETTE.dangerOrange,
        "░", PALETTE.dangerRed,
        "·", PALETTE.fleshDark, 3
      );
    }
    if (Math.random() < 0.55) {
      this.addDecal(x, y, "░", "#c2410c", "#7c2d12", "#291206", 5.5);
    }
  }

  spawnChargerTrail(x, y) {
    this._spawn(
      x + (Math.random() - 0.5) * 0.5,
      y + (Math.random() - 0.5) * 0.5,
      0, 0, 0, 0, 0, 6.0, 0.22,
      5, 1, false, null, 1,
      ":", PALETTE.dangerOrange,
      "·", PALETTE.fleshDark,
      "·", PALETTE.fleshDark, 2
    );
    if (Math.random() < 0.3) {
      this.addDecal(x, y, ",", "#7c2d12", PALETTE.terrainDim, "", 3.5);
    }
  }

  spawnSplitterBurst(x, y) {
    this.spawnPattern("shatter_shards", x, y, "void_ink", {
      scale: 1.35,
      count: 10,
      glyphs: ["┌", "┐", "└", "┘", "◢", "◣", "v"],
      prio: 5,
    });
    this.addWave({
      x,
      y,
      startRadius: 0.8,
      endRadius: 4.8,
      speed: 22,
      ch: "◌",
      color: "#e879f9",
      bgColor: "#1a082b",
      bgPrio: 1,
      prio: 5,
      stepDensity: 1.3,
    });
    this.spawnDecalCluster(x, y, "void_ink", ["░", "¤", "∙", "·"], 6, 2.2, true, 0, 0, 8.5);
  }

  spawnBossPullPulse(x, y, radius = 10.5) {
    this.addWave({
      x,
      y,
      startRadius: radius,
      endRadius: 1.4,
      speed: -24.0,
      ch: "~",
      color: PALETTE.vortexHpTiers[0],
      innerCh: "·",
      innerColor: PALETTE.dangerCrimson,
      bgColor: "#2b0b29",
      bgPrio: 1,
      prio: 7,
      stepDensity: 1.5,
    });
    this.spawnPattern("implosion_pull", x, y, "sakura_spark", {
      radius: 6.2,
      count: 12,
      swirl: 3.0,
      prio: 7,
    });
  }

  spawnBossShockwave(x, y) {
    this._spawn(
      x, y, 0, 0, 0, 0, 0, 6.0, 0.34,
      7, null, true, null, 1,
      "█", PALETTE.hitFlash,
      "▓", PALETTE.colossusHpTiers[0],
      "░", PALETTE.dangerRed, 3
    );
    this.spawnPattern("shatter_shards", x, y, "ember_amber", {
      scale: 1.6,
      count: 14,
      prio: 7,
    });
    this.spawnDecalCluster(x, y, "ember_amber", ["▒", "░", ",", "·"], 8, 3.2, true, 0, 0, 9.0);
    this.triggerShake(2.6);
  }

  spawnFieldItemEffect(x, y, itemId = "heal", extra = {}) {
    if (itemId === "magnet_pulse") {
      this.addWave({
        x,
        y,
        startRadius: 14.0,
        endRadius: 0.8,
        speed: -30.0,
        ch: "♦",
        color: PALETTE.xpMedium,
        innerCh: "▫",
        innerColor: PALETTE.xpLarge,
        bgColor: "#10173b",
        bgPrio: 1,
        prio: 7,
        stepDensity: 1.5,
      });
      this.addWave({
        x,
        y,
        startRadius: 8.5,
        endRadius: 0.6,
        speed: -22.0,
        ch: "◦",
        color: "#22d3ee",
        prio: 6,
        stepDensity: 1.2,
      });
      this.spawnPattern("implosion_pull", x, y, "runic_indigo", {
        radius: 6.8,
        count: 14,
        swirl: 3.2,
        prio: 7,
      });
      this.triggerRimFlash(PALETTE.xpMedium, 0.5);
      return;
    }

    if (itemId === "emp_bomb") {
      const maxR = Math.max(18, Math.min(36, extra.radius || 25));
      this.addWave({
        x,
        y,
        startRadius: 1.2,
        endRadius: maxR,
        speed: 58.0,
        ch: "▒",
        color: PALETTE.weaponElectric,
        innerCh: "░",
        innerColor: PALETTE.weaponPlasma,
        bgColor: "#230b38",
        bgPrio: 1,
        prio: 7,
        bold: true,
        stepDensity: 2.1,
      });
      this.addWave({
        x,
        y,
        startRadius: 1.0,
        endRadius: maxR * 0.86,
        speed: 44.0,
        ch: "~",
        color: "#22d3ee",
        innerCh: "·",
        innerColor: PALETTE.weaponPlasma,
        prio: 6,
        stepDensity: 1.4,
      });
      this.spawnPattern("lightning_fork", x, y, "plasma_violet", {
        scale: 1.9,
        count: 18,
        prio: 7,
      });
      this.spawnDecalCluster(x, y, "plasma_violet", ["~", "░", "·"], 12, 6.5, true, 0, 0, 5.5);
      this.triggerShake(3.2);
      this.triggerRimFlash(PALETTE.weaponPlasma, 0.68);
      return;
    }

    if (itemId === "overdrive") {
      this.addWave({
        x,
        y,
        startRadius: 1.0,
        endRadius: 8.5,
        speed: 32.0,
        ch: "»",
        color: PALETTE.weaponSpark,
        innerCh: "✦",
        innerColor: "#22d3ee",
        bgColor: "#08242e",
        bgPrio: 1,
        prio: 7,
        stepDensity: 1.4,
      });
      this.spawnPattern("fountain_arc", x, y, "ice_cyan", {
        scale: 1.5,
        count: 14,
        prio: 7,
      });
      this.triggerShake(1.5);
      this.triggerRimFlash("#22d3ee", 0.55);
      return;
    }

    if (itemId === "verse_shrine") {
      const maxR = Math.max(8, Math.min(18, extra.radius || 12.0));
      this.addWave({
        x,
        y,
        startRadius: 1.4,
        endRadius: maxR,
        speed: 36.0,
        ch: "═",
        color: PALETTE.goldBright,
        innerCh: "✦",
        innerColor: PALETTE.weaponIce,
        bgColor: "#2b1f05",
        bgPrio: 1,
        prio: 5,
        bold: false,
        stepDensity: 1.45,
      });
      this.spawnPattern("verse_scatter", x, y, "solar_gold", {
        scale: 1.45,
        count: 14,
        prio: 5,
        settlePrio: 2,
      });
      this.spawnDecalCluster(x, y, "solar_gold", ["▲", "✦", "·"], 6, 2.8, true, 0, 0, 7.0);
      this.triggerShake(1.8);
      this.triggerRimFlash(PALETTE.goldBright, 0.55);
      return;
    }

    if (itemId === "echo_mirror") {
      this.addWave({
        x,
        y,
        startRadius: 0.9,
        endRadius: 7.5,
        speed: 28.0,
        ch: "◇",
        color: "#e0f2fe",
        innerCh: "·",
        innerColor: "#38bdf8",
        bgColor: "#092036",
        bgPrio: 1,
        prio: 5,
        stepDensity: 1.25,
      });
      this.spawnPattern("cross_star", x, y, "frost_prism", {
        scale: 1.3,
        arms: 4,
        perArm: 2,
        prio: 5,
        settlePrio: 2,
      });
      this.triggerShake(1.1);
      this.triggerRimFlash("#38bdf8", 0.45);
      return;
    }

    if (itemId === "sinking_anchor") {
      const maxR = Math.max(6, Math.min(16, extra.radius || 10.5));
      this.addWave({
        x,
        y,
        startRadius: 1.0,
        endRadius: maxR,
        speed: 30.0,
        ch: "≈",
        color: "#5eead4",
        innerCh: "·",
        innerColor: "#14b8a6",
        bgColor: "#072624",
        bgPrio: 1,
        prio: 4,
        stepDensity: 1.35,
      });
      this.spawnPattern("ground_wave_bg", x, y, "teal_echo", {
        endRadius: maxR * 0.65,
        speed: 22,
        prio: 3,
      });
      this.spawnDecalCluster(x, y, "teal_echo", ["╩", "≈", "·"], 6, 3.0, true, 0, 0, 7.5);
      this.triggerShake(1.7);
      this.triggerRimFlash("#5eead4", 0.52);
      return;
    }

    if (itemId === "sampo_shard") {
      this.addWave({
        x,
        y,
        startRadius: 0.9,
        endRadius: 11.0,
        speed: 34.0,
        ch: "✧",
        color: PALETTE.goldBright,
        innerCh: "✦",
        innerColor: "#e879f9",
        bgColor: "#1b1033",
        bgPrio: 1,
        prio: 5,
        stepDensity: 1.35,
      });
      this.spawnPattern("verse_scatter", x, y, "bismuth_prism", {
        scale: 1.45,
        count: 14,
        prio: 5,
        settlePrio: 2,
      });
      this.spawnPattern("cross_star", x, y, "solar_gold", {
        scale: 1.35,
        arms: 6,
        perArm: 2,
        glyphs: ["+", "×", "✧", "¢"],
        prio: 5,
      });
      this.triggerShake(1.6);
      this.triggerRimFlash(PALETTE.goldBright, 0.56);
      return;
    }

    // Parannus (+)
    this.addWave({
      x,
      y,
      startRadius: 0.7,
      endRadius: 5.5,
      speed: 20.0,
      ch: "+",
      color: PALETTE.healBright,
      bgColor: "#082917",
      bgPrio: 1,
      prio: 6,
      stepDensity: 1.2,
    });
    this.spawnPattern("cross_star", x, y, "emerald_heal", {
      scale: 1.25,
      arms: 4,
      perArm: 2,
      prio: 7,
    });
    this.triggerRimFlash(PALETTE.healBright, 0.35);
  }

  spawnOverdriveSpark(x, y) {
    const ox = (Math.random() - 0.5) * 1.6;
    const oy = (Math.random() - 0.5) * 1.6;
    const prism = Math.random() < 0.4;
    this._spawn(
      x + ox, y + oy, 0, 0, 0, 0, 0, 6.0, 0.24, 3, null, false, null, 1,
      prism ? "✦" : "»", prism ? "#22d3ee" : PALETTE.weaponSpark,
      "·", prism ? "#e879f9" : PALETTE.weaponIce, "·", PALETTE.weaponIce, 2
    );
  }

  spawnVerseShrineTick(x, y, step = 1) {
    const count = 4;
    const baseA = (step - 1) * (Math.PI / 6);
    for (let i = 0; i < count; i++) {
      const a = baseA + (i / count) * TWO_PI;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      this._spawn(
        x + cosA * 1.9, y + sinA * 1.9, cosA * 2.6, sinA * 2.6,
        0, 0, 0, 6.5, 0.26, 4, 2, false, null, 1,
        i % 2 === 0 ? "✦" : "·", PALETTE.goldBright,
        "·", PALETTE.gold, "·", PALETTE.goldDim, 3
      );
    }
  }

  spawnEchoMirrorSpark(x, y) {
    const ox = (Math.random() - 0.5) * 1.2;
    const oy = (Math.random() - 0.5) * 1.2;
    const bright = Math.random() < 0.45;
    this._spawn(
      x + ox, y + oy, 0, 0, 0, 0, 0, 6.0, 0.22, 3, null, false, null, 1,
      bright ? "◇" : "·", bright ? "#e0f2fe" : "#38bdf8",
      "·", "#0369a1", "·", "#0369a1", 2
    );
  }

  spawnSinkingAnchorPulse(x, y, radius = 10.5) {
    this.addWave({
      x,
      y,
      startRadius: 1.2,
      endRadius: Math.max(4, radius),
      speed: 26.0,
      ch: "○",
      color: "#5eead4",
      innerCh: "·",
      innerColor: "#14b8a6",
      bgColor: null,
      prio: 4,
      stepDensity: 1.0,
    });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TWO_PI + 0.35;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      this._spawn(
        x + cosA * 1.6, y + sinA * 1.6, cosA * 3.2, sinA * 3.2,
        0, 0, 0, 6.5, 0.24, 4, 2, false, null, 1,
        "≈", "#5eead4", "·", "#14b8a6", "·", "#115e59", 3
      );
    }
  }

  spawnSampoShardSpark(x, y) {
    const ox = (Math.random() - 0.5) * 1.6;
    const oy = (Math.random() - 0.5) * 1.6;
    const prism = Math.random() < 0.45;
    this._spawn(
      x + ox, y + oy, 0, 0, 0, 0, 0, 6.0, 0.22, 3, null, false, null, 1,
      prism ? "✧" : "✦", prism ? "#e879f9" : PALETTE.goldBright,
      "·", prism ? "#22d3ee" : PALETTE.gold, "·", PALETTE.goldDim, 3
    );
  }

  // Verse Surge: selkeä Unicode-säeaalto (0-GC, prio <= 5 — ei koskaan peitä ●-ammuksia tai eläviä vihollisia)
  spawnVerseSurge(x, y, radius = 7.5, rampId = "teal_echo") {
    const ramp = getRamp(rampId);
    const c0 = ramp.colors[0];
    const c1 = ramp.colors[1];
    const c2 = ramp.colors[2];
    const c3 = ramp.colors[3];

    this.addWave({
      x,
      y,
      startRadius: 1.0,
      endRadius: radius,
      speed: 34.0,
      ch: "≈",
      color: c0,
      midCh: "▒",
      midColor: c1,
      innerCh: "░",
      innerColor: c2,
      bgColor: ramp.bg,
      bgPrio: 1,
      prio: 5,
      bold: false,
      stepDensity: 1.45,
    });

    const glyphs = VFX_PATTERNS.verse_scatter.glyphs;
    const gLen = glyphs.length;
    const count = this._scaleCount(10, 4);
    const baseA = Math.random() * TWO_PI;
    for (let i = 0; i < count; i++) {
      const a = baseA + (i / count) * TWO_PI + (Math.random() - 0.5) * 0.25;
      const spd = 7.5 + (i % 3) * 3.4;
      const ch = glyphs[i % gLen];
      this._spawn(
        x + Math.cos(a) * 0.9,
        y + Math.sin(a) * 0.9,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        0,
        0,
        0,
        4.6,
        0.34 + (i % 2) * 0.08,
        5,
        2,
        false,
        null,
        1,
        ch,
        c0,
        ch,
        i % 2 === 0 ? c1 : c2,
        "·",
        c3,
        3
      );
    }

    this.triggerShake(1.1);
    this.triggerRimFlash(c1, 0.34);
  }

  spawnSurgeReady(x, y, rampId = "teal_echo") {
    const ramp = getRamp(rampId);
    const c0 = ramp.colors[0];
    const c1 = ramp.colors[1];
    const c2 = ramp.colors[2];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TWO_PI + Math.PI / 4;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      this._spawn(
        x + cosA * 1.4,
        y + sinA * 1.4,
        cosA * 3.8,
        sinA * 3.8,
        0,
        0,
        0,
        7.0,
        0.24,
        4,
        2,
        false,
        null,
        1,
        i % 2 === 0 ? "♪" : "✦",
        c0,
        "·",
        c1,
        "·",
        c2,
        3
      );
    }
  }

  spawnCoinPickup(x, y) {
    this.addWave({
      x,
      y,
      startRadius: 0.6,
      endRadius: 5.2,
      speed: 22.0,
      ch: "✦",
      color: PALETTE.goldBright,
      bgColor: "#2b1f05",
      bgPrio: 1,
      prio: 7,
      stepDensity: 1.1,
    });
    this.spawnPattern("cross_star", x, y, "solar_gold", {
      scale: 1.3,
      arms: 6,
      perArm: 2,
      glyphs: ["+", "×", "✦", "¢"],
      prio: 7,
    });
    this.triggerRimFlash(PALETTE.gold, 0.45);
  }

  spawnXpTrail(x, y, value = 1) {
    if (this.quality === "low" && Math.random() < 0.6) return;
    const ch = value >= 3 ? "∙" : "·";
    const col = value >= 8 ? PALETTE.xpLarge : PALETTE.xpSmall;
    this._spawn(x, y, 0, 0, 0, 0, 0, 6.0, 0.14, 3, null, false, null, 1, ch, col, ch, col, ch, col, 1);
  }

  spawnEvolutionSpectacle(x, y, evoRampId = "bismuth_prism") {
    const ramp = getRamp(evoRampId);
    this.addWave({
      x,
      y,
      startRadius: 1.0,
      endRadius: 18.0,
      speed: 36.0,
      ch: "★",
      color: PALETTE.goldBright,
      innerCh: "✦",
      innerColor: ramp.colors[1],
      bgColor: "#2b1f05",
      bgPrio: 1,
      prio: 7,
      bold: true,
      stepDensity: 1.6,
    });
    this.addWave({
      x,
      y,
      startRadius: 0.8,
      endRadius: 13.0,
      speed: 25.0,
      ch: "◌",
      color: ramp.colors[2],
      bgColor: ramp.bg,
      bgPrio: 1,
      prio: 6,
      stepDensity: 1.4,
    });
    this.spawnPattern("verse_scatter", x, y, evoRampId, {
      scale: 1.8,
      count: 18,
      prio: 7,
    });
    this.spawnPattern("cross_star", x, y, "solar_gold", {
      scale: 1.7,
      arms: 8,
      perArm: 2,
      prio: 7,
    });
    this.spawnDecalCluster(x, y, "solar_gold", ["✦", "§", "·"], 10, 4.2, true, 0, 0, 9.0);
    this.triggerShake(3.0);
    this.triggerRimFlash(PALETTE.goldBright, 0.72);
  }

  spawnReforgeSpectacle(x, y, reforgeRampId = "solar_gold") {
    const ramp = getRamp(reforgeRampId);
    this.addWave({
      x,
      y,
      startRadius: 1.0,
      endRadius: 20.0,
      speed: 42.0,
      ch: "❖",
      color: PALETTE.goldBright,
      innerCh: "═",
      innerColor: ramp.colors[1],
      bgColor: "#2b1f05",
      bgPrio: 1,
      prio: 7,
      bold: true,
      stepDensity: 1.25,
    });
    this.spawnPattern("cross_star", x, y, "solar_gold", {
      scale: 1.6,
      arms: 6,
      perArm: 2,
      glyphs: ["+", "×", "✦", "❖"],
      prio: 7,
    });
    this.spawnPattern("verse_scatter", x, y, reforgeRampId, {
      scale: 1.5,
      count: 10,
      prio: 6,
    });
    this.spawnDecalCluster(x, y, "solar_gold", ["❖", "✦", "·"], 6, 3.8, true, 0, 0, 8.0);
    this.triggerShake(2.6);
    this.triggerRimFlash(ramp.colors[1], 0.68);
  }

  spawnScreenBorderStreaks(camX, camY, cols, rows, rampId = "ice_cyan") {
    const ramp = getRamp(rampId);
    const halfW = cols * 0.48;
    const halfH = rows * 0.46;
    for (let i = 0; i < 2; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const sx = camX + side * (halfW - Math.random() * 1.5);
      const sy = camY + (Math.random() - 0.5) * halfH * 2;
      this._spawn(
        sx, sy, 0, 14.0, 0, 0, 0, 0, 0.2,
        5, null, false, null, 1,
        "║", ramp.colors[1],
        "│", ramp.colors[2],
        "│", ramp.colors[2], 2
      );
    }
  }

  spawnPickupEffect(x, y, kind = "heal") {
    if (kind === "heal") {
      this.spawnFieldItemEffect(x, y, "heal");
      return;
    }

    if (kind === "coin") {
      this.spawnCoinPickup(x, y);
      return;
    }

    if (kind === "levelup") {
      this.addWave({
        x,
        y,
        startRadius: 1.0,
        endRadius: 13.0,
        speed: 32.0,
        ch: "♦",
        color: PALETTE.xpLarge,
        innerCh: "·",
        innerColor: "#22d3ee",
        bgColor: "#10173b",
        bgPrio: 1,
        prio: 7,
        stepDensity: 1.4,
      });
      this.spawnPattern("verse_scatter", x, y, "runic_indigo", {
        scale: 1.35,
        count: 12,
        prio: 7,
      });
      this.triggerRimFlash(PALETTE.xpLarge, 0.42);
      return;
    }

    if (kind === "chest") {
      this.addWave({
        x,
        y,
        startRadius: 1.0,
        endRadius: 11.5,
        speed: 28.0,
        ch: "▣",
        color: PALETTE.goldBright,
        innerCh: "✦",
        innerColor: PALETTE.gold,
        bgColor: "#2b1f05",
        bgPrio: 1,
        prio: 7,
        stepDensity: 1.3,
      });
      this.spawnPattern("fountain_arc", x, y, "solar_gold", {
        scale: 1.5,
        count: 14,
        prio: 7,
      });
      this.spawnDecalCluster(x, y, "solar_gold", ["✦", "·"], 8, 3.2, true, 0, 0, 8.0);
      this.triggerShake(1.8);
      this.triggerRimFlash(PALETTE.gold, 0.55);
      return;
    }

    if (kind === "evolution") {
      this.spawnEvolutionSpectacle(x, y, "bismuth_prism");
    }
  }

  update(dt, playerX, playerY) {
    this.elapsedTime += dt;
    this._frameImpactCount = 0;
    this._frameSpawnVfxCount = 0;

    // 1. Monivaiheiset pomokuolemaketjut
    for (let i = this.sequences.length - 1; i >= 0; i--) {
      const seq = this.sequences[i];
      seq.elapsed += dt;

      // 6 satunnaista esiräjähdystä 3x3-rungon ympärillä 0.10–0.60 s aikana
      const expectedBursts = Math.min(6, Math.floor((seq.elapsed - 0.08) / 0.085));
      while (seq.burstsDone < expectedBursts) {
        seq.burstsDone += 1;
        const ox = (this._vrand() - 0.5) * 3.8;
        const oy = (this._vrand() - 0.5) * 3.8;
        const ramp = seq.burstsDone % 2 === 0 ? "solar_gold" : seq.rampId;
        this._spawnDitherSplash(seq.x + ox, seq.y + oy, ramp, 1.35, 5, 5, 1, true, true);
        this.spawnPattern("shatter_shards", seq.x + ox, seq.y + oy, ramp, {
          scale: 1.35,
          count: 8,
          prio: 7,
        });
        this.triggerShake(1.8);
      }

      // Loppusupernova 0.62 s kohdalla
      if (!seq.novaDone && seq.elapsed >= 0.62) {
        seq.novaDone = true;
        const ramp = getRamp(seq.rampId);
        this.addWave({
          x: seq.x,
          y: seq.y,
          startRadius: 1.2,
          endRadius: 22.0,
          speed: 44.0,
          ch: "▓",
          color: PALETTE.goldBright,
          midCh: "▒",
          midColor: ramp.colors[1],
          innerCh: "░",
          innerColor: ramp.colors[2],
          bgColor: ramp.bg,
          bgPrio: 1,
          prio: 7,
          bold: true,
          stepDensity: 1.8,
        });
        this.addWave({
          x: seq.x,
          y: seq.y,
          startRadius: 1.0,
          endRadius: 16.0,
          speed: 30.0,
          ch: "◌",
          color: ramp.colors[2],
          bgColor: "#2b1f05",
          bgPrio: 1,
          prio: 6,
          stepDensity: 1.4,
        });
        this.spawnPattern("verse_scatter", seq.x, seq.y, seq.rampId, {
          scale: 2.1,
          count: 22,
          prio: 7,
        });
        this.spawnPattern("cross_star", seq.x, seq.y, "solar_gold", {
          scale: 2.0,
          arms: 8,
          perArm: 3,
          prio: 7,
        });
        this.spawnDecalCluster(seq.x, seq.y, seq.rampId, ["░", "✦", "§", "·"], 16, 5.2, true, 0, 0, 12.0);
        this.triggerShake(4.2);
        this.triggerRimFlash(PALETTE.goldBright, 0.78);
      }

      if (seq.elapsed >= seq.duration) {
        this.sequences.splice(i, 1);
      }
    }

    // 2. Vaihevaihtojen pyyhkäisyaallot
    for (let i = this.sweeps.length - 1; i >= 0; i--) {
      const sw = this.sweeps[i];
      sw.progress += dt / sw.duration;
      if (sw.progress >= 1) {
        this.sweeps.splice(i, 1);
      }
    }

    // 3. Rengasaallot
    const waves = this.waves;
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.radius += w.speed * dt;
      const done = w.speed >= 0 ? w.radius >= w.endRadius : w.radius <= w.endRadius;
      if (done) {
        waves.splice(i, 1);
      }
    }

    // 4. Maapärskeet (DecalPool)
    const despawnSq = this.despawnRadius * this.despawnRadius;
    if (this.activeDecalCount > 0) {
      const dCap = this.maxDecals;
      const dLife = this.decalLife;
      const dX = this.decalX;
      const dY = this.decalY;
      let activeDecals = 0;
      for (let i = 0; i < dCap; i++) {
        const l = dLife[i];
        if (l <= 0) continue;
        const next = l - dt;
        if (next <= 0) {
          dLife[i] = 0;
          continue;
        }
        const dx = dX[i] - playerX;
        const dy = dY[i] - playerY;
        if (dx * dx + dy * dy > despawnSq) {
          dLife[i] = 0;
          continue;
        }
        dLife[i] = next;
        activeDecals += 1;
      }
      this.activeDecalCount = activeDecals;
    }

    // 5. Partikkelit (kierrätetään _pool-altaaseen -> 0 GC)
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        this._pool.push(p);
        const lastIdx = list.length - 1;
        if (i !== lastIdx) list[i] = list[lastIdx];
        list.pop();
        continue;
      }

      if (p.swirl !== 0) {
        const ang = p.swirl * dt;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const nvx = p.vx * cosA - p.vy * sinA;
        const nvy = p.vx * sinA + p.vy * cosA;
        p.vx = nvx;
        p.vy = nvy;
      }

      if (p.ax !== 0) p.vx += p.ax * dt;
      if (p.ay !== 0) p.vy += p.ay * dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.drag > 0) {
        const damp = Math.max(0, 1 - p.drag * dt);
        p.vx *= damp;
        p.vy *= damp;
      }

      const dx = p.x - playerX;
      const dy = p.y - playerY;
      if (dx * dx + dy * dy > despawnSq) {
        this._pool.push(p);
        const lastIdx = list.length - 1;
        if (i !== lastIdx) list[i] = list[lastIdx];
        list.pop();
      }
    }
  }

  draw(grid, camX, camY, visualBook = 1) {
    const cols = grid.cols;
    const rows = grid.rows;
    const centerX = cols >> 1;
    const centerY = rows >> 1;
    const muteFloor = visualBook >= 2;

    // 1. Maapärskekerros (prio 1 + tumma bgPrio 1 — ei koskaan peitä hahmoja tai ●-ammuksia)
    if (this.activeDecalCount > 0) {
      const dCap = this.maxDecals;
      const dLife = this.decalLife;
      const dMax = this.decalMaxLife;
      const dX = this.decalX;
      const dY = this.decalY;
      const dCh = this.decalCh;
      const dColor = this.decalColor;
      const dFade = this.decalFadeColor;
      const dBg = this.decalBg;

      for (let i = 0; i < dCap; i++) {
        const l = dLife[i];
        if (l <= 0) continue;
        const sx = centerX + (dX[i] - camX);
        const sy = centerY + (dY[i] - camY);
        if (sx < 0 || sx >= cols || sy < 0 || sy >= rows) continue;

        const prog = 1 - l / Math.max(0.01, dMax[i]);
        const col = muteFloor
          ? prog < 0.45
            ? PALETTE.missDim
            : prog < 0.75
              ? PALETTE.terrain
              : PALETTE.terrainDim
          : prog < 0.62
            ? dColor[i]
            : dFade[i];
        const ch = prog < 0.72 ? dCh[i] : "·";
        grid.setCell(sx, sy, ch, col, 1);
        if (!muteFloor && prog < 0.55 && dBg[i]) {
          grid.setBg(sx, sy, dBg[i], 1);
        }
      }
    }

    // 2. Vaihevaihtojen pyyhkäisyaallot (prio 4–5 + bgPrio 1)
    for (let i = 0; i < this.sweeps.length; i++) {
      const sw = this.sweeps[i];
      const ramp = sw.ramp;
      if (sw.horizontal) {
        const py = Math.floor(sw.progress * rows);
        for (let x = 0; x < cols; x += 2) {
          grid.setBg(x, py, ramp.bg, 1);
          grid.setBg(x + 1, py, ramp.bg, 1);
          const ch = x % 6 === 0 ? "╬" : "═";
          grid.setCell(x, py, ch, ramp.colors[1], 5);
          if (py - 1 >= 0 && x % 4 === 0) {
            grid.setCell(x, py - 1, "·", ramp.colors[2], 3);
          }
        }
      } else {
        const px = Math.floor(sw.progress * cols);
        for (let y = 0; y < rows; y += 2) {
          grid.setBg(px, y, ramp.bg, 1);
          grid.setCell(px, y, y % 6 === 0 ? "╬" : "║", ramp.colors[1], 5);
        }
      }
    }

    // 3. Laajenevat / supistuvat rengasaallot
    for (let i = 0; i < this.waves.length; i++) {
      const w = this.waves[i];
      if (w.radius <= 0.4) continue;
      const wx0 = centerX + (w.x - camX);
      const wy0 = centerY + (w.y - camY);
      if (
        wx0 + w.radius < -2 ||
        wx0 - w.radius > cols + 2 ||
        wy0 + w.radius < -2 ||
        wy0 - w.radius > rows + 2
      ) {
        continue;
      }

      const steps = Math.max(16, Math.ceil(TWO_PI * w.radius * w.stepDensity));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * TWO_PI;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const gx = wx0 + cosA * w.radius;
        const gy = wy0 + sinA * w.radius;
        grid.setCell(gx, gy, w.ch, w.color, w.prio, null, w.bold);
        if (w.bgColor && s % 2 === 0) {
          grid.setBg(gx, gy, w.bgColor, w.bgPrio);
        }

        if (w.midCh && w.radius > 1.7 && s % 2 === 0) {
          const mr = w.radius - 0.95;
          grid.setCell(
            wx0 + cosA * mr,
            wy0 + sinA * mr,
            w.midCh,
            w.midColor || w.innerColor || w.color,
            Math.max(2, w.prio - 1)
          );
        }

        if (w.innerCh && w.radius > (w.midCh ? 2.7 : 2.2) && s % 2 === 0) {
          const ir = w.radius - (w.midCh ? 1.85 : 1.15);
          grid.setCell(
            wx0 + cosA * ir,
            wy0 + sinA * ir,
            w.innerCh,
            w.innerColor,
            Math.max(1, w.prio - 2)
          );
        }
      }
    }

    // 4. Yksittäiset partikkelit
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const sx = centerX + (p.x - camX);
      const sy = centerY + (p.y - camY);
      if (sx < -1 || sx >= cols + 1 || sy < -1 || sy >= rows + 1) continue;

      const progress = 1 - p.life / Math.max(0.001, p.maxLife);
      const stageIdx =
        p.sLen <= 1 ? 0 : Math.min(p.sLen - 1, Math.max(0, Math.floor(progress * p.sLen)));
      const ch =
        stageIdx === 0
          ? p.s0ch
          : stageIdx === 1
            ? p.s1ch
            : stageIdx === 2
              ? p.s2ch
              : p.s3ch;
      const color =
        stageIdx === 0
          ? p.s0col
          : stageIdx === 1
            ? p.s1col
            : stageIdx === 2
              ? p.s2col
              : p.s3col;
      const prio =
        p.settlePrio !== null && progress > 0.55 ? p.settlePrio : p.prio;
      const drawColor =
        muteFloor && prio === 1 && progress > 0.55
          ? progress < 0.78
            ? PALETTE.missDim
            : PALETTE.terrain
          : color;

      grid.setCell(sx, sy, ch, drawColor, prio, null, p.bold && progress < 0.45);
      if (p.bgColor && progress < (muteFloor ? 0.35 : 0.45)) {
        grid.setBg(sx, sy, p.bgColor, p.bgPrio);
      }
    }
  }

  getVfxStats() {
    return {
      quality: this.quality,
      activeParticles: this.list.length,
      maxParticles: this.maxParticles,
      activeDecals: this.activeDecalCount,
      maxDecals: this.maxDecals,
      activeWaves: this.waves.length,
      activeSweeps: this.sweeps.length,
      activeSequences: this.sequences.length,
    };
  }
}