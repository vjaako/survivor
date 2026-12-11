import { WAVE_CONFIG, ENEMY_CONFIG, ENEMY_TYPES, CREDIT_COIN_CONFIG, PALETTE, VFX_STAGE_BIOMES } from "./config.js";

export class WaveManager {
  constructor() {
    this.reset();
  }

  reset() {
    this.stageIndex = 0;
    this.activeStage = null;
    this.stageTimer = 0;
    this.spawnTimer = 0.5;
    this.bossCount = 0;
    this.warningTimer = 0;
    this.bossState = "none"; // "none" | "warning" | "active" | "cooldown"
    this.postBossTimer = 0;
    this.stageBossId = null;
    this.stageBossType = null;
    this.firedFormations = new Set();

    this.endlessMode = false;
    this.endlessCycle = 0;
    this.endlessWaveInCycle = 0;
    this.endlessBossIndex = 0;
    this.completedTimeline = false;

    this.stageCoinSpawnAt = null;
    this.stageCoinSpawned = false;

    this.stageAnnounced = false;
    this.pendingEvents = [];
  }

  getTimeline() {
    return Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  }

  getCurrentStage() {
    if (this.activeStage) return this.activeStage;
    const timeline = this.getTimeline();
    return timeline[Math.min(this.stageIndex, Math.max(0, timeline.length - 1))] || null;
  }

  getCurrentBiomeTint() {
    const stage = this.getCurrentStage();
    if (stage?.vfx?.terrainTint) return stage.vfx.terrainTint;
    const biome = VFX_STAGE_BIOMES[this.stageIndex % VFX_STAGE_BIOMES.length];
    return biome ? { dim: biome.dim, main: biome.main, cross: biome.cross } : null;
  }

  getStageSummary() {
    const timeline = this.getTimeline();
    const stage = this.getCurrentStage();
    return {
      index: this.stageIndex,
      total: timeline.length,
      id: stage?.id || "",
      title: stage?.title || "",
      type: stage?.type || "normal",
      bossState: this.bossState,
      stageTimer: this.stageTimer,
      duration: stage?.duration || WAVE_CONFIG.normalStageDuration,
      endlessMode: this.endlessMode,
      endlessCycle: this.endlessCycle,
      completedTimeline: this.completedTimeline,
    };
  }

  pickEnemyType(weights) {
    const entries = Object.entries(weights || { swarmer: 100 });
    let total = 0;
    for (const [, w] of entries) {
      total += Math.max(0, w);
    }
    if (total <= 0) return entries[0]?.[0] || "swarmer";

    let roll = Math.random() * total;
    for (const [typeId, w] of entries) {
      roll -= Math.max(0, w);
      if (roll <= 0) return typeId;
    }
    return entries[0][0];
  }

  pushEvent(ev) {
    if (!ev) return;
    this.pendingEvents.push(ev);
  }

  drainEvents() {
    if (this.pendingEvents.length === 0) return [];
    const copy = this.pendingEvents;
    this.pendingEvents = [];
    return copy;
  }

  buildEndlessStage(isBoss) {
    const cfg = WAVE_CONFIG.endless;
    const waveNum = this.endlessCycle * (cfg.wavesPerBoss + 1) + this.endlessWaveInCycle + 1;

    if (isBoss) {
      const order = cfg.bossOrder || ["boss_warden", "boss_vortex", "boss_colossus"];
      const idx = this.endlessBossIndex;
      const bossType = order[idx % order.length];
      const bossDef = ENEMY_TYPES[bossType] || ENEMY_TYPES.boss_warden;
      const typeNorm = cfg.bossBaseScaleByType?.[bossType] ?? 1.0;
      const bossHpScale = typeNorm * (cfg.baseBossHpScale + idx * cfg.bossHpScalePerBoss);
      const bgHpScale = cfg.baseHpScale + waveNum * cfg.hpScalePerWave;
      const bossSpawnInterval = Math.max(0.45, 0.62 - idx * 0.03);
      this.endlessBossIndex += 1;

      return {
        id: `endless_boss_${this.endlessBossIndex}`,
        type: "boss",
        duration: cfg.bossDuration || WAVE_CONFIG.bossStageDuration,
        title: `∞ BOSS #${this.endlessBossIndex} // ${bossDef.name}`,
        subtitle: "Beyond the charted mire • Fell the guardian for a chest",
        bossType,
        bossHpScale,
        escorts: ["tank", "charger", "shooter", "splitter", "charger", "shooter"],
        spawnInterval: bossSpawnInterval,
        batchMin: 1,
        batchMax: idx >= 3 ? 2 : 1,
        hpScale: bgHpScale,
        weights: cfg.bossBgWeights || { swarmer: 30, runner: 26, charger: 26, shooter: 18 },
        vfx: (() => {
          const b = VFX_STAGE_BIOMES[(this.endlessBossIndex * 3 + 3) % VFX_STAGE_BIOMES.length];
          return {
            biomeId: b.id,
            terrainTint: { dim: b.dim, main: b.main, cross: b.cross },
            transitionSweepRamp: "bismuth_prism",
            formationWarpRamp: "solar_gold",
          };
        })(),
      };
    }

    const fOrder = cfg.formationOrder || ["ring", "rush", "phalanx", "crossfire"];
    const f1Id = fOrder[(waveNum - 1) % fOrder.length];
    const f2Id = fOrder[(waveNum + 1) % fOrder.length];
    const f1Def = WAVE_CONFIG.formations[f1Id];
    const f2Def = WAVE_CONFIG.formations[f2Id];

    const hpScale = cfg.baseHpScale + waveNum * cfg.hpScalePerWave;
    const minInterval = cfg.minSpawnInterval || 0.11;
    const spawnInterval = Math.max(
      minInterval,
      (cfg.baseSpawnInterval || 0.19) - waveNum * (cfg.spawnIntervalDecay || 0.007)
    );
    const spawnIntervalEnd = Math.max(minInterval, spawnInterval - 0.03);

    const formations = [
      {
        at: 12,
        id: f1Id,
        label: f1Def?.name || f1Id.toUpperCase(),
        composition: this.buildEndlessFormationComp(f1Id, waveNum),
      },
      {
        at: 29,
        id: f2Id,
        label: f2Def?.name || f2Id.toUpperCase(),
        composition: this.buildEndlessFormationComp(f2Id, waveNum + 1),
      },
    ];

    return {
      id: `endless_wave_${waveNum}`,
      type: "normal",
      duration: cfg.normalDuration || WAVE_CONFIG.normalStageDuration,
      title: `∞ ENDLESS WAVE ${waveNum}`,
      subtitle: `${f1Def?.name || f1Id} & ${f2Def?.name || f2Id} • Foes ×${hpScale.toFixed(1)}`,
      spawnInterval,
      spawnIntervalEnd,
      batchMin: waveNum >= 6 ? 2 : 1,
      batchMax: Math.min(4, 2 + Math.floor(waveNum / 5)),
      hpScale,
      weights: cfg.weights,
      formations,
      vfx: (() => {
        const b = VFX_STAGE_BIOMES[(waveNum + 2) % VFX_STAGE_BIOMES.length];
        return {
          biomeId: b.id,
          terrainTint: { dim: b.dim, main: b.main, cross: b.cross },
          transitionSweepRamp: b.sweepRamp,
          formationWarpRamp: b.sweepRamp,
        };
      })(),
    };
  }

  buildEndlessFormationComp(formationId, seed) {
    const tier = Math.max(0, Math.floor((seed - 1) / 2));
    const elites = Math.min(7, 2 + Math.floor(seed / 2));

    if (formationId === "ring") {
      return {
        main: seed % 2 === 0 ? "runner" : "swarmer",
        accent: seed % 3 === 0 ? "splitter" : "charger",
        count: Math.min(44, 26 + tier * 2),
        radius: 23,
        eliteCount: elites,
        eliteType: seed % 2 === 0 ? "charger" : "runner",
      };
    }
    if (formationId === "rush") {
      return {
        main: seed % 2 === 0 ? "charger" : "runner",
        support: "runner",
        count: Math.min(28, 16 + tier * 2),
        dist: 22,
        eliteCount: elites,
        eliteType: "charger",
      };
    }
    if (formationId === "phalanx") {
      return {
        front: seed % 2 === 0 ? "tank" : "splitter",
        back: "shooter",
        frontCount: Math.min(8, 4 + Math.floor(tier / 2)),
        backCount: Math.min(10, 6 + Math.floor(tier / 2)),
        dist: 22,
        eliteCount: Math.min(5, 2 + Math.floor(tier / 2)),
        eliteType: "shooter",
      };
    }
    return {
      shooter: "shooter",
      escort: seed % 2 === 0 ? "charger" : "runner",
      perSide: Math.min(6, 3 + Math.floor(tier / 2)),
      dist: 21,
      fourWay: true,
      eliteCount: Math.min(5, 2 + Math.floor(tier / 2)),
      eliteType: "shooter",
    };
  }

  activateStage(stage, audio = null, announce = true) {
    if (!stage) return;
    this.activeStage = stage;
    this.stageTimer = 0;
    this.spawnTimer = 0.35;
    this.firedFormations.clear();
    this.stageAnnounced = true;

    if (stage.type === "boss") {
      this.bossState = "warning";
      this.warningTimer = WAVE_CONFIG.bossWarningDuration;
      this.postBossTimer = 0;
      this.stageBossId = null;
      this.stageBossType = stage.bossType || WAVE_CONFIG.bossType;
      this.stageCoinSpawnAt = null;
      this.stageCoinSpawned = true;
      audio?.playBossWarning();

      if (announce) {
        const bossDef = ENEMY_TYPES[this.stageBossType];
        this.pushEvent({
          kind: "boss_stage",
          title: stage.title || `BOSS // ${bossDef?.name || "BOSS"}`,
          subtitle: stage.verse || stage.subtitle || "",
          color: PALETTE.dangerWarning,
          duration: 3.4,
          vfxSweepRamp: stage.vfx?.transitionSweepRamp || "solar_gold",
        });
      }
      return;
    }

    this.bossState = "none";
    this.warningTimer = 0;
    this.postBossTimer = 0;
    this.stageBossId = null;
    this.stageBossType = null;

    if (CREDIT_COIN_CONFIG.enabled) {
      const dur = stage.duration || WAVE_CONFIG.normalStageDuration || 45;
      const minD = CREDIT_COIN_CONFIG.minDelaySec ?? 6;
      const maxD = Math.max(minD + 2, dur - (CREDIT_COIN_CONFIG.maxDelayMarginSec ?? 8));
      this.stageCoinSpawnAt = minD + Math.random() * (maxD - minD);
      this.stageCoinSpawned = false;
    } else {
      this.stageCoinSpawnAt = null;
      this.stageCoinSpawned = true;
    }

    if (announce) {
      const timeline = this.getTimeline();
      const prefix = this.endlessMode
        ? "∞"
        : `STAGE ${this.stageIndex + 1}/${timeline.length}`;
      this.pushEvent({
        kind: "stage",
        title: `${prefix} // ${stage.title}`,
        subtitle: stage.verse || stage.subtitle || "",
        color: this.endlessMode ? PALETTE.gold : PALETTE.weaponIce,
        duration: 3.2,
        vfxSweepRamp: stage.vfx?.transitionSweepRamp || (this.endlessMode ? "bismuth_prism" : "ice_cyan"),
      });
      if (this.stageIndex > 0 || this.endlessMode) {
        audio?.playStageAlert("stage");
      }
    }
  }

  beginTimelineStage(index, audio = null, announce = true) {
    const timeline = this.getTimeline();
    if (timeline.length === 0) return;
    const clamped = Math.max(0, Math.min(timeline.length - 1, Math.floor(index)));
    this.stageIndex = clamped;
    this.endlessMode = false;
    this.completedTimeline = false;
    this.activateStage(timeline[clamped], audio, announce);
  }

  enterEndlessMode(audio = null) {
    this.endlessMode = true;
    this.completedTimeline = true;
    this.endlessCycle = 0;
    this.endlessWaveInCycle = 0;
    const stage = this.buildEndlessStage(false);
    this.activateStage(stage, audio, true);
  }

  // Debug-hyppy suoraan mihin tahansa aikajanan vaiheeseen (0-pohjainen indeksi)
  jumpToStage(index, enemyManager = null, audio = null) {
    const timeline = this.getTimeline();
    if (timeline.length === 0) return null;
    const clamped = Math.max(0, Math.min(timeline.length - 1, Math.floor(index || 0)));

    // Jos kentällä oli vanha pomo, poistetaan se jotta uusi vaihe käynnistyy puhtaasti
    if (enemyManager) {
      for (let i = enemyManager.list.length - 1; i >= 0; i--) {
        if (enemyManager.list[i].isBoss) {
          enemyManager.list.splice(i, 1);
        }
      }
    }

    this.beginTimelineStage(clamped, audio, true);
    return this.getStageSummary();
  }

  // Kutsutaan debugin clearEnemies()-komennossa, ettei tyhjennys laukaise voittoa vahingossa
  clearActiveBossTracking() {
    if (this.bossState === "active") {
      this.stageBossId = null;
      this.bossState = "none";
    }
  }

  canPlaceFormationUnit(enemyManager, x, y, playerX, playerY) {
    if (Math.hypot(x - playerX, y - playerY) < 8.5) return false;
    const boss = enemyManager.getActiveBoss();
    if (boss) {
      const clear = (boss.hitRadius || 1.65) + (boss.cfg?.escortClearRadius || 3.4) + 1.5;
      if (Math.hypot(x - boss.x, y - boss.y) < clear) return false;
    }
    return true;
  }

  addFormationUnit(
    enemyManager,
    typeId,
    x,
    y,
    hpScale,
    playerX,
    playerY,
    isElite = false,
    particles = null,
    warpRamp = "ember_amber",
    emitWarp = false
  ) {
    // Sallitaan pieni jousto katon yli, jotta muodostelman muoto säilyy tunnistettavana
    if (enemyManager.list.length >= enemyManager.maxEnemies + 90) return false;
    if (!this.canPlaceFormationUnit(enemyManager, x, y, playerX, playerY)) return false;

    const base = ENEMY_TYPES[typeId] || ENEMY_TYPES.swarmer;
    const enemy = enemyManager.createEnemy(base, x, y, hpScale, { isElite });
    enemyManager.list.push(enemy);
    if (particles) {
      if (emitWarp) {
        particles.spawnFormationWarp(x, y, isElite ? "solar_gold" : warpRamp);
      } else {
        particles.spawnEnemyWarp(x, y, enemy, 0, 0, playerX, playerY);
      }
    }
    return true;
  }

  // Muodostelma 1: Piiritysrengas pelaajan ympärille (+ mahdolliset eliittikärjet)
  spawnRingFormation(enemyManager, cols, rows, playerX, playerY, hpScale, comp, particles = null, warpRamp = "ember_amber") {
    const count = Math.max(8, Math.min(96, comp.count || 14));
    const mainType = comp.main || "swarmer";
    const accentType = comp.accent || null;
    const eliteCount = Math.max(0, Math.min(24, comp.eliteCount || 0));
    const eliteType = comp.eliteType || accentType || mainType;
    const radius =
      typeof comp.radius === "number" && Number.isFinite(comp.radius)
        ? Math.max(10.0, Math.min(28.0, comp.radius))
        : 21.5;
    const offset = Math.random() * Math.PI * 2;
    let spawned = 0;

    for (let i = 0; i < count; i++) {
      const a = offset + (i / count) * Math.PI * 2;
      const typeId = accentType && i % 4 === 0 ? accentType : mainType;
      const x = playerX + Math.cos(a) * radius;
      const y = playerY + Math.sin(a) * radius;
      if (this.addFormationUnit(enemyManager, typeId, x, y, hpScale, playerX, playerY, false, particles, warpRamp, i % 4 === 0)) {
        spawned += 1;
      }
    }

    for (let e = 0; e < eliteCount; e++) {
      const a = offset + ((e + 0.5) / eliteCount) * Math.PI * 2;
      const r = Math.max(10.5, radius - 1.0);
      const x = playerX + Math.cos(a) * r;
      const y = playerY + Math.sin(a) * r;
      if (this.addFormationUnit(enemyManager, eliteType, x, y, hpScale, playerX, playerY, true, particles, warpRamp, true)) {
        spawned += 1;
      }
    }
    return spawned;
  }

  // Muodostelma 2: Nopea rynnäkköryhmä (V-kiila) yhdeltä sivulta
  spawnRushFormation(enemyManager, cols, rows, playerX, playerY, hpScale, comp, particles = null, warpRamp = "ember_amber") {
    const count = Math.max(5, Math.min(64, comp.count || 8));
    const mainType = comp.main || "runner";
    const supportType = comp.support || mainType;
    const eliteCount = Math.max(0, Math.min(24, comp.eliteCount || 0));
    const eliteType = comp.eliteType || mainType;

    const sideAngle = Math.floor(Math.random() * 4) * (Math.PI / 2) + (Math.random() - 0.5) * 0.4;
    const dist =
      typeof comp.dist === "number" && Number.isFinite(comp.dist)
        ? Math.max(10.0, Math.min(28.0, comp.dist))
        : 21.5;
    const fx = Math.cos(sideAngle);
    const fy = Math.sin(sideAngle);
    const px = -fy;
    const py = fx;

    const anchorX = playerX + fx * dist;
    const anchorY = playerY + fy * dist;
    let spawned = 0;

    for (let i = 0; i < count; i++) {
      const rank = Math.floor((i + 1) / 2);
      const side = i === 0 ? 0 : i % 2 === 1 ? -1 : 1;
      const backShift = rank * 1.35;
      const lateralShift = side * rank * 1.55;
      const x = anchorX + fx * backShift + px * lateralShift;
      const y = anchorY + fy * backShift + py * lateralShift;
      const isElite = i < eliteCount;
      const typeId = isElite ? eliteType : i < Math.ceil(count * 0.65) ? mainType : supportType;
      if (this.addFormationUnit(enemyManager, typeId, x, y, hpScale, playerX, playerY, isElite, particles, warpRamp, isElite || i % 3 === 0)) {
        spawned += 1;
      }
    }
    return spawned;
  }

  // Muodostelma 3: 2x2-tankkien/jakautujien eturintama + ampujat/saattue takana
  spawnPhalanxFormation(enemyManager, cols, rows, playerX, playerY, hpScale, comp, particles = null, warpRamp = "ember_amber") {
    const frontType = comp.front || "tank";
    const backType = comp.back || "shooter";
    const frontCount = Math.max(2, Math.min(20, comp.frontCount || 3));
    const backCount = Math.max(3, Math.min(32, comp.backCount || 5));
    const eliteCount = Math.max(0, Math.min(24, comp.eliteCount || 0));
    const eliteType = comp.eliteType || backType;

    const sideAngle = Math.floor(Math.random() * 4) * (Math.PI / 2);
    const dist =
      typeof comp.dist === "number" && Number.isFinite(comp.dist)
        ? Math.max(10.0, Math.min(28.0, comp.dist))
        : 21.5;
    const fx = Math.cos(sideAngle);
    const fy = Math.sin(sideAngle);
    const px = -fy;
    const py = fx;

    const frontCenterX = playerX + fx * dist;
    const frontCenterY = playerY + fy * dist;
    let spawned = 0;

    const frontSpacing = 3.2;
    for (let i = 0; i < frontCount; i++) {
      const lateral = (i - (frontCount - 1) / 2) * frontSpacing;
      const x = frontCenterX + px * lateral;
      const y = frontCenterY + py * lateral;
      const isFrontElite = eliteType === frontType && i < eliteCount;
      if (this.addFormationUnit(enemyManager, frontType, x, y, hpScale, playerX, playerY, isFrontElite, particles, warpRamp, isFrontElite || i % 2 === 0)) {
        spawned += 1;
      }
    }

    const backCenterX = frontCenterX + fx * 3.0;
    const backCenterY = frontCenterY + fy * 3.0;
    const backSpacing = 2.1;
    let backElitesPlaced = 0;
    for (let i = 0; i < backCount; i++) {
      const lateral = (i - (backCount - 1) / 2) * backSpacing;
      const x = backCenterX + px * lateral;
      const y = backCenterY + py * lateral;
      const makeElite = eliteType !== frontType && backElitesPlaced < eliteCount;
      if (makeElite) backElitesPlaced += 1;
      const typeId = makeElite ? eliteType : backType;
      if (this.addFormationUnit(enemyManager, typeId, x, y, hpScale, playerX, playerY, makeElite, particles, warpRamp, makeElite || i % 3 === 0)) {
        spawned += 1;
      }
    }

    return spawned;
  }

  // Muodostelma 4: Ristituli vastakkaisilta sivuilta (tai 4 suunnasta)
  spawnCrossfireFormation(enemyManager, cols, rows, playerX, playerY, hpScale, comp, particles = null, warpRamp = "ember_amber") {
    const shooterType = comp.shooter || "shooter";
    const escortType = comp.escort || "swarmer";
    const perSide = Math.max(2, Math.min(20, comp.perSide || 3));
    const fourWay = Boolean(comp.fourWay);
    const eliteCount = Math.max(0, Math.min(32, comp.eliteCount || 0));
    const eliteType = comp.eliteType || shooterType;

    const horizontal = Math.random() < 0.5;
    const angles = fourWay
      ? [0, Math.PI, Math.PI / 2, -Math.PI / 2]
      : horizontal
        ? [0, Math.PI]
        : [Math.PI / 2, -Math.PI / 2];

    let spawned = 0;
    let elitesLeft = eliteCount;

    for (const a of angles) {
      const fx = Math.cos(a);
      const fy = Math.sin(a);
      const px = -fy;
      const py = fx;

      const dist =
        typeof comp.dist === "number" && Number.isFinite(comp.dist)
          ? Math.max(10.0, Math.min(28.0, comp.dist))
          : 21.0;
      const baseX = playerX + fx * dist;
      const baseY = playerY + fy * dist;

      for (let i = 0; i < perSide; i++) {
        const lateral = (i - (perSide - 1) / 2) * 2.6;
        const sx = baseX + px * lateral;
        const sy = baseY + py * lateral;
        const isCenter = i === Math.floor(perSide / 2);
        const makeElite = isCenter && elitesLeft > 0;
        if (makeElite) elitesLeft -= 1;
        const typeId = makeElite
          ? eliteType
          : isCenter || perSide <= 2
            ? shooterType
            : i % 2 === 0
              ? shooterType
              : escortType;
        if (this.addFormationUnit(enemyManager, typeId, sx, sy, hpScale, playerX, playerY, makeElite, particles, warpRamp, makeElite || i % 3 === 0)) {
          spawned += 1;
        }
      }
    }

    for (let k = 0; k < elitesLeft; k++) {
      const a = angles[k % angles.length] + 0.28;
      const sx = playerX + Math.cos(a) * 14.5;
      const sy = playerY + Math.sin(a) * 14.5;
      if (this.addFormationUnit(enemyManager, eliteType, sx, sy, hpScale, playerX, playerY, true, particles, warpRamp, true)) {
        spawned += 1;
      }
    }

    return spawned;
  }

  spawnFormation(
    formationId,
    enemyManager,
    cols,
    rows,
    playerX,
    playerY,
    hpScale = 1,
    customComposition = null,
    labelOverride = null,
    audio = null,
    particles = null
  ) {
    const def = WAVE_CONFIG.formations[formationId];
    if (!def) return 0;

    const comp = {
      ...(def.defaultComposition || {}),
      ...(customComposition || {}),
    };

    const warpRamp = this.getCurrentStage()?.vfx?.formationWarpRamp || "ember_amber";
    let count = 0;
    if (formationId === "ring") {
      count = this.spawnRingFormation(enemyManager, cols, rows, playerX, playerY, hpScale, comp, particles, warpRamp);
    } else if (formationId === "rush") {
      count = this.spawnRushFormation(enemyManager, cols, rows, playerX, playerY, hpScale, comp, particles, warpRamp);
    } else if (formationId === "phalanx") {
      count = this.spawnPhalanxFormation(enemyManager, cols, rows, playerX, playerY, hpScale, comp, particles, warpRamp);
    } else if (formationId === "crossfire") {
      count = this.spawnCrossfireFormation(enemyManager, cols, rows, playerX, playerY, hpScale, comp, particles, warpRamp);
    }

    if (count > 0) {
      const label = labelOverride || def.name;
      this.pushEvent({
        kind: "formation",
        title: `▲ FORMATION // ${label}`,
        subtitle: `${count} foes incoming`,
        color: def.color || PALETTE.dangerOrange,
        duration: 2.8,
      });
      audio?.playStageAlert("formation");
      particles?.triggerRimFlash(def.color || PALETTE.dangerOrange, 0.32);
    }

    return count;
  }

  spawnBossWithEscorts(
    enemyManager,
    cols,
    rows,
    playerX,
    playerY,
    bossType,
    hpScale,
    escortTypes = [],
    eliteEscortTypes = [],
    particles = null
  ) {
    const boss = enemyManager.spawnBoss(cols, rows, playerX, playerY, bossType, hpScale, particles);
    const escorts = Array.isArray(escortTypes) ? escortTypes : [];
    const eliteEscorts = Array.isArray(eliteEscortTypes) ? eliteEscortTypes : [];
    const total = escorts.length + eliteEscorts.length;

    for (let k = 0; k < total; k++) {
      const isElite = k >= escorts.length;
      const typeId = isElite ? eliteEscorts[k - escorts.length] : escorts[k];
      const angle = (k / Math.max(1, total)) * Math.PI * 2 + 0.4;
      const dist = (boss.hitRadius || 1.65) + (boss.cfg?.escortClearRadius || 3.4) + 1.6;
      const ex = boss.x + Math.cos(angle) * dist;
      const ey = boss.y + Math.sin(angle) * dist;
      const base = ENEMY_TYPES[typeId || "swarmer"] || ENEMY_TYPES.swarmer;

      if (enemyManager.list.length < enemyManager.maxEnemies + 32) {
        const escort = enemyManager.createEnemy(base, ex, ey, Math.max(1, hpScale * 0.95), { isElite });
        enemyManager.list.push(escort);
        particles?.spawnEnemyWarp(ex, ey, escort, cols, rows, playerX, playerY);
      }
    }

    return boss;
  }

  // Kutsutaan heti kun pomo kaatuu; palauttaa { victory: true }, jos aikajanan viimeinen pomo kaatui.
  onBossDefeated(deadBoss) {
    if (!deadBoss || !deadBoss.isBoss) {
      return { victory: false };
    }

    // Jos kyseessä on erillinen debug-pomo tavallisen vaiheen aikana, ei muuteta aikajanan tilaa
    if (this.stageBossId === null || deadBoss.id !== this.stageBossId) {
      return { victory: false };
    }

    this.stageBossId = null;
    const bossCfg = ENEMY_TYPES[deadBoss.type] || null;
    const bossName = deadBoss.name || bossCfg?.name || "BOSS";
    const deathVerse = bossCfg?.deathVerse || "";
    const timeline = this.getTimeline();
    const isFinalTimelineBoss =
      !this.endlessMode &&
      timeline.length > 0 &&
      this.stageIndex >= timeline.length - 1;

    if (isFinalTimelineBoss) {
      this.completedTimeline = true;
      this.bossState = "none";
      return {
        victory: true,
        bossName,
        deathVerse,
      };
    }

    // Väli-pomo tai Loputtoman tilan pomo -> lyhyt hengähdys + kuolinsäe HUDiin
    this.bossState = "cooldown";
    this.postBossTimer = WAVE_CONFIG.postBossDelay || 2.5;
    if (deathVerse) {
      this.pushEvent({
        kind: "boss_death",
        title: `✦ ${bossName}`,
        subtitle: deathVerse,
        color: PALETTE.goldBright,
        duration: 5.0,
      });
    }
    return {
      victory: false,
      bossName,
      deathVerse,
    };
  }

  advanceAfterStage(audio = null) {
    if (this.endlessMode) {
      const cfg = WAVE_CONFIG.endless;
      const wavesPerBoss = cfg.wavesPerBoss || 2;

      if (this.activeStage?.type === "boss") {
        this.endlessCycle += 1;
        this.endlessWaveInCycle = 0;
        this.activateStage(this.buildEndlessStage(false), audio, true);
        return;
      }

      this.endlessWaveInCycle += 1;
      if (this.endlessWaveInCycle >= wavesPerBoss) {
        this.activateStage(this.buildEndlessStage(true), audio, true);
      } else {
        this.activateStage(this.buildEndlessStage(false), audio, true);
      }
      return;
    }

    const timeline = this.getTimeline();
    if (this.stageIndex + 1 < timeline.length) {
      this.beginTimelineStage(this.stageIndex + 1, audio, true);
    } else {
      this.completedTimeline = true;
    }
  }

  update(dt, elapsedTime, enemyManager, cols, rows, playerX, playerY, audio, particles = null) {
    // Aloitetaan aikajanan ensimmäinen vaihe vasta pelin käynnistyessä
    if (!this.stageAnnounced) {
      this.beginTimelineStage(0, audio, true);
    }

    const stage = this.getCurrentStage();
    if (!stage) {
      return { events: this.drainEvents(), spawnCoin: false };
    }

    let spawnCoin = false;
    this.stageTimer += dt;
    const activeBoss = enemyManager.getActiveBoss();

    // --- 1. POMOJAKSO (erillinen 75 s rytmi, etenee vasta pomon kaatuessa) ---
    if (stage.type === "boss") {
      if (this.bossState === "warning") {
        this.warningTimer -= dt;
        if (this.warningTimer <= 0) {
          this.warningTimer = 0;
          const bossType = stage.bossType || WAVE_CONFIG.bossType;
          const hpScale = stage.bossHpScale || 1.0;
          const boss = this.spawnBossWithEscorts(
            enemyManager,
            cols,
            rows,
            playerX,
            playerY,
            bossType,
            hpScale,
            stage.escorts,
            stage.eliteEscorts,
            particles
          );
          this.bossCount += 1;
          this.stageBossId = boss ? boss.id : null;
          this.bossState = "active";
        }
      } else if (this.bossState === "active") {
        // Varamekanismi: jos vaihepomo kaatui ilman ulkoista onBossDefeated-kutsua (esim. Osa 1/2 yksinään)
        const stageBossStillAlive =
          this.stageBossId !== null &&
          enemyManager.list.some((e) => e.id === this.stageBossId);

        if (!stageBossStillAlive) {
          const timeline = this.getTimeline();
          const isFinal = !this.endlessMode && this.stageIndex >= timeline.length - 1;
          this.stageBossId = null;
          if (isFinal) {
            this.completedTimeline = true;
            this.bossState = "none";
          } else {
            this.bossState = "cooldown";
            this.postBossTimer = WAVE_CONFIG.postBossDelay || 2.5;
          }
        }
      } else if (this.bossState === "cooldown") {
        this.postBossTimer -= dt;
        if (this.postBossTimer <= 0) {
          this.bossState = "none";
          this.advanceAfterStage(audio);
          return { events: this.drainEvents(), spawnCoin };
        }
      }
    } else {
      // --- 2. NORMAALIVAIHE (45 s rytmi + ajastetut muodostelmat) ---
      const scheduled = stage.formations || [];
      for (let i = 0; i < scheduled.length; i++) {
        if (this.firedFormations.has(i)) continue;
        const item = scheduled[i];
        if (this.stageTimer >= item.at && !activeBoss) {
          this.firedFormations.add(i);
          this.spawnFormation(
            item.id,
            enemyManager,
            cols,
            rows,
            playerX,
            playerY,
            stage.hpScale || 1,
            item.composition,
            item.label,
            audio,
            particles
          );
        }
      }

      if (
        !this.stageCoinSpawned &&
        this.stageCoinSpawnAt !== null &&
        this.stageTimer >= this.stageCoinSpawnAt
      ) {
        this.stageCoinSpawned = true;
        spawnCoin = true;
      }

      if (this.stageTimer >= (stage.duration || WAVE_CONFIG.normalStageDuration)) {
        this.advanceAfterStage(audio);
        return { events: this.drainEvents(), spawnCoin };
      }
    }

    // --- 3. TAUSTASPAWN (pomojakson aikana rauhoitettu ja rajattu) ---
    const isBossFight = Boolean(activeBoss) || stage.type === "boss";
    const bossCap = ENEMY_CONFIG.maxEnemiesDuringBoss ?? enemyManager.maxEnemies;
    const effectiveCap = isBossFight
      ? Math.min(enemyManager.maxEnemies, bossCap)
      : enemyManager.maxEnemies;

    if (enemyManager.list.length >= effectiveCap || this.bossState === "cooldown") {
      return { events: this.drainEvents(), spawnCoin };
    }

    const stageDur = Math.max(1, stage.duration || WAVE_CONFIG.normalStageDuration || 45);
    const stageProg = Math.max(0, Math.min(1, this.stageTimer / stageDur));
    const startInterval = stage.spawnInterval || 1.2;
    const endInterval = stage.spawnIntervalEnd ?? startInterval;
    const baseInterval = startInterval + (endInterval - startInterval) * stageProg;
    const effectiveInterval =
      stage.type === "boss"
        ? baseInterval
        : activeBoss
          ? baseInterval * (WAVE_CONFIG.bossSpawnIntervalMult || 2.2)
          : baseInterval;

    this.spawnTimer += dt;
    if (this.spawnTimer >= effectiveInterval) {
      this.spawnTimer = 0;
      const hasBatchRamp =
        stage.batchMinEnd !== undefined || stage.batchMaxEnd !== undefined;
      let count;
      if (hasBatchRamp) {
        const startMinB = stage.batchMin || 1;
        const endMinB = stage.batchMinEnd ?? startMinB;
        const startMaxB = stage.batchMax || startMinB;
        let endMaxB = stage.batchMaxEnd ?? startMaxB;
        let curMinB = startMinB + (endMinB - startMinB) * stageProg;
        let curMaxB = startMaxB + (endMaxB - startMaxB) * stageProg;
        if (isBossFight && WAVE_CONFIG.bossBatchMax) {
          curMinB = Math.min(curMinB, WAVE_CONFIG.bossBatchMax);
          curMaxB = Math.min(curMaxB, WAVE_CONFIG.bossBatchMax);
        }
        const hi = Math.max(curMinB, curMaxB);
        count = Math.max(1, Math.round(curMinB + Math.random() * (hi - curMinB)));
      } else {
        const minB = stage.batchMin || 1;
        let maxB = stage.batchMax || minB;
        if (isBossFight && WAVE_CONFIG.bossBatchMax) {
          maxB = Math.min(maxB, WAVE_CONFIG.bossBatchMax);
        }
        count = minB + Math.floor(Math.random() * (Math.max(minB, maxB) - minB + 1));
      }

      for (let i = 0; i < count; i++) {
        if (enemyManager.list.length >= effectiveCap) break;
        const typeId = this.pickEnemyType(stage.weights);
        enemyManager.spawnAroundPlayer(
          cols,
          rows,
          playerX,
          playerY,
          typeId,
          stage.hpScale || 1.0,
          Boolean(activeBoss),
          particles
        );
      }
    }

    return { events: this.drainEvents(), spawnCoin };
  }

  getBannerState(enemyManager) {
    const bossType = this.stageBossType || WAVE_CONFIG.bossType;
    const bossCfg = ENEMY_TYPES[bossType];
    const fallbackName = bossCfg ? bossCfg.name : "BOSS";

    if (this.bossState === "warning" && this.warningTimer > 0) {
      return {
        mode: "warning",
        bossName: fallbackName,
        timeLeft: this.warningTimer,
      };
    }

    const activeBoss = enemyManager.getActiveBoss();
    if (activeBoss) {
      const shieldPylons = activeBoss.shieldActive
        ? enemyManager.countPylonsForBoss(activeBoss.id)
        : 0;
      return {
        mode: "boss",
        bossName: activeBoss.name || fallbackName,
        hp: Math.max(0, Math.ceil(activeBoss.hp)),
        maxHp: Math.max(1, Math.ceil(activeBoss.maxHp)),
        shieldPylons,
        stunned: activeBoss.aiState === "stunned",
      };
    }

    return null;
  }
}