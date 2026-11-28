export class AutoWeapon {
  constructor() {
    this.projectiles = [];
    this.fireTimer = 0;
    this.fireInterval = 2.2;  // ampuu selvästi harvemmin testauksen helpottamiseksi
    this.bulletSpeed = 28.0;  // solua / sekunti
    this.hitRadius = 1.1;     // osumaetäisyys soluina
    this.maxRange = 11.0;     // lyhyempi kantama soluina
    this.kills = 0;
  }

  reset() {
    this.projectiles = [];
    this.fireTimer = 0;
    this.kills = 0;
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

    this.projectiles.push({
      x: fromX,
      y: fromY,
      vx: (dx / dist) * this.bulletSpeed,
      vy: (dy / dist) * this.bulletSpeed,
      traveled: 0,
      ch: "*",
      color: "#ffd43b",
    });
  }

  update(dt, playerX, playerY, enemies) {
    this.fireTimer += dt;
    if (this.fireTimer >= this.fireInterval && enemies.length > 0) {
      const target = this.findNearestEnemy(playerX, playerY, enemies);
      if (target) {
        this.fireTimer = 0;
        this.fireAt(playerX, playerY, target);
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const b = this.projectiles[i];
      const stepX = b.vx * dt;
      const stepY = b.vy * dt;
      b.x += stepX;
      b.y += stepY;
      b.traveled += Math.hypot(stepX, stepY);

      // Poista ammus vain, kun sen oma kantama täyttyy (ei kiinteää ruudun reunaa)
      if (b.traveled >= this.maxRange) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Tarkista osuma vihollisiin (käydään taulukko lopusta alkuun poistamisen takia)
      let hit = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        const dist = Math.hypot(enemy.x - b.x, enemy.y - b.y);
        if (dist <= this.hitRadius) {
          enemy.hp -= 1;
          if (enemy.hp <= 0) {
            enemies.splice(j, 1);
            this.kills += 1;
          }
          hit = true;
          break;
        }
      }

      if (hit) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  draw(grid, camX, camY) {
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);

    for (const b of this.projectiles) {
      const sx = centerX + (b.x - camX);
      const sy = centerY + (b.y - camY);
      // Prioriteetti 8: näkyy vihollisten (prio 6) päällä, mutta pelaajan (@, prio 10) alla
      grid.setCell(sx, sy, b.ch, b.color, 8);
    }
  }
}