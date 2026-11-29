import {
  FIELD_ITEMS,
  FIELD_SPAWN_CONFIG,
  PICKUP_CONFIG,
  CHEST_CONFIG,
  PALETTE,
} from "./config.js";

export class PickupManager {
  constructor() {
    this.reset();
  }

  reset() {
    this.list = [];
    this.pulseTime = 0;
    this.healCooldownTimer = 0;
    this.specialDropCooldownTimer = 0;
    this.fieldSpawnTimer = FIELD_SPAWN_CONFIG.firstSpawnDelay;
  }

  getXpTier(value) {
    for (const tier of PICKUP_CONFIG.xpTiers) {
      if (value >= tier.minValue) {
        return tier;
      }
    }
    return PICKUP_CONFIG.xpTiers[PICKUP_CONFIG.xpTiers.length - 1];
  }

  getActiveChest() {
    for (const p of this.list) {
      if (p.type === "chest") return p;
    }
    return null;
  }

  pickWeightedKey(weights) {
    const entries = Object.entries(weights);
    let total = 0;
    for (const [, w] of entries) {
      total += Math.max(0, w);
    }
    if (total <= 0) return entries[0]?.[0] || null;

    let roll = Math.random() * total;
    for (const [key, w] of entries) {
      roll -= Math.max(0, w);
      if (roll <= 0) return key;
    }
    return entries[0][0];
  }

  countFieldItems() {
    let count = 0;
    for (const p of this.list) {
      if (p.type === "field_item") count += 1;
    }
    return count;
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
      pulsePulled: false,
      speed: 0,
    });
  }

  spawnFieldItem(x, y, itemId) {
    const cfg = FIELD_ITEMS[itemId];
    if (!cfg) return null;

    const item = {
      x,
      y,
      type: "field_item",
      itemId: cfg.id,
      value: cfg.healAmount || 0,
      ch: cfg.ch,
      color: cfg.color,
      brightColor: cfg.brightColor || cfg.color,
      sparkColor: cfg.sparkColor || cfg.color,
      magnetized: false,
      speed: 0,
      cfg,
    };
    this.list.push(item);
    return item;
  }

  spawnHeal(x, y) {
    const offsetAngle = Math.random() * Math.PI * 2;
    return this.spawnFieldItem(
      x + Math.cos(offsetAngle) * 0.85,
      y + Math.sin(offsetAngle) * 0.85,
      "heal"
    );
  }

  spawnChest(x, y, bossName = "POMO") {
    this.list.push({
      x,
      y,
      type: "chest",
      bossName,
      ch: "▣",
      color: PALETTE.gold,
      magnetized: false,
      speed: 0,
    });
  }

  spawnRandomFieldItemNear(playerX, playerY, cols = 50, rows = 30, player = null) {
    const weights = { ...FIELD_SPAWN_CONFIG.fieldWeights };
    // Jos HP on täysi, suositaan taktisempia kenttäesineitä
    if (player && player.hp >= player.maxHp && weights.heal) {
      weights.heal = Math.max(4, Math.round(weights.heal * 0.35));
    }

    const itemId = this.pickWeightedKey(weights);
    if (!itemId) return null;

    const minDist = FIELD_SPAWN_CONFIG.spawnMinDist;
    const maxDist = Math.max(
      minDist + 4,
      Math.min(FIELD_SPAWN_CONFIG.spawnMaxDist, Math.max(cols, rows) * 0.52)
    );

    const angle = Math.random() * Math.PI * 2;
    const dist = minDist + Math.random() * (maxDist - minDist);
    const sx = playerX + Math.cos(angle) * dist;
    const sy = playerY + Math.sin(angle) * dist;

    return this.spawnFieldItem(sx, sy, itemId);
  }

  updateFieldSpawns(dt, cols, rows, player) {
    this.fieldSpawnTimer -= dt;
    if (this.fieldSpawnTimer > 0) return;

    const minI = FIELD_SPAWN_CONFIG.spawnIntervalMin;
    const maxI = FIELD_SPAWN_CONFIG.spawnIntervalMax;
    this.fieldSpawnTimer = minI + Math.random() * Math.max(1, maxI - minI);

    if (this.countFieldItems() >= FIELD_SPAWN_CONFIG.maxOnField) {
      return;
    }

    this.spawnRandomFieldItemNear(player.x, player.y, cols, rows, player);
  }

  // Magneettipulssi (◉): vetää kaikki kentällä olevat XP-kristallit kerralla pelaajaan
  pullAllXp() {
    const cfg = FIELD_ITEMS.magnet_pulse;
    const pullSpeed = cfg?.pullSpeed || 38.0;
    let count = 0;

    for (const p of this.list) {
      if (p.type !== "xp") continue;
      p.magnetized = true;
      p.pulsePulled = true;
      p.speed = Math.max(p.speed, pullSpeed);
      count += 1;
    }
    return count;
  }

  maybeDropFromEnemy(x, y, enemy, player) {
    if (enemy.isBoss) {
      // Pomo pudottaa ison XP-ryöpyn ja kultaisen Pomoarkun (▣)
      const count = CHEST_CONFIG.xpBurstCount || 5;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        this.spawnXp(
          x + Math.cos(a) * 1.8,
          y + Math.sin(a) * 1.8,
          CHEST_CONFIG.xpBurstValue || 5
        );
      }
      this.spawnChest(x, y, enemy.name || "POMO");
      return;
    }

    this.spawnXp(x, y, enemy.xpValue || 1);

    // 1. Harvinainen Parannus (+)
    if (this.healCooldownTimer <= 0) {
      const chance =
        player.hp < player.maxHp
          ? PICKUP_CONFIG.healLowHpChance
          : PICKUP_CONFIG.healDropChance;

      if (Math.random() < chance) {
        this.spawnHeal(x, y);
        this.healCooldownTimer = PICKUP_CONFIG.healMinDropInterval || 0;
        return;
      }
    }

    // 2. Erittäin harvinainen erikoiskenttäesine (tankeilla 2x mahdollisuus)
    if (
      this.specialDropCooldownTimer <= 0 &&
      this.countFieldItems() < FIELD_SPAWN_CONFIG.maxOnField
    ) {
      const sizeBonus = (enemy.size || 1) >= 2 ? 2.0 : 1.0;
      const chance = FIELD_SPAWN_CONFIG.enemySpecialDropChance * sizeBonus;
      if (Math.random() < chance) {
        const itemId = this.pickWeightedKey(FIELD_SPAWN_CONFIG.enemySpecialWeights);
        if (itemId) {
          const angle = Math.random() * Math.PI * 2;
          this.spawnFieldItem(x + Math.cos(angle) * 0.9, y + Math.sin(angle) * 0.9, itemId);
          this.specialDropCooldownTimer = FIELD_SPAWN_CONFIG.enemySpecialCooldown;
        }
      }
    }
  }

  update(dt, player, cols = 50, rows = 30) {
    this.pulseTime += dt;
    if (this.healCooldownTimer > 0) {
      this.healCooldownTimer = Math.max(0, this.healCooldownTimer - dt);
    }
    if (this.specialDropCooldownTimer > 0) {
      this.specialDropCooldownTimer = Math.max(0, this.specialDropCooldownTimer - dt);
    }

    this.updateFieldSpawns(dt, cols, rows, player);

    let xpGained = 0;
    let healed = 0;
    let chestOpened = null;
    const fieldItems = [];

    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      const dx = player.x - p.x;
      const dy = player.y - p.y;
      const dist = Math.hypot(dx, dy);

      // Pomoarkku ei koskaan despawnaa etäisyyden takia
      const maxDespawn =
        p.type === "field_item"
          ? FIELD_SPAWN_CONFIG.despawnRadius
          : PICKUP_CONFIG.despawnRadius;
      if (p.type !== "chest" && !p.pulsePulled && dist > maxDespawn) {
        this.list.splice(i, 1);
        continue;
      }

      if (p.type === "chest") {
        if (dist <= player.collectRadius + CHEST_CONFIG.collectExtraRadius) {
          chestOpened = p;
          this.list.splice(i, 1);
        }
        continue;
      }

      if (p.type === "field_item") {
        const cfg = p.cfg;
        const canCollect = !cfg.requiresDamagedHp || player.hp < player.maxHp;

        if (cfg.magnetizable) {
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
        }

        const collectDist =
          player.collectRadius + (cfg.magnetizable ? 0 : FIELD_SPAWN_CONFIG.collectExtraRadius);
        const newDist = Math.hypot(player.x - p.x, player.y - p.y);
        if (canCollect && newDist <= collectDist) {
          let amount = 0;
          if (p.itemId === "heal") {
            amount = player.heal(cfg.healAmount || PICKUP_CONFIG.healAmount);
            healed += amount;
          }
          fieldItems.push({
            itemId: p.itemId,
            cfg,
            amount,
            x: p.x,
            y: p.y,
          });
          this.list.splice(i, 1);
        }
        continue;
      }

      // XP-kristalli
      if (!p.magnetized && dist <= player.pickupRadius) {
        p.magnetized = true;
        p.speed = PICKUP_CONFIG.magnetSpeed;
      }

      if (p.magnetized) {
        const accel = p.pulsePulled
          ? FIELD_ITEMS.magnet_pulse.pullAccel
          : PICKUP_CONFIG.magnetAccel;
        p.speed += accel * dt;
        const step = Math.min(dist, p.speed * dt);
        if (dist > 0.001) {
          p.x += (dx / dist) * step;
          p.y += (dy / dist) * step;
        }
      }

      const newDist = Math.hypot(player.x - p.x, player.y - p.y);
      if (newDist <= player.collectRadius) {
        xpGained += p.value;
        this.list.splice(i, 1);
      }
    }

    return { xpGained, healed, chestOpened, fieldItems };
  }

  drawEdgeIndicator(grid, sx, sy, ch, color, prio = 8) {
    const minY = 3;
    const maxY = grid.rows - 2;
    const minX = 1;
    const maxX = grid.cols - 2;

    if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return;

    const ix = Math.max(minX, Math.min(maxX, Math.round(sx)));
    const iy = Math.max(minY, Math.min(maxY, Math.round(sy)));
    grid.setCell(ix, iy, ch, color, prio);
  }

  drawChestIndicator(grid, sx, sy, brightPhase) {
    const color = brightPhase ? PALETTE.goldBright : PALETTE.gold;
    this.drawEdgeIndicator(grid, sx, sy, "▣", color, 9);
  }

  drawFieldItemIndicator(grid, sx, sy, p, brightPhase) {
    const color = brightPhase ? p.brightColor : p.color;
    // Prio 8: näkyy reunalla, mutta Pomo ja Pomoarkku (prio 9) pysyvät aina päällimmäisinä
    this.drawEdgeIndicator(grid, sx, sy, p.ch, color, 8);
  }

  draw(grid, camX, camY) {
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);
    const brightPhase = Math.floor(this.pulseTime * 4) % 2 === 0;
    const sparkPhase = Math.floor(this.pulseTime * 3) % 2 === 0;

    for (const p of this.list) {
      const sx = centerX + (p.x - camX);
      const sy = centerY + (p.y - camY);

      if (p.type === "chest") {
        const chestColor = brightPhase ? PALETTE.goldBright : PALETTE.gold;
        // Hento kultainen kimallus ympärillä (prio 3) + itse arkku (prio 5)
        grid.setCell(sx - 1, sy, "·", PALETTE.gold, 3);
        grid.setCell(sx + 1, sy, "·", PALETTE.gold, 3);
        grid.setCell(sx, sy - 1, "·", PALETTE.gold, 3);
        grid.setCell(sx, sy + 1, "·", PALETTE.gold, 3);
        grid.setCell(sx, sy, p.ch, chestColor, 5);
        this.drawChestIndicator(grid, sx, sy, brightPhase);
        continue;
      }

      if (p.type === "field_item") {
        const itemColor = brightPhase ? p.brightColor : p.color;
        const sparkColor = sparkPhase ? p.brightColor : p.sparkColor;

        // Hillitty vuorotteleva 2-solun kimallus (prio 3) -> erottuu XP-kristalleista puuroutumatta
        if (sparkPhase) {
          grid.setCell(sx - 1, sy, "·", sparkColor, 3);
          grid.setCell(sx + 1, sy, "·", sparkColor, 3);
        } else {
          grid.setCell(sx, sy - 1, "·", sparkColor, 3);
          grid.setCell(sx, sy + 1, "·", sparkColor, 3);
        }

        // Varsinainen kenttäesine piirretään prioriteetilla 4
        grid.setCell(sx, sy, p.ch, itemColor, 4);

        if (p.cfg?.showIndicator) {
          this.drawFieldItemIndicator(grid, sx, sy, p, brightPhase);
        }
        continue;
      }

      // XP-kristalli (prio 4: liikejäljen prio 2 päällä, vihollisten prio 6 alla)
      grid.setCell(sx, sy, p.ch, p.color, 4);
    }
  }
}