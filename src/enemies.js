import { ENEMY_CONFIG, ENEMY_TYPES, PALETTE } from "./config.js";

export class EnemyManager {
  constructor() {
    this.list = [];
    this.projectiles = [];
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

  createEnemy(base, x, y, hpScale = 1) {
    const scaledHp = Math.round(base.hp * hpScale);
    const enemy = {
      id: this.nextId++,
      type: base.id,
      name: base.name,
      isBoss: Boolean(base.isBoss),
      x,
      y,
      speed: base.speed + Math.random() * (base.speedVariance || 0),
      hp: scaledHp,
      maxHp: scaledHp,
      damage: base.damage,
      xpValue: base.xpValue,
      ch: base.ch || null,
      windupCh: base.windupCh || null,
      glyphs: base.glyphs || null,
      windupGlyphs: base.windupGlyphs || null,
      color: base.color,
      hpTiers: base.hpTiers || PALETTE.enemyHpTiers,
      material: base.material,
      size: base.size || 1,
      hitRadius: base.hitRadius || 0.55,
      knockbackResist: base.knockbackResist || 0,
      slowResist: base.slowResist || 0,
      slowTimer: 0,
      slowFactor: 0,
      hitFlashTimer: 0,
      cfg: base,
    };

    if (base.id === "shooter") {
      enemy.shootTimer = base.shootCooldown * (0.4 + Math.random() * 0.5);
      enemy.windupTimer = 0;
      enemy.strafeDir = Math.random() < 0.5 ? -1 : 1;
    }

    if (base.isBoss) {
      enemy.aiState = "chase"; // "chase" | "radial_windup" | "charge_windup" | "charging" | "recover"
      enemy.stateTimer = 0;
      enemy.attackTimer = 2.4;
      enemy.nextAttack = "radial";
      enemy.radialSpin = 0;
      enemy.chargeDirX = 0;
      enemy.chargeDirY = 0;
      enemy.trailAccum = 0;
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

  spawnBoss(cols, rows, playerX, playerY, typeId = "boss_warden", hpScale = 1) {
    const base = ENEMY_TYPES[typeId] || ENEMY_TYPES.boss_warden;
    const pos = this.pickEdgeSpawnPos(cols, rows, playerX, playerY, 2.0);
    const boss = this.createEnemy(base, pos.x, pos.y, hpScale);
    this.list.push(boss);
    return boss;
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

  damageEnemy(index, amount, knockbackX = 0, knockbackY = 0) {
    const enemy = this.list[index];
    if (!enemy) return null;

    enemy.hp -= amount;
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
  }

  // Pitää tavalliset viholliset suojavyöhykkeen ulkopuolella, jotta pomo ei peity massaan
  keepBossClearance(boss) {
    if (!boss) return;
    const clearRadius = (boss.hitRadius || 1.65) + (boss.cfg?.escortClearRadius || 3.4);

    for (const e of this.list) {
      if (e.id === boss.id) continue;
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

  getEnemyColor(enemy) {
    if (enemy.hitFlashTimer > 0) return PALETTE.hitFlash;

    if (
      (enemy.type === "shooter" && enemy.windupTimer > 0) ||
      (enemy.isBoss &&
        (enemy.aiState === "radial_windup" || enemy.aiState === "charge_windup"))
    ) {
      return Math.floor(this.animTime * 14) % 2 === 0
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

  updateBoss(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.aiState === "chase") {
      const catchup = dist > 26 ? 1.45 : 1.0;
      enemy.x += nx * moveSpd * catchup * dt;
      enemy.y += ny * moveSpd * catchup * dt;

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 23) {
        if (enemy.nextAttack === "radial") {
          enemy.aiState = "radial_windup";
          enemy.stateTimer = cfg.radialWindup;
          enemy.nextAttack = "charge";
        } else {
          enemy.aiState = "charge_windup";
          enemy.stateTimer = cfg.chargeWindup;
          enemy.chargeDirX = nx;
          enemy.chargeDirY = ny;
          enemy.nextAttack = "radial";
        }
        particles?.spawnBossTelegraph(enemy.x, enemy.y);
      }
      return;
    }

    if (enemy.aiState === "radial_windup") {
      enemy.x += nx * moveSpd * 0.25 * dt;
      enemy.y += ny * moveSpd * 0.25 * dt;
      enemy.stateTimer -= dt;

      if (enemy.stateTimer <= 0) {
        const count = cfg.radialCount || 8;
        for (let k = 0; k < count; k++) {
          const angle = enemy.radialSpin + (k / count) * Math.PI * 2;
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
        enemy.radialSpin += Math.PI / count;
        audio?.playBossAttack("radial");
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

  update(dt, playerX, playerY, cols, rows, particles = null, audio = null) {
    this.animTime += dt;

    for (const enemy of this.list) {
      if (enemy.hitFlashTimer > 0) {
        enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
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
        this.updateBoss(enemy, dt, dx, dy, dist, speedMult, particles, audio);
      } else if (enemy.type === "shooter") {
        this.updateShooter(enemy, dt, dx, dy, dist, speedMult, audio);
      } else if (dist > 0.001) {
        enemy.x += (dx / dist) * enemy.speed * speedMult * dt;
        enemy.y += (dy / dist) * enemy.speed * speedMult * dt;
      }
    }

    this.applySeparation(dt, playerX, playerY);
    this.keepBossClearance(this.getActiveBoss());
    this.updateProjectiles(dt, playerX, playerY);
    this.pruneDistantEnemies(playerX, playerY);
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

  draw(grid, camX, camY) {
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);

    for (const enemy of this.list) {
      const sx = centerX + (enemy.x - camX);
      const sy = centerY + (enemy.y - camY);
      const color = this.getEnemyColor(enemy);

      if (enemy.isBoss && enemy.aiState === "charge_windup") {
        const warnColor =
          Math.floor(this.animTime * 16) % 2 === 0
            ? PALETTE.dangerWarning
            : PALETTE.dangerOrange;
        for (let step = 2; step <= 11; step++) {
          const lx = sx + enemy.chargeDirX * step;
          const ly = sy + enemy.chargeDirY * step;
          const ch = step % 3 === 0 ? "!" : "·";
          grid.setCell(lx, ly, ch, warnColor, 5);
        }
      }

      if (enemy.glyphs) {
        const useWindup =
          enemy.isBoss &&
          enemy.windupGlyphs &&
          (enemy.aiState === "radial_windup" || enemy.aiState === "charge_windup");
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
        const ch =
          enemy.windupCh && enemy.windupTimer > 0 ? enemy.windupCh : enemy.ch;
        grid.setCell(sx, sy, ch, color, 6);
      }

      if (enemy.isBoss) {
        this.drawBossIndicator(grid, sx, sy);
      }
    }

    const altPhase = Math.floor(this.animTime * 12) % 2 === 0;
    const projColor = altPhase ? PALETTE.enemyProjectile : PALETTE.enemyProjectileAlt;

    for (const p of this.projectiles) {
      const sx = centerX + (p.x - camX);
      const sy = centerY + (p.y - camY);
      grid.setCell(sx, sy, p.ch, projColor, 8);
    }
  }
}