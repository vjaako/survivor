import { PICKUP_CONFIG, PALETTE } from "./config.js";

export class PickupManager {
  constructor() {
    this.list = [];
    this.pulseTime = 0;
    this.healCooldownTimer = 0;
  }

  reset() {
    this.list = [];
    this.pulseTime = 0;
    this.healCooldownTimer = 0;
  }

  getXpTier(value) {
    for (const tier of PICKUP_CONFIG.xpTiers) {
      if (value >= tier.minValue) {
        return tier;
      }
    }
    return PICKUP_CONFIG.xpTiers[PICKUP_CONFIG.xpTiers.length - 1];
  }

  spawnXp(x, y, value = 1) {
    if (this.list.length >= PICKUP_CONFIG.maxPickups) {
      let closest = null;
      let bestDist = Infinity;
      for (const p of this.list) {
        if (p.type !== "xp" || p.magnetized) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestDist) {
          bestDist = d;
          closest = p;
        }
      }
      if (closest) {
        closest.value += value;
        const tier = this.getXpTier(closest.value);
        closest.ch = tier.ch;
        closest.color = tier.color;
        return;
      }
    }

    const tier = this.getXpTier(value);
    const jitterX = (Math.random() - 0.5) * 0.6;
    const jitterY = (Math.random() - 0.5) * 0.6;

    this.list.push({
      x: x + jitterX,
      y: y + jitterY,
      type: "xp",
      value,
      ch: tier.ch,
      color: tier.color,
      magnetized: false,
      speed: 0,
    });
  }

  spawnHeal(x, y) {
    const offsetAngle = Math.random() * Math.PI * 2;
    this.list.push({
      x: x + Math.cos(offsetAngle) * 0.85,
      y: y + Math.sin(offsetAngle) * 0.85,
      type: "heal",
      value: PICKUP_CONFIG.healAmount,
      ch: "+",
      color: PALETTE.healBright,
      magnetized: false,
      speed: 0,
    });
  }

  maybeDropFromEnemy(x, y, enemy, player) {
    this.spawnXp(x, y, enemy.xpValue || 1);

    if (this.healCooldownTimer > 0) return;

    const chance =
      player.hp < player.maxHp
        ? PICKUP_CONFIG.healLowHpChance
        : PICKUP_CONFIG.healDropChance;

    if (Math.random() < chance) {
      this.spawnHeal(x, y);
      this.healCooldownTimer = PICKUP_CONFIG.healMinDropInterval || 0;
    }
  }

  update(dt, player) {
    this.pulseTime += dt;
    if (this.healCooldownTimer > 0) {
      this.healCooldownTimer = Math.max(0, this.healCooldownTimer - dt);
    }

    let xpGained = 0;
    let healed = 0;

    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      const dx = player.x - p.x;
      const dy = player.y - p.y;
      const dist = Math.hypot(dx, dy);

      if (dist > PICKUP_CONFIG.despawnRadius) {
        this.list.splice(i, 1);
        continue;
      }

      // Parannusesine (+) odottaa kentällä, jos pelaajan HP on jo täysi
      const canCollect = p.type === "xp" || player.hp < player.maxHp;

      if (!p.magnetized && canCollect && dist <= player.pickupRadius) {
        p.magnetized = true;
        p.speed = PICKUP_CONFIG.magnetSpeed;
      }

      if (p.magnetized) {
        if (!canCollect) {
          p.magnetized = false;
          p.speed = 0;
          continue;
        }
        p.speed += PICKUP_CONFIG.magnetAccel * dt;
        const step = Math.min(dist, p.speed * dt);
        if (dist > 0.001) {
          p.x += (dx / dist) * step;
          p.y += (dy / dist) * step;
        }
      }

      const newDist = Math.hypot(player.x - p.x, player.y - p.y);
      if (canCollect && newDist <= player.collectRadius) {
        if (p.type === "xp") {
          xpGained += p.value;
        } else if (p.type === "heal") {
          healed += player.heal(p.value);
        }
        this.list.splice(i, 1);
      }
    }

    return { xpGained, healed };
  }

  draw(grid, camX, camY) {
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);
    const healBrightPhase = Math.floor(this.pulseTime * 4) % 2 === 0;

    for (const p of this.list) {
      const sx = centerX + (p.x - camX);
      const sy = centerY + (p.y - camY);
      const color =
        p.type === "heal"
          ? healBrightPhase
            ? PALETTE.healBright
            : PALETTE.heal
          : p.color;

      // Prioriteetti 4: liikejäljen (prio 2) päällä, vihollisten (prio 6) alla
      grid.setCell(sx, sy, p.ch, color, 4);
    }
  }
}