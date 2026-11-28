import { WEAPONS } from "./config.js";

export class AutoWeapon {
  constructor(weaponId = "pulse") {
    this.weaponId = weaponId;
    this.config = WEAPONS[weaponId];
    this.reset();
  }

  reset() {
    this.projectiles = [];
    this.fireTimer = 0;
    this.kills = 0;
    this.damageMultiplier = 1;
    this.setLevel(1);
  }

  setLevel(level) {
    const clamped = Math.max(1, Math.min(this.config.maxLevel, level));
    this.level = clamped;
    this.stats = this.config.levels[clamped - 1];
  }

  setDamageMultiplier(mult) {
    this.damageMultiplier = Math.max(0.1, mult);
  }

  getFireInterval() {
    return 1 / Math.max(0.1, this.stats.fireRate);
  }

  findNearestEnemy(fromX, fromY, enemies) {
    let nearest = null;
    let bestDist = Infinity;

    for (const enemy of enemies) {
      const dist = Math.hypot(enemy.x - fromX, enemy.y - fromY);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = enemy;
      }
    }
    return nearest;
  }

  fireAt(fromX, fromY, target) {
    const dx = target.x - fromX;
    const dy = target.y - fromY;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return;

    const s = this.stats;
    const baseAngle = Math.atan2(dy, dx);
    const count = s.count;
    const spreadStep = 0.2; // ~11.5 asteen viuhka, kun count > 1

    for (let k = 0; k < count; k++) {
      const offset = (k - (count - 1) / 2) * spreadStep;
      const angle = baseAngle + offset;
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);

      this.projectiles.push({
        x: fromX,
        y: fromY,
        dirX,
        dirY,
        vx: dirX * s.speed,
        vy: dirY * s.speed,
        traveled: 0,
        maxRange: s.range,
        damage: s.damage * this.damageMultiplier,
        area: s.area,
        pierceLeft: s.pierce,
        knockback: s.knockback,
        hitIds: new Set(),
        ch: s.ch,
        color: s.color,
        tailCh: s.tailCh,
        tailColor: s.tailColor,
        tailLength: s.tailLength,
        auraCh: s.auraCh,
        auraColor: s.auraColor,
        history: [],
      });
    }
  }

  update(dt, playerX, playerY, enemyManager) {
    const enemies = enemyManager.list;
    const killedEnemies = [];

    this.fireTimer += dt;
    if (this.fireTimer >= this.getFireInterval() && enemies.length > 0) {
      const target = this.findNearestEnemy(playerX, playerY, enemies);
      // Ammutaan, kun lähin vihollinen on järkevällä etäisyydellä
      if (target && Math.hypot(target.x - playerX, target.y - playerY) <= this.stats.range + 6) {
        this.fireTimer = 0;
        this.fireAt(playerX, playerY, target);
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const b = this.projectiles[i];

      if (b.tailLength > 0) {
        b.history.unshift({ x: b.x, y: b.y });
        if (b.history.length > b.tailLength) {
          b.history.pop();
        }
      }

      const stepX = b.vx * dt;
      const stepY = b.vy * dt;
      b.x += stepX;
      b.y += stepY;
      b.traveled += Math.hypot(stepX, stepY);

      if (b.traveled >= b.maxRange) {
        this.projectiles.splice(i, 1);
        continue;
      }

      let spent = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (b.hitIds.has(enemy.id)) continue;

        const dist = Math.hypot(enemy.x - b.x, enemy.y - b.y);
        if (dist <= b.area) {
          b.hitIds.add(enemy.id);

          const killed = enemyManager.damageEnemy(
            j,
            b.damage,
            b.dirX * b.knockback,
            b.dirY * b.knockback
          );

          if (killed) {
            this.kills += 1;
            killedEnemies.push(killed);
          }

          if (b.pierceLeft > 0) {
            b.pierceLeft -= 1;
          } else {
            spent = true;
            break;
          }
        }
      }

      if (spent) {
        this.projectiles.splice(i, 1);
      }
    }

    return killedEnemies;
  }

  draw(grid, camX, camY) {
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);

    for (const b of this.projectiles) {
      const sx = centerX + (b.x - camX);
      const sy = centerY + (b.y - camY);

      // Jälkihäntä (Lv 2+) prioriteetilla 7
      if (b.tailCh && b.history.length > 0) {
        for (const h of b.history) {
          const hx = centerX + (h.x - camX);
          const hy = centerY + (h.y - camY);
          grid.setCell(hx, hy, b.tailCh, b.tailColor, 7);
        }
      }

      // Alue-aura (Lv 4–5), jotta area-parametrin kasvu näkyy suoraan ruudukossa
      if (b.auraCh) {
        grid.setCell(sx - 1, sy, b.auraCh, b.auraColor, 7);
        grid.setCell(sx + 1, sy, b.auraCh, b.auraColor, 7);
        if (b.area >= 1.85) {
          grid.setCell(sx, sy - 1, b.auraCh, b.auraColor, 7);
          grid.setCell(sx, sy + 1, b.auraCh, b.auraColor, 7);
        }
      }

      // Pääammus prioriteetilla 8
      grid.setCell(sx, sy, b.ch, b.color, 8);
    }
  }
}