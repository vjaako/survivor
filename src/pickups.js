import {
  FIELD_ITEMS,
  FIELD_SPAWN_CONFIG,
  PICKUP_CONFIG,
  CREDIT_COIN_CONFIG,
  CHEST_CONFIG,
  PALETTE,
  IS_FULL_EDITION,
} from "./config.js";

const ITEM_ORBIT_X = new Int8Array([1, 0, -1, 0]);
const ITEM_ORBIT_Y = new Int8Array([0, 1, 0, -1]);
const COIN_ORBIT_X = new Int8Array([1, 1, 0, -1, -1, -1, 0, 1]);
const COIN_ORBIT_Y = new Int8Array([0, 1, 1, 1, 0, -1, -1, -1]);

// 12-segmenttinen myötäpäivään täyttyvä 4×4-riimukehä Verse Shrinen (▲) ympärille
const VERSE_SHRINE_RING = [
  { dx: 0, dy: -2, idle: "─", fill: "═" },
  { dx: 1, dy: -2, idle: "┐", fill: "╗" },
  { dx: 2, dy: -1, idle: "┐", fill: "╗" },
  { dx: 2, dy: 0, idle: "│", fill: "║" },
  { dx: 2, dy: 1, idle: "┘", fill: "╝" },
  { dx: 1, dy: 2, idle: "┘", fill: "╝" },
  { dx: 0, dy: 2, idle: "─", fill: "═" },
  { dx: -1, dy: 2, idle: "└", fill: "╚" },
  { dx: -2, dy: 1, idle: "└", fill: "╚" },
  { dx: -2, dy: 0, idle: "│", fill: "║" },
  { dx: -2, dy: -1, idle: "┌", fill: "╔" },
  { dx: -1, dy: -2, idle: "┌", fill: "╔" },
];

export class PickupManager {
  constructor() {
    this._coinEvents = [];
    this._fieldItems = [];
    this._updateResult = {
      xpGained: 0,
      healed: 0,
      chestOpened: null,
      fieldItems: this._fieldItems,
      coinsCollected: 0,
      coinEvents: this._coinEvents,
    };
    this.reset();
  }

  reset() {
    this.list = [];
    this.pulseTime = 0;
    this.healCooldownTimer = 0;
    this.specialDropCooldownTimer = 0;
    this.fieldSpawnTimer = FIELD_SPAWN_CONFIG.firstSpawnDelay;
    this.noHealDrops = false;
    this._coinEvents.length = 0;
    this._fieldItems.length = 0;
  }

  setNoHealDrops(enabled = false) {
    this.noHealDrops = Boolean(enabled);
    if (this.noHealDrops) {
      this.healCooldownTimer = 999;
      for (let i = this.list.length - 1; i >= 0; i--) {
        const p = this.list[i];
        if (p.type === "field_item" && p.itemId === "heal") {
          this.list.splice(i, 1);
        }
      }
    }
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
    if (!weights || typeof weights !== "object") return null;
    let total = 0;
    let firstPositiveKey = null;
    for (const key in weights) {
      const w = Math.max(0, weights[key] || 0);
      if (w > 0) {
        if (firstPositiveKey === null) firstPositiveKey = key;
        total += w;
      }
    }
    if (total <= 0) return null;

    let roll = Math.random() * total;
    for (const key in weights) {
      const w = Math.max(0, weights[key] || 0);
      if (w <= 0) continue;
      roll -= w;
      if (roll <= 0) return key;
    }
    return firstPositiveKey;
  }

  countFieldItems(itemId = null) {
    let count = 0;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      if (p.type !== "field_item") continue;
      if (itemId && p.itemId !== itemId) continue;
      count += 1;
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
    if (this.noHealDrops && itemId === "heal") return null;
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
      channelProgress: 0,
      channelDuration: cfg.channelDuration || 0,
      lastTickStep: 0,
      channeling: false,
      cfg,
    };
    this.list.push(item);
    particles?.spawnItemWarp(x, y, cfg.id);
    return item;
  }

  spawnHeal(x, y, particles = null) {
    if (this.noHealDrops) return null;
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
    const baseWeights =
      IS_FULL_EDITION && FIELD_SPAWN_CONFIG.fullFieldWeights
        ? FIELD_SPAWN_CONFIG.fullFieldWeights
        : FIELD_SPAWN_CONFIG.fieldWeights;
    const weights = { ...baseWeights };
    if (this.noHealDrops) {
      weights.heal = 0;
    } else if (player && player.hp >= player.maxHp && weights.heal) {
      weights.heal = Math.max(4, Math.round(weights.heal * 0.35));
    }
    if (
      weights.verse_shrine &&
      this.countFieldItems("verse_shrine") >= (FIELD_SPAWN_CONFIG.maxVerseShrinesOnField ?? 1)
    ) {
      weights.verse_shrine = 0;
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

    if (!this.noHealDrops && this.healCooldownTimer <= 0) {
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
        const baseDropWeights =
          IS_FULL_EDITION && FIELD_SPAWN_CONFIG.fullEnemySpecialWeights
            ? FIELD_SPAWN_CONFIG.fullEnemySpecialWeights
            : FIELD_SPAWN_CONFIG.enemySpecialWeights;
        const dropWeights =
          this.noHealDrops && baseDropWeights?.heal
            ? { ...baseDropWeights, heal: 0 }
            : baseDropWeights;
        const itemId = this.pickWeightedKey(dropWeights);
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

  update(dt, player, cols = 50, rows = 30, particles = null, audio = null) {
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
    const coinEvents = this._coinEvents;
    const fieldItems = this._fieldItems;
    coinEvents.length = 0;
    fieldItems.length = 0;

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

      // Kanavoitava kenttäesine (Verse Shrine ▲: pysy 4×4-riimukehässä 3.5 s)
      if (cfg.isChanneled) {
        const ringR = cfg.ringRadius || 2.85;
        const ringSafeSq = (ringR + 1e-6) * (ringR + 1e-6);
        const inside = distSq <= ringSafeSq && Math.hypot(dx, dy) <= ringR;
        const dur = Math.max(0.5, p.channelDuration || cfg.channelDuration || 3.5);

        if (inside) {
          p.channeling = true;
          p.channelProgress = (p.channelProgress || 0) + dt;
          const step = Math.min(3, Math.floor((p.channelProgress / dur) * 4));
          if (step > (p.lastTickStep || 0)) {
            p.lastTickStep = step;
            audio?.playVerseShrineTick(step);
            particles?.spawnVerseShrineTick(p.x, p.y, step);
          }
          if (p.channelProgress >= dur) {
            fieldItems.push({
              itemId: p.itemId,
              cfg,
              amount: 0,
              x: p.x,
              y: p.y,
            });
            list.splice(i, 1);
          }
        } else {
          p.channeling = false;
          if ((p.channelProgress || 0) > 0) {
            p.channelProgress = Math.max(0, p.channelProgress - dt * (cfg.decayRate || 0.45));
            p.lastTickStep = Math.min(3, Math.floor((p.channelProgress / dur) * 4));
          }
        }
        continue;
      }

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

    const res = this._updateResult;
    res.xpGained = xpGained;
    res.healed = healed;
    res.chestOpened = chestOpened;
    res.coinsCollected = coinsCollected;
    return res;
  }

  drawEdgeIndicator(grid, sx, sy, ch, color, prio = 8, bgColor = null) {
    const minY = Math.max(3, Math.min(Math.floor(grid.rows * 0.35), grid.hudTopRows || 3));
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
    const xpTick = Math.floor(this.pulseTime * 6);
    const orbitTick4 = Math.floor(this.pulseTime * 6);
    const orbitTick8 = Math.floor(this.pulseTime * 7);
    const shrineOrbit = Math.floor(this.pulseTime * 5) % VERSE_SHRINE_RING.length;
    const list = this.list;

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const sx = centerX + (p.x - camX);
      const sy = centerY + (p.y - camY);

      if (p.type === "xp") {
        if (sx < -1 || sx >= cols + 1 || sy < -1 || sy >= rows + 1) continue;
        if (p.magnetized) {
          const pullCol =
            p.pulsePulled && brightPhase
              ? PALETTE.weaponIce
              : p.value >= 3
                ? PALETTE.xpLarge
                : PALETTE.xpMedium;
          grid.setCell(sx, sy, p.ch, pullCol, 4, null, true);
          continue;
        }
        const seed = (Math.round(p.x * 3) + Math.round(p.y * 5)) | 0;
        const glint = ((xpTick + seed) & 15) === 0;
        if (p.value >= 8) {
          grid.setCell(sx, sy, p.ch, glint ? PALETTE.weaponIce : p.color, 4, null, true);
          if (glint) {
            grid.setCell(sx, sy - 1, "·", PALETTE.xpLarge, 2);
          }
        } else if (p.value >= 3) {
          grid.setCell(sx, sy, p.ch, glint ? PALETTE.xpLarge : p.color, 4, null, true);
        } else {
          grid.setCell(sx, sy, p.ch, glint ? PALETTE.xpMedium : p.color, 4, null, false);
        }
        continue;
      }

      if (p.type === "chest") {
        const spawnT = p.spawnAnimTimer;
        const chestColor = brightPhase || spawnT > 0 ? PALETTE.goldBright : PALETTE.gold;
        const isSpawning = spawnT > 0.06;
        if (sx >= -2 && sx < cols + 2 && sy >= -2 && sy < rows + 2) {
          if (isSpawning) {
            const spCh = spawnT > 0.24 ? "·" : spawnT > 0.14 ? "░" : "✦";
            grid.setCell(sx - 1, sy - 1, spCh, PALETTE.goldBright, 4);
            grid.setCell(sx + 1, sy - 1, spCh, PALETTE.goldBright, 4);
            grid.setCell(sx - 1, sy + 1, spCh, PALETTE.goldBright, 4);
            grid.setCell(sx + 1, sy + 1, spCh, PALETTE.goldBright, 4);
          } else {
            const cardCh = sparkPhase ? "✦" : "·";
            const cardCol = sparkPhase ? PALETTE.goldBright : PALETTE.gold;
            grid.setCell(sx - 1, sy, cardCh, cardCol, 3);
            grid.setCell(sx + 1, sy, cardCh, cardCol, 3);
            grid.setCell(sx, sy - 1, cardCh, cardCol, 3);
            grid.setCell(sx, sy + 1, cardCh, cardCol, 3);
            const diagCol = sparkPhase ? PALETTE.gold : PALETTE.goldBright;
            grid.setCell(sx - 1, sy - 1, "·", diagCol, 2);
            grid.setCell(sx + 1, sy + 1, "·", diagCol, 2);
          }
          const coreCh =
            spawnT > 0.24 ? "·" : spawnT > 0.14 ? "░" : spawnT > 0.06 ? "▒" : p.ch;
          grid.setCell(sx, sy, coreCh, chestColor, 8, PALETTE.chestBg, true);
        }
        this.drawChestIndicator(grid, sx, sy, brightPhase);
        continue;
      }

      if (p.type === "credit_coin") {
        if (sx >= -2 && sx < cols + 2 && sy >= -2 && sy < rows + 2) {
          const spawnT = p.spawnAnimTimer;
          const isSpawning = spawnT > 0.06;
          const coinColor = brightPhase || spawnT > 0 ? p.brightColor : p.color;
          const sparkColor = sparkPhase || isSpawning ? p.brightColor : p.color;
          if (isSpawning) {
            grid.setCell(sx - 1, sy - 1, "·", sparkColor, 4);
            grid.setCell(sx + 1, sy + 1, "·", sparkColor, 4);
            grid.setCell(sx + 1, sy - 1, "·", sparkColor, 4);
            grid.setCell(sx - 1, sy + 1, "·", sparkColor, 4);
          } else {
            const step = (orbitTick8 + i * 3) & 7;
            const opp = (step + 4) & 7;
            grid.setCell(sx + COIN_ORBIT_X[step], sy + COIN_ORBIT_Y[step], "✦", sparkColor, 3);
            grid.setCell(sx + COIN_ORBIT_X[opp], sy + COIN_ORBIT_Y[opp], "·", p.color, 3);
          }
          const coreCh = spawnT > 0.22 ? "·" : spawnT > 0.12 ? "░" : spawnT > 0.06 ? "▒" : p.ch;
          grid.setCell(
            sx,
            sy,
            coreCh,
            coinColor,
            7,
            CREDIT_COIN_CONFIG.bgColor || PALETTE.chestBg,
            true
          );
        }
        continue;
      }

      if (p.type === "field_item") {
        if (p.cfg?.isChanneled) {
          if (sx >= -4 && sx < cols + 4 && sy >= -4 && sy < rows + 4) {
            const spawnT = p.spawnAnimTimer;
            const isSpawning = spawnT > 0.06;
            const dur = Math.max(0.5, p.channelDuration || p.cfg.channelDuration || 3.5);
            const ratio = Math.max(0, Math.min(1, (p.channelProgress || 0) / dur));
            const totalSegs = VERSE_SHRINE_RING.length;
            const filledSegs =
              ratio <= 0
                ? 0
                : Math.min(totalSegs, Math.floor(ratio * totalSegs + (p.channeling ? 0.5 : 0.01)));

            for (let k = 0; k < totalSegs; k++) {
              const seg = VERSE_SHRINE_RING[k];
              const rx = sx + seg.dx;
              const ry = sy + seg.dy;
              if (rx < 0 || rx >= cols || ry < 0 || ry >= rows) continue;

              if (k < filledSegs) {
                const segCol = p.channeling && brightPhase ? PALETTE.goldBright : PALETTE.gold;
                grid.setCell(rx, ry, seg.fill, segCol, 4, null, Boolean(p.channeling));
                grid.setBg(rx, ry, "#2b1f05", 1);
              } else if (k === filledSegs && p.channeling) {
                grid.setCell(rx, ry, "✦", PALETTE.weaponIce, 4, null, true);
                grid.setBg(rx, ry, "#2b1f05", 1);
              } else if (!p.channeling && k === shrineOrbit) {
                grid.setCell(rx, ry, brightPhase ? "✦" : seg.idle, PALETTE.gold, 3);
              } else {
                const idleCol = p.channeling ? PALETTE.gold : PALETTE.goldDim;
                grid.setCell(rx, ry, seg.idle, idleCol, 3);
              }
            }

            if (p.channeling) {
              const innerCh = brightPhase ? "░" : "·";
              grid.setBg(sx - 1, sy, "#2b1f05", 1);
              grid.setBg(sx + 1, sy, "#2b1f05", 1);
              grid.setBg(sx, sy - 1, "#2b1f05", 1);
              grid.setBg(sx, sy + 1, "#2b1f05", 1);
              grid.setCell(sx - 1, sy, innerCh, PALETTE.gold, 3);
              grid.setCell(sx + 1, sy, innerCh, PALETTE.gold, 3);
              grid.setCell(sx, sy - 1, innerCh, PALETTE.gold, 3);
              grid.setCell(sx, sy + 1, innerCh, PALETTE.gold, 3);
            }

            const centerColor = p.channeling || brightPhase || isSpawning ? p.brightColor : p.color;
            const coreCh = spawnT > 0.2 ? "·" : spawnT > 0.12 ? "░" : spawnT > 0.06 ? "▒" : p.ch;
            grid.setCell(sx, sy, coreCh, centerColor, 5, PALETTE.chestBg, true);
          }

          if (p.cfg?.showIndicator) {
            this.drawFieldItemIndicator(grid, sx, sy, p, brightPhase);
          }
          continue;
        }

        if (p.itemId === "echo_mirror") {
          if (sx >= -3 && sx < cols + 3 && sy >= -2 && sy < rows + 2) {
            const spawnT = p.spawnAnimTimer;
            const isSpawning = spawnT > 0.06;
            const coreColor = brightPhase || isSpawning ? p.brightColor : p.color;
            const wingColor = sparkPhase || isSpawning ? p.color : p.sparkColor;
            const mirrorBg = "#072624";

            if (isSpawning) {
              grid.setCell(sx - 1, sy - 1, "·", wingColor, 4);
              grid.setCell(sx + 1, sy + 1, "·", wingColor, 4);
              grid.setCell(sx + 1, sy - 1, "·", wingColor, 4);
              grid.setCell(sx - 1, sy + 1, "·", wingColor, 4);
            } else {
              // 3 solua leveä peilikehys ‹◈›: erottuu heti 1×1-kokoisesta Lode Bellistä (◉)
              grid.setCell(sx - 1, sy, "‹", wingColor, 5, mirrorBg, true);
              grid.setCell(sx + 1, sy, "›", wingColor, 5, mirrorBg, true);
              const glintCh = sparkPhase ? "·" : "◦";
              grid.setCell(sx, sy - 1, glintCh, sparkPhase ? p.brightColor : p.sparkColor, 3);
              grid.setCell(sx, sy + 1, glintCh, sparkPhase ? p.brightColor : p.sparkColor, 3);
            }

            const coreCh = spawnT > 0.2 ? "·" : spawnT > 0.12 ? "░" : spawnT > 0.06 ? "▒" : p.ch;
            grid.setCell(sx, sy, coreCh, coreColor, 5, mirrorBg, brightPhase || isSpawning);
          }

          if (p.cfg?.showIndicator) {
            this.drawFieldItemIndicator(grid, sx, sy, p, brightPhase);
          }
          continue;
        }

        if (p.itemId === "sinking_anchor") {
          if (sx >= -3 && sx < cols + 3 && sy >= -2 && sy < rows + 2) {
            const spawnT = p.spawnAnimTimer;
            const isSpawning = spawnT > 0.06;
            const coreColor = brightPhase || isSpawning ? p.brightColor : p.color;
            const frameColor = sparkPhase || isSpawning ? p.color : p.sparkColor;
            const anchorBg = "#072624";

            if (isSpawning) {
              grid.setCell(sx - 1, sy - 1, "·", frameColor, 4);
              grid.setCell(sx + 1, sy + 1, "·", frameColor, 4);
              grid.setCell(sx + 1, sy - 1, "·", frameColor, 4);
              grid.setCell(sx - 1, sy + 1, "·", frameColor, 4);
            } else {
              // 3 solua leveä ankkurikehys [╩]
              grid.setCell(sx - 1, sy, "[", frameColor, 5, anchorBg, false);
              grid.setCell(sx + 1, sy, "]", frameColor, 5, anchorBg, false);
              grid.setCell(sx, sy - 1, sparkPhase ? "≈" : "~", sparkPhase ? p.color : p.sparkColor, 3);
              grid.setCell(sx, sy + 1, sparkPhase ? "≈" : "~", sparkPhase ? p.color : p.sparkColor, 3);
            }

            const coreCh = spawnT > 0.2 ? "·" : spawnT > 0.12 ? "░" : spawnT > 0.06 ? "▒" : p.ch;
            grid.setCell(sx, sy, coreCh, coreColor, 5, anchorBg, true);
          }

          if (p.cfg?.showIndicator) {
            this.drawFieldItemIndicator(grid, sx, sy, p, brightPhase);
          }
          continue;
        }

        if (p.itemId === "sampo_shard") {
          if (sx >= -3 && sx < cols + 3 && sy >= -2 && sy < rows + 2) {
            const spawnT = p.spawnAnimTimer;
            const isSpawning = spawnT > 0.06;
            const coreColor = brightPhase || isSpawning ? p.brightColor : p.color;
            const wingColor = sparkPhase || isSpawning ? p.sparkColor : p.color;
            const sampoBg = "#1b1033";

            if (isSpawning) {
              grid.setCell(sx - 1, sy - 1, "✦", wingColor, 4);
              grid.setCell(sx + 1, sy + 1, "✦", wingColor, 4);
              grid.setCell(sx + 1, sy - 1, "✦", wingColor, 4);
              grid.setCell(sx - 1, sy + 1, "✦", wingColor, 4);
            } else {
              // 3 solua leveä kulta-prisma-kehys ‹✧›
              grid.setCell(sx - 1, sy, "‹", wingColor, 5, sampoBg, true);
              grid.setCell(sx + 1, sy, "›", wingColor, 5, sampoBg, true);
              if (sparkPhase) {
                grid.setCell(sx, sy - 1, "✦", p.brightColor, 3);
                grid.setCell(sx, sy + 1, "✦", p.brightColor, 3);
              } else {
                grid.setCell(sx - 1, sy - 1, "·", p.sparkColor, 3);
                grid.setCell(sx + 1, sy + 1, "·", p.sparkColor, 3);
              }
            }

            const coreCh = spawnT > 0.2 ? "·" : spawnT > 0.12 ? "░" : spawnT > 0.06 ? "▒" : p.ch;
            grid.setCell(sx, sy, coreCh, coreColor, 5, sampoBg, true);
          }

          if (p.cfg?.showIndicator) {
            this.drawFieldItemIndicator(grid, sx, sy, p, brightPhase);
          }
          continue;
        }

        if (sx >= -2 && sx < cols + 2 && sy >= -2 && sy < rows + 2) {
          const spawnT = p.spawnAnimTimer;
          const isSpawning = spawnT > 0.06;
          const itemColor = brightPhase || spawnT > 0 ? p.brightColor : p.color;
          const sparkColor = sparkPhase || isSpawning ? p.brightColor : p.sparkColor;

          if (isSpawning) {
            grid.setCell(sx - 1, sy - 1, "·", sparkColor, 4);
            grid.setCell(sx + 1, sy + 1, "·", sparkColor, 4);
            grid.setCell(sx + 1, sy - 1, "·", sparkColor, 4);
            grid.setCell(sx - 1, sy + 1, "·", sparkColor, 4);
          } else {
            const fStep = (orbitTick4 + i) & 3;
            const fOpp = (fStep + 2) & 3;
            grid.setCell(
              sx + ITEM_ORBIT_X[fStep],
              sy + ITEM_ORBIT_Y[fStep],
              brightPhase ? "✦" : "·",
              sparkColor,
              3
            );
            grid.setCell(sx + ITEM_ORBIT_X[fOpp], sy + ITEM_ORBIT_Y[fOpp], "·", p.sparkColor, 3);
          }

          const coreCh = spawnT > 0.2 ? "·" : spawnT > 0.12 ? "░" : spawnT > 0.06 ? "▒" : p.ch;
          grid.setCell(sx, sy, coreCh, itemColor, 5, PALETTE.fieldItemBg, true);
        }

        if (p.cfg?.showIndicator) {
          this.drawFieldItemIndicator(grid, sx, sy, p, brightPhase);
        }
      }
    }
  }
}