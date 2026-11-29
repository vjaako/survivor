import { WEAPONS } from "./config.js";

const ICON_FROM_CONFIG_IDS = new Set(["lightning", "lance", "acid"]);

export class WeaponManager {
  constructor() {
    this.reset();
  }

  reset() {
    this.levels = {};
    this.timers = {};
    for (const weaponId of Object.keys(WEAPONS)) {
      this.levels[weaponId] = weaponId === "pulse" ? 1 : 0;
      if (weaponId !== "orbit") {
        this.timers[weaponId] = 0;
      }
    }

    this.orbitAngle = 0;
    this.orbitHitCooldowns = new Map();
    this.orbitTrails = [];

    this.projectiles = [];
    this.lightningArcs = [];
    this.shockwaves = [];
    this.pendingWaves = [];
    this.lanceBeams = [];
    this.acidPools = [];

    this.animTime = 0;
    this.kills = 0;
    this.damageMultiplier = 1;
    this.fireRateMultiplier = 1;
    this.areaMultiplier = 1;
  }

  setWeaponLevel(weaponId, level) {
    const cfg = WEAPONS[weaponId];
    if (!cfg) return;
    const clamped = Math.max(0, Math.min(cfg.maxLevel, Math.floor(level)));
    const prev = this.levels[weaponId] || 0;
    this.levels[weaponId] = clamped;

    // Uusi ase laukeaa nopeasti avaamisen jälkeen
    if (prev === 0 && clamped > 0 && weaponId in this.timers) {
      this.timers[weaponId] = 999;
    }
  }

  syncWeaponLevels(weaponLevels) {
    for (const weaponId of Object.keys(WEAPONS)) {
      this.setWeaponLevel(weaponId, weaponLevels[weaponId] || 0);
    }
  }

  setDamageMultiplier(mult) {
    this.damageMultiplier = Math.max(0.1, mult);
  }

  setModifiers({ damageMult = 1, fireRateMult = 1, areaMult = 1 } = {}) {
    this.damageMultiplier = Math.max(0.1, damageMult);
    this.fireRateMultiplier = Math.max(0.1, fireRateMult);
    this.areaMultiplier = Math.max(0.5, areaMult);
  }

  getStats(weaponId) {
    const lv = this.levels[weaponId] || 0;
    if (lv <= 0) return null;
    const cfg = WEAPONS[weaponId];
    return cfg ? cfg.levels[lv - 1] : null;
  }

  getDisplayIcon(cfg, stats) {
    if (ICON_FROM_CONFIG_IDS.has(cfg.id)) {
      return cfg.icon;
    }
    return stats.ch;
  }

  getActiveWeapons() {
    const active = [];
    for (const cfg of Object.values(WEAPONS)) {
      const lv = this.levels[cfg.id] || 0;
      if (lv > 0) {
        const stats = cfg.levels[lv - 1];
        active.push({
          id: cfg.id,
          name: cfg.name,
          level: lv,
          icon: this.getDisplayIcon(cfg, stats),
          color: stats.color,
        });
      }
    }
    return active;
  }

  findNearestEnemy(fromX, fromY, enemies, maxDist = Infinity, excludeIds = null) {
    let nearest = null;
    let bestDist = maxDist;

    for (const enemy of enemies) {
      if (excludeIds && excludeIds.has(enemy.id)) continue;
      const dist = Math.hypot(enemy.x - fromX, enemy.y - fromY);
      if (dist <= bestDist) {
        bestDist = dist;
        nearest = enemy;
      }
    }
    return nearest;
  }

  // Yhtenäinen osumakäsittely: vahinko + tönäisy + 2-kerroksiset partikkelit + äänet
  applyHit(
    enemyIndex,
    damage,
    kbX,
    kbY,
    impactStyle,
    powerScale,
    colorOverride,
    enemyManager,
    particles,
    audio,
    killedEnemies
  ) {
    const enemy = enemyManager.list[enemyIndex];
    if (!enemy) return null;

    const hitX = enemy.x;
    const hitY = enemy.y;
    const material = enemy.material || "flesh";
    const size = enemy.size || 1;

    const killed = enemyManager.damageEnemy(enemyIndex, damage, kbX, kbY);

    particles?.spawnWeaponImpact(hitX, hitY, impactStyle, powerScale, colorOverride);
    particles?.spawnMaterialHit(hitX, hitY, material);

    if (killed) {
      this.kills += 1;
      killedEnemies.push(killed);
      particles?.spawnMaterialDeath(hitX, hitY, material, size);
      audio?.playKill(material);
    } else {
      audio?.playHit(material);
    }

    return killed;
  }

  // ---------- 1. PULSSITYKKI ----------
  firePulse(fromX, fromY, target, stats, audio) {
    const dx = target.x - fromX;
    const dy = target.y - fromY;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return;

    const baseAngle = Math.atan2(dy, dx);
    const count = stats.count;
    const spreadStep = 0.2;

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
        vx: dirX * stats.speed,
        vy: dirY * stats.speed,
        traveled: 0,
        maxRange: stats.range,
        damage: stats.damage * this.damageMultiplier,
        area: stats.area * this.areaMultiplier,
        pierceLeft: stats.pierce,
        knockback: stats.knockback,
        hitIds: new Set(),
        hadHit: false,
        powerScale: stats.damage / 12,
        ch: stats.ch,
        color: stats.color,
        tailCh: stats.tailCh,
        tailColor: stats.tailColor,
        tailLength: stats.tailLength,
        auraCh: stats.auraCh,
        auraColor: stats.auraColor,
        history: [],
      });
    }

    audio?.playShoot("pulse");
  }

  updatePulse(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const stats = this.getStats("pulse");
    const enemies = enemyManager.list;

    if (stats) {
      this.timers.pulse += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * this.fireRateMultiplier);
      if (this.timers.pulse >= interval && enemies.length > 0) {
        const target = this.findNearestEnemy(playerX, playerY, enemies, stats.range + 6);
        if (target) {
          this.timers.pulse = 0;
          this.firePulse(playerX, playerY, target, stats, audio);
        }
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
        if (!b.hadHit) {
          particles?.spawnWeaponMiss(b.x, b.y, "pulse");
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      let spent = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (b.hitIds.has(enemy.id)) continue;

        const extraR = Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const dist = Math.hypot(enemy.x - b.x, enemy.y - b.y);
        if (dist <= b.area + extraR) {
          b.hitIds.add(enemy.id);
          b.hadHit = true;

          this.applyHit(
            j,
            b.damage,
            b.dirX * b.knockback,
            b.dirY * b.knockback,
            "pulse",
            b.powerScale,
            b.color,
            enemyManager,
            particles,
            audio,
            killedEnemies
          );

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
  }

  // ---------- 2. KIERTORATA ----------
  updateOrbit(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const stats = this.getStats("orbit");
    if (!stats) {
      this.orbitTrails = [];
      return;
    }

    for (const [id, cd] of this.orbitHitCooldowns.entries()) {
      if (cd - dt <= 0) {
        this.orbitHitCooldowns.delete(id);
      } else {
        this.orbitHitCooldowns.set(id, cd - dt);
      }
    }

    this.orbitAngle =
      (this.orbitAngle + stats.speed * this.fireRateMultiplier * dt) % (Math.PI * 2);

    while (this.orbitTrails.length < stats.count) {
      this.orbitTrails.push([]);
    }
    if (this.orbitTrails.length > stats.count) {
      this.orbitTrails.length = stats.count;
    }

    const hitCooldown = 1 / Math.max(0.2, stats.fireRate * this.fireRateMultiplier);
    const hitArea = stats.area * this.areaMultiplier;
    const damage = stats.damage * this.damageMultiplier;
    const powerScale = stats.damage / 10;
    const enemies = enemyManager.list;
    let anyHit = false;

    for (let k = 0; k < stats.count; k++) {
      const angle = this.orbitAngle + (k / stats.count) * Math.PI * 2;
      const ox = playerX + Math.cos(angle) * stats.range;
      const oy = playerY + Math.sin(angle) * stats.range;

      const trail = this.orbitTrails[k];
      trail.unshift({ x: ox, y: oy });
      if (trail.length > (stats.tailLength || 0) + 1) {
        trail.pop();
      }

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (this.orbitHitCooldowns.has(enemy.id)) continue;

        const extraR = Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const dist = Math.hypot(enemy.x - ox, enemy.y - oy);
        if (dist <= hitArea + extraR) {
          this.orbitHitCooldowns.set(enemy.id, hitCooldown);
          anyHit = true;

          const dx = enemy.x - playerX;
          const dy = enemy.y - playerY;
          const len = Math.max(0.001, Math.hypot(dx, dy));

          this.applyHit(
            j,
            damage,
            (dx / len) * stats.knockback,
            (dy / len) * stats.knockback,
            "orbit",
            powerScale,
            stats.color,
            enemyManager,
            particles,
            audio,
            killedEnemies
          );
        }
      }
    }

    if (anyHit) {
      audio?.playShoot("orbit");
    }
  }

  // ---------- 3. KETJUSALAMA ----------
  buildLightningSegment(x1, y1, x2, y2, stats) {
    const cells = [];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(0.001, Math.hypot(dx, dy));
    const steps = Math.max(2, Math.ceil(len * 1.15));
    const perpX = -dy / len;
    const perpY = dx / len;

    const diagChar = dx * dy >= 0 ? "\\" : "/";

    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const jitter = (Math.random() - 0.5) * 0.9;
      const px = x1 + dx * t + perpX * jitter;
      const py = y1 + dy * t + perpY * jitter;
      const ch = s % 2 === 0 ? stats.arcCh : diagChar;
      cells.push({ x: px, y: py, ch, color: stats.color });

      if (stats.thick && s % 2 === 1) {
        cells.push({
          x: px + perpX * 0.85,
          y: py + perpY * 0.85,
          ch: "~",
          color: stats.secondaryColor,
          prio: 5,
        });
      }
    }
    return cells;
  }

  fireLightning(playerX, playerY, stats, enemyManager, particles, audio, killedEnemies) {
    const enemies = enemyManager.list;
    const first = this.findNearestEnemy(playerX, playerY, enemies, stats.range);
    if (!first) return false;

    const hopRange = stats.area * this.areaMultiplier;
    const chosen = [first];
    const visitedIds = new Set([first.id]);
    let current = first;

    for (let hop = 1; hop < stats.count; hop++) {
      const next = this.findNearestEnemy(
        current.x,
        current.y,
        enemies,
        hopRange,
        visitedIds
      );
      if (!next) break;
      chosen.push(next);
      visitedIds.add(next.id);
      current = next;
    }

    const segments = [];
    const nodes = [];
    let prevX = playerX;
    let prevY = playerY;

    for (const target of chosen) {
      segments.push(...this.buildLightningSegment(prevX, prevY, target.x, target.y, stats));
      nodes.push({ x: target.x, y: target.y, ch: stats.ch, color: stats.color });
      prevX = target.x;
      prevY = target.y;
    }

    this.lightningArcs.push({
      segments,
      nodes,
      secondaryColor: stats.secondaryColor,
      life: stats.speed,
      maxLife: stats.speed,
    });

    audio?.playShoot("lightning");

    const damage = stats.damage * this.damageMultiplier;
    const powerScale = stats.damage / 14;

    for (const target of chosen) {
      const idx = enemies.findIndex((e) => e.id === target.id);
      if (idx === -1) continue;
      const e = enemies[idx];
      const dx = e.x - playerX;
      const dy = e.y - playerY;
      const len = Math.max(0.001, Math.hypot(dx, dy));

      this.applyHit(
        idx,
        damage,
        (dx / len) * stats.knockback,
        (dy / len) * stats.knockback,
        "lightning",
        powerScale,
        stats.color,
        enemyManager,
        particles,
        audio,
        killedEnemies
      );
    }

    return true;
  }

  updateLightning(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const stats = this.getStats("lightning");

    if (stats) {
      this.timers.lightning += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * this.fireRateMultiplier);
      if (this.timers.lightning >= interval && enemyManager.list.length > 0) {
        const fired = this.fireLightning(
          playerX,
          playerY,
          stats,
          enemyManager,
          particles,
          audio,
          killedEnemies
        );
        if (fired) {
          this.timers.lightning = 0;
        }
      }
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].life -= dt;
      if (this.lightningArcs[i].life <= 0) {
        this.lightningArcs.splice(i, 1);
      }
    }
  }

  // ---------- 4. ISKUAALTO ----------
  spawnShockwaveRing(x, y, stats, audio) {
    this.shockwaves.push({
      x,
      y,
      radius: 1.0,
      maxRadius: stats.range * this.areaMultiplier,
      speed: stats.speed,
      thickness: stats.area * this.areaMultiplier,
      damage: stats.damage * this.damageMultiplier,
      knockback: stats.knockback,
      powerScale: stats.damage / 12,
      hitIds: new Set(),
      hadHit: false,
      ch: stats.ch,
      color: stats.color,
      innerCh: stats.innerCh,
      innerColor: stats.innerColor,
    });
    audio?.playShoot("shockwave");
  }

  updateShockwave(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const stats = this.getStats("shockwave");
    const enemies = enemyManager.list;

    if (stats) {
      this.timers.shockwave += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * this.fireRateMultiplier);
      if (this.timers.shockwave >= interval && enemies.length > 0) {
        const detectRange = stats.range * this.areaMultiplier + 4.5;
        const nearby = this.findNearestEnemy(playerX, playerY, enemies, detectRange);
        if (nearby) {
          this.timers.shockwave = 0;
          this.spawnShockwaveRing(playerX, playerY, stats, audio);
          for (let w = 1; w < stats.count; w++) {
            this.pendingWaves.push({ delay: w * 0.17, stats });
          }
        }
      }
    }

    for (let i = this.pendingWaves.length - 1; i >= 0; i--) {
      this.pendingWaves[i].delay -= dt;
      if (this.pendingWaves[i].delay <= 0) {
        const queued = this.pendingWaves.splice(i, 1)[0];
        this.spawnShockwaveRing(playerX, playerY, queued.stats, audio);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const wave = this.shockwaves[i];
      wave.radius += wave.speed * dt;

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (wave.hitIds.has(enemy.id)) continue;

        const dx = enemy.x - wave.x;
        const dy = enemy.y - wave.y;
        const dist = Math.hypot(dx, dy);
        const extraR = Math.max(0, (enemy.hitRadius || 0.55) - 0.55);

        if (Math.abs(dist - wave.radius) <= wave.thickness + extraR) {
          wave.hitIds.add(enemy.id);
          wave.hadHit = true;

          const len = Math.max(0.001, dist);
          this.applyHit(
            j,
            wave.damage,
            (dx / len) * wave.knockback,
            (dy / len) * wave.knockback,
            "shockwave",
            wave.powerScale,
            wave.color,
            enemyManager,
            particles,
            audio,
            killedEnemies
          );
        }
      }

      if (wave.radius >= wave.maxRadius) {
        if (!wave.hadHit) {
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2 + Math.random() * 0.5;
            particles?.spawnWeaponMiss(
              wave.x + Math.cos(a) * wave.maxRadius,
              wave.y + Math.sin(a) * wave.maxRadius,
              "shockwave"
            );
          }
        }
        this.shockwaves.splice(i, 1);
      }
    }
  }

  // ---------- 5. KISKOSÄDE ----------
  pickLanceChar(dirX, dirY, stats, stepIdx) {
    if (stats.coreCh && stepIdx % 3 === 0) {
      return stats.coreCh;
    }
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (ax >= ay * 1.6) return stats.ch;
    if (ay >= ax * 1.6) return stats.vertCh || "│";
    return dirX * dirY >= 0 ? "\\" : "/";
  }

  fireLance(playerX, playerY, target, stats, enemyManager, particles, audio, killedEnemies) {
    const dx = target.x - playerX;
    const dy = target.y - playerY;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return false;

    const dirX = dx / dist;
    const dirY = dy / dist;
    const perpX = -dirY;
    const perpY = dirX;

    const beamRange = stats.range * (1 + (this.areaMultiplier - 1) * 0.5);
    const beamHalfWidth = stats.area * this.areaMultiplier;
    const damage = stats.damage * this.damageMultiplier;
    const powerScale = stats.damage / 15;
    const enemies = enemyManager.list;

    const count = stats.count;
    const offsetStep = 1.25;

    for (let k = 0; k < count; k++) {
      const offset = (k - (count - 1) / 2) * offsetStep;
      const ox = playerX + perpX * offset;
      const oy = playerY + perpY * offset;

      // Etsi kaikki säteen reitille osuvat viholliset etäisyysjärjestyksessä
      const hits = [];
      for (const enemy of enemies) {
        const rx = enemy.x - ox;
        const ry = enemy.y - oy;
        const along = rx * dirX + ry * dirY;
        if (along < 0.3 || along > beamRange) continue;

        const perpDist = Math.abs(rx * perpX + ry * perpY);
        const extraR = Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        if (perpDist <= beamHalfWidth + extraR) {
          hits.push({ id: enemy.id, along });
        }
      }

      hits.sort((a, b) => a.along - b.along);
      const maxHits = Math.max(1, stats.pierce || 1);
      const selected = hits.slice(0, maxHits);

      let visualLen = beamRange;
      if (hits.length >= maxHits && selected.length > 0) {
        visualLen = Math.min(beamRange, selected[selected.length - 1].along + 1.0);
      }

      for (const hit of selected) {
        const idx = enemies.findIndex((e) => e.id === hit.id);
        if (idx === -1) continue;
        this.applyHit(
          idx,
          damage,
          dirX * stats.knockback,
          dirY * stats.knockback,
          "lance",
          powerScale,
          stats.color,
          enemyManager,
          particles,
          audio,
          killedEnemies
        );
      }

      if (selected.length === 0) {
        particles?.spawnWeaponMiss(ox + dirX * visualLen, oy + dirY * visualLen, "lance");
      }

      // Rakenna säteen merkkisolut
      const cells = [];
      const steps = Math.max(3, Math.ceil(visualLen * 1.15));
      for (let s = 1; s <= steps; s++) {
        const t = (s / steps) * visualLen;
        const px = ox + dirX * t;
        const py = oy + dirY * t;
        cells.push({
          x: px,
          y: py,
          ch: this.pickLanceChar(dirX, dirY, stats, s),
          color: stats.color,
          prio: 8,
        });

        if (stats.sparkCh && s % 2 === 0) {
          const side = s % 4 === 0 ? 1 : -1;
          cells.push({
            x: px + perpX * side * 0.9,
            y: py + perpY * side * 0.9,
            ch: stats.sparkCh,
            color: stats.secondaryColor,
            prio: 5,
          });
        }
      }

      this.lanceBeams.push({
        cells,
        secondaryColor: stats.secondaryColor,
        life: stats.speed,
        maxLife: stats.speed,
      });
    }

    audio?.playShoot("lance");
    return true;
  }

  updateLance(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const stats = this.getStats("lance");
    const enemies = enemyManager.list;

    if (stats) {
      this.timers.lance += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * this.fireRateMultiplier);
      if (this.timers.lance >= interval && enemies.length > 0) {
        const detectRange = stats.range * (1 + (this.areaMultiplier - 1) * 0.5) + 4;
        const target = this.findNearestEnemy(playerX, playerY, enemies, detectRange);
        if (target) {
          const fired = this.fireLance(
            playerX,
            playerY,
            target,
            stats,
            enemyManager,
            particles,
            audio,
            killedEnemies
          );
          if (fired) {
            this.timers.lance = 0;
          }
        }
      }
    }

    for (let i = this.lanceBeams.length - 1; i >= 0; i--) {
      this.lanceBeams[i].life -= dt;
      if (this.lanceBeams[i].life <= 0) {
        this.lanceBeams.splice(i, 1);
      }
    }
  }

  // ---------- 6. HAPPOKENTTÄ ----------
  spawnAcidPool(x, y, stats) {
    if (this.acidPools.length >= 12) {
      this.acidPools.shift();
    }
    this.acidPools.push({
      x,
      y,
      radius: stats.area * this.areaMultiplier,
      life: stats.speed,
      maxLife: stats.speed,
      tickTimer: 0,
      tickInterval: stats.tickInterval || 0.55,
      damage: stats.damage * this.damageMultiplier,
      slowFactor: stats.slowFactor || 0.3,
      knockback: stats.knockback || 0.2,
      powerScale: stats.damage / 10,
      ch: stats.ch,
      coreCh: stats.coreCh || "¤",
      edgeCh: stats.edgeCh,
      color: stats.color,
      edgeColor: stats.edgeColor,
      bubbleColor: stats.bubbleColor || stats.color,
    });
  }

  updateAcid(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const stats = this.getStats("acid");
    const enemies = enemyManager.list;

    if (stats) {
      this.timers.acid += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * this.fireRateMultiplier);
      if (this.timers.acid >= interval && enemies.length > 0) {
        const candidates = enemies.filter(
          (e) => Math.hypot(e.x - playerX, e.y - playerY) <= stats.range + 4
        );

        if (candidates.length > 0) {
          this.timers.acid = 0;
          const chosenSpots = [];

          for (let k = 0; k < stats.count; k++) {
            let pick = null;
            if (k === 0) {
              // Ensimmäinen lammikko lähimpään viholliseen
              pick = this.findNearestEnemy(playerX, playerY, candidates, stats.range + 4);
            } else {
              // Seuraava lammikko toiseen viholliseen eri kohdassa
              const farCandidates = candidates.filter((e) =>
                chosenSpots.every((s) => Math.hypot(e.x - s.x, e.y - s.y) >= 2.8)
              );
              const pool = farCandidates.length > 0 ? farCandidates : candidates;
              pick = pool[Math.floor(Math.random() * pool.length)];
            }

            if (pick) {
              const jitterX = k > 0 && candidates.length === 1 ? (Math.random() - 0.5) * 4.5 : 0;
              const jitterY = k > 0 && candidates.length === 1 ? (Math.random() - 0.5) * 4.5 : 0;
              const spot = { x: pick.x + jitterX, y: pick.y + jitterY };
              chosenSpots.push(spot);
              this.spawnAcidPool(spot.x, spot.y, stats);
            }
          }

          audio?.playShoot("acid");
        }
      }
    }

    for (let i = this.acidPools.length - 1; i >= 0; i--) {
      const pool = this.acidPools[i];
      pool.life -= dt;
      if (pool.life <= 0) {
        this.acidPools.splice(i, 1);
        continue;
      }

      // Jatkuva hidastus kaikille lammikon päällä oleville vihollisille
      for (const enemy of enemies) {
        const extraR = Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        if (Math.hypot(enemy.x - pool.x, enemy.y - pool.y) <= pool.radius + extraR) {
          enemyManager.applySlow(enemy, pool.slowFactor, 0.35);
        }
      }

      pool.tickTimer -= dt;
      if (pool.tickTimer <= 0) {
        pool.tickTimer += pool.tickInterval;
        for (let j = enemies.length - 1; j >= 0; j--) {
          const enemy = enemies[j];
          const dx = enemy.x - pool.x;
          const dy = enemy.y - pool.y;
          const dist = Math.hypot(dx, dy);
          const extraR = Math.max(0, (enemy.hitRadius || 0.55) - 0.55);

          if (dist <= pool.radius + extraR) {
            const len = Math.max(0.001, dist);
            this.applyHit(
              j,
              pool.damage,
              (dx / len) * pool.knockback,
              (dy / len) * pool.knockback,
              "acid",
              pool.powerScale,
              pool.color,
              enemyManager,
              particles,
              audio,
              killedEnemies
            );
          }
        }
      }
    }
  }

  // ---------- PÄÄPÄIVITYS & PIIRTO ----------
  update(dt, playerX, playerY, enemyManager, particles, audio) {
    this.animTime += dt;
    const killedEnemies = [];

    this.updatePulse(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateOrbit(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateLightning(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateShockwave(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateLance(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateAcid(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);

    return killedEnemies;
  }

  draw(grid, camX, camY, playerX, playerY) {
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);
    const bubblePhase = Math.floor(this.animTime * 6);

    // 0. Maassa olevat happokentät (prio 2: maaston päällä, esineiden ja vihollisten alla)
    for (const pool of this.acidPools) {
      const rCeil = Math.ceil(pool.radius);
      const baseWx = Math.round(pool.x);
      const baseWy = Math.round(pool.y);
      const fading = pool.life < 0.75;

      for (let oy = -rCeil; oy <= rCeil; oy++) {
        for (let ox = -rCeil; ox <= rCeil; ox++) {
          const dist = Math.hypot(ox, oy);
          if (dist > pool.radius) continue;

          const wx = baseWx + ox;
          const wy = baseWy + oy;
          const cellHash = Math.abs((wx * 31) ^ (wy * 17));

          if (fading && (cellHash + bubblePhase) % 2 === 0) {
            continue;
          }

          const sx = centerX + (wx - camX);
          const sy = centerY + (wy - camY);

          if (dist > pool.radius - 0.85) {
            if (pool.edgeCh) {
              grid.setCell(sx, sy, pool.edgeCh, pool.edgeColor, 2);
            } else if ((cellHash + bubblePhase) % 2 === 0) {
              grid.setCell(sx, sy, pool.ch, pool.edgeColor, 2);
            }
            continue;
          }

          if (dist < 0.75 || (cellHash + bubblePhase) % 7 === 0) {
            grid.setCell(sx, sy, pool.coreCh, fading ? pool.edgeColor : pool.bubbleColor, 2);
          } else {
            grid.setCell(sx, sy, pool.ch, fading ? pool.edgeColor : pool.color, 2);
          }
        }
      }
    }

    // 1. Iskuaallot
    for (const wave of this.shockwaves) {
      const steps = Math.max(24, Math.ceil(2 * Math.PI * wave.radius * 2.1));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const wx = wave.x + Math.cos(a) * wave.radius;
        const wy = wave.y + Math.sin(a) * wave.radius;
        grid.setCell(centerX + (wx - camX), centerY + (wy - camY), wave.ch, wave.color, 7);

        if (wave.innerCh && wave.radius > 2.2 && s % 2 === 0) {
          const ir = wave.radius - 1.1;
          const ix = wave.x + Math.cos(a) * ir;
          const iy = wave.y + Math.sin(a) * ir;
          grid.setCell(centerX + (ix - camX), centerY + (iy - camY), wave.innerCh, wave.innerColor, 5);
        }
      }
    }

    // 2. Ketjusalamat
    for (const arc of this.lightningArcs) {
      const fading = arc.life < arc.maxLife * 0.45;
      for (const seg of arc.segments) {
        const color = fading ? arc.secondaryColor : seg.color;
        grid.setCell(
          centerX + (seg.x - camX),
          centerY + (seg.y - camY),
          seg.ch,
          color,
          seg.prio || 8
        );
      }
      for (const node of arc.nodes) {
        const color = fading ? arc.secondaryColor : node.color;
        grid.setCell(centerX + (node.x - camX), centerY + (node.y - camY), node.ch, color, 8);
      }
    }

    // 3. Kiskosäteet
    for (const beam of this.lanceBeams) {
      const fading = beam.life < beam.maxLife * 0.45;
      for (const cell of beam.cells) {
        const color = fading ? beam.secondaryColor : cell.color;
        grid.setCell(
          centerX + (cell.x - camX),
          centerY + (cell.y - camY),
          cell.ch,
          color,
          cell.prio || 8
        );
      }
    }

    // 4. Kiertorata
    const orbitStats = this.getStats("orbit");
    if (orbitStats) {
      for (let k = 0; k < orbitStats.count; k++) {
        const angle = this.orbitAngle + (k / orbitStats.count) * Math.PI * 2;
        const ox = playerX + Math.cos(angle) * orbitStats.range;
        const oy = playerY + Math.sin(angle) * orbitStats.range;
        const sx = centerX + (ox - camX);
        const sy = centerY + (oy - camY);

        const trail = this.orbitTrails[k] || [];
        if (orbitStats.tailCh) {
          for (let t = 1; t < trail.length; t++) {
            grid.setCell(
              centerX + (trail[t].x - camX),
              centerY + (trail[t].y - camY),
              orbitStats.tailCh,
              orbitStats.tailColor,
              7
            );
          }
        }

        if (orbitStats.auraCh) {
          grid.setCell(sx - 1, sy, orbitStats.auraCh, orbitStats.auraColor, 7);
          grid.setCell(sx + 1, sy, orbitStats.auraCh, orbitStats.auraColor, 7);
        }

        grid.setCell(sx, sy, orbitStats.ch, orbitStats.color, 8);
      }
    }

    // 5. Pulssitykin ammukset
    for (const b of this.projectiles) {
      const sx = centerX + (b.x - camX);
      const sy = centerY + (b.y - camY);

      if (b.tailCh && b.history.length > 0) {
        for (const h of b.history) {
          grid.setCell(
            centerX + (h.x - camX),
            centerY + (h.y - camY),
            b.tailCh,
            b.tailColor,
            7
          );
        }
      }

      if (b.auraCh) {
        grid.setCell(sx - 1, sy, b.auraCh, b.auraColor, 7);
        grid.setCell(sx + 1, sy, b.auraCh, b.auraColor, 7);
        if (b.area >= 1.8) {
          grid.setCell(sx, sy - 1, b.auraCh, b.auraColor, 7);
          grid.setCell(sx, sy + 1, b.auraCh, b.auraColor, 7);
        }
      }

      grid.setCell(sx, sy, b.ch, b.color, 8);
    }
  }
}