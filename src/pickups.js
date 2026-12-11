import {
  FIELD_ITEMS,
  FIELD_SPAWN_CONFIG,
  PICKUP_CONFIG,
  CREDIT_COIN_CONFIG,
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
    const tiers = PICKUP_CONFIG.xpTiers;
    for (let i = 0; i < tiers.length; i++) {
      if (value >= tiers[i].minValue) {
        return tiers[i];
      }
    }
    return tiers[tiers.length - 1];
  }

  getActiveChest() {
    for (let i = 0; i < this.list.length; i++) {
      if (this.list[i].type === "chest") return this.list[i];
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
    for (let i = 0; i < this.list.length; i++) {
      if (this.list[i].type === "field_item") count += 1;
    }
    return count;
  }

  spawnXp(x, y, value = 1) {
    if (this.list.length >= PICKUP_CONFIG.maxPickups) {
      let closest = null;
      let bestDistSq = Infinity;
      const list = this.list;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p.type !== "xp" || p.magnetized) continue;
        const dx = p.x - x;
        const dy = p.y - y;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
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

  spawnFieldItem(x, y, itemId, particles = null) {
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
      spawnAnimTimer: 0.3,
      cfg,
    };
    this.list.push(item);
    particles?.spawnItemWarp(x, y, cfg.id);
    return item;
  }

  spawnHeal(x, y, particles = null) {
    const offsetAngle = Math.random() * Math.PI * 2;
    return this.spawnFieldItem(
      x + Math.cos(offsetAngle) * 0.85,
      y + Math.sin(offsetAngle) * 0.85,
      "heal",
      particles
    );
  }

  spawnChest(x, y, bossName = "BOSS", particles = null) {
    const chest = {
      x,
      y,
      type: "chest",
      bossName,
      ch: "▣",
      color: PALETTE.gold,
      magnetized: false,
      speed: 0,
      spawnAnimTimer: 0.36,
    };
    this.list.push(chest);
    particles?.spawnItemWarp(x, y, "chest");
    return chest;
  }

  spawnCreditCoin(x, y, value = CREDIT_COIN_CONFIG.value || 1, particles = null) {
    const coin = {
      x,
      y,
      type: "credit_coin",
      value: Math.max(1, Math.floor(value || 1)),
      ch: CREDIT_COIN_CONFIG.ch || "¢",
      color: CREDIT_COIN_CONFIG.color || PALETTE.gold,
      brightColor: CREDIT_COIN_CONFIG.brightColor || PALETTE.goldBright,
      magnetized: false,
      speed: 0,
      spawnAnimTimer: 0.32,
    };
    this.list.push(coin);
    particles?.spawnItemWarp(x, y, "credit_coin");
    return coin;
  }

  spawnCreditCoinNear(playerX, playerY, particles = null) {
    const minDist = CREDIT_COIN_CONFIG.spawnMinDist ?? 16;
    const maxDist = Math.max(minDist + 2, CREDIT_COIN_CONFIG.spawnMaxDist ?? 28);
    const angle = Math.random() * Math.PI * 2;
    const dist = minDist + Math.random() * (maxDist - minDist);
    return this.spawnCreditCoin(
      playerX + Math.cos(angle) * dist,
      playerY + Math.sin(angle) * dist,
      CREDIT_COIN_CONFIG.value || 1,
      particles
    );
  }

  spawnRandomFieldItemNear(playerX, playerY, cols = 50, rows = 30, player = null, particles = null) {
    const weights = { ...FIELD_SPAWN_CONFIG.fieldWeights };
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

    return this.spawnFieldItem(sx, sy, itemId, particles);
  }

  updateFieldSpawns(dt, cols, rows, player, particles = null) {
    this.fieldSpawnTimer -= dt;
    if (this.fieldSpawnTimer > 0) return;

    const minI = FIELD_SPAWN_CONFIG.spawnIntervalMin;
    const maxI = FIELD_SPAWN_CONFIG.spawnIntervalMax;
    this.fieldSpawnTimer = minI + Math.random() * Math.max(1, maxI - minI);

    if (this.countFieldItems() >= FIELD_SPAWN_CONFIG.maxOnField) {
      return;
    }

    this.spawnRandomFieldItemNear(player.x, player.y, cols, rows, player, particles);
  }

  pullAllXp() {
    const cfg = FIELD_ITEMS.magnet_pulse;
    const pullSpeed = cfg?.pullSpeed || 38.0;
    let count = 0;

    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      if (p.type !== "xp") continue;
      p.magnetized = true;
      p.pulsePulled = true;
      p.speed = Math.max(p.speed, pullSpeed);
      count += 1;
    }
    return count;
  }

  maybeDropFromEnemy(x, y, enemy, player, particles = null) {
    if (enemy.isBoss) {
      const count = CHEST_CONFIG.xpBurstCount || 5;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        this.spawnXp(
          x + Math.cos(a) * 1.8,
          y + Math.sin(a) * 1.8,
          CHEST_CONFIG.xpBurstValue || 5
        );
      }
      this.spawnChest(x, y, enemy.name || "BOSS", particles);
      return;
    }

    this.spawnXp(x, y, enemy.xpValue || 1);

    if (this.healCooldownTimer <= 0) {
      const chance =
        player.hp < player.maxHp
          ? PICKUP_CONFIG.healLowHpChance
          : PICKUP_CONFIG.healDropChance;

      if (Math.random() < chance) {
        this.spawnHeal(x, y, particles);
        this.healCooldownTimer = PICKUP_CONFIG.healMinDropInterval || 0;
        return;
      }
    }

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
          this.spawnFieldItem(
            x + Math.cos(angle) * 0.9,
            y + Math.sin(angle) * 0.9,
            itemId,
            particles
          );
          this.specialDropCooldownTimer = FIELD_SPAWN_CONFIG.enemySpecialCooldown;
        }
      }
    }
  }

  update(dt, player, cols = 50, rows = 30, particles = null) {
    this.pulseTime += dt;
    if (this.healCooldownTimer > 0) {
      this.healCooldownTimer = Math.max(0, this.healCooldownTimer - dt);
    }
    if (this.specialDropCooldownTimer > 0) {
      this.specialDropCooldownTimer = Math.max(0, this.specialDropCooldownTimer - dt);
    }

    this.updateFieldSpawns(dt, cols, rows, player, particles);

    let xpGained = 0;
    let healed = 0;
    let chestOpened = null;
    let coinsCollected = 0;
    const coinEvents = [];
    const fieldItems = [];

    const px = player.x;
    const py = player.y;
    const pickupR = player.pickupRadius;
    const collectR = player.collectRadius;
    const pickupSafeSq = (pickupR + 1e-6) * (pickupR + 1e-6);
    const collectSafeSq = (collectR + 1e-6) * (collectR + 1e-6);
    const xpDespawnR = PICKUP_CONFIG.despawnRadius;
    const xpDespawnSafeSq = (xpDespawnR - 1e-6) * (xpDespawnR - 1e-6);
    const fieldDespawnR = FIELD_SPAWN_CONFIG.despawnRadius;
    const fieldDespawnSafeSq = (fieldDespawnR - 1e-6) * (fieldDespawnR - 1e-6);
    const chestCollectR = collectR + CHEST_CONFIG.collectExtraRadius;
    const chestCollectSafeSq = (chestCollectR + 1e-6) * (chestCollectR + 1e-6);
    const coinDespawnR = CREDIT_COIN_CONFIG.despawnRadius ?? 95.0;
    const coinDespawnSafeSq = (coinDespawnR - 1e-6) * (coinDespawnR - 1e-6);
    const coinCollectR = collectR + (CREDIT_COIN_CONFIG.collectExtraRadius ?? 0.55);
    const coinCollectSafeSq = (coinCollectR + 1e-6) * (coinCollectR + 1e-6);
    const magnetAccelDt = PICKUP_CONFIG.magnetAccel * dt;
    const pulseAccelDt = FIELD_ITEMS.magnet_pulse.pullAccel * dt;
    const magnetStartSpeed = PICKUP_CONFIG.magnetSpeed;
    const list = this.list;
    const trailTick = Math.floor(this.pulseTime * 60);
    let pulsePulledCount = 0;

    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      if (p.spawnAnimTimer > 0) {
        p.spawnAnimTimer = Math.max(0, p.spawnAnimTimer - dt);
      }
      const dx = px - p.x;
      const dy = py - p.y;
      const distSq = dx * dx + dy * dy;

      if (p.type === "xp") {
        if (!p.pulsePulled && distSq > xpDespawnSafeSq && Math.hypot(dx, dy) > xpDespawnR) {
          list.splice(i, 1);
          continue;
        }

        if (!p.magnetized) {
          if (distSq > pickupSafeSq) {
            if (distSq <= collectSafeSq && Math.hypot(dx, dy) <= collectR) {
              xpGained += p.value;
              list.splice(i, 1);
            }
            continue;
          }
          const dist = Math.hypot(dx, dy);
          if (dist <= pickupR) {
            p.magnetized = true;
            p.speed = magnetStartSpeed;
          } else {
            if (dist <= collectR) {
              xpGained += p.value;
              list.splice(i, 1);
            }
            continue;
          }
        }

        // Magnetisoitunut XP-kristalli liikkuu pelaajaa kohti
        const dist = Math.hypot(dx, dy);
        p.speed += p.pulsePulled ? pulseAccelDt : magnetAccelDt;
        const step = Math.min(dist, p.speed * dt);
        if (dist > 0.001) {
          if (particles) {
            if (p.pulsePulled) pulsePulledCount += 1;
            const stride = p.pulsePulled ? 3 : 6;
            if ((trailTick + i) % stride === 0) {
              particles.spawnXpTrail(p.x, p.y, p.value);
            }
          }
          p.x += (dx / dist) * step;
          p.y += (dy / dist) * step;
        }

        const ndx = px - p.x;
        const ndy = py - p.y;
        if (ndx * ndx + ndy * ndy <= collectSafeSq && Math.hypot(ndx, ndy) <= collectR) {
          xpGained += p.value;
          list.splice(i, 1);
        }
        continue;
      }

      if (p.type === "chest") {
        if (distSq <= chestCollectSafeSq && Math.hypot(dx, dy) <= chestCollectR) {
          chestOpened = p;
          list.splice(i, 1);
        }
        continue;
      }

      if (p.type === "credit_coin") {
        if (distSq > coinDespawnSafeSq && Math.hypot(dx, dy) > coinDespawnR) {
          list.splice(i, 1);
          continue;
        }
        if (distSq <= coinCollectSafeSq && Math.hypot(dx, dy) <= coinCollectR) {
          const val = Math.max(1, Math.floor(p.value || 1));
          coinsCollected += val;
          coinEvents.push({ value: val, x: p.x, y: p.y });
          list.splice(i, 1);
        }
        continue;
      }

      // field_item
      if (distSq > fieldDespawnSafeSq && Math.hypot(dx, dy) > fieldDespawnR) {
        list.splice(i, 1);
        continue;
      }

      const cfg = p.cfg;
      const canCollect = !cfg.requiresDamagedHp || player.hp < player.maxHp;

      if (cfg.magnetizable) {
        if (!p.magnetized && canCollect && distSq <= pickupSafeSq && Math.hypot(dx, dy) <= pickupR) {
          p.magnetized = true;
          p.speed = magnetStartSpeed;
        }
        if (p.magnetized) {
          if (!canCollect) {
            p.magnetized = false;
            p.speed = 0;
            continue;
          }
          const dist = Math.hypot(dx, dy);
          p.speed += magnetAccelDt;
          const step = Math.min(dist, p.speed * dt);
          if (dist > 0.001) {
            p.x += (dx / dist) * step;
            p.y += (dy / dist) * step;
          }
        }
      }

      const collectDist =
        collectR + (cfg.magnetizable ? 0 : FIELD_SPAWN_CONFIG.collectExtraRadius);
      const collectDistSafeSq = (collectDist + 1e-6) * (collectDist + 1e-6);
      const ndx = px - p.x;
      const ndy = py - p.y;
      if (
        canCollect &&
        ndx * ndx + ndy * ndy <= collectDistSafeSq &&
        Math.hypot(ndx, ndy) <= collectDist
      ) {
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
        list.splice(i, 1);
      }
    }

    if (particles && pulsePulledCount >= 8 && trailTick % 12 === 0) {
      particles.spawnPattern("spiral_vortex", px, py, "runic_indigo", {
        scale: 0.9,
        count: 4,
        prio: 4,
      });
    }

    return { xpGained, healed, chestOpened, fieldItems, coinsCollected, coinEvents };
  }

  drawEdgeIndicator(grid, sx, sy, ch, color, prio = 8, bgColor = null) {
    const minY = 3;
    const maxY = grid.rows - 2;
    const minX = 1;
    const maxX = grid.cols - 2;

    if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return;

    const ix = Math.max(minX, Math.min(maxX, Math.round(sx)));
    const iy = Math.max(minY, Math.min(maxY, Math.round(sy)));
    grid.setCell(ix, iy, ch, color, prio, bgColor, true);
  }

  drawChestIndicator(grid, sx, sy, brightPhase) {
    const color = brightPhase ? PALETTE.goldBright : PALETTE.gold;
    this.drawEdgeIndicator(grid, sx, sy, "▣", color, 9, PALETTE.chestBg);
  }

  drawFieldItemIndicator(grid, sx, sy, p, brightPhase) {
    const color = brightPhase ? p.brightColor : p.color;
    this.drawEdgeIndicator(grid, sx, sy, p.ch, color, 8, PALETTE.fieldItemBg);
  }

  draw(grid, camX, camY) {
    const cols = grid.cols;
    const rows = grid.rows;
    const centerX = Math.floor(cols / 2);
    const centerY = Math.floor(rows / 2);
    const brightPhase = Math.floor(this.pulseTime * 4) % 2 === 0;
    const sparkPhase = Math.floor(this.pulseTime * 3) % 2 === 0;
    const list = this.list;

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const sx = centerX + (p.x - camX);
      const sy = centerY + (p.y - camY);

      if (p.type === "xp") {
        if (sx < -1 || sx >= cols + 1 || sy < -1 || sy >= rows + 1) continue;
        grid.setCell(sx, sy, p.ch, p.color, 4, null, p.value >= 3);
        continue;
      }

      if (p.type === "chest") {
        const chestColor = brightPhase || p.spawnAnimTimer > 0 ? PALETTE.goldBright : PALETTE.gold;
        const isSpawning = p.spawnAnimTimer > 0.16;
        if (sx >= -2 && sx < cols + 2 && sy >= -2 && sy < rows + 2) {
          if (isSpawning) {
            grid.setCell(sx - 1, sy - 1, "✦", PALETTE.goldBright, 4);
            grid.setCell(sx + 1, sy - 1, "✦", PALETTE.goldBright, 4);
            grid.setCell(sx - 1, sy + 1, "✦", PALETTE.goldBright, 4);
            grid.setCell(sx + 1, sy + 1, "✦", PALETTE.goldBright, 4);
          } else {
            grid.setCell(sx - 1, sy, "·", PALETTE.gold, 3);
            grid.setCell(sx + 1, sy, "·", PALETTE.gold, 3);
            grid.setCell(sx, sy - 1, "·", PALETTE.gold, 3);
            grid.setCell(sx, sy + 1, "·", PALETTE.gold, 3);
          }
          grid.setCell(sx, sy, isSpawning ? "◌" : p.ch, chestColor, 8, PALETTE.chestBg, true);
        }
        this.drawChestIndicator(grid, sx, sy, brightPhase);
        continue;
      }

      if (p.type === "credit_coin") {
        if (sx >= -2 && sx < cols + 2 && sy >= -2 && sy < rows + 2) {
          const isSpawning = p.spawnAnimTimer > 0.14;
          const coinColor = brightPhase || p.spawnAnimTimer > 0 ? p.brightColor : p.color;
          const sparkColor = sparkPhase || isSpawning ? p.brightColor : p.color;
          if (isSpawning) {
            grid.setCell(sx - 1, sy - 1, "·", sparkColor, 4);
            grid.setCell(sx + 1, sy + 1, "·", sparkColor, 4);
            grid.setCell(sx + 1, sy - 1, "·", sparkColor, 4);
            grid.setCell(sx - 1, sy + 1, "·", sparkColor, 4);
          } else if (sparkPhase) {
            grid.setCell(sx - 1, sy, "✦", sparkColor, 3);
            grid.setCell(sx + 1, sy, "✦", sparkColor, 3);
          } else {
            grid.setCell(sx, sy - 1, "·", sparkColor, 3);
            grid.setCell(sx, sy + 1, "·", sparkColor, 3);
          }
          grid.setCell(
            sx,
            sy,
            isSpawning ? "✦" : p.ch,
            coinColor,
            7,
            CREDIT_COIN_CONFIG.bgColor || PALETTE.chestBg,
            true
          );
        }
        continue;
      }

      if (p.type === "field_item") {
        if (sx >= -2 && sx < cols + 2 && sy >= -2 && sy < rows + 2) {
          const isSpawning = p.spawnAnimTimer > 0.14;
          const itemColor = brightPhase || p.spawnAnimTimer > 0 ? p.brightColor : p.color;
          const sparkColor = sparkPhase || isSpawning ? p.brightColor : p.sparkColor;

          if (isSpawning) {
            grid.setCell(sx - 1, sy - 1, "·", sparkColor, 4);
            grid.setCell(sx + 1, sy + 1, "·", sparkColor, 4);
            grid.setCell(sx + 1, sy - 1, "·", sparkColor, 4);
            grid.setCell(sx - 1, sy + 1, "·", sparkColor, 4);
          } else if (sparkPhase) {
            grid.setCell(sx - 1, sy, "·", sparkColor, 3);
            grid.setCell(sx + 1, sy, "·", sparkColor, 3);
          } else {
            grid.setCell(sx, sy - 1, "·", sparkColor, 3);
            grid.setCell(sx, sy + 1, "·", sparkColor, 3);
          }

          grid.setCell(sx, sy, isSpawning ? "◌" : p.ch, itemColor, 5, PALETTE.fieldItemBg, true);
        }

        if (p.cfg?.showIndicator) {
          this.drawFieldItemIndicator(grid, sx, sy, p, brightPhase);
        }
      }
    }
  }
}