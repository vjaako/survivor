import {
  PLAYER_CONFIG,
  VERSE_SURGE_CONFIG,
  CHEST_CONFIG,
  ENEMY_CONFIG,
  ENEMY_TYPES,
  FIELD_ITEMS,
  PALETTE,
} from "./config.js";
import { createRng, withRng } from "./rng.js";
import { Player } from "./player.js";
import { EnemyManager } from "./enemies.js";
import { WaveManager } from "./waves.js";
import { WeaponManager } from "./weapons.js";
import { PickupManager } from "./pickups.js";
import { UpgradeManager } from "./upgrades.js";

export const FIXED_DT = 1 / 60;

function normalizeAngleDiff(a, b) {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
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
      this.elapsedTime = 0;
      this.overdriveTimer = 0;
      this.overdriveMaxDuration = FIELD_ITEMS.overdrive.duration;
      this.overdriveSparkAccum = 0;
      this.overdriveStreakToggle = false;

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
      };

      this.player.reset(0, 0);
      this.enemies.reset();
      this.waves.reset();
      this.weapons.reset();
      this.particles?.reset();
      this.pickups.reset();
      this.upgrades.reset();

      this.upgrades.setMetaModifiers(metaModifiers);
      this.upgrades.syncPlayerAndWeapons(this.player, this.weapons);
      this.syncTempBuffs();
    });
  }

  syncTempBuffs() {
    if (this.overdriveTimer > 0) {
      this.player.setTempSpeedMultiplier(FIELD_ITEMS.overdrive.speedMult);
      this.weapons.setTempFireRateMultiplier(FIELD_ITEMS.overdrive.fireRateMult);
    } else {
      this.player.setTempSpeedMultiplier(1);
      this.weapons.setTempFireRateMultiplier(1);
    }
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

    const weaponProjectiles = this.weapons.projectiles.map((b) => {
      const { hitIds, histX, histY, ...rest } = b;
      return {
        ...rest,
        hitIds: Array.from(hitIds || []),
      };
    });

    const weaponShockwaves = this.weapons.shockwaves.map((w) => {
      const { hitIds, ...rest } = w;
      return {
        ...rest,
        hitIds: Array.from(hitIds || []),
      };
    });

    const pendingWaves = this.weapons.pendingWaves.map((pw) => ({
      delay: pw.delay,
    }));

    return {
      elapsedTime: this.elapsedTime,
      overdriveTimer: this.overdriveTimer,
      overdriveMaxDuration: this.overdriveMaxDuration,
      overdriveSparkAccum: this.overdriveSparkAccum,
      runBossesDefeated: this.runBossesDefeated,
      runVictoryEarned: this.runVictoryEarned,
      runCoinsCollected: this.runCoinsCollected,
      damageTaken: this.damageTaken,
      hitsTaken: this.hitsTaken,
      chestsOpened: this.chestsOpened,
      runSurgesUsed: this.runSurgesUsed,
      runSurgeProjectilesCleared: this.runSurgeProjectilesCleared,
      fieldItemsCollected: { ...this.fieldItemsCollected },
      player: {
        x: this.player.x,
        y: this.player.y,
        vx: this.player.vx,
        vy: this.player.vy,
        hp: this.player.hp,
        maxHp: this.player.maxHp,
        invulnTimer: this.player.invulnTimer,
        trail: this.player.trail.map((t) => ({ x: t.x, y: t.y, life: t.life })),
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
        bonusDamageStacks: this.upgrades.bonusDamageStacks,
        metaModifiers: { ...this.upgrades.metaModifiers },
      },
      waves: {
        stageIndex: this.waves.stageIndex,
        activeStage: this.waves.activeStage
          ? { ...this.waves.activeStage }
          : null,
        stageTimer: this.waves.stageTimer,
        spawnTimer: this.waves.spawnTimer,
        bossCount: this.waves.bossCount,
        warningTimer: this.waves.warningTimer,
        bossState: this.waves.bossState,
        postBossTimer: this.waves.postBossTimer,
        stageBossId: this.waves.stageBossId,
        stageBossType: this.waves.stageBossType,
        firedFormations: Array.from(this.waves.firedFormations || []),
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
        animTime: this.enemies.animTime,
        list: enemyList,
        projectiles: this.enemies.projectiles.map((p) => ({ ...p })),
        hazardRings: this.enemies.hazardRings.map((r) => ({ ...r })),
      },
      weapons: {
        timers: { ...this.weapons.timers },
        orbitAngle: this.weapons.orbitAngle,
        orbitHitCooldowns: Array.from(this.weapons.orbitHitCooldowns.entries()),
        kills: this.weapons.kills,
        animTime: this.weapons.animTime,
        projectiles: weaponProjectiles,
        shockwaves: weaponShockwaves,
        pendingWaves,
        acidPools: this.weapons.acidPools.map((p) => ({ ...p })),
      },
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
    this.reset(savedUpgrades.metaModifiers || null);

    // 1. Sim-perustila
    this.elapsedTime = Math.max(0, Number(snapshot.elapsedTime) || 0);
    this.overdriveTimer = Math.max(0, Number(snapshot.overdriveTimer) || 0);
    this.overdriveMaxDuration = Math.max(
      FIELD_ITEMS.overdrive.duration,
      Number(snapshot.overdriveMaxDuration) || FIELD_ITEMS.overdrive.duration
    );
    this.overdriveSparkAccum = Math.max(0, Number(snapshot.overdriveSparkAccum) || 0);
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
    if (snapshot.fieldItemsCollected && typeof snapshot.fieldItemsCollected === "object") {
      this.fieldItemsCollected = {
        heal: Math.max(0, Math.floor(Number(snapshot.fieldItemsCollected.heal) || 0)),
        magnet_pulse: Math.max(0, Math.floor(Number(snapshot.fieldItemsCollected.magnet_pulse) || 0)),
        emp_bomb: Math.max(0, Math.floor(Number(snapshot.fieldItemsCollected.emp_bomb) || 0)),
        overdrive: Math.max(0, Math.floor(Number(snapshot.fieldItemsCollected.overdrive) || 0)),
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
    this.upgrades.setMetaModifiers(savedUpgrades.metaModifiers || null);
    this.upgrades.syncPlayerAndWeapons(this.player, this.weapons);

    // 3. Pelaaja (palautetaan täsmällinen HP, sijainti ja liike vasta kertoimien synkkauksen jälkeen)
    const sp = snapshot.player;
    this.player.x = Number(sp.x) || 0;
    this.player.y = Number(sp.y) || 0;
    this.player.vx = Number(sp.vx) || 0;
    this.player.vy = Number(sp.vy) || 0;
    this.player.hp = Math.max(0, Math.min(this.player.maxHp, Number(sp.hp) || this.player.maxHp));
    this.player.invulnTimer = Math.max(0, Number(sp.invulnTimer) || 0);
    this.player.trail = Array.isArray(sp.trail)
      ? sp.trail.map((t) => ({ x: Number(t.x) || 0, y: Number(t.y) || 0, life: Number(t.life) || 0 }))
      : [];
    this.player.trailDist = Math.max(0, Number(sp.trailDist) || 0);
    this.player.surgeMaxCooldown = Math.max(
      1,
      Number(sp.surgeMaxCooldown) || VERSE_SURGE_CONFIG.cooldown
    );
    this.player.surgeCooldown = Math.max(
      0,
      Math.min(this.player.surgeMaxCooldown, Number(sp.surgeCooldown) || 0)
    );
    this.player.surgeReadyFlash = Math.max(0, Number(sp.surgeReadyFlash) || 0);
    this.syncTempBuffs();

    // 4. Aallot & aikajana
    const sw = snapshot.waves || {};
    this.waves.stageIndex = Math.max(0, Math.floor(Number(sw.stageIndex) || 0));
    this.waves.activeStage = sw.activeStage ? JSON.parse(JSON.stringify(sw.activeStage)) : null;
    this.waves.stageTimer = Math.max(0, Number(sw.stageTimer) || 0);
    this.waves.spawnTimer = Math.max(0, Number(sw.spawnTimer) || 0);
    this.waves.bossCount = Math.max(0, Math.floor(Number(sw.bossCount) || 0));
    this.waves.warningTimer = Math.max(0, Number(sw.warningTimer) || 0);
    this.waves.bossState = sw.bossState || "none";
    this.waves.postBossTimer = Math.max(0, Number(sw.postBossTimer) || 0);
    this.waves.stageBossId = sw.stageBossId ?? null;
    this.waves.stageBossType = sw.stageBossType ?? null;
    this.waves.firedFormations = new Set(Array.isArray(sw.firedFormations) ? sw.firedFormations : []);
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

    // 6. Aseiden ajastimet & aktiiviset ammukset/kentät
    const swp = snapshot.weapons || {};
    if (swp.timers && typeof swp.timers === "object") {
      for (const k of Object.keys(this.weapons.timers)) {
        this.weapons.timers[k] = Number(swp.timers[k]) || 0;
      }
    }
    this.weapons.orbitAngle = Number(swp.orbitAngle) || 0;
    this.weapons.orbitHitCooldowns = new Map(
      Array.isArray(swp.orbitHitCooldowns) ? swp.orbitHitCooldowns : []
    );
    this.weapons.orbitTrails = [];
    this.weapons.kills = Math.max(0, Math.floor(Number(swp.kills) || 0));
    this.weapons.animTime = Math.max(0, Number(swp.animTime) || 0);
    this.weapons.lightningArcs = [];
    this.weapons.lanceBeams = [];
    this.weapons.projectiles = Array.isArray(swp.projectiles)
      ? swp.projectiles.map((b) => {
          const tailLen = Math.max(0, Math.floor(Number(b.tailLength) || 0));
          return {
            ...b,
            hitIds: new Set(Array.isArray(b.hitIds) ? b.hitIds : []),
            histX: tailLen > 0 ? new Float32Array(tailLen) : null,
            histY: tailLen > 0 ? new Float32Array(tailLen) : null,
            histCount: 0,
            histHead: 0,
          };
        })
      : [];
    this.weapons.shockwaves = Array.isArray(swp.shockwaves)
      ? swp.shockwaves.map((w) => ({
          ...w,
          hitIds: new Set(Array.isArray(w.hitIds) ? w.hitIds : []),
        }))
      : [];
    const shockEff = this.weapons.getEffectiveWeapon("shockwave");
    this.weapons.pendingWaves =
      shockEff && Array.isArray(swp.pendingWaves)
        ? swp.pendingWaves.map((pw) => ({
            delay: Math.max(0, Number(pw.delay) || 0),
            effective: shockEff,
          }))
        : [];
    this.weapons.acidPools = Array.isArray(swp.acidPools)
      ? swp.acidPools.map((p) => ({ ...p }))
      : [];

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

    return true;
  }

  getUpgradeChoices(mode = "levelup", count = 3) {
    return this.withRng(() =>
      mode === "chest"
        ? this.upgrades.getChestChoices(count)
        : this.upgrades.getChoices(count)
    );
  }

  applyUpgradeChoice(choiceId, consumeLevelUp = true) {
    return this.withRng(() =>
      this.upgrades.applyChoice(choiceId, this.player, this.weapons, consumeLevelUp)
    );
  }

  handleEnemyDeath(dead) {
    if (!dead) return { wasBoss: false, victory: false, bossName: null };
    let wasBoss = false;
    let victory = false;
    let bossName = null;

    if (dead.isBoss) {
      this.runBossesDefeated += 1;
      wasBoss = true;
      const outcome = this.waves.onBossDefeated(dead);
      if (outcome?.victory) {
        this.runVictoryEarned = true;
        victory = true;
        bossName = outcome.bossName || dead.name || "BOSS";
      }
    }

    this.enemies.spawnSplitChildren(dead, this.particles, this.audio);
    this.pickups.maybeDropFromEnemy(dead.x, dead.y, dead, this.player, this.particles);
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
      };
    });
  }

  triggerVerseSurge() {
    if (!this.player.canTriggerSurge()) {
      return {
        triggered: false,
        clearedProj: 0,
        killedEnemies: [],
        bossKilled: false,
        victoryBossName: null,
      };
    }

    const cfg = VERSE_SURGE_CONFIG;
    const ox = this.player.x;
    const oy = this.player.y;

    this.player.triggerSurgeCooldown();
    if (cfg.briefInvuln > 0) {
      this.player.invulnTimer = Math.max(this.player.invulnTimer, cfg.briefInvuln);
    }
    this.runSurgesUsed += 1;

    // 1. Pyyhi vihollisammukset turvasäteeltä (O(1) swap-and-pop)
    let clearedProj = 0;
    const projR = cfg.projectileClearRadius || cfg.radius || 8.0;
    const projRSq = projR * projR;
    const eProjs = this.enemies.projectiles;
    for (let i = eProjs.length - 1; i >= 0; i--) {
      const p = eProjs[i];
      const dx = p.x - ox;
      const dy = p.y - oy;
      if (dx * dx + dy * dy <= projRSq) {
        this.particles?.spawnProjectileClear(p.x, p.y);
        const last = eProjs.length - 1;
        if (i !== last) eProjs[i] = eProjs[last];
        eProjs.pop();
        clearedProj += 1;
      }
    }
    this.runSurgeProjectilesCleared += clearedProj;

    // 2. Lyhyt tönäisy + vaimennettu vahinko lähivihollisille
    const radius = cfg.radius || 7.5;
    const dmgScale = Math.min(2.0, Math.max(1.0, this.player.damageMultiplier || 1));
    const baseDmg = Math.max(1, Math.round((cfg.baseDamage || 26) * dmgScale));
    const surgeKilled = [];

    for (let i = this.enemies.list.length - 1; i >= 0; i--) {
      const enemy = this.enemies.list[i];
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

    let bossKilled = false;
    let victoryBossName = null;
    for (let i = 0; i < surgeKilled.length; i++) {
      const res = this.handleEnemyDeath(surgeKilled[i]);
      if (res.wasBoss) bossKilled = true;
      if (res.victory) victoryBossName = res.bossName;
    }

    this.particles?.spawnVerseSurge(ox, oy, radius, cfg.vfxRamp || "teal_echo");
    this.audio?.playVerseSurge(clearedProj);

    return {
      triggered: true,
      clearedProj,
      killedEnemies: surgeKilled.map(summarizeDeadEnemy),
      bossKilled,
      victoryBossName,
    };
  }

  checkEnemyContacts() {
    let damagedAny = false;

    const applyDamage = (amount) => {
      const before = this.player.hp;
      const damaged = this.player.takeDamage(amount);
      if (damaged) {
        damagedAny = true;
        this.damageTaken += Math.max(0, before - this.player.hp);
        this.hitsTaken += 1;
        this.audio?.playPlayerHurt();
        this.particles?.triggerShake(2.2);
        this.particles?.triggerRimFlash(PALETTE.dangerWarning, 0.55);
        if (this.player.hp <= 0) {
          return true;
        }
      }
      return false;
    };

    const px = this.player.x;
    const py = this.player.y;
    const baseContactR = PLAYER_CONFIG.contactRadius;

    // 1. Viholliskosketus (tukee 1x1, 2x2 ja 3x3 kokoja)
    const eList = this.enemies.list;
    for (let i = 0; i < eList.length; i++) {
      const enemy = eList[i];
      const extraR = (enemy.hitRadius || 0.55) > 0.55 ? (enemy.hitRadius - 0.55) : 0;
      const hitR = baseContactR + extraR;
      const dx = enemy.x - px;
      const dy = enemy.y - py;
      if (dx * dx + dy * dy <= hitR * hitR) {
        if (applyDamage(enemy.damage || 1)) {
          return { damaged: true, gameOver: true };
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
        const last = eProjs.length - 1;
        if (i !== last) eProjs[i] = eProjs[last];
        eProjs.pop();
        if (applyDamage(p.damage || 1)) {
          return { damaged: true, gameOver: true };
        }
      }
    }

    // 3. Pomojen laajenevat aukolliset vaararenkaat (Ydinkolossi)
    for (const ring of this.enemies.hazardRings) {
      const dx = this.player.x - ring.x;
      const dy = this.player.y - ring.y;
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dist - ring.radius) <= (ring.thickness || 1.0) * 0.85) {
        const angle = Math.atan2(dy, dx);
        if (Math.abs(normalizeAngleDiff(angle, ring.gapAngle)) > ring.gapHalfAngle) {
          if (applyDamage(ring.damage || 1)) {
            return { damaged: true, gameOver: true };
          }
        }
      }
    }

    return { damaged: damagedAny, gameOver: this.player.hp <= 0 };
  }

  // Yksi deterministisen aikavälin (esim. FIXED_DT = 1/60 s) pelisimulaatioaskel
  step(dt, moveX, moveY, cols = 50, rows = 34, surgePressed = false) {
    return this.withRng(() => {
      this.elapsedTime += dt;

      let bossKilled = false;
      let victoryBossName = null;
      const fieldNotices = [];
      const killedSummaries = [];
      const empEvents = [];
      const magnetPulls = [];
      const fieldItemsActivated = [];
      let overdriveStacked = false;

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

      const wasSurgeCooling = this.player.surgeCooldown > 0;
      this.player.update(dt, moveX, moveY);
      if (wasSurgeCooling && this.player.surgeCooldown <= 0) {
        this.audio?.playSurgeReady();
        this.particles?.spawnSurgeReady(this.player.x, this.player.y, VERSE_SURGE_CONFIG.vfxRamp);
      }

      let surgeTriggered = false;
      let surgeClearedProj = 0;
      if (surgePressed && this.player.canTriggerSurge()) {
        const surgeRes = this.triggerVerseSurge();
        if (surgeRes.triggered) {
          surgeTriggered = true;
          surgeClearedProj = surgeRes.clearedProj;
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
          overdriveStacked,
          bossSpawned: null,
          surgeTriggered,
          surgeClearedProj,
        };
      }

      const prevBossId = this.enemies.getActiveBoss()?.id ?? null;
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
      const currentBoss = this.enemies.getActiveBoss();
      const bossSpawned =
        currentBoss && currentBoss.id !== prevBossId
          ? { id: currentBoss.id, type: currentBoss.type, name: currentBoss.name || "" }
          : null;

      const enemyEffects = this.enemies.update(
        dt,
        this.player.x,
        this.player.y,
        cols,
        rows,
        this.particles,
        this.audio
      );
      if (enemyEffects && (enemyEffects.playerPullX || enemyEffects.playerPullY)) {
        this.player.x += enemyEffects.playerPullX;
        this.player.y += enemyEffects.playerPullY;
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
        const becameReady = this.player.reduceSurgeCooldown(
          killedEnemies.length * VERSE_SURGE_CONFIG.killCooldownReduction
        );
        if (becameReady) {
          this.audio?.playSurgeReady();
          this.particles?.spawnSurgeReady(this.player.x, this.player.y, VERSE_SURGE_CONFIG.vfxRamp);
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
          overdriveStacked,
          bossSpawned,
          surgeTriggered,
          surgeClearedProj,
        };
      }

      const {
        xpGained,
        chestOpened: rawChest,
        fieldItems,
        coinsCollected,
        coinEvents,
      } = this.pickups.update(dt, this.player, cols, rows, this.particles);

      if (coinsCollected > 0) {
        this.runCoinsCollected += coinsCollected;
        this.audio?.playCoin();
        for (const c of coinEvents) {
          this.particles?.spawnPickupEffect(c.x, c.y, "coin");
        }
        fieldNotices.push({
          text: `¢ CREDIT COIN // +${coinsCollected} ¢`,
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
          if (act.notice) fieldNotices.push(act.notice);
          if (act.empEvent) empEvents.push(act.empEvent);
          if (act.pulledCount > 0) magnetPulls.push({ pulledCount: act.pulledCount });
          if (act.overdriveStacked) overdriveStacked = true;
          if (Array.isArray(act.killedEnemies) && act.killedEnemies.length > 0) {
            for (const k of act.killedEnemies) killedSummaries.push(k);
            const becameReady = this.player.reduceSurgeCooldown(
              act.killedEnemies.length * VERSE_SURGE_CONFIG.killCooldownReduction
            );
            if (becameReady) {
              this.audio?.playSurgeReady();
              this.particles?.spawnSurgeReady(
                this.player.x,
                this.player.y,
                VERSE_SURGE_CONFIG.vfxRamp
              );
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

      if (victoryBossName) {
        return {
          waveEvents,
          fieldNotices,
          bossKilled,
          victoryBossName,
          xpGained,
          coinsCollected,
          chestOpened: null,
          levelUpReady: this.upgrades.pendingLevelUps > 0,
          playerDamaged: false,
          gameOver: false,
          killedEnemies: killedSummaries,
          empEvents,
          magnetPulls,
          fieldItemsActivated,
          overdriveStacked,
          bossSpawned,
          surgeTriggered,
          surgeClearedProj,
        };
      }

      if (xpGained > 0) {
        this.audio?.playXp();
        this.upgrades.addXp(xpGained);
      }

      let chestOpened = null;
      if (rawChest) {
        const healed = this.player.heal(CHEST_CONFIG.healAmount);
        this.chestsOpened += 1;
        chestOpened = { ...rawChest, healed };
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
        coinsCollected,
        chestOpened,
        levelUpReady,
        playerDamaged,
        gameOver,
        killedEnemies: killedSummaries,
        empEvents,
        magnetPulls,
        fieldItemsActivated,
        overdriveStacked,
        bossSpawned,
        surgeTriggered,
        surgeClearedProj,
      };
    });
  }
}