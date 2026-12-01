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
    this.hazardZones = [];
    this.nextId = 1;
    this.animTime = 0;

    this.maxEnemies = ENEMY_CONFIG.maxEnemies;
    this.separationRadius = ENEMY_CONFIG.separationRadius;
    this.separationStrength = ENEMY_CONFIG.separationStrength;
    this.minSpawnPlayerDist = ENEMY_CONFIG.minSpawnPlayerDist;
    this.minSpawnEnemyDist = ENEMY_CONFIG.minSpawnEnemyDist;
    this.spawnPadding = ENEMY_CONFIG.spawnPadding;
    this.activeRadius = ENEMY_CONFIG.activeRadius;
    this.despawnRadius = ENEMY_CONFIG.despawnRadius;
  }

  reset() {
    this.list = [];
    this.projectiles = [];
    this.hazardRings = [];
    this.hazardZones = [];
    this.nextId = 1;
    this.animTime = 0;
  }

  getActiveBoss() {
    for (const e of this.list) {
      if (e.isBoss) return e;
    }
    return null;
  }

  canSpawnAt(x, y, playerX, playerY, minEnemyDist = this.minSpawnEnemyDist, avoidBoss = false) {
    if (Math.hypot(x - playerX, y - playerY) < this.minSpawnPlayerDist) {
      return false;
    }
    for (const enemy of this.list) {
      const needed = minEnemyDist + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
      if (Math.hypot(x - enemy.x, y - enemy.y) < needed) {
        return false;
      }
      if (avoidBoss && enemy.isBoss) {
        const minBossDist = (enemy.hitRadius || 1.65) + (enemy.cfg?.escortClearRadius || 3.4) + 2.0;
        if (Math.hypot(x - enemy.x, y - enemy.y) < minBossDist) {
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
      enemy.aiState = "chase"; // "chase" | "charge_windup" | "charging" | "recover"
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
    const halfW = Math.max(8, cols / 2) + this.spawnPadding + extraPad;
    const halfH = Math.max(8, rows / 2) + this.spawnPadding + extraPad;
    const edge = Math.floor(Math.random() * 4);

    if (edge === 0) {
      return { x: playerX + (Math.random() * 2 - 1) * halfW, y: playerY - halfH };
    }
    if (edge === 1) {
      return { x: playerX + halfW, y: playerY + (Math.random() * 2 - 1) * halfH };
    }
    if (edge === 2) {
      return { x: playerX + (Math.random() * 2 - 1) * halfW, y: playerY + halfH };
    }
    return { x: playerX - halfW, y: playerY + (Math.random() * 2 - 1) * halfH };
  }

  spawnAroundPlayer(
    cols,
    rows,
    playerX,
    playerY,
    typeId = "swarmer",
    hpScale = 1,
    avoidBoss = false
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

      this.list.push(this.createEnemy(base, pos.x, pos.y, hpScale));
      return true;
    }

    return false;
  }

  // Spawnaa yksittäisen vihollisen näkyvälle etäisyydelle (käytössä mm. survivorDebugissa)
  spawnNearPlayer(playerX, playerY, typeId = "swarmer", dist = 9.5, hpScale = 1, angle = null) {
    const base = ENEMY_TYPES[typeId];
    if (!base) return null;

    const a = angle !== null ? angle : Math.random() * Math.PI * 2;
    const x = playerX + Math.cos(a) * dist;
    const y = playerY + Math.sin(a) * dist;
    const enemy = this.createEnemy(base, x, y, hpScale);
    this.list.push(enemy);
    return enemy;
  }

  spawnBoss(cols, rows, playerX, playerY, typeId = "boss_warden", hpScale = 1) {
    const base = ENEMY_TYPES[typeId] || ENEMY_TYPES.boss_warden;
    const pos = this.pickEdgeSpawnPos(cols, rows, playerX, playerY, 0.5);
    const boss = this.createEnemy(base, pos.x, pos.y, hpScale);
    this.list.push(boss);
    return boss;
  }

  // Jakaa Jakautujan (splitter) kuollessaan 2–3 nopeaksi Sirpaleeksi (shard)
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
      // Sallitaan pieni jousto katon yli, jotta jakautuminen tapahtuu aina luotettavasti
      if (this.list.length >= this.maxEnemies + 8) break;
      const a = baseAngle + (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const sx = deadEnemy.x + Math.cos(a) * spread;
      const sy = deadEnemy.y + Math.sin(a) * spread;
      const child = this.createEnemy(childBase, sx, sy, childScale);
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

  spawnHazardZone(
    x,
    y,
    {
      radius = 2.15,
      windupDuration = 1.25,
      activeDuration = 0.24,
      damagePct = 0.35,
      minDamage = 2,
      isBossStrike = false,
    } = {}
  ) {
    if (this.hazardZones.length >= 8) {
      this.hazardZones.shift();
    }
    this.hazardZones.push({
      x,
      y,
      radius,
      state: "windup", // "windup" | "active"
      timer: windupDuration,
      windupDuration,
      activeDuration,
      damagePct,
      minDamage,
      isBossStrike,
      hitPlayer: false,
    });
  }

  damageEnemy(index, amount, knockbackX = 0, knockbackY = 0) {
    const enemy = this.list[index];
    if (!enemy) return null;

    let applied = amount;
    if (enemy.isBoss && applied > 0) {
      const maxHp = Math.max(1, enemy.maxHp || 1);
      const maxHitPct = ENEMY_CONFIG.bossMaxHitPct || 0;
      if (maxHitPct > 0) {
        applied = Math.min(applied, maxHp * maxHitPct);
      }

      const softRate = maxHp * (ENEMY_CONFIG.bossDpsSoftCapRate || 0);
      if (softRate > 0) {
        const bucketMax = maxHp * (ENEMY_CONFIG.bossDpsBucketMax || 0.04);
        const excessMult = ENEMY_CONFIG.bossDpsExcessMult ?? 0.14;
        const freeSpace = Math.max(0, bucketMax - (enemy.dpsBucket || 0));
        const fullPart = Math.min(applied, freeSpace);
        const excessPart = Math.max(0, applied - fullPart);
        applied = Math.max(1, fullPart + excessPart * excessMult);
        enemy.dpsBucket = Math.min(bucketMax, (enemy.dpsBucket || 0) + applied);
      }
    }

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
    this.hazardZones = [];
  }

  // Pitää tavalliset viholliset kaikkien aktiivisten pomojen suojavyöhykkeen ulkopuolella
  keepBossClearance() {
    for (const boss of this.list) {
      if (!boss.isBoss) continue;
      const clearRadius = (boss.hitRadius || 1.65) + (boss.cfg?.escortClearRadius || 3.4);

      for (const e of this.list) {
        if (e.id === boss.id || e.isBoss) continue;
        const dx = e.x - boss.x;
        const dy = e.y - boss.y;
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
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (e.isBoss) continue;
      const dist = Math.hypot(e.x - playerX, e.y - playerY);
      if (dist > this.despawnRadius) {
        this.list.splice(i, 1);
      }
    }
  }

  applySeparation(dt, playerX, playerY) {
    const count = this.list.length;
    if (count < 2) return;

    const bucketSize = 3.2;
    const buckets = new Map();
    const activeIndices = [];

    for (let i = 0; i < count; i++) {
      const e = this.list[i];
      if (!e.isBoss && Math.hypot(e.x - playerX, e.y - playerY) > this.activeRadius) {
        continue;
      }
      activeIndices.push(i);
      const bx = Math.floor(e.x / bucketSize);
      const by = Math.floor(e.y / bucketSize);
      const key = `${bx},${by}`;
      let arr = buckets.get(key);
      if (!arr) {
        arr = [];
        buckets.set(key, arr);
      }
      arr.push(i);
    }

    const pushX = new Float32Array(count);
    const pushY = new Float32Array(count);

    for (const i of activeIndices) {
      const a = this.list[i];
      const bx = Math.floor(a.x / bucketSize);
      const by = Math.floor(a.y / bucketSize);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const neighborIndices = buckets.get(`${bx + ox},${by + oy}`);
          if (!neighborIndices) continue;

          for (const j of neighborIndices) {
            if (j <= i) continue;
            const b = this.list[j];

            const pairR =
              this.separationRadius +
              Math.max(0, a.hitRadius - 0.55) +
              Math.max(0, b.hitRadius - 0.55);

            let dx = a.x - b.x;
            let dy = a.y - b.y;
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
              const force = overlap * this.separationStrength * dt;

              const massA = a.size * a.size * (a.isBoss ? 4 : 1);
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

    for (const i of activeIndices) {
      const e = this.list[i];
      e.x += pushX[i];
      e.y += pushY[i];
    }
  }

  updateShooter(enemy, dt, dx, dy, dist, speedMult, audio) {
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
      return;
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
    if (enemy.shootTimer <= 0 && dist <= cfg.shootRange) {
      enemy.windupTimer = cfg.windupDuration;
    }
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
        enemy.attackTimer = cfg.attackCooldown;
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
      const catchup = dist > 14 ? 1.75 : 1.0;
      enemy.x += nx * moveSpd * catchup * dt;
      enemy.y += ny * moveSpd * catchup * dt;

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 24) {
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
      enemy.x += nx * moveSpd * 0.2 * dt;
      enemy.y += ny * moveSpd * 0.2 * dt;
      enemy.spiralWaveTimer -= dt;

      if (enemy.spiralWaveTimer <= 0 && enemy.spiralWavesLeft > 0) {
        const count = cfg.spiralCount || 6;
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
        enemy.radialSpin += (Math.PI / count) * 0.7;
        enemy.spiralWavesLeft -= 1;
        enemy.spiralWaveTimer = cfg.spiralWaveInterval || 0.26;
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

      // Imupulssi aktivoituu varoituksen lopussa (pehmeä imu, jota vastaan voi juosta)
      if (enemy.stateTimer <= 0.45) {
        if (!enemy.pullTriggered) {
          enemy.pullTriggered = true;
          particles?.spawnBossPullPulse(enemy.x, enemy.y, Math.min(11.5, cfg.pullRadius * 0.8));
        }
        if (dist <= cfg.pullRadius && dist > enemy.hitRadius + 1.5) {
          pullX = -nx * cfg.pullStrength * dt;
          pullY = -ny * cfg.pullStrength * dt;
        }
      }

      if (enemy.stateTimer <= 0) {
        // 4-suuntainen risteävä energiakuvio (3 porrastettua ammusta per haara)
        const speedMults = [0.78, 1.0, 1.22];
        for (let arm = 0; arm < 4; arm++) {
          const a = enemy.crossAngle + (arm * Math.PI) / 2;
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
          // Turva-aukko hieman sivussa pelaajan suunnasta -> vaatii aktiivista väistöä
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
        // Etuviuhka (5) + hieman hitaampi takaviuhka (3) raskaaksi ryöpyksi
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
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const stepX = p.vx * dt;
      const stepY = p.vy * dt;
      p.x += stepX;
      p.y += stepY;
      p.traveled += Math.hypot(stepX, stepY);

      if (
        p.traveled >= p.maxRange ||
        Math.hypot(p.x - playerX, p.y - playerY) > this.activeRadius
      ) {
        this.projectiles.splice(i, 1);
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

  updateHazardZones(dt, playerX, playerY) {
    for (let i = this.hazardZones.length - 1; i >= 0; i--) {
      const z = this.hazardZones[i];
      z.timer -= dt;
      if (z.state === "windup") {
        if (z.timer <= 0) {
          z.state = "active";
          z.timer = z.activeDuration;
        }
      } else if (z.timer <= 0) {
        this.hazardZones.splice(i, 1);
        continue;
      }

      if (Math.hypot(z.x - playerX, z.y - playerY) > this.activeRadius) {
        this.hazardZones.splice(i, 1);
      }
    }
  }

  update(dt, playerX, playerY, cols, rows, particles = null, audio = null) {
    this.animTime += dt;
    let playerPullX = 0;
    let playerPullY = 0;

    for (const enemy of this.list) {
      if (enemy.hitFlashTimer > 0) {
        enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      }
      if (enemy.isBoss && enemy.dpsBucket > 0) {
        const softRate = Math.max(1, enemy.maxHp || 1) * (ENEMY_CONFIG.bossDpsSoftCapRate || 0.068);
        enemy.dpsBucket = Math.max(0, enemy.dpsBucket - softRate * dt);
      }
      if (enemy.slowTimer > 0) {
        enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
        if (enemy.slowTimer <= 0) {
          enemy.slowFactor = 0;
        }
      }

      const dx = playerX - enemy.x;
      const dy = playerY - enemy.y;
      const dist = Math.hypot(dx, dy);

      if (!enemy.isBoss && dist > this.activeRadius) {
        continue;
      }

      const speedMult = this.getSpeedMult(enemy);

      if (enemy.isBoss) {
        const res = this.updateBoss(enemy, dt, dx, dy, dist, speedMult, particles, audio);
        if (res) {
          playerPullX += res.pullX;
          playerPullY += res.pullY;
        }
      } else if (enemy.type === "shooter") {
        this.updateShooter(enemy, dt, dx, dy, dist, speedMult, audio);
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
    this.updateHazardZones(dt, playerX, playerY);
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

    grid.setCell(ix, iy, arrow, color, 9);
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
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);
    const warnColor =
      Math.floor(this.animTime * 16) % 2 === 0
        ? PALETTE.dangerWarning
        : PALETTE.dangerOrange;

    // 0. Sektorilukitukset (telegrafoidut kohdistusiskut)
    for (const z of this.hazardZones) {
      const zx = centerX + (z.x - camX);
      const zy = centerY + (z.y - camY);
      const r = z.radius;

      if (z.state === "windup") {
        const progress = 1 - Math.max(0, z.timer / Math.max(0.05, z.windupDuration));
        const pulseFast = progress > 0.65;
        const zColor =
          Math.floor(this.animTime * (pulseFast ? 20 : 10)) % 2 === 0
            ? PALETTE.dangerWarning
            : PALETTE.dangerOrange;
        const steps = 16;
        for (let s = 0; s < steps; s++) {
          const a = (s / steps) * Math.PI * 2;
          const ch = pulseFast ? (s % 2 === 0 ? "!" : "·") : s % 4 === 0 ? "+" : "·";
          grid.setCell(zx + Math.cos(a) * r, zy + Math.sin(a) * r, ch, zColor, 5);
        }
        grid.setCell(zx, zy, pulseFast ? "×" : "!", zColor, 5);
      } else {
        const rCeil = Math.ceil(r);
        for (let oy = -rCeil; oy <= rCeil; oy++) {
          for (let ox = -rCeil; ox <= rCeil; ox++) {
            const d = Math.hypot(ox, oy);
            if (d > r) continue;
            const ch = d < 0.9 ? "▓" : d < r - 0.6 ? "▒" : "░";
            grid.setCell(zx + ox, zy + oy, ch, warnColor, 7);
          }
        }
      }
    }

    // 1. Laajenevat aukolliset vaararenkaat (Ydinkolossi)
    for (const r of this.hazardRings) {
      const steps = Math.max(24, Math.ceil(2 * Math.PI * r.radius * 2.2));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        if (Math.abs(normalizeAngleDiff(a, r.gapAngle)) <= r.gapHalfAngle) {
          continue;
        }
        const wx = r.x + Math.cos(a) * r.radius;
        const wy = r.y + Math.sin(a) * r.radius;
        const ch = s % 2 === 0 ? "▓" : "▒";
        grid.setCell(centerX + (wx - camX), centerY + (wy - camY), ch, warnColor, 7);

        if (r.radius > 2.6 && s % 2 === 0) {
          const ir = r.radius - 1.0;
          const ix = r.x + Math.cos(a) * ir;
          const iy = r.y + Math.sin(a) * ir;
          grid.setCell(
            centerX + (ix - camX),
            centerY + (iy - camY),
            "░",
            PALETTE.dangerRed,
            5
          );
        }
      }
    }

    // 2. Viholliset ja telegrafointivaroitukset
    for (const enemy of this.list) {
      const sx = centerX + (enemy.x - camX);
      const sy = centerY + (enemy.y - camY);
      const color = this.getEnemyColor(enemy);

      // Rynnijän varoitusviiva
      if (enemy.type === "charger" && enemy.aiState === "charge_windup") {
        this.drawWarningLine(grid, sx, sy, enemy.chargeDirX, enemy.chargeDirY, 1, 6, warnColor);
      }

      // Pomojen telegrafointivaroitukset
      if (enemy.isBoss) {
        if (enemy.aiState === "charge_windup") {
          this.drawWarningLine(grid, sx, sy, enemy.chargeDirX, enemy.chargeDirY, 2, 11, warnColor);
        } else if (enemy.aiState === "pulse_windup") {
          for (let arm = 0; arm < 4; arm++) {
            const a = enemy.crossAngle + (arm * Math.PI) / 2;
            this.drawWarningLine(grid, sx, sy, Math.cos(a), Math.sin(a), 2, 10, warnColor);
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
        const useWindup = enemy.isBoss && enemy.windupGlyphs && this.isWindupState(enemy);
        const rows = useWindup ? enemy.windupGlyphs : enemy.glyphs;
        const h = rows.length;
        const w = rows[0].length;
        const startX = Math.round(sx - (w - 1) / 2);
        const startY = Math.round(sy - (h - 1) / 2);

        for (let cy = 0; cy < h; cy++) {
          for (let cx = 0; cx < w; cx++) {
            const ch = rows[cy][cx];
            if (ch !== " ") {
              grid.setCell(startX + cx, startY + cy, ch, color, 6);
            }
          }
        }
      } else {
        let ch = enemy.ch;
        if (enemy.type === "charger") {
          if (enemy.aiState === "charge_windup" && enemy.windupCh) {
            ch = enemy.windupCh;
          } else if (enemy.aiState === "charging" && enemy.chargeCh) {
            ch = enemy.chargeCh;
          }
        } else if (enemy.windupCh && enemy.windupTimer > 0) {
          ch = enemy.windupCh;
        }
        grid.setCell(sx, sy, ch, color, 6);
      }

      if (enemy.isBoss) {
        this.drawBossIndicator(grid, sx, sy);
      }
    }

    // 3. Vihollisammukset
    const altPhase = Math.floor(this.animTime * 12) % 2 === 0;
    const projColor = altPhase ? PALETTE.enemyProjectile : PALETTE.enemyProjectileAlt;

    for (const p of this.projectiles) {
      const sx = centerX + (p.x - camX);
      const sy = centerY + (p.y - camY);
      grid.setCell(sx, sy, p.ch, projColor, 8);
    }
  }
}