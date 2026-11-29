import { ENEMY_CONFIG, ENEMY_TYPES, PALETTE } from "./config.js";

export class EnemyManager {
  constructor() {
    this.list = [];
    this.nextId = 1;
    this.spawnTimer = 0;
    this.spawnInterval = ENEMY_CONFIG.spawnInterval;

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
    this.nextId = 1;
    this.spawnTimer = 0;
  }

  canSpawnAt(x, y, playerX, playerY) {
    if (Math.hypot(x - playerX, y - playerY) < this.minSpawnPlayerDist) {
      return false;
    }
    for (const enemy of this.list) {
      if (Math.hypot(x - enemy.x, y - enemy.y) < this.minSpawnEnemyDist) {
        return false;
      }
    }
    return true;
  }

  spawnAroundPlayer(cols, rows, playerX, playerY) {
    if (this.list.length >= this.maxEnemies) {
      return false;
    }

    const base = ENEMY_TYPES.swarmer;
    const halfW = Math.max(8, cols / 2) + this.spawnPadding;
    const halfH = Math.max(8, rows / 2) + this.spawnPadding;

    const attempts = 8;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const edge = Math.floor(Math.random() * 4);
      let x = playerX;
      let y = playerY;

      if (edge === 0) {
        x = playerX + (Math.random() * 2 - 1) * halfW;
        y = playerY - halfH;
      } else if (edge === 1) {
        x = playerX + halfW;
        y = playerY + (Math.random() * 2 - 1) * halfH;
      } else if (edge === 2) {
        x = playerX + (Math.random() * 2 - 1) * halfW;
        y = playerY + halfH;
      } else {
        x = playerX - halfW;
        y = playerY + (Math.random() * 2 - 1) * halfH;
      }

      if (attempt < attempts - 1 && !this.canSpawnAt(x, y, playerX, playerY)) {
        continue;
      }

      this.list.push({
        id: this.nextId++,
        type: base.id,
        x,
        y,
        speed: base.speed + Math.random() * base.speedVariance,
        hp: base.hp,
        maxHp: base.hp,
        damage: base.damage,
        xpValue: base.xpValue,
        ch: base.ch,
        color: base.color,
        material: base.material,
        size: base.size,
        hitFlashTimer: 0,
      });
      return true;
    }

    return false;
  }

  damageEnemy(index, amount, knockbackX = 0, knockbackY = 0) {
    const enemy = this.list[index];
    if (!enemy) return null;

    enemy.hp -= amount;
    enemy.hitFlashTimer = ENEMY_CONFIG.hitFlashDuration;
    enemy.x += knockbackX;
    enemy.y += knockbackY;

    if (enemy.hp <= 0) {
      this.list.splice(index, 1);
      return enemy;
    }
    return null;
  }

  // Työntää aivan pelaajan ympärillä olevat viholliset kauemmas Revive-hetkellä
  pushEnemiesAway(x, y, radius, pushDist) {
    for (const enemy of this.list) {
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist < radius) {
        const angle = dist > 0.001 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
        const move = Math.max(pushDist, radius - dist + 1.5);
        enemy.x += Math.cos(angle) * move;
        enemy.y += Math.sin(angle) * move;
      }
    }
  }

  // Haalistaa vihollisen punaista väriä 4 portaassa HP-prosentin laskiessa (100% / 75% / 50% / 25%)
  getEnemyColor(enemy) {
    if (enemy.hitFlashTimer > 0) return PALETTE.hitFlash;
    const tiers = PALETTE.enemyHpTiers;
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
      const dist = Math.hypot(e.x - playerX, e.y - playerY);
      if (dist > this.despawnRadius) {
        this.list.splice(i, 1);
      }
    }
  }

  applySeparation(dt, playerX, playerY) {
    const count = this.list.length;
    if (count < 2) return;

    const r = this.separationRadius;
    const bucketSize = Math.max(1.0, r);
    const buckets = new Map();
    const activeIndices = [];

    for (let i = 0; i < count; i++) {
      const e = this.list[i];
      if (Math.hypot(e.x - playerX, e.y - playerY) > this.activeRadius) {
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

            let dx = a.x - b.x;
            let dy = a.y - b.y;
            let dist = Math.hypot(dx, dy);

            if (dist < r) {
              if (dist < 0.0001) {
                const angle = (i * 2.39996) % (Math.PI * 2);
                dx = Math.cos(angle);
                dy = Math.sin(angle);
                dist = 0.0001;
              }

              const overlap = (r - dist) / r;
              const nx = dx / dist;
              const ny = dy / dist;
              const force = overlap * this.separationStrength * dt;

              pushX[i] += nx * force;
              pushY[i] += ny * force;
              pushX[j] -= nx * force;
              pushY[j] -= ny * force;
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

  update(dt, playerX, playerY, cols, rows) {
    this.spawnTimer += dt;
    if (this.spawnTimer >= this.spawnInterval) {
      this.spawnTimer = 0;
      this.spawnAroundPlayer(cols, rows, playerX, playerY);
    }

    for (const enemy of this.list) {
      if (enemy.hitFlashTimer > 0) {
        enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      }

      const dx = playerX - enemy.x;
      const dy = playerY - enemy.y;
      const dist = Math.hypot(dx, dy);

      if (dist > this.activeRadius) {
        continue;
      }

      if (dist > 0.001) {
        enemy.x += (dx / dist) * enemy.speed * dt;
        enemy.y += (dy / dist) * enemy.speed * dt;
      }
    }

    this.applySeparation(dt, playerX, playerY);
    this.pruneDistantEnemies(playerX, playerY);
  }

  draw(grid, camX, camY) {
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);

    for (const enemy of this.list) {
      const sx = centerX + (enemy.x - camX);
      const sy = centerY + (enemy.y - camY);
      const color = this.getEnemyColor(enemy);
      // Prioriteetti 6: esineiden (4) ja jäljen (2) päällä, pelaajan (@, 10) alla
      grid.setCell(sx, sy, enemy.ch, color, 6);
    }
  }
}