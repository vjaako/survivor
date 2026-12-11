import { ENEMY_CONFIG, ENEMY_TYPES, PALETTE } from "./config.js";

function normalizeAngleDiff(a, b) {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class EnemyManager {
  constructor() {
    this.list = [];
    this.projectiles = [];
    this.hazardRings = [];
    this.nextId = 1;
    this.animTime = 0;
    this.shooterGlobalCooldown = 0;

    this.maxEnemies = ENEMY_CONFIG.maxEnemies;
    this.separationRadius = ENEMY_CONFIG.separationRadius;
    this.separationStrength = ENEMY_CONFIG.separationStrength;
    this.minSpawnPlayerDist = ENEMY_CONFIG.minSpawnPlayerDist;
    this.minSpawnEnemyDist = ENEMY_CONFIG.minSpawnEnemyDist;
    this.spawnPadding = ENEMY_CONFIG.spawnPadding;
    this.activeRadius = ENEMY_CONFIG.activeRadius;
    this.despawnRadius = ENEMY_CONFIG.despawnRadius;

    // Uudelleenkäytettävät puskurit applySeparation()-silmukkaan (0 per-tick-allokaatiota)
    this._sepBuckets = new Map();
    this._sepUsedBuckets = [];
    this._sepActiveIndices = new Int32Array(256);
    this._sepActiveBx = new Int32Array(256);
    this._sepActiveBy = new Int32Array(256);
    this._sepPushX = new Float32Array(256);
    this._sepPushY = new Float32Array(256);
  }

  reset() {
    this.list = [];
    this.projectiles = [];
    this.hazardRings = [];
    this.nextId = 1;
    this.animTime = 0;
    this.shooterGlobalCooldown = 0;
    this._sepBuckets.clear();
    this._sepUsedBuckets.length = 0;
  }

  getActiveBoss() {
    for (let i = 0; i < this.list.length; i++) {
      if (this.list[i].isBoss) return this.list[i];
    }
    return null;
  }

  findBossById(id) {
    for (let i = 0; i < this.list.length; i++) {
      const e = this.list[i];
      if (e.isBoss && e.id === id) return e;
    }
    return null;
  }

  countPylonsForBoss(bossId) {
    let count = 0;
    for (let i = 0; i < this.list.length; i++) {
      const e = this.list[i];
      if (e.type === "shield_pylon" && e.ownerBossId === bossId) {
        count += 1;
      }
    }
    return count;
  }

  spawnShieldPylons(boss, count, playerX, playerY, particles = null) {
    const base = ENEMY_TYPES.shield_pylon;
    if (!base) return [];
    const dist = boss.cfg?.shieldPylonDist || 10.5;
    const baseAngle =
      Math.atan2(playerY - boss.y, playerX - boss.x) +
      Math.PI / Math.max(2, count);
    const hpScale = Math.max(1, boss.hpScale || 1);
    const spawned = [];

    for (let k = 0; k < count; k++) {
      let a = baseAngle + (k / count) * Math.PI * 2;
      let px = boss.x + Math.cos(a) * dist;
      let py = boss.y + Math.sin(a) * dist;
      if (Math.hypot(px - playerX, py - playerY) < 4.5) {
        a += 0.65;
        px = boss.x + Math.cos(a) * dist;
        py = boss.y + Math.sin(a) * dist;
      }
      const pylon = this.createEnemy(base, px, py, hpScale);
      pylon.ownerBossId = boss.id;
      this.list.push(pylon);
      spawned.push(pylon);
      particles?.spawnFormationWarp(px, py, "solar_gold");
    }
    return spawned;
  }

  canSpawnAt(x, y, playerX, playerY, minEnemyDist = this.minSpawnEnemyDist, avoidBoss = false) {
    const pdx = x - playerX;
    const pdy = y - playerY;
    const minPlayerSafe = this.minSpawnPlayerDist + 1e-6;
    if (
      pdx * pdx + pdy * pdy < minPlayerSafe * minPlayerSafe &&
      Math.hypot(pdx, pdy) < this.minSpawnPlayerDist
    ) {
      return false;
    }

    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const enemy = list[i];
      const dx = x - enemy.x;
      const dy = y - enemy.y;
      const distSq = dx * dx + dy * dy;
      const needed = minEnemyDist + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
      const neededSafe = needed + 1e-6;
      if (distSq < neededSafe * neededSafe && Math.hypot(dx, dy) < needed) {
        return false;
      }
      if (avoidBoss && enemy.isBoss) {
        const minBossDist =
          (enemy.hitRadius || 1.65) + (enemy.cfg?.escortClearRadius || 3.4) + 2.0;
        const bossSafe = minBossDist + 1e-6;
        if (distSq < bossSafe * bossSafe && Math.hypot(dx, dy) < minBossDist) {
          return false;
        }
      }
    }
    return true;
  }

  createEnemy(base, x, y, hpScale = 1, options = null) {
    const isElite = Boolean(options?.isElite) && !base.isBoss;
    const eliteCfg = ENEMY_CONFIG.elite || {};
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

    const hpMult = isElite ? eliteCfg.hpMult || 3.4 : 1;
    const speedMult = isElite ? eliteCfg.speedMult || 1.18 : 1;
    const scaledHp = Math.round(base.hp * hpScale * hpMult);
    const enemy = {
      id: this.nextId++,
      type: base.id,
      name: isElite ? `ELIITTI-${base.name}` : base.name,
      isBoss: Boolean(base.isBoss),
      isElite,
      isStationary: Boolean(base.isStationary),
      bossArchetype: base.bossArchetype || (base.isBoss ? "warden" : null),
      x,
      y,
      speed: (base.speed + Math.random() * (base.speedVariance || 0)) * speedMult,
      hp: scaledHp,
      maxHp: scaledHp,
      hpScale,
      damage: isElite ? Math.max(base.damage, eliteCfg.minDamage || 2) : base.damage,
      xpValue: Math.round(base.xpValue * (isElite ? eliteCfg.xpMult || 3 : 1)),
      ch: isElite ? base.eliteCh || (base.ch ? base.ch.toUpperCase() : null) : base.ch || null,
      windupCh: base.windupCh || null,
      chargeCh: base.chargeCh || null,
      glyphs: base.glyphs || null,
      windupGlyphs: base.windupGlyphs || null,
      color: isElite ? PALETTE.dangerWarning : base.color,
      hpTiers: base.hpTiers || PALETTE.enemyHpTiers,
      material: base.material,
      vfxMaterial: base.vfx?.material || base.material || "flesh",
      vfxRamp: base.vfx?.ramp || null,
      size: base.size || 1,
      hitRadius: base.hitRadius || 0.55,
      knockbackResist: isElite
        ? Math.max(base.knockbackResist || 0, eliteCfg.minKnockbackResist || 0.86)
        : base.knockbackResist || 0,
      slowResist: isElite
        ? Math.max(base.slowResist || 0, eliteCfg.minSlowResist || 0.45)
        : base.slowResist || 0,
      slowTimer: 0,
      slowFactor: 0,
      hitFlashTimer: 0,
      spawnAnimTimer: options?.skipSpawnAnim ? 0 : base.isBoss ? 0.36 : 0.24,
      hitsTaken: 0,
      maxSingleHit: 0,
      dpsBucket: 0,
      cfg: effCfg,
    };

    if (base.id === "shooter") {
      enemy.shootTimer = effCfg.shootCooldown * (isElite ? 0.25 : 0.4 + Math.random() * 0.5);
      enemy.windupTimer = 0;
      enemy.strafeDir = Math.random() < 0.5 ? -1 : 1;
    }

    if (base.id === "charger") {
      enemy.aiState = "chase";
      enemy.stateTimer = 0;
      enemy.chargeTimer = effCfg.chargeCooldown * (isElite ? 0.22 : 0.35 + Math.random() * 0.45);
      enemy.chargeDirX = 0;
      enemy.chargeDirY = 0;
      enemy.trailAccum = 0;
    }

    if (base.isBoss) {
      enemy.aiState = "chase";
      enemy.stateTimer = 0;
      enemy.attackTimer = 1.0;
      enemy.attackIndex = 0;
      enemy.radialSpin = 0;
      enemy.radialWavesLeft = 0;
      enemy.radialWaveTimer = 0;
      enemy.chargeDirX = 0;
      enemy.chargeDirY = 0;
      enemy.trailAccum = 0;
      enemy.spiralWavesLeft = 0;
      enemy.spiralWaveTimer = 0;
      enemy.crossAngle = 0;
      enemy.pullTriggered = false;
      enemy.slamGapAngle = 0;
      enemy.volleyAngle = 0;
      enemy.vfxThresholdsHit = 0;
      enemy.shieldActive = false;
      enemy.shieldPhaseIndex = 0;
    }

    return enemy;
  }

  applySlow(enemy, factor = 0.3, duration = 0.75) {
    if (!enemy) return;
    const resist = Math.max(0, Math.min(1, enemy.slowResist || 0));
    const effective = Math.max(0, Math.min(0.75, factor * (1 - resist)));
    if (effective <= 0) return;

    if (enemy.slowTimer <= 0 || effective >= enemy.slowFactor) {
      enemy.slowFactor = effective;
    }
    enemy.slowTimer = Math.max(enemy.slowTimer, duration);
  }

  getSpeedMult(enemy) {
    if (!enemy || enemy.slowTimer <= 0) return 1;
    return Math.max(0.25, 1 - enemy.slowFactor);
  }

  pickEdgeSpawnPos(cols, rows, playerX, playerY, extraPad = 0) {
    const baseRadius = Math.max(
      20.0,
      (ENEMY_CONFIG.spawnRadius ?? 22.5) + extraPad
    );
    const jitter = Math.max(0, ENEMY_CONFIG.spawnRadiusJitter ?? 3.5);
    const angle = Math.random() * Math.PI * 2;
    const radius = baseRadius + Math.random() * jitter;
    return {
      x: playerX + Math.cos(angle) * radius,
      y: playerY + Math.sin(angle) * radius,
    };
  }

  spawnAroundPlayer(
    cols,
    rows,
    playerX,
    playerY,
    typeId = "swarmer",
    hpScale = 1,
    avoidBoss = false,
    particles = null
  ) {
    if (this.list.length >= this.maxEnemies) {
      return false;
    }

    const base = ENEMY_TYPES[typeId] || ENEMY_TYPES.swarmer;
    const minEnemyDist = this.minSpawnEnemyDist + Math.max(0, (base.hitRadius || 0.55) - 0.55);
    const attempts = 8;

    for (let attempt = 0; attempt < attempts; attempt++) {
      const pos = this.pickEdgeSpawnPos(cols, rows, playerX, playerY, base.size > 1 ? 1.5 : 0);
      if (
        attempt < attempts - 1 &&
        !this.canSpawnAt(pos.x, pos.y, playerX, playerY, minEnemyDist, avoidBoss)
      ) {
        continue;
      }

      const enemy = this.createEnemy(base, pos.x, pos.y, hpScale);
      this.list.push(enemy);
      particles?.spawnEnemyWarp(enemy.x, enemy.y, enemy, cols, rows, playerX, playerY);
      return true;
    }

    return false;
  }

  spawnNearPlayer(
    playerX,
    playerY,
    typeId = "swarmer",
    dist = 9.5,
    hpScale = 1,
    angle = null,
    particles = null
  ) {
    const base = ENEMY_TYPES[typeId];
    if (!base) return null;

    const a = angle !== null ? angle : Math.random() * Math.PI * 2;
    const x = playerX + Math.cos(a) * dist;
    const y = playerY + Math.sin(a) * dist;
    const enemy = this.createEnemy(base, x, y, hpScale);
    this.list.push(enemy);
    if (particles) {
      if (enemy.isBoss) particles.spawnBossWarp(enemy.x, enemy.y, enemy);
      else particles.spawnEnemyWarp(enemy.x, enemy.y, enemy, 0, 0, playerX, playerY);
    }
    return enemy;
  }

  spawnBoss(cols, rows, playerX, playerY, typeId = "boss_warden", hpScale = 1, particles = null) {
    const base = ENEMY_TYPES[typeId] || ENEMY_TYPES.boss_warden;
    const pos = this.pickEdgeSpawnPos(cols, rows, playerX, playerY, 0.5);
    const boss = this.createEnemy(base, pos.x, pos.y, hpScale);
    this.list.push(boss);
    particles?.spawnBossWarp(boss.x, boss.y, boss);
    return boss;
  }

  spawnSplitChildren(deadEnemy, particles = null, audio = null) {
    const cfg = deadEnemy?.cfg;
    if (!cfg || !cfg.splitInto) return [];

    const childBase = ENEMY_TYPES[cfg.splitInto];
    if (!childBase) return [];

    const minC = Math.max(1, cfg.splitMin || 2);
    const maxC = Math.max(minC, cfg.splitMax || 3);
    const count = minC + Math.floor(Math.random() * (maxC - minC + 1));
    const spread = cfg.splitSpreadRadius || 1.35;
    const baseAngle = Math.random() * Math.PI * 2;
    const childScale = Math.max(1, deadEnemy.hpScale || 1);
    const spawned = [];

    for (let k = 0; k < count; k++) {
      if (this.list.length >= this.maxEnemies + 8) break;
      const a = baseAngle + (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const sx = deadEnemy.x + Math.cos(a) * spread;
      const sy = deadEnemy.y + Math.sin(a) * spread;
      const child = this.createEnemy(childBase, sx, sy, childScale, { skipSpawnAnim: true });
      this.list.push(child);
      spawned.push(child);
    }

    if (spawned.length > 0) {
      particles?.spawnSplitterBurst(deadEnemy.x, deadEnemy.y);
      audio?.playSplit();
    }
    return spawned;
  }

  spawnProjectile(x, y, dirX, dirY, speed, range, damage = 1) {
    if (this.projectiles.length >= ENEMY_CONFIG.maxEnemyProjectiles) {
      this.projectiles.shift();
    }
    this.projectiles.push({
      x,
      y,
      vx: dirX * speed,
      vy: dirY * speed,
      traveled: 0,
      maxRange: range,
      damage,
      ch: "●",
    });
  }

  spawnHazardRing(x, y, maxRadius, speed, thickness, gapAngle, gapHalfAngle, damage = 1) {
    if (this.hazardRings.length >= 6) {
      this.hazardRings.shift();
    }
    this.hazardRings.push({
      x,
      y,
      radius: 2.0,
      maxRadius,
      speed,
      thickness,
      gapAngle,
      gapHalfAngle,
      damage,
    });
  }

  damageEnemy(index, amount, knockbackX = 0, knockbackY = 0) {
    const enemy = this.list[index];
    if (!enemy) return null;

    let applied = amount;
    if (enemy.isBoss && applied > 0) {
      let vulnMult = 1;
      if (enemy.shieldActive) {
        applied *= enemy.cfg?.shieldDamageMult ?? 0.2;
      } else if (enemy.aiState === "stunned") {
        vulnMult = enemy.cfg?.shieldStunDamageMult ?? 1.5;
        applied *= vulnMult;
      }

      const maxHp = Math.max(1, enemy.maxHp || 1);
      const maxHitPct = (ENEMY_CONFIG.bossMaxHitPct || 0) * vulnMult;
      if (maxHitPct > 0) {
        applied = Math.min(applied, maxHp * maxHitPct);
      }

      const softRate = maxHp * (ENEMY_CONFIG.bossDpsSoftCapRate || 0) * vulnMult;
      if (softRate > 0) {
        const bucketMax = maxHp * (ENEMY_CONFIG.bossDpsBucketMax || 0.04) * vulnMult;
        const excessMult = ENEMY_CONFIG.bossDpsExcessMult ?? 0.14;
        const freeSpace = Math.max(0, bucketMax - (enemy.dpsBucket || 0));
        const fullPart = Math.min(applied, freeSpace);
        const excessPart = Math.max(0, applied - fullPart);
        applied = Math.max(1, fullPart + excessPart * excessMult);
        enemy.dpsBucket = Math.min(bucketMax, (enemy.dpsBucket || 0) + applied);
      }
    }

    const hpBefore = enemy.hp;
    enemy.lastHitHpBefore = hpBefore;
    enemy.lastHitApplied = applied;
    enemy.lastHitDirX = knockbackX;
    enemy.lastHitDirY = knockbackY;
    enemy.hp -= applied;
    enemy.hitsTaken = (enemy.hitsTaken || 0) + 1;
    if (applied > (enemy.maxSingleHit || 0)) {
      enemy.maxSingleHit = applied;
    }
    enemy.hitFlashTimer = ENEMY_CONFIG.hitFlashDuration;

    const kbFactor = 1 - Math.max(0, Math.min(1, enemy.knockbackResist || 0));
    enemy.x += knockbackX * kbFactor;
    enemy.y += knockbackY * kbFactor;

    if (enemy.hp <= 0) {
      this.list.splice(index, 1);
      return enemy;
    }
    return null;
  }

  pushEnemiesAway(x, y, radius, pushDist) {
    for (const enemy of this.list) {
      if (enemy.isStationary) continue;
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      const dist = Math.hypot(dx, dy);
      const effectiveRadius = radius + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
      if (dist < effectiveRadius) {
        const angle = dist > 0.001 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
        const move = Math.max(pushDist, effectiveRadius - dist + 2.0);
        enemy.x += Math.cos(angle) * move;
        enemy.y += Math.sin(angle) * move;
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (Math.hypot(p.x - x, p.y - y) < radius + 5) {
        this.projectiles.splice(i, 1);
      }
    }

    this.hazardRings = [];
  }

  keepBossClearance() {
    const list = this.list;
    const len = list.length;
    for (let bIdx = 0; bIdx < len; bIdx++) {
      const boss = list[bIdx];
      if (!boss.isBoss) continue;
      const clearRadius = (boss.hitRadius || 1.65) + (boss.cfg?.escortClearRadius || 3.4);
      const clearSafeSq = (clearRadius + 1e-6) * (clearRadius + 1e-6);

      for (let i = 0; i < len; i++) {
        const e = list[i];
        if (e.id === boss.id || e.isBoss || e.isStationary) continue;
        const dx = e.x - boss.x;
        const dy = e.y - boss.y;
        const distSq = dx * dx + dy * dy;
        if (distSq >= clearSafeSq) continue;
        const dist = Math.hypot(dx, dy);
        if (dist < clearRadius) {
          const angle = dist > 0.001 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
          e.x = boss.x + Math.cos(angle) * clearRadius;
          e.y = boss.y + Math.sin(angle) * clearRadius;
        }
      }
    }
  }

  isWindupState(enemy) {
    if (enemy.type === "shooter" && enemy.windupTimer > 0) return true;
    if (enemy.type === "charger" && enemy.aiState === "charge_windup") return true;
    if (enemy.isBoss) {
      return (
        enemy.aiState === "radial_windup" ||
        enemy.aiState === "charge_windup" ||
        enemy.aiState === "spiral_windup" ||
        enemy.aiState === "pulse_windup" ||
        enemy.aiState === "slam_windup" ||
        enemy.aiState === "volley_windup"
      );
    }
    return false;
  }

  getEnemyColor(enemy) {
    if (enemy.hitFlashTimer > 0) return PALETTE.hitFlash;

    if (enemy.type === "shield_pylon") {
      return Math.floor(this.animTime * 8) % 2 === 0
        ? PALETTE.goldBright
        : PALETTE.dangerOrange;
    }

    if (enemy.isBoss && enemy.aiState === "stunned") {
      return Math.floor(this.animTime * 12) % 2 === 0
        ? PALETTE.goldBright
        : PALETTE.weaponIce;
    }

    if (enemy.isBoss && enemy.shieldActive) {
      return Math.floor(this.animTime * 8) % 2 === 0
        ? PALETTE.gold
        : PALETTE.dangerOrange;
    }

    if (this.isWindupState(enemy)) {
      return Math.floor(this.animTime * 14) % 2 === 0
        ? PALETTE.dangerWarning
        : PALETTE.dangerOrange;
    }

    if (enemy.isElite) {
      return Math.floor(this.animTime * 8) % 2 === 0
        ? PALETTE.dangerWarning
        : PALETTE.dangerOrange;
    }

    const tiers = enemy.hpTiers || PALETTE.enemyHpTiers;
    if (!tiers || tiers.length < 4) return enemy.color;

    const ratio = enemy.hp / Math.max(1, enemy.maxHp);
    if (ratio > 0.75) return tiers[0];
    if (ratio > 0.5) return tiers[1];
    if (ratio > 0.25) return tiers[2];
    return tiers[3];
  }

  pruneDistantEnemies(playerX, playerY) {
    const despawnR = this.despawnRadius;
    const despawnSafeSq = (despawnR - 1e-6) * (despawnR - 1e-6);
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (e.isBoss) continue;
      if (e.type === "shield_pylon") {
        if (!e.ownerBossId || !this.findBossById(e.ownerBossId)) {
          list.splice(i, 1);
        }
        continue;
      }
      const dx = e.x - playerX;
      const dy = e.y - playerY;
      if (dx * dx + dy * dy <= despawnSafeSq) continue;
      if (Math.hypot(dx, dy) > despawnR) {
        list.splice(i, 1);
      }
    }
  }

  applySeparation(dt, playerX, playerY) {
    const list = this.list;
    const count = list.length;
    if (count < 2) return;

    if (this._sepActiveIndices.length < count) {
      const cap = Math.max(count, this._sepActiveIndices.length * 2, 256);
      this._sepActiveIndices = new Int32Array(cap);
      this._sepActiveBx = new Int32Array(cap);
      this._sepActiveBy = new Int32Array(cap);
      this._sepPushX = new Float32Array(cap);
      this._sepPushY = new Float32Array(cap);
    }

    const buckets = this._sepBuckets;
    const usedBuckets = this._sepUsedBuckets;
    for (let u = 0; u < usedBuckets.length; u++) {
      usedBuckets[u].length = 0;
    }
    usedBuckets.length = 0;
    if (buckets.size > 640) {
      buckets.clear();
    }

    const bucketSize = 3.2;
    const activeR = this.activeRadius;
    const activeSafeSq = (activeR - 1e-6) * (activeR - 1e-6);
    const activeIndices = this._sepActiveIndices;
    const activeBx = this._sepActiveBx;
    const activeBy = this._sepActiveBy;
    let activeCount = 0;

    for (let i = 0; i < count; i++) {
      const e = list[i];
      if (e.isStationary) continue;
      if (!e.isBoss) {
        const pdx = e.x - playerX;
        const pdy = e.y - playerY;
        if (pdx * pdx + pdy * pdy > activeSafeSq && Math.hypot(pdx, pdy) > activeR) {
          continue;
        }
      }
      const bx = Math.floor(e.x / bucketSize);
      const by = Math.floor(e.y / bucketSize);
      activeIndices[activeCount] = i;
      activeBx[activeCount] = bx;
      activeBy[activeCount] = by;
      activeCount += 1;

      const key = (bx + 32768) * 65536 + (by + 32768);
      let arr = buckets.get(key);
      if (!arr) {
        arr = [];
        buckets.set(key, arr);
      }
      if (arr.length === 0) {
        usedBuckets.push(arr);
      }
      arr.push(i);
    }

    if (activeCount < 2) return;

    const pushX = this._sepPushX;
    const pushY = this._sepPushY;
    pushX.fill(0, 0, count);
    pushY.fill(0, 0, count);

    const sepRadius = this.separationRadius;
    const sepStrengthDt = this.separationStrength * dt;

    for (let idx = 0; idx < activeCount; idx++) {
      const i = activeIndices[idx];
      const a = list[i];
      const bx = activeBx[idx];
      const by = activeBy[idx];
      const aExtra = Math.max(0, a.hitRadius - 0.55);
      const massA = a.size * a.size * (a.isBoss ? 4 : 1);

      for (let ox = -1; ox <= 1; ox++) {
        const nbxKey = (bx + ox + 32768) * 65536;
        for (let oy = -1; oy <= 1; oy++) {
          const neighborIndices = buckets.get(nbxKey + (by + oy + 32768));
          if (!neighborIndices || neighborIndices.length === 0) continue;

          for (let n = 0; n < neighborIndices.length; n++) {
            const j = neighborIndices[n];
            if (j <= i) continue;
            const b = list[j];

            const pairR = sepRadius + aExtra + Math.max(0, b.hitRadius - 0.55);
            let dx = a.x - b.x;
            let dy = a.y - b.y;
            const pairRSafe = pairR + 1e-6;
            if (dx * dx + dy * dy >= pairRSafe * pairRSafe) continue;

            let dist = Math.hypot(dx, dy);
            if (dist < pairR) {
              if (dist < 0.0001) {
                const angle = (i * 2.39996) % (Math.PI * 2);
                dx = Math.cos(angle);
                dy = Math.sin(angle);
                dist = 0.0001;
              }

              const overlap = (pairR - dist) / pairR;
              const nx = dx / dist;
              const ny = dy / dist;
              const force = overlap * sepStrengthDt;

              const massB = b.size * b.size * (b.isBoss ? 4 : 1);
              const totalMass = massA + massB;
              const shareA = massB / totalMass;
              const shareB = massA / totalMass;

              pushX[i] += nx * force * shareA;
              pushY[i] += ny * force * shareA;
              pushX[j] -= nx * force * shareB;
              pushY[j] -= ny * force * shareB;
            }
          }
        }
      }
    }

    for (let idx = 0; idx < activeCount; idx++) {
      const i = activeIndices[idx];
      const e = list[i];
      e.x += pushX[i];
      e.y += pushY[i];
    }
  }

  updateShooter(enemy, dt, dx, dy, dist, speedMult, audio, activeShooterWindups = 0) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.windupTimer > 0) {
      enemy.windupTimer -= dt;
      if (enemy.windupTimer <= 0) {
        this.spawnProjectile(
          enemy.x,
          enemy.y,
          nx,
          ny,
          cfg.projectileSpeed,
          cfg.projectileRange,
          cfg.projectileDamage || 1
        );
        audio?.playEnemyShoot();
        enemy.shootTimer = cfg.shootCooldown;
      }
      return false;
    }

    if (dist > cfg.preferredRange) {
      enemy.x += nx * moveSpd * dt;
      enemy.y += ny * moveSpd * dt;
    } else if (dist < cfg.preferredRange * 0.55) {
      enemy.x += (-nx * 0.35 - ny * 0.65 * enemy.strafeDir) * moveSpd * dt;
      enemy.y += (-ny * 0.35 + nx * 0.65 * enemy.strafeDir) * moveSpd * dt;
    } else {
      enemy.x += -ny * enemy.strafeDir * moveSpd * 0.45 * dt;
      enemy.y += nx * enemy.strafeDir * moveSpd * 0.45 * dt;
    }

    enemy.shootTimer -= dt;
    const maxConcurrent = ENEMY_CONFIG.maxConcurrentShooterWindups ?? 2;
    if (
      enemy.shootTimer <= 0 &&
      dist <= cfg.shootRange &&
      activeShooterWindups < maxConcurrent &&
      this.shooterGlobalCooldown <= 0
    ) {
      enemy.windupTimer = cfg.windupDuration;
      return true;
    }
    return false;
  }

  updateCharger(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.aiState === "chase") {
      if (dist > 0.001) {
        enemy.x += nx * moveSpd * dt;
        enemy.y += ny * moveSpd * dt;
      }
      enemy.chargeTimer -= dt;
      if (
        enemy.chargeTimer <= 0 &&
        dist <= cfg.chargeTriggerRange &&
        dist >= (cfg.chargeMinRange || 2.0)
      ) {
        enemy.aiState = "charge_windup";
        enemy.stateTimer = cfg.chargeWindup;
        enemy.chargeDirX = nx;
        enemy.chargeDirY = ny;
        particles?.spawnBossTelegraph(enemy.x, enemy.y, "charger");
      }
      return;
    }

    if (enemy.aiState === "charge_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "charging";
        enemy.stateTimer = cfg.chargeDuration;
        enemy.trailAccum = 0;
        audio?.playChargerDash();
      }
      return;
    }

    if (enemy.aiState === "charging") {
      const chargeSlow = 1 - (1 - speedMult) * 0.45;
      enemy.x += enemy.chargeDirX * cfg.chargeSpeed * chargeSlow * dt;
      enemy.y += enemy.chargeDirY * cfg.chargeSpeed * chargeSlow * dt;
      enemy.stateTimer -= dt;
      enemy.trailAccum += dt;

      if (enemy.trailAccum >= 0.055) {
        enemy.trailAccum = 0;
        particles?.spawnChargerTrail(enemy.x, enemy.y);
      }

      if (enemy.stateTimer <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return;
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.25 * dt;
      enemy.y += ny * moveSpd * 0.25 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.chargeTimer = cfg.chargeCooldown;
      }
    }
  }

  updateBossWarden(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.shieldActive) {
      if (this.countPylonsForBoss(enemy.id) === 0) {
        enemy.shieldActive = false;
        enemy.aiState = "stunned";
        enemy.stateTimer = cfg.shieldStunDuration || 3.5;
        enemy.radialWavesLeft = 0;
        const clearR = cfg.shieldBreakClearRadius || 16.0;
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
          const p = this.projectiles[i];
          if (Math.hypot(p.x - enemy.x, p.y - enemy.y) <= clearR) {
            particles?.spawnProjectileClear(p.x, p.y);
            this.projectiles.splice(i, 1);
          }
        }
        particles?.spawnBossThresholdPulse(enemy.x, enemy.y, 0.5, "solar_gold");
        audio?.playShieldBreak();
        return;
      }
    } else if (enemy.aiState === "stunned") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = 1.2;
      }
      return;
    } else if (Array.isArray(cfg.shieldThresholds)) {
      const phaseIdx = enemy.shieldPhaseIndex || 0;
      if (phaseIdx < cfg.shieldThresholds.length) {
        const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
        if (hpRatio <= cfg.shieldThresholds[phaseIdx]) {
          const counts = cfg.shieldPylonCounts || [2, 3];
          const pylonCount = counts[Math.min(phaseIdx, counts.length - 1)] || 2;
          enemy.shieldPhaseIndex = phaseIdx + 1;
          enemy.shieldActive = true;
          enemy.aiState = "chase";
          enemy.attackTimer = Math.max(enemy.attackTimer, 1.35);
          enemy.radialWavesLeft = 0;
          this.spawnShieldPylons(enemy, pylonCount, enemy.x + dx, enemy.y + dy, particles);
          particles?.spawnBossThresholdPulse(enemy.x, enemy.y, hpRatio, "ember_amber");
          audio?.playShieldUp();
        }
      }
    }

    if (enemy.aiState === "chase") {
      const catchup = dist > 12 ? 1.85 : 1.0;
      enemy.x += nx * moveSpd * catchup * dt;
      enemy.y += ny * moveSpd * catchup * dt;

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 23) {
        const useRadial = enemy.attackIndex % 2 === 0 || dist > 16;
        enemy.attackIndex += 1;

        if (useRadial) {
          enemy.aiState = "radial_windup";
          enemy.stateTimer = cfg.radialWindup;
        } else {
          enemy.aiState = "charge_windup";
          enemy.stateTimer = cfg.chargeWindup;
          enemy.chargeDirX = nx;
          enemy.chargeDirY = ny;
        }
        particles?.spawnBossTelegraph(enemy.x, enemy.y, "default");
      }
      return;
    }

    if (enemy.aiState === "radial_windup") {
      enemy.x += nx * moveSpd * 0.25 * dt;
      enemy.y += ny * moveSpd * 0.25 * dt;
      enemy.stateTimer -= dt;

      if (enemy.stateTimer <= 0) {
        enemy.aiState = "radial_fire";
        enemy.radialWavesLeft = cfg.radialWaves || 2;
        enemy.radialWaveTimer = 0;
      }
      return;
    }

    if (enemy.aiState === "radial_fire") {
      enemy.x += nx * moveSpd * 0.2 * dt;
      enemy.y += ny * moveSpd * 0.2 * dt;
      enemy.radialWaveTimer -= dt;

      if (enemy.radialWaveTimer <= 0 && enemy.radialWavesLeft > 0) {
        const count = cfg.radialCount || 10;
        const aimAngle = Math.atan2(dy, dx);
        for (let k = 0; k < count; k++) {
          const angle = aimAngle + (k / count) * Math.PI * 2;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(angle),
            Math.sin(angle),
            cfg.radialSpeed,
            cfg.radialRange,
            cfg.radialDamage || 1
          );
        }
        enemy.radialWavesLeft -= 1;
        enemy.radialWaveTimer = cfg.radialWaveInterval || 0.66;
        audio?.playBossAttack("radial");
      }

      if (enemy.radialWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return;
    }

    if (enemy.aiState === "charge_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "charging";
        enemy.stateTimer = cfg.chargeDuration;
        enemy.trailAccum = 0;
        audio?.playBossAttack("charge");
      }
      return;
    }

    if (enemy.aiState === "charging") {
      const chargeSlow = 1 - (1 - speedMult) * 0.5;
      enemy.x += enemy.chargeDirX * cfg.chargeSpeed * chargeSlow * dt;
      enemy.y += enemy.chargeDirY * cfg.chargeSpeed * chargeSlow * dt;
      enemy.stateTimer -= dt;
      enemy.trailAccum += dt;

      if (enemy.trailAccum >= 0.06) {
        enemy.trailAccum = 0;
        particles?.spawnBossChargeTrail(enemy.x, enemy.y);
      }

      if (enemy.stateTimer <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return;
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.3 * dt;
      enemy.y += ny * moveSpd * 0.3 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = enemy.shieldActive
          ? cfg.attackCooldown * 1.15
          : cfg.attackCooldown;
      }
    }
  }

  updateBossVortex(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;
    let pullX = 0;
    let pullY = 0;

    if (enemy.aiState === "chase") {
      const catchup = dist > 12 ? 1.95 : 1.0;
      enemy.x += nx * moveSpd * catchup * dt;
      enemy.y += ny * moveSpd * catchup * dt;

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 26) {
        const useSpiral = enemy.attackIndex % 2 === 0;
        enemy.attackIndex += 1;

        if (useSpiral) {
          enemy.aiState = "spiral_windup";
          enemy.stateTimer = cfg.spiralWindup;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "vortex");
        } else {
          enemy.aiState = "pulse_windup";
          enemy.stateTimer = cfg.pulseWindup;
          enemy.crossAngle = Math.atan2(dy, dx);
          enemy.pullTriggered = false;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "vortex");
        }
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "spiral_windup") {
      enemy.x += nx * moveSpd * 0.25 * dt;
      enemy.y += ny * moveSpd * 0.25 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "spiral_fire";
        enemy.radialSpin = Math.atan2(dy, dx);
        enemy.spiralWavesLeft = cfg.spiralWaves || 3;
        enemy.spiralWaveTimer = 0;
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "spiral_fire") {
      enemy.x += nx * moveSpd * 0.42 * dt;
      enemy.y += ny * moveSpd * 0.42 * dt;
      enemy.spiralWaveTimer -= dt;

      if (enemy.spiralWaveTimer <= 0 && enemy.spiralWavesLeft > 0) {
        const count = cfg.spiralCount || 8;
        for (let k = 0; k < count; k++) {
          const a = enemy.radialSpin + (k / count) * Math.PI * 2;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.spiralSpeed,
            cfg.spiralRange,
            cfg.spiralDamage || 1
          );
        }
        enemy.radialSpin += (Math.PI / count) * 0.65;
        enemy.spiralWavesLeft -= 1;
        enemy.spiralWaveTimer = cfg.spiralWaveInterval || 0.24;
        audio?.playBossAttack("spiral");
      }

      if (enemy.spiralWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "pulse_windup") {
      enemy.stateTimer -= dt;
      const lockRem = cfg.crossLockRemaining ?? 0.62;
      const pullRem = cfg.pullStartRemaining ?? 0.78;

      if (enemy.stateTimer > lockRem) {
        enemy.crossAngle = Math.atan2(dy, dx);
      }

      if (enemy.stateTimer <= pullRem) {
        if (!enemy.pullTriggered) {
          enemy.pullTriggered = true;
          particles?.spawnBossPullPulse(enemy.x, enemy.y, Math.min(16.0, cfg.pullRadius * 0.75));
        }
        if (dist <= cfg.pullRadius && dist > enemy.hitRadius + 1.5) {
          pullX = -nx * cfg.pullStrength * dt;
          pullY = -ny * cfg.pullStrength * dt;
        }
      }

      if (enemy.stateTimer <= 0) {
        const arms = cfg.crossArms || 6;
        const speedMults = [0.72, 0.9, 1.08, 1.26];
        for (let arm = 0; arm < arms; arm++) {
          const a = enemy.crossAngle + (arm * Math.PI * 2) / arms;
          const ax = Math.cos(a);
          const ay = Math.sin(a);
          for (const sm of speedMults) {
            this.spawnProjectile(
              enemy.x,
              enemy.y,
              ax,
              ay,
              cfg.crossSpeed * sm,
              cfg.crossRange,
              cfg.crossDamage || 1
            );
          }
        }
        audio?.playBossAttack("pulse");
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.3 * dt;
      enemy.y += ny * moveSpd * 0.3 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = cfg.attackCooldown;
      }
    }

    return { pullX, pullY };
  }

  updateBossColossus(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.aiState === "chase") {
      const catchup = dist > 14 ? 1.75 : 1.0;
      enemy.x += nx * moveSpd * catchup * dt;
      enemy.y += ny * moveSpd * catchup * dt;

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 24) {
        const pattern = enemy.attackIndex % 3;
        enemy.attackIndex += 1;

        if (pattern === 0) {
          enemy.aiState = "slam_windup";
          enemy.stateTimer = cfg.slamWindup;
          const playerAngle = Math.atan2(dy, dx);
          enemy.slamGapAngle = playerAngle + (Math.random() < 0.5 ? 0.55 : -0.55);
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
        } else if (pattern === 1) {
          enemy.aiState = "charge_windup";
          enemy.stateTimer = cfg.chargeWindup;
          enemy.chargeDirX = nx;
          enemy.chargeDirY = ny;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
        } else {
          enemy.aiState = "volley_windup";
          enemy.stateTimer = cfg.volleyWindup;
          enemy.volleyAngle = Math.atan2(dy, dx);
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
        }
      }
      return;
    }

    if (enemy.aiState === "slam_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        this.spawnHazardRing(
          enemy.x,
          enemy.y,
          cfg.slamMaxRadius,
          cfg.slamSpeed,
          cfg.slamThickness,
          enemy.slamGapAngle,
          cfg.slamGapHalfAngle,
          cfg.slamDamage || 1
        );
        particles?.spawnBossShockwave(enemy.x, enemy.y);
        audio?.playBossAttack("slam");
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return;
    }

    if (enemy.aiState === "charge_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "charging";
        enemy.stateTimer = cfg.chargeDuration;
        enemy.trailAccum = 0;
        audio?.playBossAttack("charge");
      }
      return;
    }

    if (enemy.aiState === "charging") {
      const chargeSlow = 1 - (1 - speedMult) * 0.5;
      enemy.x += enemy.chargeDirX * cfg.chargeSpeed * chargeSlow * dt;
      enemy.y += enemy.chargeDirY * cfg.chargeSpeed * chargeSlow * dt;
      enemy.stateTimer -= dt;
      enemy.trailAccum += dt;

      if (enemy.trailAccum >= 0.055) {
        enemy.trailAccum = 0;
        particles?.spawnBossChargeTrail(enemy.x, enemy.y);
      }

      if (enemy.stateTimer <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return;
    }

    if (enemy.aiState === "volley_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        const frontCount = cfg.volleyFanCount || 5;
        const spread = cfg.volleySpread || 0.18;
        for (let k = 0; k < frontCount; k++) {
          const offset = (k - (frontCount - 1) / 2) * spread;
          const a = enemy.volleyAngle + offset;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.volleySpeed,
            cfg.volleyRange,
            cfg.volleyDamage || 1
          );
        }
        const backCount = Math.max(3, frontCount - 2);
        for (let k = 0; k < backCount; k++) {
          const offset = (k - (backCount - 1) / 2) * (spread * 1.1);
          const a = enemy.volleyAngle + offset;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.volleySpeed * 0.76,
            cfg.volleyRange,
            cfg.volleyDamage || 1
          );
        }
        audio?.playBossAttack("volley");
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return;
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.28 * dt;
      enemy.y += ny * moveSpd * 0.28 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = cfg.attackCooldown;
      }
    }
  }

  updateBoss(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    if (enemy.bossArchetype === "vortex") {
      return this.updateBossVortex(enemy, dt, dx, dy, dist, speedMult, particles, audio);
    }
    if (enemy.bossArchetype === "colossus") {
      this.updateBossColossus(enemy, dt, dx, dy, dist, speedMult, particles, audio);
      return { pullX: 0, pullY: 0 };
    }
    this.updateBossWarden(enemy, dt, dx, dy, dist, speedMult, particles, audio);
    return { pullX: 0, pullY: 0 };
  }

  updateProjectiles(dt, playerX, playerY) {
    const activeR = this.activeRadius;
    const activeSafeSq = (activeR - 1e-6) * (activeR - 1e-6);
    const projs = this.projectiles;

    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      const stepX = p.vx * dt;
      const stepY = p.vy * dt;
      p.x += stepX;
      p.y += stepY;
      p.traveled += Math.hypot(stepX, stepY);

      if (p.traveled >= p.maxRange) {
        projs.splice(i, 1);
        continue;
      }

      const pdx = p.x - playerX;
      const pdy = p.y - playerY;
      if (pdx * pdx + pdy * pdy > activeSafeSq && Math.hypot(pdx, pdy) > activeR) {
        projs.splice(i, 1);
      }
    }
  }

  updateHazardRings(dt, playerX, playerY) {
    for (let i = this.hazardRings.length - 1; i >= 0; i--) {
      const r = this.hazardRings[i];
      r.radius += r.speed * dt;
      if (
        r.radius >= r.maxRadius ||
        Math.hypot(r.x - playerX, r.y - playerY) > this.activeRadius
      ) {
        this.hazardRings.splice(i, 1);
      }
    }
  }

  update(dt, playerX, playerY, cols, rows, particles = null, audio = null) {
    this.animTime += dt;
    if (this.shooterGlobalCooldown > 0) {
      this.shooterGlobalCooldown = Math.max(0, this.shooterGlobalCooldown - dt);
    }
    let playerPullX = 0;
    let playerPullY = 0;

    const list = this.list;
    let activeShooterWindups = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i].type === "shooter" && list[i].windupTimer > 0) {
        activeShooterWindups += 1;
      }
    }
    const activeR = this.activeRadius;
    const activeSafeSq = (activeR - 1e-6) * (activeR - 1e-6);

    for (let i = 0; i < list.length; i++) {
      const enemy = list[i];
      if (enemy.hitFlashTimer > 0) {
        enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      }
      if (enemy.spawnAnimTimer > 0) {
        enemy.spawnAnimTimer = Math.max(0, enemy.spawnAnimTimer - dt);
      }
      if (enemy.isBoss && enemy.dpsBucket > 0) {
        const vulnMult =
          enemy.aiState === "stunned" ? enemy.cfg?.shieldStunDamageMult ?? 1.5 : 1;
        const softRate =
          Math.max(1, enemy.maxHp || 1) * (ENEMY_CONFIG.bossDpsSoftCapRate || 0.068) * vulnMult;
        enemy.dpsBucket = Math.max(0, enemy.dpsBucket - softRate * dt);
      }
      if (enemy.slowTimer > 0) {
        enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
        if (enemy.slowTimer <= 0) {
          enemy.slowFactor = 0;
        }
      }

      if (enemy.type === "shield_pylon") {
        const owner = enemy.ownerBossId ? this.findBossById(enemy.ownerBossId) : null;
        if (owner) {
          const bdx = owner.x - enemy.x;
          const bdy = owner.y - enemy.y;
          const bDist = Math.hypot(bdx, bdy);
          const maxTether = 22.0;
          if (bDist > maxTether) {
            const pull = Math.min(bDist - maxTether, (owner.speed || 2.6) * 2.2 * dt);
            enemy.x += (bdx / bDist) * pull;
            enemy.y += (bdy / bDist) * pull;
          }
        }
        continue;
      }

      const dx = playerX - enemy.x;
      const dy = playerY - enemy.y;
      if (!enemy.isBoss && dx * dx + dy * dy > activeSafeSq) {
        if (Math.hypot(dx, dy) > activeR) continue;
      }

      const dist = Math.hypot(dx, dy);
      const speedMult = this.getSpeedMult(enemy);

      if (enemy.isBoss) {
        if (particles && enemy.hp > 0) {
          const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
          const mask = enemy.vfxThresholdsHit || 0;
          if (hpRatio <= 0.75 && !(mask & 1)) {
            enemy.vfxThresholdsHit = mask | 1;
            particles.spawnBossThresholdPulse(enemy.x, enemy.y, 0.75, enemy.vfxRamp || "ember_amber");
          } else if (hpRatio <= 0.5 && !(mask & 2)) {
            enemy.vfxThresholdsHit = mask | 2;
            particles.spawnBossThresholdPulse(enemy.x, enemy.y, 0.5, enemy.vfxRamp || "sakura_spark");
          } else if (hpRatio <= 0.25 && !(mask & 4)) {
            enemy.vfxThresholdsHit = mask | 4;
            particles.spawnBossThresholdPulse(enemy.x, enemy.y, 0.25, "bismuth_prism");
          }
        }
        const res = this.updateBoss(enemy, dt, dx, dy, dist, speedMult, particles, audio);
        if (res) {
          playerPullX += res.pullX;
          playerPullY += res.pullY;
        }
      } else if (enemy.type === "shooter") {
        if (this.updateShooter(enemy, dt, dx, dy, dist, speedMult, audio, activeShooterWindups)) {
          activeShooterWindups += 1;
          this.shooterGlobalCooldown = ENEMY_CONFIG.shooterStaggerCooldown ?? 0.38;
        }
      } else if (enemy.type === "charger") {
        this.updateCharger(enemy, dt, dx, dy, dist, speedMult, particles, audio);
      } else if (dist > 0.001) {
        enemy.x += (dx / dist) * enemy.speed * speedMult * dt;
        enemy.y += (dy / dist) * enemy.speed * speedMult * dt;
      }
    }

    this.applySeparation(dt, playerX, playerY);
    this.keepBossClearance();
    this.updateProjectiles(dt, playerX, playerY);
    this.updateHazardRings(dt, playerX, playerY);
    this.pruneDistantEnemies(playerX, playerY);

    return { playerPullX, playerPullY };
  }

  drawBossIndicator(grid, sx, sy) {
    const minY = 3;
    const maxY = grid.rows - 2;
    const minX = 1;
    const maxX = grid.cols - 2;

    if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return;

    const ix = Math.max(minX, Math.min(maxX, Math.round(sx)));
    const iy = Math.max(minY, Math.min(maxY, Math.round(sy)));

    const dx = sx - grid.cols / 2;
    const dy = sy - grid.rows / 2;
    let arrow = "▲";
    if (Math.abs(dx) > Math.abs(dy)) {
      arrow = dx > 0 ? "►" : "◄";
    } else {
      arrow = dy > 0 ? "▼" : "▲";
    }

    const color =
      Math.floor(this.animTime * 8) % 2 === 0
        ? PALETTE.dangerWarning
        : PALETTE.dangerOrange;

    grid.setCell(ix, iy, arrow, color, 9, PALETTE.bossBg, true);
  }

  drawPylonIndicator(grid, sx, sy) {
    const minY = 3;
    const maxY = grid.rows - 2;
    const minX = 1;
    const maxX = grid.cols - 2;

    if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return;

    const ix = Math.max(minX, Math.min(maxX, Math.round(sx)));
    const iy = Math.max(minY, Math.min(maxY, Math.round(sy)));
    const color =
      Math.floor(this.animTime * 8) % 2 === 0
        ? PALETTE.goldBright
        : PALETTE.dangerOrange;
    grid.setCell(ix, iy, "╫", color, 8, PALETTE.eliteBg, true);
  }

  drawWarningLine(grid, sx, sy, dirX, dirY, startStep, endStep, color) {
    for (let step = startStep; step <= endStep; step++) {
      const lx = sx + dirX * step;
      const ly = sy + dirY * step;
      const ch = step % 3 === 0 ? "!" : "·";
      grid.setCell(lx, ly, ch, color, 5);
    }
  }

  draw(grid, camX, camY) {
    const cols = grid.cols;
    const rows = grid.rows;
    const centerX = Math.floor(cols / 2);
    const centerY = Math.floor(rows / 2);
    const warnColor =
      Math.floor(this.animTime * 16) % 2 === 0
        ? PALETTE.dangerWarning
        : PALETTE.dangerOrange;

    // 1. Laajenevat aukolliset vaararenkaat (Ydinkolossi)
    for (const r of this.hazardRings) {
      const rx = centerX + (r.x - camX);
      const ry = centerY + (r.y - camY);
      if (
        rx + r.radius < -2 ||
        rx - r.radius > cols + 2 ||
        ry + r.radius < -2 ||
        ry - r.radius > rows + 2
      ) {
        continue;
      }

      const steps = Math.max(24, Math.ceil(2 * Math.PI * r.radius * 2.2));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        if (Math.abs(normalizeAngleDiff(a, r.gapAngle)) <= r.gapHalfAngle) {
          continue;
        }
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const ch = s % 2 === 0 ? "▓" : "▒";
        grid.setCell(
          rx + cosA * r.radius,
          ry + sinA * r.radius,
          ch,
          warnColor,
          7,
          PALETTE.hazardZoneHotBg,
          true
        );

        if (r.radius > 2.6 && s % 2 === 0) {
          const ir = r.radius - 1.0;
          grid.setCell(rx + cosA * ir, ry + sinA * ir, "░", PALETTE.dangerRed, 5);
        }
      }
    }

    // 2. Viholliset ja telegrafointivaroitukset (viewport culling tavallisille vihollisille)
    const list = this.list;
    const tetherPhase = Math.floor(this.animTime * 10);
    for (let i = 0; i < list.length; i++) {
      const enemy = list[i];
      const sx = centerX + (enemy.x - camX);
      const sy = centerY + (enemy.y - camY);

      if (enemy.type === "shield_pylon") {
        const owner = enemy.ownerBossId ? this.findBossById(enemy.ownerBossId) : null;
        if (owner) {
          const bx = centerX + (owner.x - camX);
          const by = centerY + (owner.y - camY);
          const tdx = bx - sx;
          const tdy = by - sy;
          const tLen = Math.hypot(tdx, tdy);
          const tSteps = Math.max(3, Math.ceil(tLen));
          for (let s = 1; s < tSteps; s++) {
            const frac = s / tSteps;
            const lx = sx + tdx * frac;
            const ly = sy + tdy * frac;
            if (lx < -1 || lx >= cols + 1 || ly < -1 || ly >= rows + 1) continue;
            const pulse = (((s - tetherPhase) % 3) + 3) % 3 === 0;
            grid.setCell(
              lx,
              ly,
              pulse ? "◦" : "·",
              pulse ? PALETTE.goldBright : PALETTE.dangerOrange,
              3
            );
          }
        }
        const pylonColor = this.getEnemyColor(enemy);
        if (sx >= -2 && sx < cols + 2 && sy >= -2 && sy < rows + 2) {
          const sparkColor =
            Math.floor(this.animTime * 6) % 2 === 0
              ? PALETTE.goldBright
              : PALETTE.dangerOrange;
          grid.setCell(sx - 1, sy, ":", sparkColor, 5);
          grid.setCell(sx + 1, sy, ":", sparkColor, 5);
          grid.setCell(sx, sy, enemy.ch || "╫", pylonColor, 7, PALETTE.eliteBg, true);
        }
        this.drawPylonIndicator(grid, sx, sy);
        continue;
      }

      if (!enemy.isBoss) {
        const pad = enemy.type === "charger" && enemy.aiState === "charge_windup" ? 8 : 3;
        if (sx < -pad || sx >= cols + pad || sy < -pad || sy >= rows + pad) {
          continue;
        }
      }

      const color = this.getEnemyColor(enemy);

      if (enemy.type === "charger" && enemy.aiState === "charge_windup") {
        this.drawWarningLine(grid, sx, sy, enemy.chargeDirX, enemy.chargeDirY, 1, 6, warnColor);
      }

      if (enemy.isBoss) {
        if (enemy.aiState === "charge_windup") {
          this.drawWarningLine(grid, sx, sy, enemy.chargeDirX, enemy.chargeDirY, 2, 11, warnColor);
        } else if (enemy.aiState === "pulse_windup") {
          const arms = enemy.cfg?.crossArms || 6;
          for (let arm = 0; arm < arms; arm++) {
            const a = enemy.crossAngle + (arm * Math.PI * 2) / arms;
            this.drawWarningLine(grid, sx, sy, Math.cos(a), Math.sin(a), 2, 12, warnColor);
          }
        } else if (enemy.aiState === "slam_windup") {
          const previewR = 3.2;
          const steps = 28;
          for (let s = 0; s < steps; s++) {
            const a = (s / steps) * Math.PI * 2;
            if (Math.abs(normalizeAngleDiff(a, enemy.slamGapAngle)) <= enemy.cfg.slamGapHalfAngle) {
              continue;
            }
            grid.setCell(
              sx + Math.cos(a) * previewR,
              sy + Math.sin(a) * previewR,
              s % 2 === 0 ? "!" : "·",
              warnColor,
              5
            );
          }
        } else if (enemy.aiState === "volley_windup") {
          const spread = (enemy.cfg.volleySpread || 0.18) * 2;
          for (let k = -1; k <= 1; k++) {
            const a = enemy.volleyAngle + k * spread;
            this.drawWarningLine(grid, sx, sy, Math.cos(a), Math.sin(a), 2, 9, warnColor);
          }
        }
      }

      if (enemy.glyphs) {
        let glyphRows = enemy.glyphs;
        if (enemy.isBoss) {
          if (enemy.aiState === "stunned" && enemy.cfg?.stunnedGlyphs) {
            glyphRows = enemy.cfg.stunnedGlyphs;
          } else if (enemy.shieldActive && enemy.cfg?.shieldGlyphs) {
            glyphRows = enemy.cfg.shieldGlyphs;
          } else if (enemy.windupGlyphs && this.isWindupState(enemy)) {
            glyphRows = enemy.windupGlyphs;
          }
        }

        if (enemy.isBoss && enemy.shieldActive) {
          const shieldArcColor =
            Math.floor(this.animTime * 8) % 2 === 0
              ? PALETTE.goldBright
              : PALETTE.dangerOrange;
          grid.setCell(sx - 2, sy, "(", shieldArcColor, 5);
          grid.setCell(sx + 2, sy, ")", shieldArcColor, 5);
          grid.setCell(sx, sy - 2, "─", shieldArcColor, 5);
          grid.setCell(sx, sy + 2, "─", shieldArcColor, 5);
        }
        const h = glyphRows.length;
        const w = glyphRows[0].length;
        const startX = Math.round(sx - (w - 1) / 2);
        const startY = Math.round(sy - (h - 1) / 2);

        const bossEnraged =
          enemy.isBoss &&
          enemy.hp / Math.max(1, enemy.maxHp) <= 0.25 &&
          Math.floor(this.animTime * 10) % 2 === 0;
        const multiBg = enemy.isBoss
          ? bossEnraged
            ? PALETTE.hazardZoneHotBg
            : PALETTE.bossBg
          : enemy.isElite
            ? PALETTE.eliteBg
            : null;
        const isSpawningMulti = enemy.spawnAnimTimer > 0.14;
        for (let cy = 0; cy < h; cy++) {
          for (let cx = 0; cx < w; cx++) {
            const ch = glyphRows[cy][cx];
            if (ch !== " ") {
              const drawCh = isSpawningMulti ? ((cx + cy) % 2 === 0 ? "◌" : "+") : ch;
              grid.setCell(startX + cx, startY + cy, drawCh, color, 6, multiBg, true);
            }
          }
        }
      } else {
        let ch = enemy.ch;
        let isWindup = false;
        if (enemy.spawnAnimTimer > 0.12) {
          ch = enemy.isElite ? "✦" : "◌";
          isWindup = true;
        } else if (enemy.type === "charger") {
          if (enemy.aiState === "charge_windup" && enemy.windupCh) {
            ch = enemy.windupCh;
            isWindup = true;
          } else if (enemy.aiState === "charging" && enemy.chargeCh) {
            ch = enemy.chargeCh;
            isWindup = true;
          }
        } else if (enemy.windupCh && enemy.windupTimer > 0) {
          ch = enemy.windupCh;
          isWindup = true;
        }
        const unitBg = enemy.isElite ? PALETTE.eliteBg : null;
        const unitBold = Boolean(enemy.isElite || isWindup || enemy.spawnAnimTimer > 0);
        grid.setCell(sx, sy, ch, color, 6, unitBg, unitBold);
      }

      if (enemy.isBoss) {
        this.drawBossIndicator(grid, sx, sy);
      }
    }

    // 3. Vihollisammukset (viewport culling)
    const altPhase = Math.floor(this.animTime * 12) % 2 === 0;
    const projColor = altPhase ? PALETTE.enemyProjectile : PALETTE.enemyProjectileAlt;
    const projs = this.projectiles;

    for (let i = 0; i < projs.length; i++) {
      const p = projs[i];
      const sx = centerX + (p.x - camX);
      const sy = centerY + (p.y - camY);
      if (sx < -1 || sx >= cols + 1 || sy < -1 || sy >= rows + 1) continue;
      grid.setCell(sx, sy, p.ch, projColor, 9, PALETTE.enemyProjBg, true);
    }
  }
}