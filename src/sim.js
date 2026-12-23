import {
  PLAYER_CONFIG,
  VERSE_SURGE_CONFIG,
  DEFAULT_SINGER_ID,
  resolveSinger,
  DEFAULT_BOOK_MODE,
  resolveBookMode,
  RUNIC_SEALS,
  resolveRunicSeals,
  CHEST_CONFIG,
  ENEMY_CONFIG,
  ENEMY_TYPES,
  FIELD_ITEMS,
  FIELD_SPAWN_CONFIG,
  PALETTE,
} from "./config.js";
import { createRng, withRng } from "./rng.js";
import { Player } from "./player.js";
import { EnemyManager } from "./enemies.js";
import { WaveManager } from "./waves.js";
import { WeaponManager } from "./weapons.js";
import { PickupManager } from "./pickups.js";
import { UpgradeManager } from "./upgrades.js";
import { HazardManager } from "./hazards.js";

export const FIXED_DT = 1 / 60;

function normalizeAngleDiff(a, b) {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function computeSealModifiersFromList(rawSeals) {
  const active = resolveRunicSeals(rawSeals);
  const out = {
    seals: active,
    count: active.length,
    enemySpeedMult: 1,
    spawnRateMult: 1,
    enemyHpMult: 1,
    bossHpMult: 1,
    maxHpDelta: 0,
    noHealDrops: false,
    extraElites: 0,
    currencyBonus: 0,
  };
  for (let i = 0; i < active.length; i++) {
    const def = RUNIC_SEALS[active[i]];
    if (!def) continue;
    const ef = def.effects || {};
    if (ef.enemySpeedMult) out.enemySpeedMult *= ef.enemySpeedMult;
    if (ef.spawnRateMult) out.spawnRateMult *= ef.spawnRateMult;
    if (ef.enemyHpMult) out.enemyHpMult *= ef.enemyHpMult;
    if (ef.bossHpMult) out.bossHpMult *= ef.bossHpMult;
    if (ef.maxHpDelta) out.maxHpDelta += ef.maxHpDelta;
    if (ef.noHealDrops) out.noHealDrops = true;
    if (ef.extraElites) out.extraElites += ef.extraElites;
    if (def.currencyBonus) out.currencyBonus += def.currencyBonus;
  }
  return out;
}

function summarizeDeadEnemy(dead) {
  return {
    id: dead.id,
    type: dead.type,
    isBoss: Boolean(dead.isBoss),
    name: dead.name || "",
    hitsTaken: dead.hitsTaken || 0,
    maxSingleHit: dead.maxSingleHit || 0,
    maxHp: dead.maxHp || 0,
  };
}

export class GameSimulation {
  constructor({ particles = null, audio = null } = {}) {
    this.particles = particles;
    this.audio = audio;
    this.rng = null;
    this.seed = null;

    this.player = new Player(0, 0);
    this.enemies = new EnemyManager();
    this.waves = new WaveManager();
    this.weapons = new WeaponManager();
    this.pickups = new PickupManager();
    this.upgrades = new UpgradeManager();
    this.hazards = new HazardManager();

    this._anchorKilled = [];
    this._contactResult = { damaged: false, gameOver: false };

    this.reset(null);
  }

  setAudio(audio) {
    this.audio = audio || null;
  }

  setParticles(particles) {
    this.particles = particles || null;
  }

  withRng(fn) {
    return withRng(this.rng, fn);
  }

  reset(metaModifiers = null, options = null) {
    if (options && typeof options.rng === "function") {
      this.rng = options.rng;
      this.seed = options.seed ?? options.rng.seed ?? null;
    } else if (options && options.seed !== undefined && options.seed !== null) {
      this.seed = options.seed;
      this.rng = createRng(options.seed);
    } else {
      this.seed = null;
      this.rng = null;
    }

    this.withRng(() => {
      this.singerId = resolveSinger(options?.singerId).id;
      const modeCfg = resolveBookMode(options?.bookMode || DEFAULT_BOOK_MODE);
      this.bookMode = modeCfg.id;
      const rawSeals = Array.isArray(options?.seals)
        ? options.seals
        : Array.isArray(metaModifiers?.seals)
          ? metaModifiers.seals
          : Array.isArray(metaModifiers?.sealModifiers?.seals)
            ? metaModifiers.sealModifiers.seals
            : [];
      this.sealModifiers = computeSealModifiersFromList(rawSeals);
      this.elapsedTime = 0;
      this.overdriveTimer = 0;
      this.overdriveMaxDuration = FIELD_ITEMS.overdrive.duration;
      this.overdriveSparkAccum = 0;
      this.overdriveStreakToggle = false;

      this.surgeBuffTimer = 0;
      this.surgeBuffMaxDuration = 0;
      this.surgeBuffSpeedMult = 1;
      this.surgeBuffFireRateMult = 1;
      this.surgeBuffPickupMult = 1;
      this.surgeBuffLabel = "";
      this.surgeBuffColor = PALETTE.weaponIce;
      this.terrainDamageMult = 1;
      this.terrainRateMult = 1;
      this.pendingHazardDamage = 0;
      this.pendingShatterBlastDamage = 0;
      this.pendingHexBrokenNotice = false;
      this.lastDamageSource = { kind: null, detail: null, enraged: false };
      this._multiKillCount = 0;
      this._multiKillTimer = 0;
      this._multiKillMaxTier = 0;
      this._lastSurgeCueSec = 0;

      this.echoMirror = {
        timer: 0,
        maxDuration: FIELD_ITEMS.echo_mirror?.duration || 10.0,
        angle: 0,
        x: 0,
        y: 0,
        fireTimer: 0,
        sparkAccum: 0,
        weaponName: "",
      };

      this.sinkingAnchors = [];
      this.sampoShardTimer = 0;
      this.sampoShardMaxDuration = FIELD_ITEMS.sampo_shard?.duration || 10.0;
      this.sampoShardKillAccum = 0;
      this.sampoShardCoinsMilled = 0;
      this.sampoShardXpRemainder = 0;
      this.sampoShardSparkAccum = 0;

      this.runBossesDefeated = 0;
      this.runVictoryEarned = false;
      this.runCoinsCollected = 0;
      this.damageTaken = 0;
      this.hitsTaken = 0;
      this.chestsOpened = 0;
      this.runSurgesUsed = 0;
      this.runSurgeProjectilesCleared = 0;
      this.fieldItemsCollected = {
        heal: 0,
        magnet_pulse: 0,
        emp_bomb: 0,
        overdrive: 0,
        verse_shrine: 0,
        echo_mirror: 0,
        sinking_anchor: 0,
        sampo_shard: 0,
      };

      this.player.reset(0, 0);
      this.enemies.reset();
      this.hazards.reset();
      this.waves.reset(this.bookMode);
      this.waves.setSealModifiers(this.sealModifiers);
      this.weapons.reset();
      this.particles?.reset();
      this.pickups.reset();
      this.pickups.setNoHealDrops(Boolean(this.sealModifiers.noHealDrops));
      this.upgrades.reset(this.singerId);

      const mergedMeta = metaModifiers
        ? { ...metaModifiers, sealModifiers: this.sealModifiers }
        : { sealModifiers: this.sealModifiers };
      this.upgrades.setMetaModifiers(mergedMeta);
      this.upgrades.initRerolls();
      this.upgrades.syncPlayerAndWeapons(this.player, this.weapons);

      if (!options?.skipStarterKit) {
        this.chestsOpened = Math.max(0, Math.floor(modeCfg.chestsOpenedStart || 0));
        if (modeCfg.starterKit) {
          this.upgrades.applyBookStarterKit(this.bookMode, this.player, this.weapons);
        }
      }

      this.syncTempBuffs();
    });
  }

  getSinger() {
    return resolveSinger(this.singerId);
  }

  getBookMode() {
    return resolveBookMode(this.bookMode);
  }

  applySealSpeedToEnemies() {
    const mult = this.sealModifiers?.enemySpeedMult || 1;
    if (Math.abs(mult - 1) < 1e-4) return;
    const list = this.enemies.list;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e._sealSpeedApplied) {
        e.speed = (e.speed || 0) * mult;
        e._sealSpeedApplied = true;
      }
    }
  }

  enforceNoHealDrops() {
    if (!this.sealModifiers?.noHealDrops) return;
    this.pickups.setNoHealDrops(true);
  }

  syncTempBuffs() {
    const odSpeed = this.overdriveTimer > 0 ? FIELD_ITEMS.overdrive.speedMult : 1;
    const odRate = this.overdriveTimer > 0 ? FIELD_ITEMS.overdrive.fireRateMult : 1;
    const sbSpeed = this.surgeBuffTimer > 0 ? this.surgeBuffSpeedMult : 1;
    const sbRate = this.surgeBuffTimer > 0 ? this.surgeBuffFireRateMult : 1;
    const sbPickup = this.surgeBuffTimer > 0 ? this.surgeBuffPickupMult : 1;
    const tRate = this.terrainRateMult || 1;
    const tDmg = this.terrainDamageMult || 1;
    const sampoDmg =
      this.sampoShardTimer > 0 ? FIELD_ITEMS.sampo_shard?.damageMult || 1.25 : 1;

    this.player.setTempSpeedMultiplier(odSpeed * sbSpeed);
    this.player.setTempPickupMultiplier(sbPickup);
    this.weapons.setTempFireRateMultiplier(odRate * sbRate * tRate);
    this.weapons.setTempDamageMultiplier(tDmg * sampoDmg);
  }

  exportState() {
    const enemyList = this.enemies.list.map((e) => {
      const { cfg, ...rest } = e;
      return rest;
    });

    const pickupList = this.pickups.list.map((p) => {
      if (p.type === "field_item") {
        const { cfg, ...rest } = p;
        return rest;
      }
      return { ...p };
    });

    return {
      singerId: this.singerId || DEFAULT_SINGER_ID,
      bookMode: this.bookMode || DEFAULT_BOOK_MODE,
      activeSeals: [...(this.sealModifiers?.seals || [])],
      elapsedTime: this.elapsedTime,
      overdriveTimer: this.overdriveTimer,
      overdriveMaxDuration: this.overdriveMaxDuration,
      overdriveSparkAccum: this.overdriveSparkAccum,
      surgeBuffTimer: this.surgeBuffTimer,
      surgeBuffMaxDuration: this.surgeBuffMaxDuration,
      surgeBuffSpeedMult: this.surgeBuffSpeedMult,
      surgeBuffFireRateMult: this.surgeBuffFireRateMult,
      surgeBuffPickupMult: this.surgeBuffPickupMult,
      surgeBuffLabel: this.surgeBuffLabel,
      surgeBuffColor: this.surgeBuffColor,
      echoMirror: { ...this.echoMirror },
      sinkingAnchors: this.sinkingAnchors.map((a) => ({ ...a })),
      sampoShardTimer: this.sampoShardTimer,
      sampoShardMaxDuration: this.sampoShardMaxDuration,
      sampoShardKillAccum: this.sampoShardKillAccum,
      sampoShardCoinsMilled: this.sampoShardCoinsMilled,
      sampoShardXpRemainder: this.sampoShardXpRemainder,
      sampoShardSparkAccum: this.sampoShardSparkAccum,
      runBossesDefeated: this.runBossesDefeated,
      runVictoryEarned: this.runVictoryEarned,
      runCoinsCollected: this.runCoinsCollected,
      damageTaken: this.damageTaken,
      hitsTaken: this.hitsTaken,
      chestsOpened: this.chestsOpened,
      runSurgesUsed: this.runSurgesUsed,
      runSurgeProjectilesCleared: this.runSurgeProjectilesCleared,
      lastDamageSource: this.lastDamageSource ? { ...this.lastDamageSource } : null,
      fieldItemsCollected: { ...this.fieldItemsCollected },
      player: {
        x: this.player.x,
        y: this.player.y,
        vx: this.player.vx,
        vy: this.player.vy,
        lastMoveDirX: this.player.lastMoveDirX,
        lastMoveDirY: this.player.lastMoveDirY,
        hp: this.player.hp,
        maxHp: this.player.maxHp,
        invulnTimer: this.player.invulnTimer,
        hurtFlashTimer: this.player.hurtFlashTimer,
        trail: this.player.trail.map((t) => ({
          x: t.x,
          y: t.y,
          life: t.life,
          isDash: Boolean(t.isDash),
        })),
        trailDist: this.player.trailDist,
        surgeCooldown: this.player.surgeCooldown,
        surgeMaxCooldown: this.player.surgeMaxCooldown,
        surgeReadyFlash: this.player.surgeReadyFlash,
      },
      upgrades: {
        level: this.upgrades.level,
        xp: this.upgrades.xp,
        xpRemainder: this.upgrades.xpRemainder,
        xpToNext: this.upgrades.xpToNext,
        pendingLevelUps: this.upgrades.pendingLevelUps,
        weaponLevels: { ...this.upgrades.weaponLevels },
        passiveLevels: { ...this.upgrades.passiveLevels },
        evolutions: { ...this.upgrades.evolutions },
        reforges: { ...this.upgrades.reforges },
        bonusDamageStacks: this.upgrades.bonusDamageStacks,
        rerollsLeft: this.upgrades.rerollsLeft || 0,
        maxRerolls: this.upgrades.maxRerolls || 0,
        metaModifiers: { ...this.upgrades.metaModifiers },
      },
      waves: {
        bookMode: this.waves.bookMode || this.bookMode || DEFAULT_BOOK_MODE,
        startStageIndex: this.waves.startStageIndex || 0,
        endStageIndex: this.waves.endStageIndex,
        stageIndex: this.waves.stageIndex,
        activeStage: this.waves.activeStage
          ? { ...this.waves.activeStage }
          : null,
        stageTimer: this.waves.stageTimer,
        spawnTimer: this.waves.spawnTimer,
        squadSectorAngle: this.waves.squadSectorAngle,
        squadSpinDir: this.waves.squadSpinDir,
        squadIndex: this.waves.squadIndex,
        bossCount: this.waves.bossCount,
        warningTimer: this.waves.warningTimer,
        bossState: this.waves.bossState,
        postBossTimer: this.waves.postBossTimer,
        stageBossId: this.waves.stageBossId,
        stageBossIds: Array.isArray(this.waves.stageBossIds)
          ? [...this.waves.stageBossIds]
          : [],
        stageBossType: this.waves.stageBossType,
        firedFormations: Array.from(this.waves.firedFormations || []),
        firedSpecials: Array.from(this.waves.firedSpecials || []),
        endlessMode: this.waves.endlessMode,
        endlessCycle: this.waves.endlessCycle,
        endlessWaveInCycle: this.waves.endlessWaveInCycle,
        endlessBossIndex: this.waves.endlessBossIndex,
        completedTimeline: this.waves.completedTimeline,
        stageCoinSpawnAt: this.waves.stageCoinSpawnAt,
        stageCoinSpawned: this.waves.stageCoinSpawned,
        stageAnnounced: this.waves.stageAnnounced,
      },
      enemies: {
        nextId: this.enemies.nextId,
        nextObstacleId: this.enemies.nextObstacleId,
        animTime: this.enemies.animTime,
        shooterGlobalCooldown: this.enemies.shooterGlobalCooldown,
        cantorGlobalCooldown: this.enemies.cantorGlobalCooldown,
        mirrorReflectGlobalCooldown: this.enemies.mirrorReflectGlobalCooldown,
        list: enemyList,
        projectiles: this.enemies.projectiles.map((p) => ({ ...p })),
        hazardRings: this.enemies.hazardRings.map((r) => ({ ...r })),
        hazardZones: this.enemies.hazardZones.map((z) => ({ ...z })),
        shatterBombs: this.enemies.shatterBombs.map((b) => ({ ...b })),
        elkPillars: this.enemies.elkPillars.map((p) => ({ ...p })),
        breakerPads: this.enemies.breakerPads.map((p) => ({ ...p })),
        swanCurrent: this.enemies.swanCurrent ? { ...this.enemies.swanCurrent } : null,
        swanShoals: this.enemies.swanShoals.map((s) => ({ ...s })),
        pikePools: this.enemies.pikePools.map((p) => ({ ...p })),
        sampoSectors: this.enemies.sampoSectors.map((s) => ({ ...s })),
        sampoTiles: this.enemies.sampoTiles.map((t) => ({ ...t })),
        pendingSungUnderBossIds: [...this.enemies.pendingSungUnderBossIds],
      },
      hazards: this.hazards.exportState(),
      weapons: this.weapons.exportState(),
      pickups: {
        pulseTime: this.pickups.pulseTime,
        healCooldownTimer: this.pickups.healCooldownTimer,
        specialDropCooldownTimer: this.pickups.specialDropCooldownTimer,
        fieldSpawnTimer: this.pickups.fieldSpawnTimer,
        list: pickupList,
      },
    };
  }

  importState(snapshot) {
    if (!snapshot || typeof snapshot !== "object" || !snapshot.player || !snapshot.upgrades) {
      return false;
    }

    const savedUpgrades = snapshot.upgrades;
    const savedSingerId = resolveSinger(snapshot.singerId).id;
    const savedBookMode = resolveBookMode(snapshot.bookMode || snapshot.waves?.bookMode).id;
    const savedSeals = resolveRunicSeals(snapshot.activeSeals);
    this.reset(savedUpgrades.metaModifiers || null, {
      singerId: savedSingerId,
      bookMode: savedBookMode,
      seals: savedSeals,
      skipStarterKit: true,
    });

    // 1. Sim-perustila
    this.elapsedTime = Math.max(0, Number(snapshot.elapsedTime) || 0);
    this.overdriveTimer = Math.max(0, Number(snapshot.overdriveTimer) || 0);
    this.overdriveMaxDuration = Math.max(
      FIELD_ITEMS.overdrive.duration,
      Number(snapshot.overdriveMaxDuration) || FIELD_ITEMS.overdrive.duration
    );
    this.overdriveSparkAccum = Math.max(0, Number(snapshot.overdriveSparkAccum) || 0);
    this.surgeBuffTimer = Math.max(0, Number(snapshot.surgeBuffTimer) || 0);
    this.surgeBuffMaxDuration = Math.max(
      this.surgeBuffTimer,
      Number(snapshot.surgeBuffMaxDuration) || 0
    );
    this.surgeBuffSpeedMult = Math.max(0.5, Number(snapshot.surgeBuffSpeedMult) || 1);
    this.surgeBuffFireRateMult = Math.max(0.5, Number(snapshot.surgeBuffFireRateMult) || 1);
    this.surgeBuffPickupMult = Math.max(0.5, Number(snapshot.surgeBuffPickupMult) || 1);
    this.surgeBuffLabel = typeof snapshot.surgeBuffLabel === "string" ? snapshot.surgeBuffLabel : "";
    this.surgeBuffColor =
      typeof snapshot.surgeBuffColor === "string" && snapshot.surgeBuffColor
        ? snapshot.surgeBuffColor
        : PALETTE.weaponIce;
    if (snapshot.echoMirror && typeof snapshot.echoMirror === "object") {
      const em = snapshot.echoMirror;
      const defaultDur = FIELD_ITEMS.echo_mirror?.duration || 10.0;
      this.echoMirror = {
        timer: Math.max(0, Number(em.timer) || 0),
        maxDuration: Math.max(defaultDur, Number(em.maxDuration) || defaultDur),
        angle: Number(em.angle) || 0,
        x: Number(em.x) || 0,
        y: Number(em.y) || 0,
        fireTimer: Math.max(0, Number(em.fireTimer) || 0),
        sparkAccum: Math.max(0, Number(em.sparkAccum) || 0),
        weaponName: typeof em.weaponName === "string" ? em.weaponName : "",
      };
    }
    this.runBossesDefeated = Math.max(0, Math.floor(Number(snapshot.runBossesDefeated) || 0));
    this.runVictoryEarned = Boolean(snapshot.runVictoryEarned);
    this.runCoinsCollected = Math.max(0, Math.floor(Number(snapshot.runCoinsCollected) || 0));
    this.damageTaken = Math.max(0, Number(snapshot.damageTaken) || 0);
    this.hitsTaken = Math.max(0, Math.floor(Number(snapshot.hitsTaken) || 0));
    this.chestsOpened = Math.max(0, Math.floor(Number(snapshot.chestsOpened) || 0));
    this.runSurgesUsed = Math.max(0, Math.floor(Number(snapshot.runSurgesUsed) || 0));
    this.runSurgeProjectilesCleared = Math.max(
      0,
      Math.floor(Number(snapshot.runSurgeProjectilesCleared) || 0)
    );
    if (snapshot.lastDamageSource && typeof snapshot.lastDamageSource === "object") {
      this.lastDamageSource.kind = snapshot.lastDamageSource.kind || null;
      this.lastDamageSource.detail = snapshot.lastDamageSource.detail || null;
      this.lastDamageSource.enraged = Boolean(snapshot.lastDamageSource.enraged);
    }
    if (Array.isArray(snapshot.sinkingAnchors)) {
      const aCfg = FIELD_ITEMS.sinking_anchor;
      const defaultDur = aCfg?.duration || 8.0;
      const defaultR = aCfg?.radius || 10.5;
      const defaultProjMult = aCfg?.projSpeedMult ?? 0.35;
      this.sinkingAnchors = snapshot.sinkingAnchors
        .filter((a) => a && Number(a.timer) > 0)
        .map((a) => ({
          x: Number(a.x) || 0,
          y: Number(a.y) || 0,
          radius: Math.max(2, Number(a.radius) || defaultR),
          timer: Math.max(0, Number(a.timer) || 0),
          maxDuration: Math.max(defaultDur, Number(a.maxDuration) || defaultDur),
          tickTimer: Math.max(0, Number(a.tickTimer) || 0),
          projSpeedMult: Math.max(0.1, Math.min(1, Number(a.projSpeedMult) || defaultProjMult)),
          pulseFlashTimer: Math.max(0, Number(a.pulseFlashTimer) || 0),
        }));
    }
    const sampoDefaultDur = FIELD_ITEMS.sampo_shard?.duration || 10.0;
    this.sampoShardTimer = Math.max(0, Number(snapshot.sampoShardTimer) || 0);
    this.sampoShardMaxDuration = Math.max(
      sampoDefaultDur,
      Number(snapshot.sampoShardMaxDuration) || sampoDefaultDur
    );
    this.sampoShardKillAccum = Math.max(0, Math.floor(Number(snapshot.sampoShardKillAccum) || 0));
    this.sampoShardCoinsMilled = Math.max(
      0,
      Math.floor(Number(snapshot.sampoShardCoinsMilled) || 0)
    );
    this.sampoShardXpRemainder = Math.max(0, Number(snapshot.sampoShardXpRemainder) || 0);
    this.sampoShardSparkAccum = Math.max(0, Number(snapshot.sampoShardSparkAccum) || 0);
    if (snapshot.fieldItemsCollected && typeof snapshot.fieldItemsCollected === "object") {
      this.fieldItemsCollected = {
        heal: Math.max(0, Math.floor(Number(snapshot.fieldItemsCollected.heal) || 0)),
        magnet_pulse: Math.max(0, Math.floor(Number(snapshot.fieldItemsCollected.magnet_pulse) || 0)),
        emp_bomb: Math.max(0, Math.floor(Number(snapshot.fieldItemsCollected.emp_bomb) || 0)),
        overdrive: Math.max(0, Math.floor(Number(snapshot.fieldItemsCollected.overdrive) || 0)),
        verse_shrine: Math.max(0, Math.floor(Number(snapshot.fieldItemsCollected.verse_shrine) || 0)),
        echo_mirror: Math.max(0, Math.floor(Number(snapshot.fieldItemsCollected.echo_mirror) || 0)),
        sinking_anchor: Math.max(
          0,
          Math.floor(Number(snapshot.fieldItemsCollected.sinking_anchor) || 0)
        ),
        sampo_shard: Math.max(
          0,
          Math.floor(Number(snapshot.fieldItemsCollected.sampo_shard) || 0)
        ),
      };
    }

    // 2. Päivitykset, aseet & passiivit
    this.upgrades.level = Math.max(1, Math.floor(Number(savedUpgrades.level) || 1));
    this.upgrades.xp = Math.max(0, Number(savedUpgrades.xp) || 0);
    this.upgrades.xpRemainder = Math.max(0, Number(savedUpgrades.xpRemainder) || 0);
    this.upgrades.xpToNext = Math.max(
      1,
      Math.floor(Number(savedUpgrades.xpToNext) || this.upgrades.calcXpToNext(this.upgrades.level))
    );
    this.upgrades.pendingLevelUps = Math.max(0, Math.floor(Number(savedUpgrades.pendingLevelUps) || 0));
    this.upgrades.bonusDamageStacks = Math.max(0, Math.floor(Number(savedUpgrades.bonusDamageStacks) || 0));
    if (savedUpgrades.weaponLevels && typeof savedUpgrades.weaponLevels === "object") {
      for (const k of Object.keys(this.upgrades.weaponLevels)) {
        this.upgrades.weaponLevels[k] = Math.max(0, Math.floor(Number(savedUpgrades.weaponLevels[k]) || 0));
      }
    }
    if (savedUpgrades.passiveLevels && typeof savedUpgrades.passiveLevels === "object") {
      for (const k of Object.keys(this.upgrades.passiveLevels)) {
        this.upgrades.passiveLevels[k] = Math.max(0, Math.floor(Number(savedUpgrades.passiveLevels[k]) || 0));
      }
    }
    this.upgrades.evolutions =
      savedUpgrades.evolutions && typeof savedUpgrades.evolutions === "object"
        ? { ...savedUpgrades.evolutions }
        : {};
    this.upgrades.reforges =
      savedUpgrades.reforges && typeof savedUpgrades.reforges === "object"
        ? { ...savedUpgrades.reforges }
        : {};
    this.upgrades.setMetaModifiers({
      ...(savedUpgrades.metaModifiers || {}),
      sealModifiers: this.sealModifiers,
    });
    this.upgrades.maxRerolls = Math.max(
      0,
      Math.floor(
        Number(savedUpgrades.maxRerolls ?? this.upgrades.metaModifiers.rerollsBonus) || 0
      )
    );
    this.upgrades.rerollsLeft = Math.max(
      0,
      Math.min(
        this.upgrades.maxRerolls,
        Math.floor(Number(savedUpgrades.rerollsLeft ?? this.upgrades.maxRerolls) || 0)
      )
    );
    this.upgrades.syncPlayerAndWeapons(this.player, this.weapons);

    // 3. Pelaaja (palautetaan täsmällinen HP, sijainti ja liike vasta kertoimien synkkauksen jälkeen)
    const sp = snapshot.player;
    this.player.x = Number(sp.x) || 0;
    this.player.y = Number(sp.y) || 0;
    this.player.vx = Number(sp.vx) || 0;
    this.player.vy = Number(sp.vy) || 0;
    if (Number.isFinite(Number(sp.lastMoveDirX))) this.player.lastMoveDirX = Number(sp.lastMoveDirX);
    if (Number.isFinite(Number(sp.lastMoveDirY))) this.player.lastMoveDirY = Number(sp.lastMoveDirY);
    this.player.hp = Math.max(0, Math.min(this.player.maxHp, Number(sp.hp) || this.player.maxHp));
    this.player.invulnTimer = Math.max(0, Number(sp.invulnTimer) || 0);
    this.player.hurtFlashTimer = Math.max(0, Number(sp.hurtFlashTimer) || 0);
    this.player.trail = Array.isArray(sp.trail)
      ? sp.trail.map((t) => ({
          x: Number(t.x) || 0,
          y: Number(t.y) || 0,
          life: Number(t.life) || 0,
          isDash: Boolean(t.isDash),
        }))
      : [];
    this.player.trailDist = Math.max(0, Number(sp.trailDist) || 0);
    const singerSurgeCd = this.getSinger().surge?.cooldown || VERSE_SURGE_CONFIG.cooldown;
    this.player.surgeMaxCooldown = Math.max(
      1,
      Number(sp.surgeMaxCooldown) || singerSurgeCd
    );
    this.player.surgeCooldown = Math.max(
      0,
      Math.min(this.player.surgeMaxCooldown, Number(sp.surgeCooldown) || 0)
    );
    this.player.surgeReadyFlash = Math.max(0, Number(sp.surgeReadyFlash) || 0);
    this.syncTempBuffs();

    // 4. Aallot & aikajana
    const sw = snapshot.waves || {};
    const tlMax = Math.max(0, this.waves.getTimeline().length - 1);
    const modeCfg = resolveBookMode(sw.bookMode || this.bookMode);
    this.waves.bookMode = modeCfg.id;
    this.waves.startStageIndex = Math.max(
      0,
      Math.min(tlMax, Math.floor(Number(sw.startStageIndex ?? modeCfg.startStageIndex) || 0))
    );
    this.waves.endStageIndex = Math.max(
      this.waves.startStageIndex,
      Math.min(tlMax, Math.floor(Number(sw.endStageIndex ?? modeCfg.endStageIndex) || tlMax))
    );
    this.waves.stageIndex = Math.max(0, Math.floor(Number(sw.stageIndex) || 0));
    this.waves.activeStage = sw.activeStage ? JSON.parse(JSON.stringify(sw.activeStage)) : null;
    this.waves.stageTimer = Math.max(0, Number(sw.stageTimer) || 0);
    this.waves.spawnTimer = Math.max(0, Number(sw.spawnTimer) || 0);
    this.waves.squadSectorAngle =
      sw.squadSectorAngle !== null &&
      sw.squadSectorAngle !== undefined &&
      Number.isFinite(Number(sw.squadSectorAngle))
        ? Number(sw.squadSectorAngle)
        : null;
    this.waves.squadSpinDir = Number(sw.squadSpinDir) < 0 ? -1 : 1;
    this.waves.squadIndex = Math.max(0, Math.floor(Number(sw.squadIndex) || 0));
    this.waves.bossCount = Math.max(0, Math.floor(Number(sw.bossCount) || 0));
    this.waves.warningTimer = Math.max(0, Number(sw.warningTimer) || 0);
    this.waves.bossState = sw.bossState || "none";
    this.waves.postBossTimer = Math.max(0, Number(sw.postBossTimer) || 0);
    this.waves.stageBossId = sw.stageBossId ?? null;
    this.waves.stageBossIds = Array.isArray(sw.stageBossIds)
      ? sw.stageBossIds.filter((id) => Number.isFinite(Number(id))).map((id) => Number(id))
      : sw.stageBossId !== null && sw.stageBossId !== undefined
        ? [Number(sw.stageBossId)]
        : [];
    this.waves.stageBossType = sw.stageBossType ?? null;
    this.waves.firedFormations = new Set(Array.isArray(sw.firedFormations) ? sw.firedFormations : []);
    this.waves.firedSpecials = new Set(Array.isArray(sw.firedSpecials) ? sw.firedSpecials : []);
    this.waves.endlessMode = Boolean(sw.endlessMode);
    this.waves.endlessCycle = Math.max(0, Math.floor(Number(sw.endlessCycle) || 0));
    this.waves.endlessWaveInCycle = Math.max(0, Math.floor(Number(sw.endlessWaveInCycle) || 0));
    this.waves.endlessBossIndex = Math.max(0, Math.floor(Number(sw.endlessBossIndex) || 0));
    this.waves.completedTimeline = Boolean(sw.completedTimeline);
    this.waves.stageCoinSpawnAt = sw.stageCoinSpawnAt ?? null;
    this.waves.stageCoinSpawned = Boolean(sw.stageCoinSpawned);
    this.waves.stageAnnounced = sw.stageAnnounced !== undefined ? Boolean(sw.stageAnnounced) : true;
    this.waves.pendingEvents = [];

    // 5. Viholliset (liitetään cfg takaisin ENEMY_TYPES-rekisteristä)
    const se = snapshot.enemies || {};
    const eliteCfg = ENEMY_CONFIG.elite || {};
    this.enemies.nextId = Math.max(1, Math.floor(Number(se.nextId) || 1));
    this.enemies.animTime = Math.max(0, Number(se.animTime) || 0);
    this.enemies.list = Array.isArray(se.list)
      ? se.list.map((raw) => {
          const base = ENEMY_TYPES[raw.type] || ENEMY_TYPES.swarmer;
          const isElite = Boolean(raw.isElite) && !base.isBoss;
          const effCfg = isElite
            ? {
                ...base,
                shootRange: base.shootRange
                  ? base.shootRange * (eliteCfg.shootRangeMult || 1.12)
                  : base.shootRange,
                projectileDamage: base.projectileDamage
                  ? Math.max(base.projectileDamage, eliteCfg.projectileDamage || 2)
                  : base.projectileDamage,
                chargeTriggerRange: base.chargeTriggerRange
                  ? base.chargeTriggerRange * (eliteCfg.chargeRangeMult || 1.15)
                  : base.chargeTriggerRange,
                chargeDuration: base.chargeDuration
                  ? base.chargeDuration * (eliteCfg.chargeDurationMult || 1.24)
                  : base.chargeDuration,
              }
            : base;
          return {
            ...raw,
            isSubmerged: Boolean(
              raw.isSubmerged ||
                raw.aiState === "submerged" ||
                raw.aiState === "emerge_windup"
            ),
            vfxMaterial: raw.vfxMaterial || base.vfx?.material || base.material || "flesh",
            vfxRamp: raw.vfxRamp || base.vfx?.ramp || null,
            vfxThresholdsHit: raw.vfxThresholdsHit || 0,
            cfg: effCfg,
          };
        })
      : [];
    this.enemies.projectiles = Array.isArray(se.projectiles)
      ? se.projectiles.map((p) => ({ ...p }))
      : [];
    this.enemies.hazardRings = Array.isArray(se.hazardRings)
      ? se.hazardRings.map((r) => ({ ...r }))
      : [];
    this.enemies.hazardZones = Array.isArray(se.hazardZones)
      ? se.hazardZones.map((z) => ({ ...z }))
      : [];
    this.enemies.shatterBombs = Array.isArray(se.shatterBombs)
      ? se.shatterBombs.map((b) => ({ ...b }))
      : [];
    this.enemies.detonatedShatterBlasts = [];
    this.enemies.nextObstacleId = Math.max(1, Math.floor(Number(se.nextObstacleId) || 1));
    this.enemies.elkPillars = Array.isArray(se.elkPillars)
      ? se.elkPillars.map((p) => ({ ...p }))
      : [];
    this.enemies.breakerPads = Array.isArray(se.breakerPads)
      ? se.breakerPads.map((p) => ({ ...p }))
      : [];
    this.enemies.swanCurrent =
      se.swanCurrent && typeof se.swanCurrent === "object" ? { ...se.swanCurrent } : null;
    this.enemies.swanShoals = Array.isArray(se.swanShoals)
      ? se.swanShoals.map((s) => ({ ...s }))
      : [];
    this.enemies.pikePools = Array.isArray(se.pikePools)
      ? se.pikePools.map((p) => ({ ...p }))
      : [];
    this.enemies.sampoSectors = Array.isArray(se.sampoSectors)
      ? se.sampoSectors.map((s) => ({ ...s }))
      : [];
    this.enemies.sampoTiles = Array.isArray(se.sampoTiles)
      ? se.sampoTiles.map((t) => ({ ...t }))
      : [];
    this.enemies.pendingSungUnderBossIds = Array.isArray(se.pendingSungUnderBossIds)
      ? se.pendingSungUnderBossIds.map((id) => Number(id)).filter((id) => Number.isFinite(id))
      : [];
    this.enemies.shooterGlobalCooldown = Math.max(0, Number(se.shooterGlobalCooldown) || 0);
    this.enemies.cantorGlobalCooldown = Math.max(0, Number(se.cantorGlobalCooldown) || 0);
    this.enemies.mirrorReflectGlobalCooldown = Math.max(
      0,
      Number(se.mirrorReflectGlobalCooldown) || 0
    );
    if (snapshot.hazards) {
      this.hazards.importState(snapshot.hazards);
    }

    // 6. Aseiden ajastimet & aktiiviset ammukset/kentät (Book I–III + Orbit-lataustilat)
    this.weapons.importState(snapshot.weapons);

    // 7. Kenttäesineet, XP, arkut & kolikot
    const spk = snapshot.pickups || {};
    this.pickups.pulseTime = Math.max(0, Number(spk.pulseTime) || 0);
    this.pickups.healCooldownTimer = Math.max(0, Number(spk.healCooldownTimer) || 0);
    this.pickups.specialDropCooldownTimer = Math.max(0, Number(spk.specialDropCooldownTimer) || 0);
    this.pickups.fieldSpawnTimer = Math.max(0, Number(spk.fieldSpawnTimer) || 0);
    this.pickups.list = Array.isArray(spk.list)
      ? spk.list
          .map((p) => {
            if (p.type === "field_item") {
              const cfg = FIELD_ITEMS[p.itemId];
              if (!cfg) return null;
              return { ...p, cfg };
            }
            return { ...p };
          })
          .filter(Boolean)
      : [];
    this.pickups.setNoHealDrops(Boolean(this.sealModifiers?.noHealDrops));

    return true;
  }

  getChestContext(chestInfo = null) {
    const stage = this.waves.getCurrentStage();
    const book =
      Number(chestInfo?.book) ||
      Number(stage?.book) ||
      (this.waves.stageIndex >= 22 ? 3 : this.waves.stageIndex >= 11 ? 2 : 1);
    const chestNumber =
      Number(chestInfo?.chestNumber) || this.chestsOpened || 0;
    const isEndless =
      chestInfo?.isEndless !== undefined
        ? Boolean(chestInfo.isEndless)
        : Boolean(this.waves.endlessMode);
    return {
      book,
      chestNumber,
      isEndless,
      allowReforge: Boolean(chestInfo?.allowReforge),
    };
  }

  getUpgradeChoices(mode = "levelup", count = 3, chestInfo = null) {
    return this.withRng(() =>
      mode === "chest"
        ? this.upgrades.getChestChoices(count, this.getChestContext(chestInfo))
        : this.upgrades.getChoices(count)
    );
  }

  applyUpgradeChoice(choiceId, consumeLevelUp = true) {
    return this.withRng(() =>
      this.upgrades.applyChoice(choiceId, this.player, this.weapons, consumeLevelUp)
    );
  }

  clearFieldForBookTransition() {
    const list = this.enemies.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (e.isBoss) continue;
      this.particles?.spawnProjectileClear(e.x, e.y);
      list.splice(i, 1);
    }
    const projs = this.enemies.projectiles;
    for (let i = projs.length - 1; i >= 0; i--) {
      this.particles?.spawnProjectileClear(projs[i].x, projs[i].y);
    }
    this.enemies.projectiles.length = 0;
    this.enemies.hazardRings.length = 0;
    this.enemies.hazardZones.length = 0;
    this.enemies.explodedZones.length = 0;
    this.enemies.shatterBombs.length = 0;
    this.enemies.detonatedShatterBlasts.length = 0;
    this.enemies.pikePools.length = 0;
    this.enemies.sampoSectors.length = 0;
    if (!this.enemies.hasActiveBoss()) {
      this.enemies.elkPillars.length = 0;
      this.enemies.breakerPads.length = 0;
      this.enemies.swanCurrent = null;
      this.enemies.swanShoals.length = 0;
      this.enemies.sampoTiles.length = 0;
      this.enemies.pendingSungUnderBossIds.length = 0;
    }
    this.hazards.reset();
    this.terrainDamageMult = 1;
    this.terrainRateMult = 1;
    this.pendingHazardDamage = 0;
    this.pendingShatterBlastDamage = 0;
    this.syncTempBuffs();
  }

  handleEnemyDeath(dead) {
    if (!dead) return { wasBoss: false, victory: false, bossName: null };
    let wasBoss = false;
    let victory = false;
    let bossName = null;
    let suppressBossChest = false;

    if (dead.isBoss) {
      const partnerStillAlive =
        dead.bossArchetype === "forge_twin" &&
        Boolean(dead.partnerId && this.enemies.findBossById(dead.partnerId));
      this.enemies.onBossDied(dead, this.particles, this.audio);
      const outcome = this.waves.onBossDefeated(dead);
      if (outcome?.stageComplete === false || partnerStillAlive) {
        suppressBossChest = true;
      } else {
        this.runBossesDefeated += 1;
        wasBoss = true;
      }
      if (outcome?.bookTransition) {
        this.clearFieldForBookTransition();
      }
      if (outcome?.victory) {
        this.runVictoryEarned = true;
        victory = true;
        bossName = outcome.bossName || dead.name || "BOSS";
      }
      if (
        !suppressBossChest &&
        !(dead.bossArchetype === "sampo" && dead.finalVerseCompleted)
      ) {
        this.audio?.playBossDefeated?.(dead.bossArchetype || "warden", {
          collapseOnly: victory,
        });
      }
    }

    if (dead.type === "hex_cantor") {
      this.pendingHexBrokenNotice = true;
      this.audio?.playShieldBreak?.();
      const bCount = Math.max(0, Math.floor(dead.cfg?.bonusXpCount || 4));
      const bVal = Math.max(1, Math.floor(dead.cfg?.bonusXpValue || 5));
      for (let k = 0; k < bCount; k++) {
        const a = (k / Math.max(1, bCount)) * Math.PI * 2 + 0.35;
        this.pickups.spawnXp(dead.x + Math.cos(a) * 1.3, dead.y + Math.sin(a) * 1.3, bVal);
      }
    }

    this.enemies.spawnSplitChildren(dead, this.particles, this.audio);
    this.applySealSpeedToEnemies();
    this.enemies.onEnemyDied(dead, this.player.x, this.player.y, this.particles, this.audio);
    if (this.sealModifiers?.noHealDrops) {
      this.pickups.healCooldownTimer = 999;
    }
    const dropSource = suppressBossChest ? { ...dead, isBoss: false } : dead;
    this.pickups.maybeDropFromEnemy(dead.x, dead.y, dropSource, this.player, this.particles);
    this.enforceNoHealDrops();
    return { wasBoss, victory, bossName };
  }

  triggerEmpBomb(originX, originY, cols = 50, rows = 34) {
    return this.withRng(() => {
      const cfg = FIELD_ITEMS.emp_bomb;
      const screenDiagHalf = Math.hypot(cols / 2, rows / 2);
      const radius = Math.max(cfg.minRadius || 22, screenDiagHalf + (cfg.radiusPadding || 4));

      let clearedProj = 0;
      const radiusSq = radius * radius;
      const eProjs = this.enemies.projectiles;
      for (let i = eProjs.length - 1; i >= 0; i--) {
        const p = eProjs[i];
        const pdx = p.x - originX;
        const pdy = p.y - originY;
        if (pdx * pdx + pdy * pdy <= radiusSq) {
          this.particles?.spawnProjectileClear(p.x, p.y);
          const last = eProjs.length - 1;
          if (i !== last) eProjs[i] = eProjs[last];
          eProjs.pop();
          clearedProj += 1;
        }
      }
      for (let i = this.enemies.hazardRings.length - 1; i >= 0; i--) {
        const r = this.enemies.hazardRings[i];
        if (Math.hypot(r.x - originX, r.y - originY) <= radius + r.radius) {
          this.particles?.spawnProjectileClear(r.x, r.y);
          this.enemies.hazardRings.splice(i, 1);
          clearedProj += 1;
        }
      }

      const empKilled = [];
      let bossHit = false;

      for (let i = this.enemies.list.length - 1; i >= 0; i--) {
        const enemy = this.enemies.list[i];
        if (enemy.isSubmerged) continue;
        const dx = enemy.x - originX;
        const dy = enemy.y - originY;
        const dist = Math.hypot(dx, dy);
        const extraR = Math.max(0, (enemy.hitRadius || 0.55) - 0.55);

        if (dist > radius + extraR) continue;

        const len = Math.max(0.001, dist);
        const kbX = (dx / len) * (cfg.knockback || 3.5);
        const kbY = (dy / len) * (cfg.knockback || 3.5);
        const hitX = enemy.x;
        const hitY = enemy.y;
        const material = enemy.vfxMaterial || enemy.material || "flesh";
        const size = enemy.size || 1;

        let dmg = cfg.normalDamage || 260;
        if (enemy.isBoss) {
          bossHit = true;
          dmg = Math.min(
            cfg.bossMaxDamage || 220,
            Math.max(1, Math.round(enemy.maxHp * (cfg.bossDamagePct || 0.12)))
          );
        }

        const killed = this.enemies.damageEnemy(i, dmg, kbX, kbY);
        this.particles?.spawnMaterialHit(hitX, hitY, material);

        if (killed) {
          this.weapons.kills += 1;
          this.particles?.spawnMaterialDeath(hitX, hitY, material, size, kbX, kbY, Boolean(enemy.isElite));
          empKilled.push(killed);
        }
      }

      let bossKilled = false;
      let victoryBossName = null;
      for (const dead of empKilled) {
        const res = this.handleEnemyDeath(dead);
        if (res.wasBoss) bossKilled = true;
        if (res.victory) victoryBossName = res.bossName;
      }

      this.particles?.spawnFieldItemEffect(originX, originY, "emp_bomb", { radius });

      return {
        killedCount: empKilled.length,
        killedEnemies: empKilled.map(summarizeDeadEnemy),
        bossHit,
        clearedProj,
        bossKilled,
        victoryBossName,
      };
    });
  }

  triggerVerseShrine(originX, originY) {
    const cfg = FIELD_ITEMS.verse_shrine;
    const clearR = cfg?.projectileClearRadius || 12.0;
    const clearRSq = clearR * clearR;
    let clearedProj = 0;

    const eProjs = this.enemies.projectiles;
    for (let i = eProjs.length - 1; i >= 0; i--) {
      const p = eProjs[i];
      const dx = p.x - originX;
      const dy = p.y - originY;
      if (dx * dx + dy * dy <= clearRSq) {
        this.particles?.spawnProjectileClear(p.x, p.y);
        const last = eProjs.length - 1;
        if (i !== last) eProjs[i] = eProjs[last];
        eProjs.pop();
        clearedProj += 1;
      }
    }

    for (let i = this.enemies.hazardRings.length - 1; i >= 0; i--) {
      const r = this.enemies.hazardRings[i];
      if (Math.hypot(r.x - originX, r.y - originY) <= clearR + r.radius) {
        this.particles?.spawnProjectileClear(r.x, r.y);
        this.enemies.hazardRings.splice(i, 1);
        clearedProj += 1;
      }
    }

    const pushR = cfg?.pushRadius || 9.0;
    const kbMag = cfg?.knockback || 4.5;
    const eList = this.enemies.list;
    for (let i = 0; i < eList.length; i++) {
      const enemy = eList[i];
      if (enemy.isStationary || enemy.isSubmerged) continue;
      const dx = enemy.x - originX;
      const dy = enemy.y - originY;
      const dist = Math.hypot(dx, dy);
      if (dist > pushR || dist < 0.001) continue;
      const resist = Math.min(0.95, enemy.knockbackResist || 0);
      const push = kbMag * (1 - resist) * (0.55 + 0.45 * (1 - dist / pushR));
      enemy.x += (dx / dist) * push;
      enemy.y += (dy / dist) * push;
    }

    const grant = this.upgrades.grantRandomOwnedPassiveLevel(this.player, this.weapons);
    return { clearedProj, grant };
  }

  activateFieldItem(
    itemId,
    originX = this.player.x,
    originY = this.player.y,
    preHealedAmount = 0,
    cols = 50,
    rows = 34
  ) {
    return this.withRng(() => {
      const cfg = FIELD_ITEMS[itemId];
      if (!cfg) {
        return {
          notice: null,
          bossKilled: false,
          victoryBossName: null,
          empEvent: null,
          killedEnemies: [],
          pulledCount: 0,
          overdriveStacked: false,
        };
      }

      if (itemId in this.fieldItemsCollected) {
        this.fieldItemsCollected[itemId] += 1;
      }

      if (itemId === "magnet_pulse") {
        const pulled = this.pickups.pullAllXp();
        this.audio?.playFieldItem("magnet_pulse");
        this.particles?.spawnFieldItemEffect(originX, originY, "magnet_pulse");
        const detail = pulled > 0 ? `${pulled} XP PULLED` : "FIELD SCANNED";
        return {
          notice: {
            text: `${cfg.icon} ${cfg.name.toUpperCase()} // ${detail}`,
            color: cfg.brightColor,
            duration: 2.2,
            itemId,
          },
          bossKilled: false,
          victoryBossName: null,
          empEvent: null,
          killedEnemies: [],
          pulledCount: pulled,
          overdriveStacked: false,
        };
      }

      if (itemId === "emp_bomb") {
        const {
          killedCount,
          killedEnemies,
          bossHit,
          clearedProj,
          bossKilled,
          victoryBossName,
        } = this.triggerEmpBomb(originX, originY, cols, rows);
        this.audio?.playFieldItem("emp_bomb");
        const parts = [`${killedCount} WIPED`];
        if (clearedProj > 0) parts.push(`${clearedProj} PROJ`);
        if (bossHit) parts.push("BOSS SHOCKED");
        return {
          notice: {
            text: `${cfg.icon} ${cfg.name.toUpperCase()} // ${parts.join(" • ")}`,
            color: cfg.color,
            duration: 2.4,
            itemId,
          },
          bossKilled,
          victoryBossName,
          empEvent: { killedCount, clearedProj, bossHit },
          killedEnemies,
          pulledCount: 0,
          overdriveStacked: false,
        };
      }

      if (itemId === "overdrive") {
        const wasActive = this.overdriveTimer > 0;
        const nextDuration = Math.min(
          cfg.maxStackDuration || 14.0,
          this.overdriveTimer + (cfg.duration || 8.0)
        );
        const overdriveStacked = wasActive && nextDuration > 10.0;
        this.overdriveTimer = nextDuration;
        this.overdriveMaxDuration = Math.max(cfg.duration || 8.0, nextDuration);
        this.overdriveSparkAccum = 0;
        this.syncTempBuffs();

        this.audio?.playFieldItem("overdrive");
        this.particles?.spawnFieldItemEffect(originX, originY, "overdrive");
        return {
          notice: {
            text: `${cfg.icon} ${cfg.name.toUpperCase()} // +35% SPEED & RATE`,
            color: cfg.brightColor,
            duration: 1.8,
            itemId,
          },
          bossKilled: false,
          victoryBossName: null,
          empEvent: null,
          killedEnemies: [],
          pulledCount: 0,
          overdriveStacked,
        };
      }

      if (itemId === "heal") {
        const amount =
          preHealedAmount > 0 ? preHealedAmount : this.player.heal(cfg.healAmount || 2);
        this.audio?.playFieldItem("heal");
        this.particles?.spawnFieldItemEffect(originX, originY, "heal");
        const detail = amount > 0 ? `+${amount} HP` : "HP FULL";
        return {
          notice: {
            text: `${cfg.icon} ${cfg.name.toUpperCase()} // ${detail}`,
            color: cfg.brightColor,
            duration: 1.8,
            itemId,
          },
          bossKilled: false,
          victoryBossName: null,
          empEvent: null,
          killedEnemies: [],
          pulledCount: 0,
          overdriveStacked: false,
          shrineGrant: null,
        };
      }

      if (itemId === "verse_shrine") {
        const { clearedProj, grant } = this.triggerVerseShrine(originX, originY);
        this.audio?.playFieldItem("verse_shrine");
        this.particles?.spawnFieldItemEffect(originX, originY, "verse_shrine", {
          radius: cfg.projectileClearRadius || 12.0,
        });
        const rewardPart =
          grant.kind === "passive"
            ? `${grant.icon} ${grant.name.toUpperCase()} Lv ${grant.level}`
            : `+${grant.bonusPct}% RUN DMG`;
        const clearPart = clearedProj > 0 ? ` • ${clearedProj} PROJ` : "";
        return {
          notice: {
            text: `${cfg.icon} ${cfg.name.toUpperCase()} // ${rewardPart}${clearPart}`,
            color: cfg.brightColor,
            duration: 2.6,
            itemId,
          },
          bossKilled: false,
          victoryBossName: null,
          empEvent: null,
          killedEnemies: [],
          pulledCount: 0,
          overdriveStacked: false,
          shrineGrant: grant,
        };
      }

      if (itemId === "echo_mirror") {
        const wasActive = this.echoMirror.timer > 0;
        const baseDur = cfg.duration || 10.0;
        const maxDur = cfg.maxStackDuration || 15.0;
        const nextDur = Math.min(maxDur, this.echoMirror.timer + baseDur);
        const orbitR = cfg.orbitRadius || 2.6;

        this.echoMirror.timer = nextDur;
        this.echoMirror.maxDuration = Math.max(baseDur, nextDur);
        if (!wasActive) {
          this.echoMirror.angle = Math.atan2(originY - this.player.y, originX - this.player.x);
          this.echoMirror.x = this.player.x + Math.cos(this.echoMirror.angle) * orbitR;
          this.echoMirror.y = this.player.y + Math.sin(this.echoMirror.angle) * orbitR;
          this.echoMirror.fireTimer = 99;
          this.echoMirror.sparkAccum = 0;
        }
        const cand = this.weapons.getEchoMirrorCandidate();
        this.echoMirror.weaponName = cand ? cand.name : "Rune Bolt";

        this.audio?.playFieldItem("echo_mirror");
        this.particles?.spawnFieldItemEffect(originX, originY, "echo_mirror");
        return {
          notice: {
            text: `${cfg.icon} ${cfg.name.toUpperCase()} // ${nextDur.toFixed(0)}s • ${this.echoMirror.weaponName.toUpperCase()}`,
            color: cfg.brightColor,
            duration: 2.0,
            itemId,
          },
          bossKilled: false,
          victoryBossName: null,
          empEvent: null,
          killedEnemies: [],
          pulledCount: 0,
          overdriveStacked: false,
          shrineGrant: null,
          instantCredits: 0,
        };
      }

      if (itemId === "sinking_anchor") {
        const maxActive = FIELD_SPAWN_CONFIG.maxSinkingAnchorsActive || 2;
        while (this.sinkingAnchors.length >= maxActive) {
          this.sinkingAnchors.shift();
        }
        const radius = cfg.radius || 10.5;
        const duration = cfg.duration || 8.0;
        this.sinkingAnchors.push({
          x: originX,
          y: originY,
          radius,
          timer: duration,
          maxDuration: duration,
          tickTimer: 0,
          projSpeedMult: cfg.projSpeedMult ?? 0.35,
          pulseFlashTimer: 0.22,
        });

        this.audio?.playFieldItem("sinking_anchor");
        this.particles?.spawnFieldItemEffect(originX, originY, "sinking_anchor", { radius });
        return {
          notice: {
            text: `${cfg.icon} ${cfg.name.toUpperCase()} // ${duration.toFixed(0)}s SLOW FIELD • TERRAIN IMMUNE`,
            color: cfg.brightColor,
            duration: 2.4,
            itemId,
          },
          bossKilled: false,
          victoryBossName: null,
          empEvent: null,
          killedEnemies: [],
          pulledCount: 0,
          overdriveStacked: false,
          shrineGrant: null,
          instantCredits: 0,
        };
      }

      if (itemId === "sampo_shard") {
        const wasActive = this.sampoShardTimer > 0;
        const baseDur = cfg.duration || 10.0;
        const maxDur = cfg.maxStackDuration || 15.0;
        const nextDur = Math.min(maxDur, this.sampoShardTimer + baseDur);

        this.sampoShardTimer = nextDur;
        this.sampoShardMaxDuration = Math.max(baseDur, nextDur);
        if (!wasActive) {
          this.sampoShardKillAccum = 0;
          this.sampoShardCoinsMilled = 0;
          this.sampoShardXpRemainder = 0;
          this.sampoShardSparkAccum = 0;
        }

        const wasCooling = this.player.surgeCooldown > 0;
        this.player.surgeCooldown = 0;
        if (wasCooling) {
          this.player.surgeReadyFlash = 0.6;
        }

        const instantCredits = Math.max(0, Math.floor(cfg.instantCredits || 2));
        if (instantCredits > 0) {
          this.runCoinsCollected += instantCredits;
        }

        const xpCount = Math.max(0, Math.floor(cfg.xpBurstCount || 3));
        const xpVal = Math.max(1, Math.floor(cfg.xpBurstValue || 5));
        for (let k = 0; k < xpCount; k++) {
          const a = (k / Math.max(1, xpCount)) * Math.PI * 2 + 0.4;
          this.pickups.spawnXp(originX + Math.cos(a) * 1.4, originY + Math.sin(a) * 1.4, xpVal);
        }

        this.syncTempBuffs();
        this.audio?.playFieldItem("sampo_shard");
        this.particles?.spawnFieldItemEffect(originX, originY, "sampo_shard");
        return {
          notice: {
            text: `${cfg.icon} ${cfg.name.toUpperCase()} // SURGE READY • +${instantCredits} ¢ • +25% DMG`,
            color: cfg.brightColor,
            duration: 2.5,
            itemId,
          },
          bossKilled: false,
          victoryBossName: null,
          empEvent: null,
          killedEnemies: [],
          pulledCount: 0,
          overdriveStacked: false,
          shrineGrant: null,
          instantCredits,
        };
      }

      return {
        notice: null,
        bossKilled: false,
        victoryBossName: null,
        empEvent: null,
        killedEnemies: [],
        pulledCount: 0,
        overdriveStacked: false,
        shrineGrant: null,
      };
    });
  }

  isPointInSinkingAnchor(x, y) {
    const anchors = this.sinkingAnchors;
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      if (a.timer <= 0) continue;
      const dx = x - a.x;
      const dy = y - a.y;
      if (dx * dx + dy * dy <= a.radius * a.radius) return true;
    }
    return false;
  }

  updateSinkingAnchors(dt) {
    const anchors = this.sinkingAnchors;
    const killed = this._anchorKilled;
    killed.length = 0;
    if (anchors.length === 0) return killed;

    const cfg = FIELD_ITEMS.sinking_anchor;
    const slowFactor = cfg?.enemySlowFactor ?? 0.65;
    const slowBypass = cfg?.slowResistBypass ?? 0.5;
    const pulseInterval = Math.max(0.25, cfg?.pulseInterval || 1.0);
    const basePulseDmg = cfg?.pulseDamage || 18;
    const bossDmgMult = cfg?.bossDamageMult ?? 0.5;
    const pullMag = cfg?.pullStrength || 1.4;
    const dmgScale = Math.max(1, this.player.damageMultiplier || 1);
    const eList = this.enemies.list;

    for (let ai = anchors.length - 1; ai >= 0; ai--) {
      const a = anchors[ai];
      a.timer -= dt;
      if (a.pulseFlashTimer > 0) {
        a.pulseFlashTimer = Math.max(0, a.pulseFlashTimer - dt);
      }
      if (a.timer <= 0) {
        anchors.splice(ai, 1);
        continue;
      }

      a.tickTimer += dt;
      let doPulse = false;
      if (a.tickTimer >= pulseInterval) {
        a.tickTimer -= pulseInterval;
        a.pulseFlashTimer = 0.24;
        doPulse = true;
        this.particles?.spawnSinkingAnchorPulse(a.x, a.y, a.radius);
        this.audio?.playSinkingAnchorPulse();
      }

      const r = a.radius;
      for (let ei = eList.length - 1; ei >= 0; ei--) {
        const enemy = eList[ei];
        if (enemy.isStationary || enemy.isSubmerged) continue;
        const dx = enemy.x - a.x;
        const dy = enemy.y - a.y;
        const maxR = r + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const distSq = dx * dx + dy * dy;
        if (distSq > maxR * maxR) continue;

        this.enemies.applySlow(enemy, slowFactor, 0.28, slowBypass);

        if (
          enemy.type === "charger" &&
          (enemy.aiState === "charging" || enemy.aiState === "charge_windup")
        ) {
          enemy.aiState = "recover";
          enemy.stateTimer = 0.55;
        }

        if (doPulse) {
          const dist = Math.hypot(dx, dy);
          let pullX = 0;
          let pullY = 0;
          if (!enemy.isBoss && dist > 1.2) {
            const pResist = Math.max(0, Math.min(1, enemy.pullResist || 0));
            const step = Math.min(dist - 1.0, pullMag * (1 - pResist));
            pullX = -(dx / dist) * step;
            pullY = -(dy / dist) * step;
          }
          const hitX = enemy.x;
          const hitY = enemy.y;
          const material = enemy.vfxMaterial || enemy.material || "flesh";
          const size = enemy.size || 1;
          const isElite = Boolean(enemy.isElite);
          const dmg = Math.max(
            1,
            Math.round(basePulseDmg * dmgScale * (enemy.isBoss ? bossDmgMult : 1))
          );

          const dead = this.enemies.damageEnemy(ei, dmg, pullX, pullY);
          if (dead) {
            this.weapons.kills += 1;
            this.particles?.spawnMaterialDeath(hitX, hitY, material, size, pullX, pullY, isElite);
            killed.push(dead);
          }
        }
      }
    }

    return killed;
  }

  drawSinkingAnchors(grid, camX, camY) {
    const anchors = this.sinkingAnchors;
    if (anchors.length === 0) return;

    const cols = grid.cols;
    const rows = grid.rows;
    const centerX = Math.floor(cols / 2);
    const centerY = Math.floor(rows / 2);
    const animPhase = Math.floor(this.elapsedTime * 4);
    const fastBlink = Math.floor(this.elapsedTime * 12) % 2 === 0;

    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const sx = centerX + (a.x - camX);
      const sy = centerY + (a.y - camY);
      const r = a.radius;
      if (sx + r < -2 || sx - r > cols + 2 || sy + r < -2 || sy - r > rows + 2) {
        continue;
      }

      const fading = a.timer < 1.5;
      const pulsing = a.pulseFlashTimer > 0;
      const ringCol = pulsing
        ? "#5eead4"
        : fading && fastBlink
          ? "#0e7490"
          : "#14b8a6";

      const steps = Math.max(24, Math.ceil(2 * Math.PI * r * 1.45));
      for (let s = 0; s < steps; s++) {
        const ang = (s / steps) * Math.PI * 2;
        const gx = sx + Math.cos(ang) * r;
        const gy = sy + Math.sin(ang) * r;
        if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) continue;
        const ch = pulsing
          ? s % 2 === 0
            ? "≈"
            : "○"
          : (s + animPhase) % 3 === 0
            ? "≈"
            : "·";
        grid.setCell(gx, gy, ch, ringCol, 2);
        if (s % 2 === 0) {
          grid.setBg(gx, gy, "#072624", 1);
        }
      }

      // Kevyt sisäkehä + ankkurikuvake [╩] keskipisteessä (prio 3, kaikkien vihollisten alla)
      const innerR = r * 0.48;
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2 + animPhase * 0.12;
        const ix = sx + Math.cos(ang) * innerR;
        const iy = sy + Math.sin(ang) * innerR;
        if (ix >= 0 && ix < cols && iy >= 0 && iy < rows) {
          grid.setCell(ix, iy, "·", "#0e7490", 2);
        }
      }

      const coreCol = pulsing ? "#ffffff" : "#5eead4";
      grid.setCell(sx - 1, sy, "[", "#14b8a6", 3, "#072624", false);
      grid.setCell(sx + 1, sy, "]", "#14b8a6", 3, "#072624", false);
      grid.setCell(sx, sy, "╩", coreCol, 3, "#072624", pulsing);
    }
  }

  triggerVerseSurge(moveX = 0, moveY = 0) {
    if (!this.player.canTriggerSurge()) {
      return {
        triggered: false,
        clearedProj: 0,
        wallsShattered: 0,
        killedEnemies: [],
        bossKilled: false,
        victoryBossName: null,
      };
    }

    const singer = this.getSinger();
    const cfg = singer.surge || VERSE_SURGE_CONFIG;
    const variant = cfg.variant || "standard";
    const startX = this.player.x;
    const startY = this.player.y;

    this.player.triggerSurgeCooldown(cfg.cooldown);
    if (cfg.briefInvuln > 0) {
      this.player.invulnTimer = Math.max(this.player.invulnTimer, cfg.briefInvuln);
    }
    this.runSurgesUsed += 1;

    const clearProjectilesAround = (cx, cy, clearR) => {
      let count = 0;
      const rSq = clearR * clearR;
      const eProjs = this.enemies.projectiles;
      for (let i = eProjs.length - 1; i >= 0; i--) {
        const p = eProjs[i];
        const dx = p.x - cx;
        const dy = p.y - cy;
        if (dx * dx + dy * dy <= rSq) {
          this.particles?.spawnProjectileClear(p.x, p.y);
          const last = eProjs.length - 1;
          if (i !== last) eProjs[i] = eProjs[last];
          eProjs.pop();
          count += 1;
        }
      }
      return count;
    };

    // 1. Pyyhi vihollisammukset lähtöpisteestä (O(1) swap-and-pop)
    const projR = cfg.projectileClearRadius || cfg.radius || 8.0;
    let clearedProj = clearProjectilesAround(startX, startY, projR);

    // Aino (Gale Stride): lyhyt syöksy liikesuuntaan + ammuspyyhkäisy myös maalipisteessä
    if (cfg.dashDistance > 0) {
      const dashDirX = Math.hypot(moveX, moveY) > 0.01 ? moveX : this.player.lastMoveDirX;
      const dashDirY = Math.hypot(moveX, moveY) > 0.01 ? moveY : this.player.lastMoveDirY;
      this.player.dash(dashDirX, dashDirY, cfg.dashDistance);
      clearedProj += clearProjectilesAround(this.player.x, this.player.y, projR * 0.85);
    }

    const ox = this.player.x;
    const oy = this.player.y;

    // Särkee lähimmät Verse Wall -seinät (4.5 solua) ja murtaa Mirror-Shellien peilikilvet
    const wallsShattered =
      Number(this.hazards.shatterWallsNear(ox, oy, 4.5, this.particles)) || 0;
    this.enemies.breakMirrorShieldsNear(ox, oy, cfg.radius || 7.5, this.particles, this.audio);

    // Ilmari (Anvil Slam): pyyhkii myös lähimmät pomojen vaararenkaat
    if (cfg.clearHazardRings) {
      for (let i = this.enemies.hazardRings.length - 1; i >= 0; i--) {
        const r = this.enemies.hazardRings[i];
        if (Math.hypot(r.x - ox, r.y - oy) <= projR + r.radius) {
          this.particles?.spawnProjectileClear(r.x, r.y);
          this.enemies.hazardRings.splice(i, 1);
          clearedProj += 1;
        }
      }
    }
    this.runSurgeProjectilesCleared += clearedProj;

    // 2. Tönäisy + vahinko lähivihollisille
    const radius = cfg.radius || 7.5;
    const dmgScale = Math.min(2.0, Math.max(1.0, this.player.damageMultiplier || 1));
    const baseDmg = Math.max(1, Math.round((cfg.baseDamage || 26) * dmgScale));
    const surgeKilled = [];

    for (let i = this.enemies.list.length - 1; i >= 0; i--) {
      const enemy = this.enemies.list[i];
      if (enemy.isSubmerged) continue;
      const dx = enemy.x - ox;
      const dy = enemy.y - oy;
      const dist = Math.hypot(dx, dy);
      const extraR = Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
      if (dist > radius + extraR) continue;

      const len = Math.max(0.001, dist);
      const falloff = 0.65 + 0.35 * Math.max(0, 1 - dist / Math.max(0.5, radius));
      const kbMag = (cfg.knockback || 4.2) * falloff;
      const kbX = (dx / len) * kbMag;
      const kbY = (dy / len) * kbMag;
      const hitX = enemy.x;
      const hitY = enemy.y;
      const material = enemy.vfxMaterial || enemy.material || "flesh";
      const size = enemy.size || 1;
      const dmg = enemy.isBoss
        ? Math.max(1, Math.round(baseDmg * (cfg.bossDamageMult ?? 0.5)))
        : baseDmg;

      const killed = this.enemies.damageEnemy(i, dmg, kbX, kbY);
      this.particles?.spawnMaterialHit(hitX, hitY, material, kbX, kbY);
      if (killed) {
        this.weapons.kills += 1;
        this.particles?.spawnMaterialDeath(
          hitX,
          hitY,
          material,
          size,
          kbX,
          kbY,
          Boolean(enemy.isElite)
        );
        surgeKilled.push(killed);
      }
    }

    // 3. Varianttikohtainen lyhyt Surge-tehoste (Ilmari: +RATE, Aino: +SPD, Lemmi: +PULL)
    if (cfg.buffDuration > 0) {
      this.surgeBuffTimer = cfg.buffDuration;
      this.surgeBuffMaxDuration = cfg.buffDuration;
      this.surgeBuffSpeedMult = cfg.buffSpeedMult || 1;
      this.surgeBuffFireRateMult = cfg.buffFireRateMult || 1;
      this.surgeBuffPickupMult = cfg.buffPickupMult || 1;
      this.surgeBuffLabel = cfg.buffLabel || `${cfg.icon || "♪"} ${cfg.name.toUpperCase()}`;
      this.surgeBuffColor = cfg.buffColor || singer.color || PALETTE.weaponIce;
      this.syncTempBuffs();
    }

    let bossKilled = false;
    let victoryBossName = null;
    for (let i = 0; i < surgeKilled.length; i++) {
      const res = this.handleEnemyDeath(surgeKilled[i]);
      if (res.wasBoss) bossKilled = true;
      if (res.victory) victoryBossName = res.bossName;
    }

    const ramp = cfg.vfxRamp || VERSE_SURGE_CONFIG.vfxRamp || "teal_echo";
    this.particles?.spawnVerseSurge(ox, oy, radius, ramp);
    if (variant !== "standard" && cfg.vfxPattern && this.particles?.spawnPattern) {
      this.particles.spawnPattern(cfg.vfxPattern, ox, oy, ramp, { prio: 5, scale: 1.0 });
      if (cfg.dashDistance > 0) {
        this.particles.spawnPattern(cfg.vfxPattern, startX, startY, ramp, { prio: 5, scale: 0.75 });
      }
    }
    this.audio?.playVerseSurge(clearedProj, variant);

    return {
      triggered: true,
      clearedProj,
      wallsShattered,
      killedEnemies: surgeKilled.map(summarizeDeadEnemy),
      bossKilled,
      victoryBossName,
    };
  }

  _applyPlayerContactDamage(amount, kind = null, detail = null, enraged = false) {
    const before = this.player.hp;
    if (!this.player.takeDamage(amount)) return 0;
    this.lastDamageSource.kind = kind;
    this.lastDamageSource.detail = detail;
    this.lastDamageSource.enraged = Boolean(enraged);
    this.damageTaken += Math.max(0, before - this.player.hp);
    this.hitsTaken += 1;
    this.audio?.playPlayerHurt();
    this.particles?.triggerShake(2.2);
    this.particles?.triggerRimFlash(PALETTE.dangerWarning, 0.55);
    return this.player.hp <= 0 ? 2 : 1;
  }

  checkEnemyContacts() {
    const out = this._contactResult;
    out.damaged = false;
    out.gameOver = false;

    const px = this.player.x;
    const py = this.player.y;
    const baseContactR = PLAYER_CONFIG.contactRadius;

    // 1. Viholliskosketus (tukee 1x1, 2x2 ja 3x3 kokoja; maan alla oleva Burrower ei osu)
    const eList = this.enemies.list;
    for (let i = 0; i < eList.length; i++) {
      const enemy = eList[i];
      if (enemy.isSubmerged) continue;
      const extraR = (enemy.hitRadius || 0.55) > 0.55 ? enemy.hitRadius - 0.55 : 0;
      const hitR = baseContactR + extraR;
      const dx = enemy.x - px;
      const dy = enemy.y - py;
      if (dx * dx + dy * dy <= hitR * hitR) {
        const res = this._applyPlayerContactDamage(
          enemy.damage || 1,
          "enemy",
          enemy.type,
          Boolean(enemy.enraged)
        );
        if (res > 0) out.damaged = true;
        if (res === 2) {
          out.gameOver = true;
          return out;
        }
      }
    }

    // 2. Vihollisammukset (Ampuja ja Pomot)
    const projHitR = baseContactR * 0.85;
    const projHitRSq = projHitR * projHitR;
    const eProjs = this.enemies.projectiles;
    for (let i = eProjs.length - 1; i >= 0; i--) {
      const p = eProjs[i];
      const dx = p.x - px;
      const dy = p.y - py;
      if (dx * dx + dy * dy <= projHitRSq) {
        const projSource = p.sourceType || null;
        const projDmg = p.damage || 1;
        const last = eProjs.length - 1;
        if (i !== last) eProjs[i] = eProjs[last];
        eProjs.pop();
        const res = this._applyPlayerContactDamage(
          projDmg,
          "projectile",
          projSource,
          projSource === "forge_twin_enraged"
        );
        if (res > 0) out.damaged = true;
        if (res === 2) {
          out.gameOver = true;
          return out;
        }
      }
    }

    // 3. Pomojen laajenevat aukolliset vaararenkaat (Ydinkolossi)
    const rings = this.enemies.hazardRings;
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      const dx = px - ring.x;
      const dy = py - ring.y;
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dist - ring.radius) <= (ring.thickness || 1.0) * 0.85) {
        const angle = Math.atan2(dy, dx);
        if (Math.abs(normalizeAngleDiff(angle, ring.gapAngle)) > ring.gapHalfAngle) {
          const res = this._applyPlayerContactDamage(ring.damage || 1, "hazard_ring", null, false);
          if (res > 0) out.damaged = true;
          if (res === 2) {
            out.gameOver = true;
            return out;
          }
        }
      }
    }

    // 4. Räjähtäneet vihollisvyöhykkeet (Cantor Sigil & Mire-Leech Ichor Pulse)
    const expZones = this.enemies.explodedZones;
    for (let i = 0; i < expZones.length; i++) {
      const z = expZones[i];
      const dx = px - z.x;
      const dy = py - z.y;
      const hitR = z.radius + 0.35;
      if (dx * dx + dy * dy <= hitR * hitR) {
        const res = this._applyPlayerContactDamage(
          z.damage || 1,
          "hazard_zone",
          z.kind || null,
          false
        );
        if (res > 0) out.damaged = true;
        if (res === 2) {
          out.gameOver = true;
          return out;
        }
      }
    }

    // 5. Resonance Circle -ylikuormituspurkaus
    if (this.pendingHazardDamage > 0) {
      const dmg = this.pendingHazardDamage;
      this.pendingHazardDamage = 0;
      const res = this._applyPlayerContactDamage(dmg, "resonance_overload", null, false);
      if (res > 0) out.damaged = true;
      if (res === 2) {
        out.gameOver = true;
        return out;
      }
    }

    // 6. Forge Twins Hot Anvil Tether -säteen kosketusvahinko
    const tetherDmg = this.enemies.checkTetherContact(px, py, baseContactR * 0.9);
    if (tetherDmg > 0) {
      const res = this._applyPlayerContactDamage(tetherDmg, "forge_tether", null, false);
      if (res > 0) out.damaged = true;
      if (res === 2) {
        out.gameOver = true;
        return out;
      }
    }

    // 7. Frost Weaver Loom Sweep -pyörivien loimilankojen kosketusvahinko
    const loomDmg = this.enemies.checkLoomBeamContact(px, py, baseContactR * 0.9);
    if (loomDmg > 0) {
      const res = this._applyPlayerContactDamage(loomDmg, "loom_beam", null, false);
      if (res > 0) out.damaged = true;
      if (res === 2) {
        out.gameOver = true;
        return out;
      }
    }

    // 8. Tether-Pair (○─○) -sidotun vihollisparin leikkaavan langan kosketusvahinko
    const pairTetherDmg = this.enemies.checkPairTetherContact(px, py, 0);
    if (pairTetherDmg > 0) {
      const res = this._applyPlayerContactDamage(pairTetherDmg, "pair_tether", null, false);
      if (res > 0) out.damaged = true;
      if (res === 2) {
        out.gameOver = true;
        return out;
      }
    }

    // 9. Shatter-Hulk (▓) kuolemanjälkeinen 1.2 s räjähdys
    if (this.pendingShatterBlastDamage > 0) {
      const blastDmg = this.pendingShatterBlastDamage;
      this.pendingShatterBlastDamage = 0;
      const res = this._applyPlayerContactDamage(blastDmg, "shatter_blast", "shatter_hulk", false);
      if (res > 0) out.damaged = true;
      if (res === 2) {
        out.gameOver = true;
        return out;
      }
    }

    // 10. Broken Sampo pyörivät vaarasektorit (Vaihe 1 & 3)
    const sampoSectorDmg = this.enemies.checkSampoSectorContact(px, py);
    if (sampoSectorDmg > 0) {
      const res = this._applyPlayerContactDamage(
        sampoSectorDmg,
        "sampo_sector",
        "boss_sampo",
        false
      );
      if (res > 0) out.damaged = true;
      if (res === 2) {
        out.gameOver = true;
        return out;
      }
    }

    // 11. Broken Sampo linkitetyt Grain-pilarit (Vaihe 2)
    const sampoPillarDmg = this.enemies.checkSampoPillarTetherContact(px, py, baseContactR * 0.85);
    if (sampoPillarDmg > 0) {
      const res = this._applyPlayerContactDamage(
        sampoPillarDmg,
        "sampo_pillar",
        "boss_sampo",
        false
      );
      if (res > 0) out.damaged = true;
      if (res === 2) {
        out.gameOver = true;
        return out;
      }
    }

    out.gameOver = this.player.hp <= 0;
    return out;
  }

  _recordMultiKillAudio(killCount) {
    if (killCount <= 0) return;
    this._multiKillCount += killCount;
    this._multiKillTimer = 0.35;
    const tier =
      this._multiKillCount >= 12 ? 3 : this._multiKillCount >= 7 ? 2 : this._multiKillCount >= 4 ? 1 : 0;
    if (tier > this._multiKillMaxTier) {
      this._multiKillMaxTier = tier;
      this.audio?.playMultiKill?.(tier);
    }
  }

  // Yksi deterministisen aikavälin (esim. FIXED_DT = 1/60 s) pelisimulaatioaskel
  step(dt, moveX, moveY, cols = 50, rows = 34, surgePressed = false) {
    return this.withRng(() => {
      this.elapsedTime += dt;
      if (this._multiKillTimer > 0) {
        this._multiKillTimer -= dt;
        if (this._multiKillTimer <= 0) {
          this._multiKillTimer = 0;
          this._multiKillCount = 0;
          this._multiKillMaxTier = 0;
        }
      }

      let bossKilled = false;
      let victoryBossName = null;
      const fieldNotices = [];
      const killedSummaries = [];
      const empEvents = [];
      const magnetPulls = [];
      const fieldItemsActivated = [];
      const shrinePassiveIds = [];
      let overdriveStacked = false;
      let wallsShattered = 0;
      let resonancePulses = 0;
      let inHazardTerrain = false;
      let shatterBlastKills = 0;
      let echoKills = 0;
      let anchorKills = 0;
      let sampoMilledCoins = 0;

      const surgeCfg = this.getSinger().surge || VERSE_SURGE_CONFIG;
      const surgeKillCd =
        surgeCfg.killCooldownReduction ?? VERSE_SURGE_CONFIG.killCooldownReduction;
      const surgeRamp = surgeCfg.vfxRamp || VERSE_SURGE_CONFIG.vfxRamp;
      const surgeVariant = surgeCfg.variant || "standard";

      if (this.overdriveTimer > 0) {
        this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
        this.overdriveSparkAccum += dt;
        if (this.overdriveSparkAccum >= 0.09) {
          this.overdriveSparkAccum = 0;
          this.particles?.spawnOverdriveSpark(this.player.x, this.player.y);
          this.overdriveStreakToggle = !this.overdriveStreakToggle;
          if (this.overdriveStreakToggle) {
            this.particles?.spawnScreenBorderStreaks(this.player.x, this.player.y, cols, rows, "ice_cyan");
          }
        }
        if (this.overdriveTimer <= 0) {
          this.syncTempBuffs();
        }
      }

      if (this.surgeBuffTimer > 0) {
        this.surgeBuffTimer = Math.max(0, this.surgeBuffTimer - dt);
        if (this.surgeBuffTimer <= 0) {
          this.surgeBuffSpeedMult = 1;
          this.surgeBuffFireRateMult = 1;
          this.surgeBuffPickupMult = 1;
          this.surgeBuffLabel = "";
          this.syncTempBuffs();
        }
      }

      if (this.sampoShardTimer > 0) {
        this.sampoShardTimer = Math.max(0, this.sampoShardTimer - dt);
        this.sampoShardSparkAccum += dt;
        if (this.sampoShardSparkAccum >= 0.11) {
          this.sampoShardSparkAccum = 0;
          this.particles?.spawnSampoShardSpark(this.player.x, this.player.y);
        }
        if (this.sampoShardTimer <= 0) {
          this.sampoShardKillAccum = 0;
          this.sampoShardCoinsMilled = 0;
          this.sampoShardXpRemainder = 0;
          this.syncTempBuffs();
        }
      }

      const hazardSample = this.hazards.update(
        dt,
        this.player.x,
        this.player.y,
        this.waves.getCurrentStage(),
        this.particles,
        this.audio
      );
      if (this.enemies.pikePools.length > 0) {
        const pikeSlow = this.enemies.getPikePoolSlowMult(this.player.x, this.player.y);
        if (pikeSlow < 1) {
          hazardSample.speedMult = Math.min(hazardSample.speedMult, pikeSlow);
          hazardSample.inBog = true;
        }
      }
      if (this.sinkingAnchors.length > 0 && this.isPointInSinkingAnchor(this.player.x, this.player.y)) {
        hazardSample.speedMult = 1;
        hazardSample.frictionMult = 1;
        hazardSample.accelMult = 1;
        hazardSample.flowX = 0;
        hazardSample.flowY = 0;
        hazardSample.inBog = false;
        hazardSample.inFrost = false;
      }
      inHazardTerrain = Boolean(hazardSample.inBog || hazardSample.inFrost);
      this.player.setTerrainModifiers(hazardSample);
      if (
        hazardSample.damageMult !== this.terrainDamageMult ||
        hazardSample.fireRateMult !== this.terrainRateMult
      ) {
        this.terrainDamageMult = hazardSample.damageMult;
        this.terrainRateMult = hazardSample.fireRateMult;
        this.syncTempBuffs();
      }
      if (hazardSample.overloadDamage > 0) {
        this.pendingHazardDamage = Math.max(this.pendingHazardDamage, hazardSample.overloadDamage);
      }

      const wasSurgeCooling = this.player.surgeCooldown > 0;
      this.player.update(dt, moveX, moveY);
      this.hazards.resolvePlayerWalls(this.player);
      if (this.player.surgeCooldown > 0 && this.player.surgeCooldown <= 3.0) {
        const secBucket = Math.ceil(this.player.surgeCooldown);
        if (secBucket !== this._lastSurgeCueSec) {
          this._lastSurgeCueSec = secBucket;
          this.audio?.playSurgeChargeTick?.(4 - secBucket, surgeVariant);
        }
      } else if (this.player.surgeCooldown > 3.0) {
        this._lastSurgeCueSec = 0;
      }
      if (wasSurgeCooling && this.player.surgeCooldown <= 0) {
        this._lastSurgeCueSec = 0;
        this.audio?.playSurgeReady(surgeVariant);
        this.particles?.spawnSurgeReady(this.player.x, this.player.y, surgeRamp);
      }

      let surgeTriggered = false;
      let surgeClearedProj = 0;
      if (surgePressed && this.player.canTriggerSurge()) {
        const surgeRes = this.triggerVerseSurge(moveX, moveY);
        if (surgeRes.triggered) {
          surgeTriggered = true;
          surgeClearedProj = surgeRes.clearedProj;
          wallsShattered += surgeRes.wallsShattered || 0;
          for (let sIdx = 0; sIdx < surgeRes.killedEnemies.length; sIdx++) {
            killedSummaries.push(surgeRes.killedEnemies[sIdx]);
          }
          if (surgeRes.bossKilled) bossKilled = true;
          if (surgeRes.victoryBossName) victoryBossName = surgeRes.victoryBossName;
        }
      }

      if (victoryBossName) {
        return {
          waveEvents: [],
          fieldNotices,
          bossKilled,
          victoryBossName,
          xpGained: 0,
          coinsCollected: 0,
          chestOpened: null,
          levelUpReady: this.upgrades.pendingLevelUps > 0,
          playerDamaged: false,
          gameOver: false,
          killedEnemies: killedSummaries,
          empEvents,
          magnetPulls,
          fieldItemsActivated,
          shrinePassiveIds,
          overdriveStacked,
          bossSpawned: null,
          surgeTriggered,
          surgeClearedProj,
          wallsShattered,
          resonancePulses,
          inHazardTerrain,
          shatterBlastKills,
          echoKills,
          anchorKills,
          sampoMilledCoins,
        };
      }

      const prevHadBoss = this.enemies.hasActiveBoss();
      const waveRes = this.waves.update(
        dt,
        this.elapsedTime,
        this.enemies,
        cols,
        rows,
        this.player.x,
        this.player.y,
        this.audio,
        this.particles
      );
      this.applySealSpeedToEnemies();
      if (waveRes?.spawnCoin) {
        this.pickups.spawnCreditCoinNear(this.player.x, this.player.y, this.particles);
      }
      const waveEvents = waveRes?.events || [];
      if (this.particles && this.elapsedTime > 1.0 && waveEvents.length > 0) {
        for (let wIdx = 0; wIdx < waveEvents.length; wIdx++) {
          const wev = waveEvents[wIdx];
          if (wev.kind === "stage" || wev.kind === "boss_stage") {
            this.particles.spawnStageSweep(
              this.player.x,
              this.player.y,
              cols,
              rows,
              wev.vfxSweepRamp || (wev.kind === "boss_stage" ? "solar_gold" : "ice_cyan")
            );
          }
        }
      }
      let bossSpawned = null;
      if (!prevHadBoss && this.enemies.hasActiveBoss()) {
        const activeBossesNow = this.enemies.getActiveBosses();
        bossSpawned =
          activeBossesNow.length === 1
            ? {
                id: activeBossesNow[0].id,
                type: activeBossesNow[0].type,
                name: activeBossesNow[0].name || "",
              }
            : activeBossesNow.map((b) => ({ id: b.id, type: b.type, name: b.name || "" }));
      }

      const enemyEffects = this.enemies.update(
        dt,
        this.player.x,
        this.player.y,
        cols,
        rows,
        this.particles,
        this.audio,
        this.sinkingAnchors
      );
      if (enemyEffects && (enemyEffects.playerPullX || enemyEffects.playerPullY)) {
        this.player.x += enemyEffects.playerPullX;
        this.player.y += enemyEffects.playerPullY;
        this.hazards.resolvePlayerWalls(this.player);
      }

      // Broken Sampo Final Verse (3/3 resonanssilaattaa laulaa Sammon maahan)
      if (this.enemies.pendingSungUnderBossIds.length > 0) {
        const sungIds = this.enemies.pendingSungUnderBossIds.splice(0);
        for (let si = 0; si < sungIds.length; si++) {
          const bId = sungIds[si];
          const bIdx = this.enemies.list.findIndex((e) => e.id === bId);
          if (bIdx === -1) continue;
          const deadBoss = this.enemies.list.splice(bIdx, 1)[0];
          deadBoss.hp = 0;
          this.weapons.kills += 1;
          this.particles?.spawnBossDeathSequence(
            deadBoss.x,
            deadBoss.y,
            deadBoss.vfxRamp || "bismuth_prism"
          );
          this.particles?.spawnMaterialDeath(
            deadBoss.x,
            deadBoss.y,
            deadBoss.vfxMaterial || deadBoss.material || "armored",
            deadBoss.size || 3,
            0,
            0,
            true
          );
          this.audio?.playSampoSungUnder?.();
          killedSummaries.push(summarizeDeadEnemy(deadBoss));
          const res = this.handleEnemyDeath(deadBoss);
          if (res.wasBoss) bossKilled = true;
          if (res.victory) victoryBossName = res.bossName;
        }
        const postSungEvents = this.waves.drainEvents();
        if (postSungEvents.length > 0) {
          for (let wIdx = 0; wIdx < postSungEvents.length; wIdx++) {
            waveEvents.push(postSungEvents[wIdx]);
          }
        }
      }

      // Shatter-Hulk (▓) 1.2 s viiveräjähdys vahingoittaa sekä pelaajaa että vihollisia (ketjureaktiot)
      const shatterBlasts = this.enemies.detonatedShatterBlasts;
      if (shatterBlasts && shatterBlasts.length > 0) {
        const shatterKilled = [];
        for (let bi = 0; bi < shatterBlasts.length; bi++) {
          const blast = shatterBlasts[bi];
          const pDist = Math.hypot(this.player.x - blast.x, this.player.y - blast.y);
          if (pDist <= blast.radius + 0.35) {
            this.pendingShatterBlastDamage = Math.max(
              this.pendingShatterBlastDamage,
              blast.playerDamage || 2
            );
          }
          for (let ei = this.enemies.list.length - 1; ei >= 0; ei--) {
            const enemy = this.enemies.list[ei];
            if (enemy.isStationary || enemy.isSubmerged) continue;
            const dx = enemy.x - blast.x;
            const dy = enemy.y - blast.y;
            const dist = Math.hypot(dx, dy);
            const maxR = blast.radius + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
            if (dist > maxR) continue;
            const len = Math.max(0.001, dist);
            const kbX = (dx / len) * (blast.knockback || 4.2);
            const kbY = (dy / len) * (blast.knockback || 4.2);
            const hitX = enemy.x;
            const hitY = enemy.y;
            const material = enemy.vfxMaterial || enemy.material || "flesh";
            const size = enemy.size || 1;
            const isElite = Boolean(enemy.isElite);
            const dmg = enemy.isBoss
              ? Math.max(1, Math.round((blast.enemyDamage || 160) * (blast.bossDamageMult ?? 0.35)))
              : Math.max(1, Math.round(blast.enemyDamage || 160));
            const dead = this.enemies.damageEnemy(ei, dmg, kbX, kbY);
            if (dead) {
              this.weapons.kills += 1;
              this.particles?.spawnMaterialDeath(hitX, hitY, material, size, kbX, kbY, isElite);
              shatterKilled.push(dead);
            }
          }
        }
        if (shatterKilled.length > 0) {
          shatterBlastKills += shatterKilled.length;
          for (let sk = 0; sk < shatterKilled.length; sk++) {
            const dead = shatterKilled[sk];
            killedSummaries.push(summarizeDeadEnemy(dead));
            const res = this.handleEnemyDeath(dead);
            if (res.wasBoss) bossKilled = true;
            if (res.victory) victoryBossName = res.bossName;
          }
          const becameReady = this.player.reduceSurgeCooldown(shatterKilled.length * surgeKillCd);
          if (becameReady) {
            this.audio?.playSurgeReady(surgeVariant);
            this.particles?.spawnSurgeReady(this.player.x, this.player.y, surgeRamp);
          }
        }
      }

      this.hazards.applyToEnemiesAndProjectiles(dt, this.enemies, this.particles, this.audio);

      const anchorKilled = this.updateSinkingAnchors(dt);
      if (anchorKilled.length > 0) {
        anchorKills += anchorKilled.length;
        for (let ak = 0; ak < anchorKilled.length; ak++) {
          const dead = anchorKilled[ak];
          killedSummaries.push(summarizeDeadEnemy(dead));
          const res = this.handleEnemyDeath(dead);
          if (res.wasBoss) bossKilled = true;
          if (res.victory) victoryBossName = res.bossName;
        }
        const becameReady = this.player.reduceSurgeCooldown(anchorKilled.length * surgeKillCd);
        if (becameReady) {
          this.audio?.playSurgeReady(surgeVariant);
          this.particles?.spawnSurgeReady(this.player.x, this.player.y, surgeRamp);
        }
      }

      const releasePulses = this.hazards.getReleasePulses();
      if (releasePulses.length > 0) {
        resonancePulses += releasePulses.length;
        const dmgScale = Math.max(1, this.player.damageMultiplier || 1);
        for (let rp = 0; rp < releasePulses.length; rp++) {
          const pulse = releasePulses[rp];
          for (let ei = this.enemies.list.length - 1; ei >= 0; ei--) {
            const enemy = this.enemies.list[ei];
            const dx = enemy.x - pulse.x;
            const dy = enemy.y - pulse.y;
            const dist = Math.hypot(dx, dy);
            const maxR = pulse.radius + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
            if (dist > maxR) continue;
            const len = Math.max(0.001, dist);
            const kbX = (dx / len) * pulse.knockback;
            const kbY = (dy / len) * pulse.knockback;
            const killed = this.enemies.damageEnemy(
              ei,
              Math.round(pulse.damage * dmgScale),
              kbX,
              kbY
            );
            if (killed) {
              this.weapons.kills += 1;
              killedSummaries.push(summarizeDeadEnemy(killed));
              const res = this.handleEnemyDeath(killed);
              if (res.wasBoss) bossKilled = true;
              if (res.victory) victoryBossName = res.bossName;
            }
          }
        }
      }

      const killedEnemies = this.weapons.update(
        dt,
        this.player.x,
        this.player.y,
        this.enemies,
        this.particles,
        this.audio
      );
      for (const dead of killedEnemies) {
        killedSummaries.push(summarizeDeadEnemy(dead));
        const res = this.handleEnemyDeath(dead);
        if (res.wasBoss) bossKilled = true;
        if (res.victory) victoryBossName = res.bossName;
      }
      if (killedEnemies.length > 0) {
        const becameReady = this.player.reduceSurgeCooldown(killedEnemies.length * surgeKillCd);
        if (becameReady) {
          this.audio?.playSurgeReady(surgeVariant);
          this.particles?.spawnSurgeReady(this.player.x, this.player.y, surgeRamp);
        }
      }

      if (this.echoMirror.timer > 0) {
        const emCfg = FIELD_ITEMS.echo_mirror;
        const orbitR = emCfg?.orbitRadius || 2.6;
        const orbitSpd = emCfg?.orbitSpeed || 1.75;
        this.echoMirror.timer = Math.max(0, this.echoMirror.timer - dt);
        this.echoMirror.angle = (this.echoMirror.angle + orbitSpd * dt) % (Math.PI * 2);
        this.echoMirror.x = this.player.x + Math.cos(this.echoMirror.angle) * orbitR;
        this.echoMirror.y = this.player.y + Math.sin(this.echoMirror.angle) * orbitR;
        this.echoMirror.sparkAccum += dt;
        if (this.echoMirror.sparkAccum >= 0.11) {
          this.echoMirror.sparkAccum = 0;
          this.particles?.spawnEchoMirrorSpark(this.echoMirror.x, this.echoMirror.y);
        }

        if (this.echoMirror.timer > 0) {
          const echoKilled = this.weapons.updateEchoMirror(
            dt,
            this.echoMirror,
            this.enemies,
            this.particles,
            this.audio,
            emCfg
          );
          echoKills += echoKilled.length;
          for (const dead of echoKilled) {
            killedSummaries.push(summarizeDeadEnemy(dead));
            const res = this.handleEnemyDeath(dead);
            if (res.wasBoss) bossKilled = true;
            if (res.victory) victoryBossName = res.bossName;
          }
          if (echoKilled.length > 0) {
            const becameReady = this.player.reduceSurgeCooldown(echoKilled.length * surgeKillCd);
            if (becameReady) {
              this.audio?.playSurgeReady(surgeVariant);
              this.particles?.spawnSurgeReady(this.player.x, this.player.y, surgeRamp);
            }
          }
        }
      }

      const postWeaponWaveEvents = this.waves.drainEvents();
      if (postWeaponWaveEvents.length > 0) {
        for (let wIdx = 0; wIdx < postWeaponWaveEvents.length; wIdx++) {
          waveEvents.push(postWeaponWaveEvents[wIdx]);
        }
      }

      if (victoryBossName) {
        return {
          waveEvents,
          fieldNotices,
          bossKilled,
          victoryBossName,
          xpGained: 0,
          coinsCollected: 0,
          chestOpened: null,
          levelUpReady: this.upgrades.pendingLevelUps > 0,
          playerDamaged: false,
          gameOver: false,
          killedEnemies: killedSummaries,
          empEvents,
          magnetPulls,
          fieldItemsActivated,
          shrinePassiveIds,
          overdriveStacked,
          bossSpawned,
          surgeTriggered,
          surgeClearedProj,
          wallsShattered,
          resonancePulses,
          inHazardTerrain,
          shatterBlastKills,
          echoKills,
          anchorKills,
          sampoMilledCoins,
        };
      }

      this.enforceNoHealDrops();
      const {
        xpGained: rawXpGained,
        chestOpened: rawChest,
        fieldItems,
        coinsCollected: rawCoinsCollected,
        coinEvents,
      } = this.pickups.update(dt, this.player, cols, rows, this.particles, this.audio);
      this.enforceNoHealDrops();

      let xpGained = rawXpGained;
      let totalCoinsCollected = rawCoinsCollected;

      if (rawCoinsCollected > 0) {
        this.runCoinsCollected += rawCoinsCollected;
        this.audio?.playCoin();
        for (const c of coinEvents) {
          this.particles?.spawnPickupEffect(c.x, c.y, "coin");
        }
        fieldNotices.push({
          text: `¢ CREDIT COIN // +${rawCoinsCollected} ¢`,
          color: PALETTE.gold,
          duration: 1.8,
          itemId: "credit_coin",
        });
      }

      if (fieldItems.length > 0) {
        for (const item of fieldItems) {
          fieldItemsActivated.push(item.itemId);
          const act = this.activateFieldItem(
            item.itemId,
            item.x,
            item.y,
            item.amount,
            cols,
            rows
          );
          if (act.instantCredits > 0) {
            totalCoinsCollected += act.instantCredits;
          }
          if (act.notice) fieldNotices.push(act.notice);
          if (act.empEvent) empEvents.push(act.empEvent);
          if (act.pulledCount > 0) magnetPulls.push({ pulledCount: act.pulledCount });
          if (act.overdriveStacked) overdriveStacked = true;
          if (act.shrineGrant?.kind === "passive" && act.shrineGrant.passiveId) {
            shrinePassiveIds.push(act.shrineGrant.passiveId);
          }
          if (Array.isArray(act.killedEnemies) && act.killedEnemies.length > 0) {
            for (const k of act.killedEnemies) killedSummaries.push(k);
            const becameReady = this.player.reduceSurgeCooldown(
              act.killedEnemies.length * surgeKillCd
            );
            if (becameReady) {
              this.audio?.playSurgeReady(surgeVariant);
              this.particles?.spawnSurgeReady(this.player.x, this.player.y, surgeRamp);
            }
          }
          if (act.bossKilled) bossKilled = true;
          if (act.victoryBossName) {
            victoryBossName = act.victoryBossName;
            break;
          }
        }
        const postItemWaveEvents = this.waves.drainEvents();
        if (postItemWaveEvents.length > 0) {
          for (let wIdx = 0; wIdx < postItemWaveEvents.length; wIdx++) {
            waveEvents.push(postItemWaveEvents[wIdx]);
          }
        }
      }

      if (this.sampoShardTimer > 0 && killedSummaries.length > 0) {
        const sCfg = FIELD_ITEMS.sampo_shard;
        const perCoin = Math.max(1, sCfg?.killsPerCoin || 25);
        const capCoins = Math.max(1, sCfg?.maxMilledCoins || 3);
        this.sampoShardKillAccum += killedSummaries.length;
        while (this.sampoShardKillAccum >= perCoin && this.sampoShardCoinsMilled < capCoins) {
          this.sampoShardKillAccum -= perCoin;
          this.sampoShardCoinsMilled += 1;
          this.runCoinsCollected += 1;
          totalCoinsCollected += 1;
          sampoMilledCoins += 1;
          this.audio?.playCoin();
          this.particles?.spawnCoinPickup(this.player.x, this.player.y);
          fieldNotices.push({
            text: `✧ SAMPO MILLED // +1 ¢ (${this.sampoShardCoinsMilled}/${capCoins})`,
            color: PALETTE.goldBright,
            duration: 1.6,
            itemId: "sampo_shard",
          });
        }
      }

      if (victoryBossName) {
        return {
          waveEvents,
          fieldNotices,
          bossKilled,
          victoryBossName,
          xpGained,
          coinsCollected: totalCoinsCollected,
          chestOpened: null,
          levelUpReady: this.upgrades.pendingLevelUps > 0,
          playerDamaged: false,
          gameOver: false,
          killedEnemies: killedSummaries,
          empEvents,
          magnetPulls,
          fieldItemsActivated,
          shrinePassiveIds,
          overdriveStacked,
          bossSpawned,
          surgeTriggered,
          surgeClearedProj,
          wallsShattered,
          resonancePulses,
          inHazardTerrain,
          shatterBlastKills,
          echoKills,
          anchorKills,
          sampoMilledCoins,
        };
      }

      if (xpGained > 0) {
        if (this.sampoShardTimer > 0) {
          const xpBonusRate = FIELD_ITEMS.sampo_shard?.xpBonus ?? 0.35;
          const rawBonus = xpGained * xpBonusRate + this.sampoShardXpRemainder;
          const wholeBonus = Math.floor(rawBonus);
          this.sampoShardXpRemainder = rawBonus - wholeBonus;
          xpGained += wholeBonus;
        }
        this.audio?.playXp(xpGained);
        this.upgrades.addXp(xpGained);
      }

      let chestOpened = null;
      if (rawChest) {
        const healed = this.player.heal(CHEST_CONFIG.healAmount);
        this.chestsOpened += 1;
        chestOpened = {
          ...rawChest,
          healed,
          chestNumber: this.chestsOpened,
          book: this.waves.getCurrentStage()?.book || 1,
          isEndless: Boolean(this.waves.endlessMode),
        };
      }

      if (this.pendingHexBrokenNotice) {
        this.pendingHexBrokenNotice = false;
        fieldNotices.push({
          text: "§ HEX-CANTOR FELLED // BRAND CLEANSED",
          color: PALETTE.goldBright,
          duration: 2.3,
          itemId: "hex_broken",
        });
      }

      if (killedSummaries.length > 0) {
        this._recordMultiKillAudio(killedSummaries.length);
      }

      this.particles?.update(dt, this.player.x, this.player.y);

      const levelUpReady = this.upgrades.pendingLevelUps > 0;
      let playerDamaged = false;
      let gameOver = false;

      if (!chestOpened && !levelUpReady) {
        const contact = this.checkEnemyContacts();
        playerDamaged = contact.damaged;
        gameOver = contact.gameOver;
      }

      return {
        waveEvents,
        fieldNotices,
        bossKilled,
        victoryBossName,
        xpGained,
        coinsCollected: totalCoinsCollected,
        chestOpened,
        levelUpReady,
        playerDamaged,
        gameOver,
        killedEnemies: killedSummaries,
        empEvents,
        magnetPulls,
        fieldItemsActivated,
        shrinePassiveIds,
        overdriveStacked,
        bossSpawned,
        surgeTriggered,
        surgeClearedProj,
        wallsShattered,
        resonancePulses,
        inHazardTerrain,
        shatterBlastKills,
        echoKills,
        anchorKills,
        sampoMilledCoins,
      };
    });
  }
}