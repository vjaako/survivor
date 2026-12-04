import { WEAPONS, EVOLUTIONS } from "./config.js";

const ICON_FROM_CONFIG_IDS = new Set(["lightning", "lance", "acid"]);

export class WeaponManager {
  constructor() {
    this.reset();
  }

  reset() {
    this.levels = {};
    this.evolutions = {};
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
    this.tempFireRateMultiplier = 1;
    this.areaMultiplier = 1;
  }

  setWeaponLevel(weaponId, level) {
    const cfg = WEAPONS[weaponId];
    if (!cfg) return;
    const clamped = Math.max(0, Math.min(cfg.maxLevel, Math.floor(level)));
    const prev = this.levels[weaponId] || 0;
    this.levels[weaponId] = clamped;

    if (prev === 0 && clamped > 0 && weaponId in this.timers) {
      this.timers[weaponId] = 999;
    }
  }

  syncWeaponLevels(weaponLevels) {
    for (const weaponId of Object.keys(WEAPONS)) {
      this.setWeaponLevel(weaponId, weaponLevels[weaponId] || 0);
    }
  }

  syncEvolutions(evolutions = {}) {
    const next = {};
    for (const [baseWeaponId, evoId] of Object.entries(evolutions)) {
      const evo = EVOLUTIONS[evoId];
      if (evo && evo.baseWeaponId === baseWeaponId) {
        next[baseWeaponId] = evoId;
        if (!this.evolutions[baseWeaponId] && baseWeaponId in this.timers) {
          this.timers[baseWeaponId] = 999;
        }
      }
    }
    this.evolutions = next;
  }

  setDamageMultiplier(mult) {
    this.damageMultiplier = Math.max(0.1, mult);
  }

  setModifiers({ damageMult = 1, fireRateMult = 1, areaMult = 1 } = {}) {
    this.damageMultiplier = Math.max(0.1, damageMult);
    this.fireRateMultiplier = Math.max(0.1, fireRateMult);
    this.areaMultiplier = Math.max(0.5, areaMult);
  }

  setTempFireRateMultiplier(mult = 1) {
    this.tempFireRateMultiplier = Math.max(0.1, mult);
  }

  getEffectiveFireRateMult() {
    return this.fireRateMultiplier * this.tempFireRateMultiplier;
  }

  getEvolution(weaponId) {
    const evoId = this.evolutions[weaponId];
    return evoId ? EVOLUTIONS[evoId] || null : null;
  }

  getEffectiveWeapon(weaponId) {
    const evo = this.getEvolution(weaponId);
    if (evo) {
      return {
        stats: evo.stats,
        isEvolved: true,
        impactStyle: evo.impactStyle || evo.id,
        soundId: evo.id,
        evo,
      };
    }

    const lv = this.levels[weaponId] || 0;
    if (lv <= 0) return null;
    const cfg = WEAPONS[weaponId];
    if (!cfg) return null;

    return {
      stats: cfg.levels[lv - 1],
      isEvolved: false,
      impactStyle: cfg.impactStyle || weaponId,
      soundId: weaponId,
      evo: null,
    };
  }

  getStats(weaponId) {
    return this.getEffectiveWeapon(weaponId)?.stats || null;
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
      const evo = this.getEvolution(cfg.id);
      if (evo) {
        active.push({
          id: evo.id,
          baseWeaponId: cfg.id,
          name: evo.name,
          level: "★",
          icon: evo.icon,
          color: evo.color,
          evolved: true,
        });
        continue;
      }

      const lv = this.levels[cfg.id] || 0;
      if (lv > 0) {
        const stats = cfg.levels[lv - 1];
        active.push({
          id: cfg.id,
          baseWeaponId: cfg.id,
          name: cfg.name,
          level: lv,
          icon: this.getDisplayIcon(cfg, stats),
          color: stats.color,
          evolved: false,
        });
      }
    }
    return active;
  }

  findNearestEnemy(fromX, fromY, enemies, maxDist = Infinity, excludeIds = null) {
    let nearest = null;
    let bestDist = maxDist;
    let bestSafeSq =
      bestDist === Infinity ? Infinity : (bestDist + 1e-6) * (bestDist + 1e-6);

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (excludeIds && excludeIds.has(enemy.id)) continue;
      const dx = enemy.x - fromX;
      const dy = enemy.y - fromY;
      if (dx * dx + dy * dy > bestSafeSq) continue;

      const dist = Math.hypot(dx, dy);
      if (dist <= bestDist) {
        bestDist = dist;
        bestSafeSq = (bestDist + 1e-6) * (bestDist + 1e-6);
        nearest = enemy;
      }
    }
    return nearest;
  }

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
    const audioMat = enemy.material || "flesh";
    const vfxMat = enemy.vfxMaterial || audioMat;
    const size = enemy.size || 1;
    const isElite = Boolean(enemy.isElite);

    const killed = enemyManager.damageEnemy(enemyIndex, damage, kbX, kbY);

    if (particles) {
      particles.spawnWeaponImpact(hitX, hitY, impactStyle, powerScale, colorOverride);
      particles.spawnMaterialHit(hitX, hitY, vfxMat, kbX, kbY);
    }

    if (killed) {
      this.kills += 1;
      killedEnemies.push(killed);
      if (particles) {
        const kbLen = Math.hypot(kbX, kbY);
        const dirX = kbLen > 0.001 ? kbX / kbLen : 0;
        const dirY = kbLen > 0.001 ? kbY / kbLen : 0;
        particles.spawnMaterialDeath(hitX, hitY, vfxMat, size, dirX, dirY, isElite);

        const evoDef = EVOLUTIONS[impactStyle];
        const wfx = evoDef?.vfx || WEAPONS[impactStyle]?.vfx || null;
        if (!killed.isBoss) {
          const hpBefore = killed.lastHitHpBefore || 0;
          const applied = killed.lastHitApplied || damage;
          if (hpBefore > 0 && applied >= hpBefore * 2.0 && kbLen > 0.001) {
            particles.spawnOverkillSplatter(
              hitX,
              hitY,
              dirX,
              dirY,
              wfx?.ramp || "bismuth_prism",
              vfxMat
            );
          } else if (evoDef && wfx?.killBurstPattern) {
            particles.spawnPattern(wfx.killBurstPattern, hitX, hitY, wfx.ramp || "bismuth_prism", {
              scale: 1.0,
              count: 4,
              dirX,
              dirY,
              prio: 6,
              bgPulse: false,
            });
          }
        }
      }
      audio?.playKill(audioMat);
    } else {
      audio?.playHit(audioMat);
    }

    return killed;
  }

  // ---------- 1. PULSSITYKKI / YLIKUORMATYKKI ----------
  firePulse(fromX, fromY, target, effective, audio) {
    const { stats, impactStyle, soundId } = effective;
    const dx = target.x - fromX;
    const dy = target.y - fromY;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return;

    const baseAngle = Math.atan2(dy, dx);
    const count = stats.count;
    const spreadStep = effective.isEvolved ? 0.16 : 0.2;
    const tailLen = stats.tailLength || 0;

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
        impactStyle,
        hitIds: new Set(),
        hadHit: false,
        powerScale: stats.damage / 12,
        ch: stats.ch,
        color: stats.color,
        tailCh: stats.tailCh,
        tailColor: stats.tailColor,
        tailLength: tailLen,
        auraCh: stats.auraCh,
        auraColor: stats.auraColor,
        histX: tailLen > 0 ? new Float32Array(tailLen) : null,
        histY: tailLen > 0 ? new Float32Array(tailLen) : null,
        histCount: 0,
        histHead: 0,
      });
    }

    audio?.playShoot(soundId);
  }

  updatePulse(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("pulse");
    const enemies = enemyManager.list;
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats } = effective;
      this.timers.pulse += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * rateMult);
      if (this.timers.pulse >= interval && enemies.length > 0) {
        const target = this.findNearestEnemy(playerX, playerY, enemies, stats.range + 6);
        if (target) {
          this.timers.pulse = 0;
          this.firePulse(playerX, playerY, target, effective, audio);
        }
      }
    }

    const projs = this.projectiles;
    for (let i = projs.length - 1; i >= 0; i--) {
      const b = projs[i];

      if (b.tailLength > 0 && b.histX) {
        b.histHead = (b.histHead + 1) % b.tailLength;
        b.histX[b.histHead] = b.x;
        b.histY[b.histHead] = b.y;
        if (b.histCount < b.tailLength) b.histCount += 1;
      }

      const stepX = b.vx * dt;
      const stepY = b.vy * dt;
      b.x += stepX;
      b.y += stepY;
      b.traveled += Math.hypot(stepX, stepY);

      if (b.traveled >= b.maxRange) {
        if (!b.hadHit) {
          particles?.spawnWeaponMiss(b.x, b.y, b.impactStyle || "pulse");
        }
        projs.splice(i, 1);
        continue;
      }

      let spent = false;
      const bx = b.x;
      const by = b.y;
      const bArea = b.area;

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (b.hitIds.has(enemy.id)) continue;

        const maxR = bArea + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const dx = enemy.x - bx;
        const dy = enemy.y - by;
        const maxRSafe = maxR + 1e-6;
        if (dx * dx + dy * dy > maxRSafe * maxRSafe) continue;

        if (Math.hypot(dx, dy) <= maxR) {
          b.hitIds.add(enemy.id);
          b.hadHit = true;

          this.applyHit(
            j,
            b.damage,
            b.dirX * b.knockback,
            b.dirY * b.knockback,
            b.impactStyle || "pulse",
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
        projs.splice(i, 1);
      }
    }
  }

  // ---------- 2. KIERTORATA / PLASMAKEHÄ ----------
  updateOrbit(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("orbit");
    if (!effective) {
      this.orbitTrails = [];
      return;
    }

    const { stats, impactStyle, soundId } = effective;
    const rateMult = this.getEffectiveFireRateMult();

    for (const [id, cd] of this.orbitHitCooldowns.entries()) {
      if (cd - dt <= 0) {
        this.orbitHitCooldowns.delete(id);
      } else {
        this.orbitHitCooldowns.set(id, cd - dt);
      }
    }

    this.orbitAngle = (this.orbitAngle + stats.speed * rateMult * dt) % (Math.PI * 2);

    const trailCap = (stats.tailLength || 0) + 1;
    while (this.orbitTrails.length < stats.count) {
      this.orbitTrails.push({
        x: new Float32Array(trailCap),
        y: new Float32Array(trailCap),
        cap: trailCap,
        head: 0,
        count: 0,
      });
    }
    if (this.orbitTrails.length > stats.count) {
      this.orbitTrails.length = stats.count;
    }

    const hitCooldown = 1 / Math.max(0.2, stats.fireRate * rateMult);
    const hitArea = stats.area * this.areaMultiplier;
    const damage = stats.damage * this.damageMultiplier;
    const powerScale = stats.damage / 10;
    const enemies = enemyManager.list;
    const enemyProjs = enemyManager.projectiles;
    let anyHit = false;

    for (let k = 0; k < stats.count; k++) {
      const angle = this.orbitAngle + (k / stats.count) * Math.PI * 2;
      const ox = playerX + Math.cos(angle) * stats.range;
      const oy = playerY + Math.sin(angle) * stats.range;

      let trail = this.orbitTrails[k];
      if (trail.cap !== trailCap) {
        trail = {
          x: new Float32Array(trailCap),
          y: new Float32Array(trailCap),
          cap: trailCap,
          head: 0,
          count: 0,
        };
        this.orbitTrails[k] = trail;
      }
      trail.head = (trail.head + 1) % trail.cap;
      trail.x[trail.head] = ox;
      trail.y[trail.head] = oy;
      if (trail.count < trail.cap) trail.count += 1;

      if (stats.clearProjectiles && enemyProjs.length > 0) {
        const blockR =
          stats.projectileClearRadius != null
            ? stats.projectileClearRadius
            : Math.min(hitArea, 1.35);
        const blockSafeSq = (blockR + 1e-6) * (blockR + 1e-6);
        for (let pIdx = enemyProjs.length - 1; pIdx >= 0; pIdx--) {
          const p = enemyProjs[pIdx];
          const pdx = p.x - ox;
          const pdy = p.y - oy;
          if (pdx * pdx + pdy * pdy <= blockSafeSq && Math.hypot(pdx, pdy) <= blockR) {
            particles?.spawnProjectileClear(p.x, p.y);
            enemyProjs.splice(pIdx, 1);
          }
        }
      }

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (this.orbitHitCooldowns.has(enemy.id)) continue;

        const maxR = hitArea + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const edx = enemy.x - ox;
        const edy = enemy.y - oy;
        const maxRSafe = maxR + 1e-6;
        if (edx * edx + edy * edy > maxRSafe * maxRSafe) continue;

        if (Math.hypot(edx, edy) <= maxR) {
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
            impactStyle,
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
      audio?.playShoot(soundId);
    }
  }

  // ---------- 3. KETJUSALAMA / UKKOSMYRSKY ----------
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

  fireLightning(playerX, playerY, effective, enemyManager, particles, audio, killedEnemies) {
    const { stats, impactStyle, soundId } = effective;
    const enemies = enemyManager.list;
    const first = this.findNearestEnemy(playerX, playerY, enemies, stats.range);
    if (!first) return false;

    const hopRange = stats.area * this.areaMultiplier;
    const chosen = [first];
    const visitedIds = new Set([first.id]);
    let current = first;

    for (let hop = 1; hop < stats.count; hop++) {
      const next = this.findNearestEnemy(current.x, current.y, enemies, hopRange, visitedIds);
      if (!next) break;
      chosen.push(next);
      visitedIds.add(next.id);
      current = next;
    }

    const segments = [];
    const nodes = [];
    let prevX = playerX;
    let prevY = playerY;

    for (let c = 0; c < chosen.length; c++) {
      const target = chosen[c];
      segments.push(...this.buildLightningSegment(prevX, prevY, target.x, target.y, stats));
      nodes.push({ x: target.x, y: target.y, ch: stats.ch, color: stats.color });

      if (stats.splashRadius > 0) {
        segments.push(
          { x: target.x + 1.4, y: target.y, ch: "✦", color: stats.secondaryColor, prio: 7 },
          { x: target.x - 1.4, y: target.y, ch: "✦", color: stats.secondaryColor, prio: 7 },
          { x: target.x, y: target.y + 1.4, ch: "✦", color: stats.secondaryColor, prio: 7 },
          { x: target.x, y: target.y - 1.4, ch: "✦", color: stats.secondaryColor, prio: 7 }
        );
      }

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

    audio?.playShoot(soundId);

    const damage = stats.damage * this.damageMultiplier;
    const powerScale = stats.damage / 14;
    const splashRadius = stats.splashRadius ? stats.splashRadius * this.areaMultiplier : 0;
    const splashDamage = damage * (stats.splashDamageMult || 0.55);

    for (let c = 0; c < chosen.length; c++) {
      const target = chosen[c];
      const tx = target.x;
      const ty = target.y;
      const targetId = target.id;

      let idx = -1;
      for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
        if (enemies[eIdx].id === targetId) {
          idx = eIdx;
          break;
        }
      }
      if (idx !== -1) {
        const e = enemies[idx];
        const dx = e.x - playerX;
        const dy = e.y - playerY;
        const len = Math.max(0.001, Math.hypot(dx, dy));

        this.applyHit(
          idx,
          damage,
          (dx / len) * stats.knockback,
          (dy / len) * stats.knockback,
          impactStyle,
          powerScale,
          stats.color,
          enemyManager,
          particles,
          audio,
          killedEnemies
        );
      }

      if (splashRadius > 0) {
        for (let j = enemies.length - 1; j >= 0; j--) {
          const other = enemies[j];
          if (other.id === targetId) continue;

          const maxR = splashRadius + Math.max(0, (other.hitRadius || 0.55) - 0.55);
          const sdx = other.x - tx;
          const sdy = other.y - ty;
          const maxRSafe = maxR + 1e-6;
          if (sdx * sdx + sdy * sdy > maxRSafe * maxRSafe) continue;

          const sdist = Math.hypot(sdx, sdy);
          if (sdist <= maxR) {
            const slen = Math.max(0.001, sdist);
            this.applyHit(
              j,
              splashDamage,
              (sdx / slen) * stats.knockback * 0.65,
              (sdy / slen) * stats.knockback * 0.65,
              impactStyle,
              powerScale * 0.75,
              stats.secondaryColor,
              enemyManager,
              particles,
              audio,
              killedEnemies
            );
          }
        }
      }
    }

    return true;
  }

  updateLightning(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("lightning");
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats } = effective;
      this.timers.lightning += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * rateMult);
      if (this.timers.lightning >= interval && enemyManager.list.length > 0) {
        const fired = this.fireLightning(
          playerX,
          playerY,
          effective,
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

  // ---------- 4. ISKUAALTO / SUPERNOVA ----------
  spawnShockwaveRing(x, y, effective, audio) {
    const { stats, impactStyle, soundId } = effective;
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
      impactStyle,
      clearProjectiles: Boolean(stats.clearProjectiles),
      hitIds: new Set(),
      hadHit: false,
      ch: stats.ch,
      color: stats.color,
      innerCh: stats.innerCh,
      innerColor: stats.innerColor,
    });
    audio?.playShoot(soundId);
  }

  updateShockwave(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("shockwave");
    const enemies = enemyManager.list;
    const enemyProjs = enemyManager.projectiles;
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats } = effective;
      this.timers.shockwave += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * rateMult);
      if (this.timers.shockwave >= interval && enemies.length > 0) {
        const detectRange = stats.range * this.areaMultiplier + 4.5;
        const nearby = this.findNearestEnemy(playerX, playerY, enemies, detectRange);
        if (nearby) {
          this.timers.shockwave = 0;
          this.spawnShockwaveRing(playerX, playerY, effective, audio);
          for (let w = 1; w < stats.count; w++) {
            this.pendingWaves.push({ delay: w * 0.17, effective });
          }
        }
      }
    }

    for (let i = this.pendingWaves.length - 1; i >= 0; i--) {
      this.pendingWaves[i].delay -= dt;
      if (this.pendingWaves[i].delay <= 0) {
        const queued = this.pendingWaves.splice(i, 1)[0];
        this.spawnShockwaveRing(playerX, playerY, queued.effective, audio);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const wave = this.shockwaves[i];
      wave.radius += wave.speed * dt;
      const wx = wave.x;
      const wy = wave.y;
      const wr = wave.radius;
      const wt = wave.thickness;

      if (wave.clearProjectiles && enemyProjs.length > 0) {
        const clearR = wr + wt;
        const clearSafeSq = (clearR + 1e-6) * (clearR + 1e-6);
        for (let pIdx = enemyProjs.length - 1; pIdx >= 0; pIdx--) {
          const p = enemyProjs[pIdx];
          const pdx = p.x - wx;
          const pdy = p.y - wy;
          if (pdx * pdx + pdy * pdy <= clearSafeSq && Math.hypot(pdx, pdy) <= clearR) {
            particles?.spawnProjectileClear(p.x, p.y);
            enemyProjs.splice(pIdx, 1);
            wave.hadHit = true;
          }
        }
      }

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (wave.hitIds.has(enemy.id)) continue;

        const tol = wt + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const maxR = wr + tol + 1e-6;
        const minR = Math.max(0, wr - tol - 1e-6);
        const dx = enemy.x - wx;
        const dy = enemy.y - wy;
        const distSq = dx * dx + dy * dy;
        if (distSq > maxR * maxR || distSq < minR * minR) continue;

        const dist = Math.hypot(dx, dy);
        if (Math.abs(dist - wr) <= tol) {
          wave.hitIds.add(enemy.id);
          wave.hadHit = true;

          const len = Math.max(0.001, dist);
          this.applyHit(
            j,
            wave.damage,
            (dx / len) * wave.knockback,
            (dy / len) * wave.knockback,
            wave.impactStyle || "shockwave",
            wave.powerScale,
            wave.color,
            enemyManager,
            particles,
            audio,
            killedEnemies
          );
        }
      }

      if (wr >= wave.maxRadius) {
        if (!wave.hadHit) {
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2 + Math.random() * 0.5;
            particles?.spawnWeaponMiss(
              wx + Math.cos(a) * wave.maxRadius,
              wy + Math.sin(a) * wave.maxRadius,
              wave.impactStyle || "shockwave"
            );
          }
        }
        this.shockwaves.splice(i, 1);
      }
    }
  }

  // ---------- 5. KISKOSÄDE / ANNIHILAATTORI ----------
  pickLanceChar(dirX, dirY, stats, stepIdx) {
    if (stats.coreCh && stepIdx % 3 === 0) return stats.coreCh;
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (ax >= ay * 1.6) return stats.ch;
    if (ay >= ax * 1.6) return stats.vertCh || "│";
    return dirX * dirY >= 0 ? "\\" : "/";
  }

  pickWideEdgeChar(dirX, dirY) {
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (ax >= ay * 1.6) return "─";
    if (ay >= ax * 1.6) return "│";
    return dirX * dirY >= 0 ? "\\" : "/";
  }

  fireLance(playerX, playerY, target, effective, enemyManager, particles, audio, killedEnemies) {
    const { stats, impactStyle, soundId } = effective;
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
    const offsetStep = stats.wide ? 1.85 : 1.25;
    const edgeChar = stats.wide ? this.pickWideEdgeChar(dirX, dirY) : null;

    for (let k = 0; k < count; k++) {
      const offset = (k - (count - 1) / 2) * offsetStep;
      const ox = playerX + perpX * offset;
      const oy = playerY + perpY * offset;

      const hits = [];
      for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
        const enemy = enemies[eIdx];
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
      const infinitePierce = (stats.pierce || 1) >= 99;
      const maxHits = Math.max(1, stats.pierce || 1);
      const selected = infinitePierce ? hits : hits.slice(0, maxHits);

      let visualLen = beamRange;
      if (!infinitePierce && hits.length >= maxHits && selected.length > 0) {
        visualLen = Math.min(beamRange, selected[selected.length - 1].along + 1.0);
      }

      for (let h = 0; h < selected.length; h++) {
        const hitId = selected[h].id;
        let idx = -1;
        for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
          if (enemies[eIdx].id === hitId) {
            idx = eIdx;
            break;
          }
        }
        if (idx === -1) continue;
        this.applyHit(
          idx,
          damage,
          dirX * stats.knockback,
          dirY * stats.knockback,
          impactStyle,
          powerScale,
          stats.color,
          enemyManager,
          particles,
          audio,
          killedEnemies
        );
      }

      if (selected.length === 0) {
        particles?.spawnWeaponMiss(ox + dirX * visualLen, oy + dirY * visualLen, impactStyle);
      }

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

        if (stats.wide && edgeChar) {
          cells.push(
            { x: px + perpX * 0.85, y: py + perpY * 0.85, ch: edgeChar, color: stats.secondaryColor, prio: 7 },
            { x: px - perpX * 0.85, y: py - perpY * 0.85, ch: edgeChar, color: stats.secondaryColor, prio: 7 }
          );
        }

        if (stats.sparkCh && s % 2 === 0) {
          const side = s % 4 === 0 ? 1 : -1;
          const sparkOffset = stats.wide ? 1.45 : 0.9;
          cells.push({
            x: px + perpX * side * sparkOffset,
            y: py + perpY * side * sparkOffset,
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

    audio?.playShoot(soundId);
    return true;
  }

  updateLance(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("lance");
    const enemies = enemyManager.list;
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats } = effective;
      this.timers.lance += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * rateMult);
      if (this.timers.lance >= interval && enemies.length > 0) {
        const detectRange = stats.range * (1 + (this.areaMultiplier - 1) * 0.5) + 4;
        const target = this.findNearestEnemy(playerX, playerY, enemies, detectRange);
        if (target) {
          const fired = this.fireLance(
            playerX,
            playerY,
            target,
            effective,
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

  // ---------- 6. HAPPOKENTTÄ / KORROOSIOMYRSKY ----------
  spawnAcidPool(x, y, effective) {
    const { stats, impactStyle } = effective;
    if (this.acidPools.length >= 18) {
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
      impactStyle,
      ch: stats.ch,
      coreCh: stats.coreCh || "¤",
      edgeCh: stats.edgeCh,
      color: stats.color,
      edgeColor: stats.edgeColor,
      bubbleColor: stats.bubbleColor || stats.color,
    });
  }

  updateAcid(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("acid");
    const enemies = enemyManager.list;
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats, soundId } = effective;
      this.timers.acid += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * rateMult);
      if (this.timers.acid >= interval && enemies.length > 0) {
        const maxDist = stats.range + 4;
        const maxSafeSq = (maxDist + 1e-6) * (maxDist + 1e-6);
        const candidates = [];
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          const dx = e.x - playerX;
          const dy = e.y - playerY;
          if (dx * dx + dy * dy <= maxSafeSq && Math.hypot(dx, dy) <= maxDist) {
            candidates.push(e);
          }
        }

        if (candidates.length > 0) {
          this.timers.acid = 0;
          const chosenSpots = [];

          for (let k = 0; k < stats.count; k++) {
            let pick = null;
            if (k === 0) {
              pick = this.findNearestEnemy(playerX, playerY, candidates, maxDist);
            } else {
              const farCandidates = [];
              for (let c = 0; c < candidates.length; c++) {
                const e = candidates[c];
                let farEnough = true;
                for (let s = 0; s < chosenSpots.length; s++) {
                  const sdx = e.x - chosenSpots[s].x;
                  const sdy = e.y - chosenSpots[s].y;
                  if (sdx * sdx + sdy * sdy < 2.80001 * 2.80001 && Math.hypot(sdx, sdy) < 2.8) {
                    farEnough = false;
                    break;
                  }
                }
                if (farEnough) farCandidates.push(e);
              }
              const pool = farCandidates.length > 0 ? farCandidates : candidates;
              pick = pool[Math.floor(Math.random() * pool.length)];
            }

            if (pick) {
              const jitterX = k > 0 && candidates.length === 1 ? (Math.random() - 0.5) * 4.5 : 0;
              const jitterY = k > 0 && candidates.length === 1 ? (Math.random() - 0.5) * 4.5 : 0;
              const spot = { x: pick.x + jitterX, y: pick.y + jitterY };
              chosenSpots.push(spot);
              this.spawnAcidPool(spot.x, spot.y, effective);
            }
          }

          audio?.playShoot(soundId);
        }
      }
    }

    const pools = this.acidPools;
    for (let i = pools.length - 1; i >= 0; i--) {
      const pool = pools[i];
      pool.life -= dt;
      if (pool.life <= 0) {
        pools.splice(i, 1);
        continue;
      }

      const px = pool.x;
      const py = pool.y;
      const pr = pool.radius;
      const slowFactor = pool.slowFactor;

      for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
        const enemy = enemies[eIdx];
        const maxR = pr + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const dx = enemy.x - px;
        const dy = enemy.y - py;
        const maxRSafe = maxR + 1e-6;
        if (dx * dx + dy * dy <= maxRSafe * maxRSafe && Math.hypot(dx, dy) <= maxR) {
          enemyManager.applySlow(enemy, slowFactor, 0.45);
        }
      }

      pool.tickTimer -= dt;
      if (pool.tickTimer <= 0) {
        pool.tickTimer += pool.tickInterval;
        for (let j = enemies.length - 1; j >= 0; j--) {
          const enemy = enemies[j];
          const maxR = pr + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
          const dx = enemy.x - px;
          const dy = enemy.y - py;
          const maxRSafe = maxR + 1e-6;
          if (dx * dx + dy * dy > maxRSafe * maxRSafe) continue;

          const dist = Math.hypot(dx, dy);
          if (dist <= maxR) {
            const len = Math.max(0.001, dist);
            this.applyHit(
              j,
              pool.damage,
              (dx / len) * pool.knockback,
              (dy / len) * pool.knockback,
              pool.impactStyle || "acid",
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
    const cols = grid.cols;
    const rows = grid.rows;
    const centerX = Math.floor(cols / 2);
    const centerY = Math.floor(rows / 2);
    const bubblePhase = Math.floor(this.animTime * 6);

    // 0. Happokentät (viewport culling + distSq)
    for (let i = 0; i < this.acidPools.length; i++) {
      const pool = this.acidPools[i];
      const baseWx = Math.round(pool.x);
      const baseWy = Math.round(pool.y);
      const psx = centerX + (baseWx - camX);
      const psy = centerY + (baseWy - camY);
      const rCeil = Math.ceil(pool.radius);
      if (psx + rCeil < -1 || psx - rCeil > cols + 1 || psy + rCeil < -1 || psy - rCeil > rows + 1) {
        continue;
      }

      const rSq = pool.radius * pool.radius;
      const edgeInner = Math.max(0, pool.radius - 0.85);
      const edgeInnerSq = edgeInner * edgeInner;
      const fading = pool.life < 0.85;

      for (let oy = -rCeil; oy <= rCeil; oy++) {
        const sy = psy + oy;
        if (sy < -1 || sy >= rows + 1) continue;
        const wy = baseWy + oy;
        const oySq = oy * oy;

        for (let ox = -rCeil; ox <= rCeil; ox++) {
          const distSq = ox * ox + oySq;
          if (distSq > rSq) continue;

          const sx = psx + ox;
          if (sx < -1 || sx >= cols + 1) continue;

          const wx = baseWx + ox;
          const cellHash = Math.abs((wx * 31) ^ (wy * 17));
          if (fading && (cellHash + bubblePhase) % 2 === 0) continue;

          if (distSq > edgeInnerSq) {
            if (pool.edgeCh) {
              grid.setCell(sx, sy, pool.edgeCh, pool.edgeColor, 2);
            } else if ((cellHash + bubblePhase) % 2 === 0) {
              grid.setCell(sx, sy, pool.ch, pool.edgeColor, 2);
            }
            continue;
          }

          if (!fading) {
            grid.setBg(sx, sy, pool.impactStyle === "corrosion_storm" ? "#1d2b08" : "#122407", 1);
          }
          if (distSq < 0.5625 || (cellHash + bubblePhase) % 7 === 0) {
            grid.setCell(sx, sy, pool.coreCh, fading ? pool.edgeColor : pool.bubbleColor, 2);
          } else {
            grid.setCell(sx, sy, pool.ch, fading ? pool.edgeColor : pool.color, 2);
          }
        }
      }
    }

    // 1. Iskuaallot & Supernovat
    for (let i = 0; i < this.shockwaves.length; i++) {
      const wave = this.shockwaves[i];
      const wx0 = centerX + (wave.x - camX);
      const wy0 = centerY + (wave.y - camY);
      if (
        wx0 + wave.radius < -2 ||
        wx0 - wave.radius > cols + 2 ||
        wy0 + wave.radius < -2 ||
        wy0 - wave.radius > rows + 2
      ) {
        continue;
      }

      const steps = Math.max(24, Math.ceil(2 * Math.PI * wave.radius * 2.1));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const wgx = wx0 + cosA * wave.radius;
        const wgy = wy0 + sinA * wave.radius;
        grid.setCell(wgx, wgy, wave.ch, wave.color, 7, null, wave.clearProjectiles);
        if (s % 2 === 0) {
          grid.setBg(wgx, wgy, wave.clearProjectiles ? "#2b1f05" : "#230b38", 1);
        }

        if (wave.innerCh && wave.radius > 2.2 && s % 2 === 0) {
          const ir = wave.radius - 1.1;
          grid.setCell(wx0 + cosA * ir, wy0 + sinA * ir, wave.innerCh, wave.innerColor, 5);
        }
      }
    }

    // 2. Ketjusalamat & Ukkosmyrskyt
    for (let i = 0; i < this.lightningArcs.length; i++) {
      const arc = this.lightningArcs[i];
      const fading = arc.life < arc.maxLife * 0.45;
      for (let s = 0; s < arc.segments.length; s++) {
        const seg = arc.segments[s];
        grid.setCell(
          centerX + (seg.x - camX),
          centerY + (seg.y - camY),
          seg.ch,
          fading ? arc.secondaryColor : seg.color,
          seg.prio || 8
        );
      }
      for (let n = 0; n < arc.nodes.length; n++) {
        const node = arc.nodes[n];
        grid.setCell(
          centerX + (node.x - camX),
          centerY + (node.y - camY),
          node.ch,
          fading ? arc.secondaryColor : node.color,
          8
        );
      }
    }

    // 3. Kiskosäteet & Annihilaattorit
    for (let i = 0; i < this.lanceBeams.length; i++) {
      const beam = this.lanceBeams[i];
      const fading = beam.life < beam.maxLife * 0.45;
      for (let c = 0; c < beam.cells.length; c++) {
        const cell = beam.cells[c];
        grid.setCell(
          centerX + (cell.x - camX),
          centerY + (cell.y - camY),
          cell.ch,
          fading ? beam.secondaryColor : cell.color,
          cell.prio || 8
        );
      }
    }

    // 4. Kiertorata & Plasmakehä
    const orbitEffective = this.getEffectiveWeapon("orbit");
    if (orbitEffective) {
      const orbitStats = orbitEffective.stats;
      for (let k = 0; k < orbitStats.count; k++) {
        const angle = this.orbitAngle + (k / orbitStats.count) * Math.PI * 2;
        const ox = playerX + Math.cos(angle) * orbitStats.range;
        const oy = playerY + Math.sin(angle) * orbitStats.range;
        const sx = centerX + (ox - camX);
        const sy = centerY + (oy - camY);

        const trail = this.orbitTrails[k];
        if (orbitStats.tailCh && trail && trail.count > 1) {
          for (let t = 1; t < trail.count; t++) {
            const idx = (trail.head - t + trail.cap) % trail.cap;
            grid.setCell(
              centerX + (trail.x[idx] - camX),
              centerY + (trail.y[idx] - camY),
              orbitStats.tailCh,
              orbitStats.tailColor,
              7
            );
          }
        }

        if (orbitStats.auraCh) {
          grid.setCell(sx - 1, sy, orbitStats.auraCh, orbitStats.auraColor, 7);
          grid.setCell(sx + 1, sy, orbitStats.auraCh, orbitStats.auraColor, 7);
          if (orbitEffective.isEvolved) {
            grid.setCell(sx, sy - 1, orbitStats.auraCh, orbitStats.auraColor, 7);
            grid.setCell(sx, sy + 1, orbitStats.auraCh, orbitStats.auraColor, 7);
          }
        }

        grid.setCell(sx, sy, orbitStats.ch, orbitStats.color, 8);
      }
    }

    // 5. Pulssitykin & Ylikuormatykin ammukset (viewport culling)
    for (let i = 0; i < this.projectiles.length; i++) {
      const b = this.projectiles[i];
      const sx = centerX + (b.x - camX);
      const sy = centerY + (b.y - camY);
      if (sx < -4 || sx >= cols + 4 || sy < -4 || sy >= rows + 4) continue;

      if (b.tailCh && b.histCount > 0 && b.histX) {
        for (let t = 0; t < b.histCount; t++) {
          const idx = (b.histHead - t + b.tailLength) % b.tailLength;
          grid.setCell(
            centerX + (b.histX[idx] - camX),
            centerY + (b.histY[idx] - camY),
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