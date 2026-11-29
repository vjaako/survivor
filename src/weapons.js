import { WEAPONS } from "./config.js";

export class WeaponManager {
  constructor() {
    this.reset();
  }

  reset() {
    this.levels = {
      pulse: 1,
      orbit: 0,
      lightning: 0,
      shockwave: 0,
    };

    this.timers = {
      pulse: 0,
      lightning: 0,
      shockwave: 0,
    };

    this.orbitAngle = 0;
    this.orbitHitCooldowns = new Map();
    this.orbitTrails = [];

    this.projectiles = [];
    this.lightningArcs = [];
    this.shockwaves = [];
    this.pendingWaves = [];

    this.kills = 0;
    this.damageMultiplier = 1;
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

  getStats(weaponId) {
    const lv = this.levels[weaponId] || 0;
    if (lv <= 0) return null;
    const cfg = WEAPONS[weaponId];
    return cfg.levels[lv - 1];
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
          icon: cfg.id === "lightning" ? cfg.icon : stats.ch,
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
        area: stats.area,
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
      const interval = 1 / Math.max(0.1, stats.fireRate);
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
        // Hillitty maahuti-efekti, jos ammus ei osunut kehenkään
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

        const dist = Math.hypot(enemy.x - b.x, enemy.y - b.y);
        if (dist <= b.area) {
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

    // Vähennetään viholliskohtaisia osuma-cooldowneja
    for (const [id, cd] of this.orbitHitCooldowns.entries()) {
      if (cd - dt <= 0) {
        this.orbitHitCooldowns.delete(id);
      } else {
        this.orbitHitCooldowns.set(id, cd - dt);
      }
    }

    this.orbitAngle = (this.orbitAngle + stats.speed * dt) % (Math.PI * 2);

    while (this.orbitTrails.length < stats.count) {
      this.orbitTrails.push([]);
    }
    if (this.orbitTrails.length > stats.count) {
      this.orbitTrails.length = stats.count;
    }

    const hitCooldown = 1 / Math.max(0.2, stats.fireRate);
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

        const dist = Math.hypot(enemy.x - ox, enemy.y - oy);
        if (dist <= stats.area) {
          this.orbitHitCooldowns.set(enemy.id, hitCooldown);
          anyHit = true;

          // Säteittäinen tönäisy ulospäin pelaajasta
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
    const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy) * 1.15));
    const perpX = -dy / Math.max(0.001, Math.hypot(dx, dy));
    const perpY = dx / Math.max(0.001, Math.hypot(dx, dy));

    const diagChar = (dx * dy >= 0) ? "\\" : "/";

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

    const chosen = [first];
    const visitedIds = new Set([first.id]);
    let current = first;

    for (let hop = 1; hop < stats.count; hop++) {
      const next = this.findNearestEnemy(
        current.x,
        current.y,
        enemies,
        stats.area,
        visitedIds
      );
      if (!next) break;
      chosen.push(next);
      visitedIds.add(next.id);
      current = next;
    }

    // Rakennetaan visuaalinen salamaketju ennen vahingon jakoa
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

    // Jaetaan vahinko ID:n perusteella, jotta usean vihollisen kuolema ei sotke indeksejä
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
      const interval = 1 / Math.max(0.1, stats.fireRate);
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
      maxRadius: stats.range,
      speed: stats.speed,
      thickness: stats.area,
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
      const interval = 1 / Math.max(0.1, stats.fireRate);
      if (this.timers.shockwave >= interval && enemies.length > 0) {
        const nearby = this.findNearestEnemy(playerX, playerY, enemies, stats.range + 4.5);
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

        if (Math.abs(dist - wave.radius) <= wave.thickness) {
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
          // Hillitty huti-haihtuminen renkaan ulkoreunalle, jos yhtään vihollista ei jäänyt aaltoon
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

  // ---------- PÄÄPÄIVITYS & PIIRTO ----------
  update(dt, playerX, playerY, enemyManager, particles, audio) {
    const killedEnemies = [];

    this.updatePulse(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateOrbit(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateLightning(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateShockwave(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);

    return killedEnemies;
  }

  draw(grid, camX, camY, playerX, playerY) {
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);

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

    // 3. Kiertorata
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

    // 4. Pulssitykin ammukset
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