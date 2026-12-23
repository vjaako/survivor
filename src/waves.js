import {
  WAVE_CONFIG,
  ENEMY_CONFIG,
  ENEMY_TYPES,
  CREDIT_COIN_CONFIG,
  BOOK_LORE,
  DEFAULT_BOOK_MODE,
  resolveBookMode,
  IS_FULL_EDITION,
  PALETTE,
  VFX_STAGE_BIOMES,
} from "./config.js";

export class WaveManager {
  constructor() {
    this.reset();
  }

  reset(bookModeId = null) {
    const timeline = this.getTimeline();
    const maxIdx = Math.max(0, timeline.length - 1);
    const mode = resolveBookMode(bookModeId || DEFAULT_BOOK_MODE);

    this.bookMode = mode.id;
    this.startStageIndex = Math.max(0, Math.min(maxIdx, mode.startStageIndex || 0));
    this.endStageIndex = Math.max(
      this.startStageIndex,
      Math.min(maxIdx, mode.endStageIndex ?? maxIdx)
    );

    this.stageIndex = this.startStageIndex;
    this.activeStage = null;
    this.stageTimer = 0;
    this.spawnTimer = 0.5;
    this.squadSectorAngle = null;
    this.squadSpinDir = 1;
    this.squadIndex = 0;
    this.bossCount = 0;
    this.warningTimer = 0;
    this.bossState = "none"; // "none" | "warning" | "active" | "cooldown"
    this.postBossTimer = 0;
    this.stageBossId = null;
    this.stageBossIds = [];
    this.stageBossType = null;
    this.firedFormations = new Set();
    this.firedSpecials = new Set();

    this.endlessMode = false;
    this.endlessCycle = 0;
    this.endlessWaveInCycle = 0;
    this.endlessBossIndex = 0;
    this.completedTimeline = false;

    this.stageCoinSpawnAt = null;
    this.stageCoinSpawned = false;

    this.stageAnnounced = false;
    this.pendingEvents = [];
    this.sealModifiers = {
      enemySpeedMult: 1,
      spawnRateMult: 1,
      enemyHpMult: 1,
      bossHpMult: 1,
      extraElites: 0,
    };
  }

  setSealModifiers(mods = null) {
    this.sealModifiers = {
      enemySpeedMult: Math.max(0.5, Number(mods?.enemySpeedMult) || 1),
      spawnRateMult: Math.max(0.5, Number(mods?.spawnRateMult) || 1),
      enemyHpMult: Math.max(0.5, Number(mods?.enemyHpMult) || 1),
      bossHpMult: Math.max(0.5, Number(mods?.bossHpMult) || 1),
      extraElites: Math.max(0, Math.floor(Number(mods?.extraElites) || 0)),
    };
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
    const modeTotal = Math.max(1, this.endStageIndex - this.startStageIndex + 1);
    const modeNum = Math.max(1, Math.min(modeTotal, this.stageIndex - this.startStageIndex + 1));
    return {
      index: this.stageIndex,
      total: timeline.length,
      bookMode: this.bookMode,
      startStageIndex: this.startStageIndex,
      endStageIndex: this.endStageIndex,
      modeStageNumber: modeNum,
      modeStageTotal: modeTotal,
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

  getEndlessScalingProfile() {
    const cfg = WAVE_CONFIG.endless;
    if (!IS_FULL_EDITION || this.bookMode === "book_1") {
      return {
        useFullPool: false,
        baseHpScale: cfg.baseHpScale ?? 1.9,
        hpScalePerWave: cfg.hpScalePerWave ?? 0.22,
        baseBossHpScale: cfg.baseBossHpScale ?? 1.35,
        bossHpScalePerBoss: cfg.bossHpScalePerBoss ?? 0.35,
        bossOrder: cfg.bossOrder || ["boss_warden", "boss_vortex", "boss_colossus"],
        trackOrder: cfg.trackOrder || ["act1_circuit", "act2_loom", "act3_vault"],
      };
    }
    if (this.bookMode === "book_2") {
      return {
        useFullPool: true,
        baseHpScale: cfg.book2BaseHpScale ?? cfg.fullBaseHpScale ?? 4.35,
        hpScalePerWave: cfg.book2HpScalePerWave ?? cfg.hpScalePerWave ?? 0.35,
        baseBossHpScale: cfg.book2BaseBossHpScale ?? cfg.fullBaseBossHpScale ?? 3.1,
        bossHpScalePerBoss: cfg.book2BossHpScalePerBoss ?? cfg.bossHpScalePerBoss ?? 0.4,
        bossOrder: cfg.fullBossOrder || cfg.bossOrder || ["boss_warden", "boss_vortex", "boss_colossus"],
        trackOrder: cfg.fullTrackOrder || cfg.trackOrder || ["act1_circuit", "act2_loom", "act3_vault"],
      };
    }
    return {
      useFullPool: true,
      baseHpScale: cfg.fullBaseHpScale ?? cfg.baseHpScale ?? 13.0,
      hpScalePerWave: cfg.fullHpScalePerWave ?? cfg.hpScalePerWave ?? 0.65,
      baseBossHpScale: cfg.fullBaseBossHpScale ?? cfg.baseBossHpScale ?? 4.35,
      bossHpScalePerBoss: cfg.fullBossHpScalePerBoss ?? cfg.bossHpScalePerBoss ?? 0.45,
      bossOrder: cfg.fullBossOrder || cfg.bossOrder || ["boss_warden", "boss_vortex", "boss_colossus"],
      trackOrder: cfg.fullTrackOrder || cfg.trackOrder || ["act1_circuit", "act2_loom", "act3_vault"],
    };
  }

  buildEndlessStage(isBoss) {
    const cfg = WAVE_CONFIG.endless;
    const prof = this.getEndlessScalingProfile();
    const waveNum = this.endlessCycle * (cfg.wavesPerBoss + 1) + this.endlessWaveInCycle + 1;

    if (isBoss) {
      const order = prof.bossOrder;
      const idx = this.endlessBossIndex;
      const bossType = order[idx % order.length];
      const isTwins = bossType === "boss_forge_twins";
      const bossTypes = isTwins ? ["boss_forge_a", "boss_forge_b"] : [bossType];
      const bossDef = ENEMY_TYPES[bossTypes[0]] || ENEMY_TYPES.boss_warden;
      const bossLabel = isTwins ? "THE FORGE TWINS" : bossDef.name;
      const typeNorm = cfg.bossBaseScaleByType?.[bossType] ?? 1.0;
      const bossHpScale = typeNorm * (prof.baseBossHpScale + idx * prof.bossHpScalePerBoss);
      const bgHpScale = prof.baseHpScale + waveNum * prof.hpScalePerWave;
      const bossSpawnInterval = Math.max(0.45, 0.62 - idx * 0.03);
      const trackId =
        cfg.bossTrackByType?.[bossType] ||
        prof.trackOrder[idx % prof.trackOrder.length] ||
        cfg.trackId;
      this.endlessBossIndex += 1;

      return {
        id: `endless_boss_${this.endlessBossIndex}`,
        type: "boss",
        duration: cfg.bossDuration || WAVE_CONFIG.bossStageDuration,
        trackId,
        title: `∞ BOSS #${this.endlessBossIndex} // ${bossLabel}`,
        subtitle: "Beyond the charted mire • Fell the guardian for a chest",
        bossType,
        bossTypes,
        bossDisplayName: bossLabel,
        bossHpScale,
        escorts: prof.useFullPool
          ? ["shatter_hulk", "burrower", "cantor", "mire_leech", "charger", "mirror_shell"]
          : ["tank", "charger", "shooter", "splitter", "charger", "shooter"],
        spawnInterval: bossSpawnInterval,
        batchMin: 1,
        batchMax: idx >= 3 ? 2 : 1,
        hpScale: bgHpScale,
        weights:
          (prof.useFullPool && cfg.fullBossBgWeights) ||
          cfg.bossBgWeights || { swarmer: 30, runner: 26, charger: 26, shooter: 18 },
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

    const hpScale = prof.baseHpScale + waveNum * prof.hpScalePerWave;
    const minInterval = cfg.minSpawnInterval || 0.11;
    const spawnInterval = Math.max(
      minInterval,
      (cfg.baseSpawnInterval || 0.19) - waveNum * (cfg.spawnIntervalDecay || 0.007)
    );
    const spawnIntervalEnd = Math.max(minInterval, spawnInterval - 0.03);
    const trackId =
      prof.trackOrder[this.endlessCycle % prof.trackOrder.length] || cfg.trackId;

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
      trackId,
      title: `∞ ENDLESS WAVE ${waveNum}`,
      subtitle: `${f1Def?.name || f1Id} & ${f2Def?.name || f2Id} • Foes ×${hpScale.toFixed(1)}`,
      spawnInterval,
      spawnIntervalEnd,
      batchMin: waveNum >= 6 ? 2 : 1,
      batchMax: Math.min(4, 2 + Math.floor(waveNum / 5)),
      hpScale,
      weights: (prof.useFullPool && cfg.fullWeights) || cfg.weights,
      hazards: (prof.useFullPool && cfg.fullHazards) || null,
      specialSpawns:
        prof.useFullPool && waveNum % 3 === 0
          ? [
              {
                at: 16,
                type: "hex_cantor",
                unique: true,
                dist: 15.5,
                title: "§ HEX-CANTOR",
                subtitle: "BRANDED • Hunt the marked § caster to cleanse",
              },
            ]
          : [],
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

  resolveStageBossTypes(stage) {
    if (Array.isArray(stage?.bossTypes) && stage.bossTypes.length > 0) {
      return stage.bossTypes;
    }
    if (stage?.bossType === "boss_forge_twins") {
      return ["boss_forge_a", "boss_forge_b"];
    }
    return [stage?.bossType || WAVE_CONFIG.bossType];
  }

  getStageBossDisplayName(stage) {
    if (stage?.bossDisplayName) return stage.bossDisplayName;
    const types = this.resolveStageBossTypes(stage);
    if (
      types.length > 1 &&
      types.every((t) => ENEMY_TYPES[t]?.bossArchetype === "forge_twin")
    ) {
      return "THE FORGE TWINS";
    }
    return ENEMY_TYPES[types[0]]?.name || "BOSS";
  }

  activateStage(stage, audio = null, announce = true) {
    if (!stage) return;
    this.activeStage = stage;
    this.stageTimer = 0;
    this.spawnTimer = stage.isBookOpener ? 0 : 0.35;
    this.squadSectorAngle = null;
    this.squadIndex = 0;
    this.firedFormations.clear();
    this.firedSpecials.clear();
    this.stageAnnounced = true;

    if (stage.type === "boss") {
      this.bossState = "warning";
      this.warningTimer = WAVE_CONFIG.bossWarningDuration;
      this.postBossTimer = 0;
      this.stageBossId = null;
      this.stageBossIds = [];
      this.stageBossType = stage.bossType || this.resolveStageBossTypes(stage)[0];
      this.stageCoinSpawnAt = null;
      this.stageCoinSpawned = true;
      audio?.playBossWarning();

      if (announce) {
        const bossName = this.getStageBossDisplayName(stage);
        this.pushEvent({
          kind: "boss_stage",
          title: stage.title || `BOSS // ${bossName}`,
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
    this.stageBossIds = [];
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
      const endDisplay = Math.min(timeline.length, this.endStageIndex + 1);
      const bookTag =
        !this.endlessMode && timeline.length > 11 && stage.book
          ? `B${stage.book} `
          : "";
      const prefix = this.endlessMode
        ? "∞"
        : `${bookTag}STAGE ${this.stageIndex + 1}/${endDisplay}`;
      this.pushEvent({
        kind: "stage",
        title: `${prefix} // ${stage.title}`,
        subtitle: stage.verse || stage.subtitle || "",
        color: this.endlessMode ? PALETTE.gold : PALETTE.weaponIce,
        duration: 3.2,
        vfxSweepRamp: stage.vfx?.transitionSweepRamp || (this.endlessMode ? "bismuth_prism" : "ice_cyan"),
      });
      if (this.stageIndex > this.startStageIndex || this.endlessMode) {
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
      this.stageBossIds = [];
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

  // Muodostelma 1: Piiritysrengas pelaajan ympärille (+ ennakko liikesuuntaan & eliittikärjet)
  spawnRingFormation(enemyManager, cols, rows, playerX, playerY, hpScale, comp, particles = null, warpRamp = "ember_amber") {
    const count = Math.max(8, Math.min(96, comp.count || 14));
    const mainType = comp.main || "swarmer";
    const accentType = comp.accent || null;
    const eliteCount = Math.max(0, Math.min(24, comp.eliteCount || 0));
    const eliteType = comp.eliteType || accentType || mainType;
    const radius =
      typeof comp.radius === "number" && Number.isFinite(comp.radius)
        ? Math.max(10.0, Math.min(28.0, comp.radius))
        : 20.0;
    const moveSpd = Math.hypot(enemyManager.playerVelX || 0, enemyManager.playerVelY || 0);
    const lead = moveSpd >= 2.5 ? Math.min(4.2, moveSpd * 0.42) : 0;
    const centerX = playerX + (moveSpd > 0.01 ? ((enemyManager.playerVelX || 0) / moveSpd) * lead : 0);
    const centerY = playerY + (moveSpd > 0.01 ? ((enemyManager.playerVelY || 0) / moveSpd) * lead : 0);
    const offset = Math.random() * Math.PI * 2;
    let spawned = 0;

    for (let i = 0; i < count; i++) {
      const a = offset + (i / count) * Math.PI * 2;
      const typeId = accentType && i % 4 === 0 ? accentType : mainType;
      const x = centerX + Math.cos(a) * radius;
      const y = centerY + Math.sin(a) * radius;
      if (this.addFormationUnit(enemyManager, typeId, x, y, hpScale, playerX, playerY, false, particles, warpRamp, i % 4 === 0)) {
        spawned += 1;
      }
    }

    for (let e = 0; e < eliteCount; e++) {
      const a = offset + ((e + 0.5) / eliteCount) * Math.PI * 2;
      const r = Math.max(10.5, radius - 1.0);
      const x = centerX + Math.cos(a) * r;
      const y = centerY + Math.sin(a) * r;
      if (this.addFormationUnit(enemyManager, eliteType, x, y, hpScale, playerX, playerY, true, particles, warpRamp, true)) {
        spawned += 1;
      }
    }
    return spawned;
  }

  // Muodostelma 2: Nopea rynnäkköryhmä (V-kiila) — katkaisee kittaajan reitin edestä
  spawnRushFormation(enemyManager, cols, rows, playerX, playerY, hpScale, comp, particles = null, warpRamp = "ember_amber") {
    const count = Math.max(5, Math.min(64, comp.count || 8));
    const mainType = comp.main || "runner";
    const supportType = comp.support || mainType;
    const eliteCount = Math.max(0, Math.min(24, comp.eliteCount || 0));
    const eliteType = comp.eliteType || mainType;

    const moveSpdSq =
      (enemyManager.playerVelX || 0) * (enemyManager.playerVelX || 0) +
      (enemyManager.playerVelY || 0) * (enemyManager.playerVelY || 0);
    const sideAngle =
      moveSpdSq >= 6.25 && Math.random() < 0.78
        ? Math.atan2(enemyManager.playerVelY, enemyManager.playerVelX) + (Math.random() - 0.5) * 0.75
        : Math.floor(Math.random() * 4) * (Math.PI / 2) + (Math.random() - 0.5) * 0.4;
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
    const backCount = Math.max(2, Math.min(32, comp.backCount || 4));
    const eliteCount = Math.max(0, Math.min(24, comp.eliteCount || 0));
    const eliteType = comp.eliteType || backType;

    const moveSpdSq =
      (enemyManager.playerVelX || 0) * (enemyManager.playerVelX || 0) +
      (enemyManager.playerVelY || 0) * (enemyManager.playerVelY || 0);
    const sideAngle =
      moveSpdSq >= 6.25 && Math.random() < 0.75
        ? Math.atan2(enemyManager.playerVelY, enemyManager.playerVelX) + (Math.random() - 0.5) * 0.55
        : Math.floor(Math.random() * 4) * (Math.PI / 2);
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
    const extraElites = Math.max(0, Math.floor(this.sealModifiers?.extraElites || 0));
    if (extraElites > 0) {
      comp.eliteCount = (comp.eliteCount || 0) + extraElites;
    }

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
    particles = null,
    escortHpScale = null
  ) {
    const boss = enemyManager.spawnBoss(cols, rows, playerX, playerY, bossType, hpScale, particles);
    const escorts = Array.isArray(escortTypes) ? escortTypes : [];
    const eliteEscorts = Array.isArray(eliteEscortTypes) ? eliteEscortTypes : [];
    const total = escorts.length + eliteEscorts.length;
    const effEscortHp =
      escortHpScale !== null && Number.isFinite(escortHpScale)
        ? Math.max(1, escortHpScale)
        : Math.max(1, hpScale * 0.95);

    for (let k = 0; k < total; k++) {
      const isElite = k >= escorts.length;
      const typeId = isElite ? eliteEscorts[k - escorts.length] : escorts[k];
      const angle = (k / Math.max(1, total)) * Math.PI * 2 + 0.4;
      const dist = (boss.hitRadius || 1.65) + (boss.cfg?.escortClearRadius || 3.4) + 1.6;
      const ex = boss.x + Math.cos(angle) * dist;
      const ey = boss.y + Math.sin(angle) * dist;
      const base = ENEMY_TYPES[typeId || "swarmer"] || ENEMY_TYPES.swarmer;

      if (enemyManager.list.length < enemyManager.maxEnemies + 32) {
        const escort = enemyManager.createEnemy(base, ex, ey, effEscortHp, { isElite });
        enemyManager.list.push(escort);
        particles?.spawnEnemyWarp(ex, ey, escort, cols, rows, playerX, playerY);
      }
    }

    return boss;
  }

  spawnStageBosses(enemyManager, cols, rows, playerX, playerY, stage, particles = null) {
    const bossTypes = this.resolveStageBossTypes(stage);
    const hpScale = (stage.bossHpScale || 1.0) * (this.sealModifiers?.bossHpMult || 1);
    const escortHpScale = this.endlessMode
      ? Math.max(1, (stage.hpScale || 1.0) * (this.sealModifiers?.enemyHpMult || 1))
      : Math.max(1, hpScale * 0.95);

    if (bossTypes.length <= 1) {
      const boss = this.spawnBossWithEscorts(
        enemyManager,
        cols,
        rows,
        playerX,
        playerY,
        bossTypes[0],
        hpScale,
        stage.escorts,
        stage.eliteEscorts,
        particles,
        escortHpScale
      );
      return boss ? [boss] : [];
    }

    let bosses;
    if (
      bossTypes.length === 2 &&
      bossTypes[0] === "boss_forge_a" &&
      bossTypes[1] === "boss_forge_b" &&
      typeof enemyManager.spawnForgeTwins === "function"
    ) {
      bosses = enemyManager.spawnForgeTwins(cols, rows, playerX, playerY, hpScale, particles);
    } else {
      bosses = [];
      const baseAngle = Math.random() * Math.PI * 2;
      for (let i = 0; i < bossTypes.length; i++) {
        const a = baseAngle + (i / bossTypes.length) * Math.PI * 2;
        const b = enemyManager.spawnBoss(
          cols,
          rows,
          playerX,
          playerY,
          bossTypes[i],
          hpScale,
          particles,
          a
        );
        if (b) bosses.push(b);
      }
    }

    const lead = bosses[0];
    if (lead) {
      const escorts = Array.isArray(stage.escorts) ? stage.escorts : [];
      const eliteEscorts = Array.isArray(stage.eliteEscorts) ? stage.eliteEscorts : [];
      const total = escorts.length + eliteEscorts.length;
      for (let k = 0; k < total; k++) {
        const isElite = k >= escorts.length;
        const typeId = isElite ? eliteEscorts[k - escorts.length] : escorts[k];
        const anchor = bosses[k % bosses.length];
        const angle = (k / Math.max(1, total)) * Math.PI * 2 + 0.4;
        const dist = (anchor.hitRadius || 1.65) + (anchor.cfg?.escortClearRadius || 3.4) + 1.6;
        const ex = anchor.x + Math.cos(angle) * dist;
        const ey = anchor.y + Math.sin(angle) * dist;
        const base = ENEMY_TYPES[typeId || "swarmer"] || ENEMY_TYPES.swarmer;
        if (enemyManager.list.length < enemyManager.maxEnemies + 32) {
          const escort = enemyManager.createEnemy(base, ex, ey, escortHpScale, { isElite });
          enemyManager.list.push(escort);
          particles?.spawnEnemyWarp(ex, ey, escort, cols, rows, playerX, playerY);
        }
      }
    }

    return bosses;
  }

  // Kutsutaan heti kun pomo kaatuu; palauttaa { victory: true }, jos aikajanan viimeinen pomo kaatui.
  onBossDefeated(deadBoss) {
    if (!deadBoss || !deadBoss.isBoss) {
      return { victory: false };
    }

    if (this.stageBossIds.length === 0 && this.stageBossId !== null) {
      this.stageBossIds = [this.stageBossId];
    }

    const idx = this.stageBossIds.indexOf(deadBoss.id);
    // Jos kyseessä on erillinen debug-pomo tavallisen vaiheen aikana, ei muuteta aikajanan tilaa
    if (idx === -1) {
      return { victory: false };
    }

    this.stageBossIds.splice(idx, 1);
    this.stageBossId = this.stageBossIds.length > 0 ? this.stageBossIds[0] : null;

    const bossCfg = ENEMY_TYPES[deadBoss.type] || null;
    const bossName = deadBoss.name || bossCfg?.name || "BOSS";
    const deathVerse = bossCfg?.deathVerse || "";

    // Monipomovaihe (esim. Forge Twins): ensimmäisen kaatuminen ei vielä päätä vaihetta
    if (this.stageBossIds.length > 0) {
      this.pushEvent({
        kind: "boss_death",
        title: `✦ ${bossName} FALLEN`,
        subtitle: deathVerse || "The surviving guardian stokes the hearth to white heat!",
        color: PALETTE.dangerOrange,
        duration: 4.2,
      });
      return {
        victory: false,
        stageComplete: false,
        remainingBosses: this.stageBossIds.length,
        bossName,
        deathVerse,
      };
    }

    const timeline = this.getTimeline();
    const curStage = this.getCurrentStage();
    const stageBossName = this.getStageBossDisplayName(curStage) || bossName;
    const endIdx = Math.min(timeline.length - 1, this.endStageIndex);
    const isFinalTimelineBoss =
      !this.endlessMode &&
      timeline.length > 0 &&
      this.stageIndex >= endIdx;

    if (isFinalTimelineBoss) {
      this.completedTimeline = true;
      this.bossState = "none";
      return {
        victory: true,
        stageComplete: true,
        bossName: stageBossName,
        deathVerse,
      };
    }

    // Väli-pomo, Book I -> Book II -siirtymä tai Loputtoman tilan pomo -> lyhyt hengähdys + säe HUDiin
    const nextStage = !this.endlessMode ? timeline[this.stageIndex + 1] : null;
    const isBookTransition =
      Boolean(nextStage) &&
      (nextStage.book || 1) > (curStage?.book || 1);
    this.bossState = "cooldown";
    this.postBossTimer = isBookTransition
      ? WAVE_CONFIG.bookTransitionDelay || 4.0
      : WAVE_CONFIG.postBossDelay || 2.5;

    if (isBookTransition) {
      const targetBook = nextStage?.book || 2;
      const transTitle =
        targetBook >= 3
          ? BOOK_LORE.book2TransitionTitle || "★ BOOK II CLEARED // ENTERING BOOK III"
          : BOOK_LORE.book1TransitionTitle || "★ BOOK I CLEARED // ENTERING BOOK II";
      const transVerse =
        targetBook >= 3
          ? BOOK_LORE.book2TransitionVerse || deathVerse
          : BOOK_LORE.book1TransitionVerse || deathVerse;
      this.pushEvent({
        kind: "boss_death",
        title: transTitle,
        subtitle: transVerse,
        color: PALETTE.goldBright,
        duration: 5.2,
        vfxSweepRamp: targetBook >= 3 ? "bismuth_prism" : "frost_prism",
      });
    } else if (deathVerse) {
      this.pushEvent({
        kind: "boss_death",
        title: `✦ ${stageBossName}`,
        subtitle: deathVerse,
        color: PALETTE.goldBright,
        duration: 5.0,
      });
    }
    return {
      victory: false,
      stageComplete: true,
      bookTransition: isBookTransition,
      bossName: stageBossName,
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
    const endIdx = Math.min(timeline.length - 1, this.endStageIndex);
    if (this.stageIndex < endIdx) {
      this.beginTimelineStage(this.stageIndex + 1, audio, true);
    } else {
      this.completedTimeline = true;
    }
  }

  update(dt, elapsedTime, enemyManager, cols, rows, playerX, playerY, audio, particles = null) {
    // Aloitetaan valitun kirjan ensimmäinen vaihe vasta pelin käynnistyessä
    if (!this.stageAnnounced) {
      this.beginTimelineStage(this.startStageIndex, audio, true);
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
          const spawned = this.spawnStageBosses(
            enemyManager,
            cols,
            rows,
            playerX,
            playerY,
            stage,
            particles
          );
          this.bossCount += spawned.length;
          this.stageBossIds = spawned.map((b) => b.id);
          this.stageBossId = this.stageBossIds.length > 0 ? this.stageBossIds[0] : null;
          this.bossState = "active";
        }
      } else if (this.bossState === "active") {
        // Varamekanismi: jos vaihepomo(t) kaatuivat ilman ulkoista onBossDefeated-kutsua
        if (this.stageBossIds.length === 0 && this.stageBossId !== null) {
          this.stageBossIds = [this.stageBossId];
        }
        this.stageBossIds = this.stageBossIds.filter((id) =>
          enemyManager.list.some((e) => e.id === id)
        );
        this.stageBossId = this.stageBossIds.length > 0 ? this.stageBossIds[0] : null;

        if (this.stageBossIds.length === 0) {
          const timeline = this.getTimeline();
          const endIdx = Math.min(timeline.length - 1, this.endStageIndex);
          const isFinal = !this.endlessMode && this.stageIndex >= endIdx;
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
      // --- 2. NORMAALIVAIHE (45 s rytmi + ajastetut muodostelmat & erikoisviholliset) ---
      const enemyHpMult = this.sealModifiers?.enemyHpMult || 1;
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
            (stage.hpScale || 1) * enemyHpMult,
            item.composition,
            item.label,
            audio,
            particles
          );
        }
      }

      const scheduledSpecials = stage.specialSpawns || [];
      for (let i = 0; i < scheduledSpecials.length; i++) {
        if (this.firedSpecials.has(i)) continue;
        const sp = scheduledSpecials[i];
        if (this.stageTimer >= sp.at && !activeBoss) {
          this.firedSpecials.add(i);
          if (sp.unique && enemyManager.list.some((e) => e.type === sp.type)) {
            continue;
          }
          const spawned = enemyManager.spawnNearPlayer(
            playerX,
            playerY,
            sp.type,
            sp.dist || 15.5,
            (stage.hpScale || 1.0) * enemyHpMult,
            null,
            particles
          );
          if (spawned) {
            this.pushEvent({
              kind: "formation",
              title: sp.title || `▲ ${spawned.name.toUpperCase()}`,
              subtitle: sp.subtitle || "Hunt the marked caster!",
              color: sp.color || PALETTE.dangerWarning,
              duration: 3.4,
            });
            audio?.playStageAlert("formation");
            particles?.triggerRimFlash(sp.color || PALETTE.dangerWarning, 0.35);
          }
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
    const spawnRateMult = Math.max(0.5, Number(this.sealModifiers?.spawnRateMult) || 1);
    const useSquads =
      !isBossFight && Array.isArray(stage.squads) && stage.squads.length > 0;

    if (useSquads) {
      const sqStart = stage.squadInterval || 1.6;
      const sqEnd = stage.squadIntervalEnd ?? sqStart;
      const sqInterval = (sqStart + (sqEnd - sqStart) * stageProg) / spawnRateMult;
      this.spawnTimer += dt;
      if (this.spawnTimer >= sqInterval) {
        this.spawnTimer = 0;
        const holdCount = stage.squadFrontHold || 2;
        const moveSpdSq =
          (enemyManager.playerVelX || 0) * (enemyManager.playerVelX || 0) +
          (enemyManager.playerVelY || 0) * (enemyManager.playerVelY || 0);
        if (typeof this.squadSectorAngle !== "number" || !Number.isFinite(this.squadSectorAngle)) {
          this.squadSectorAngle =
            moveSpdSq >= 6.25
              ? Math.atan2(enemyManager.playerVelY, enemyManager.playerVelX) + (Math.random() - 0.5) * 0.6
              : Math.random() * Math.PI * 2;
          this.squadSpinDir = Math.random() < 0.5 ? 1 : -1;
        } else if (this.squadIndex > 0 && this.squadIndex % holdCount === 0) {
          if (moveSpdSq >= 6.25 && Math.random() < 0.60) {
            this.squadSectorAngle =
              (Math.atan2(enemyManager.playerVelY, enemyManager.playerVelX) +
                (Math.random() - 0.5) * 0.95 +
                Math.PI * 2) %
              (Math.PI * 2);
          } else {
            const shiftRad = 1.85 + Math.random() * 1.00;
            this.squadSectorAngle =
              (this.squadSectorAngle + this.squadSpinDir * shiftRad + Math.PI * 2) % (Math.PI * 2);
          }
        } else {
          this.squadSectorAngle =
            (this.squadSectorAngle + (Math.random() - 0.5) * 0.42 + Math.PI * 2) % (Math.PI * 2);
        }

        const squad = stage.squads[this.squadIndex % stage.squads.length];
        this.squadIndex += 1;
        const units = Array.isArray(squad?.units) ? squad.units : ["swarmer", "swarmer", "swarmer"];
        const arc = squad?.arc ?? stage.squadArc ?? 1.45;
        const depthSpread = squad?.depth ?? stage.squadDepth ?? 9.5;
        const flankChance = squad?.flankChance ?? stage.squadFlankChance ?? 0.20;
        const bgHpScale = (stage.hpScale || 1.0) * (this.sealModifiers?.enemyHpMult || 1);

        for (let i = 0; i < units.length; i++) {
          if (enemyManager.list.length >= effectiveCap) break;
          const isFlanker = i > 0 && Math.random() < flankChance;
          let unitAngle = this.squadSectorAngle;
          let unitArc = arc;
          let depthMin = 0;
          let depthMax = depthSpread;

          if (isFlanker) {
            unitAngle = this.squadSectorAngle + Math.PI + (Math.random() - 0.5) * 1.4;
            unitArc = 0.85;
            depthMin = 0.5;
            depthMax = Math.max(4.5, depthSpread * 0.65);
          } else if (units.length > 1) {
            const band = i / units.length;
            const bandW = 1 / units.length;
            depthMin = Math.max(0, (band - 0.15 * bandW) * depthSpread);
            depthMax = Math.min(depthSpread, (band + 1.15 * bandW) * depthSpread);
          }

          enemyManager.spawnInSector(
            cols,
            rows,
            playerX,
            playerY,
            units[i],
            bgHpScale,
            unitAngle,
            unitArc,
            depthMin,
            depthMax,
            false,
            particles
          );
        }
      }
    } else {
      const startInterval = stage.spawnInterval || 1.2;
      const endInterval = stage.spawnIntervalEnd ?? startInterval;
      const baseInterval = startInterval + (endInterval - startInterval) * stageProg;
      const effectiveInterval =
        (stage.type === "boss"
          ? baseInterval
          : activeBoss
            ? baseInterval * (WAVE_CONFIG.bossSpawnIntervalMult || 2.2)
            : baseInterval) / spawnRateMult;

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

        const bgHpScale = (stage.hpScale || 1.0) * (this.sealModifiers?.enemyHpMult || 1);
        for (let i = 0; i < count; i++) {
          if (enemyManager.list.length >= effectiveCap) break;
          const typeId = this.pickEnemyType(stage.weights);
          enemyManager.spawnAroundPlayer(
            cols,
            rows,
            playerX,
            playerY,
            typeId,
            bgHpScale,
            Boolean(activeBoss),
            particles
          );
        }
      }
    }

    return { events: this.drainEvents(), spawnCoin };
  }

  getBannerState(enemyManager) {
    const stage = this.getCurrentStage();
    const fallbackName =
      stage?.type === "boss"
        ? this.getStageBossDisplayName(stage)
        : ENEMY_TYPES[this.stageBossType || WAVE_CONFIG.bossType]?.name || "BOSS";

    if (this.bossState === "warning" && this.warningTimer > 0) {
      return {
        mode: "warning",
        bossName: fallbackName,
        timeLeft: this.warningTimer,
      };
    }

    const activeBosses = enemyManager.getActiveBosses
      ? enemyManager.getActiveBosses()
      : enemyManager.getActiveBoss()
        ? [enemyManager.getActiveBoss()]
        : [];

    if (activeBosses.length === 1) {
      const activeBoss = activeBosses[0];
      const shieldPylons =
        activeBoss.shieldActive && activeBoss.bossArchetype === "warden"
          ? enemyManager.countPylonsForBoss(activeBoss.id)
          : 0;
      const breakerPadsLeft =
        activeBoss.shieldActive &&
        (activeBoss.bossArchetype === "weaver" || activeBoss.bossArchetype === "sampo")
          ? enemyManager.countBreakerPadsForBoss(activeBoss.id)
          : 0;
      const sampoPillarsLeft =
        activeBoss.bossArchetype === "sampo" && enemyManager.countSampoPillarsForBoss
          ? enemyManager.countSampoPillarsForBoss(activeBoss.id)
          : 0;
      return {
        mode: "boss",
        bossCount: 1,
        bossName: activeBoss.name || fallbackName,
        hp: Math.max(0, Math.ceil(activeBoss.hp)),
        maxHp: Math.max(1, Math.ceil(activeBoss.maxHp)),
        shieldPylons,
        breakerPadsLeft,
        sampoPillarsLeft,
        sampoPhase: activeBoss.bossArchetype === "sampo" ? activeBoss.sampoPhase || 1 : 0,
        finalVerseActive: Boolean(
          activeBoss.bossArchetype === "sampo" && activeBoss.finalVerseActive
        ),
        finalVerseCount:
          activeBoss.bossArchetype === "sampo" ? activeBoss.finalVerseCount || 0 : 0,
        finalVerseTarget:
          activeBoss.bossArchetype === "sampo" ? activeBoss.finalVerseTarget || 3 : 0,
        stunned: activeBoss.aiState === "stunned",
        enraged: Boolean(activeBoss.enraged),
      };
    }

    if (activeBosses.length > 1) {
      let totalHp = 0;
      let totalMaxHp = 0;
      const segments = [];
      let allTwins = true;
      let anyEnraged = false;
      let allStunned = true;

      for (let i = 0; i < activeBosses.length; i++) {
        const b = activeBosses[i];
        const hp = Math.max(0, Math.ceil(b.hp));
        const maxHp = Math.max(1, Math.ceil(b.maxHp));
        totalHp += hp;
        totalMaxHp += maxHp;
        segments.push({ id: b.id, name: b.shortName || b.name, hp, maxHp });
        if (b.bossArchetype !== "forge_twin") allTwins = false;
        if (b.enraged) anyEnraged = true;
        if (b.aiState !== "stunned") allStunned = false;
      }

      return {
        mode: "boss",
        bossCount: activeBosses.length,
        bossName: allTwins
          ? "THE FORGE TWINS"
          : activeBosses.map((b) => b.shortName || b.name).join(" & "),
        hp: totalHp,
        maxHp: Math.max(1, totalMaxHp),
        segments,
        shieldPylons: 0,
        breakerPadsLeft: 0,
        stunned: allStunned,
        enraged: anyEnraged,
      };
    }

    return null;
  }
}