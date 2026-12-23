import { HAZARD_CONFIG, IS_FULL_EDITION, PALETTE } from "./config.js";

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export class HazardManager {
  constructor() {
    this.list = [];
    this.nextId = 1;
    this.animTime = 0;
    this.spawnTimer = 0;

    // Uudelleenkäytettävä näyteolio 60 Hz silmukkaan (0 GC-allokaatiota)
    this._sample = {
      speedMult: 1,
      frictionMult: 1,
      accelMult: 1,
      flowX: 0,
      flowY: 0,
      damageMult: 1,
      fireRateMult: 1,
      inBog: false,
      inFrost: false,
      inResonance: false,
      resonanceCharge: 0,
      overloadDamage: 0,
      releasePulseCount: 0,
    };

    // Uudelleenkäytettävä puskuri hallituille Resonance Circle -purkauksille
    this._releasePulses = [];
  }

  reset() {
    this.list = [];
    this.nextId = 1;
    this.animTime = 0;
    this.spawnTimer = 0;
    this._releasePulses.length = 0;
    this._resetSample();
  }

  _resetSample() {
    const s = this._sample;
    s.speedMult = 1;
    s.frictionMult = 1;
    s.accelMult = 1;
    s.flowX = 0;
    s.flowY = 0;
    s.damageMult = 1;
    s.fireRateMult = 1;
    s.inBog = false;
    s.inFrost = false;
    s.inResonance = false;
    s.resonanceCharge = 0;
    s.overloadDamage = 0;
    s.releasePulseCount = 0;
    return s;
  }

  getReleasePulses() {
    return this._releasePulses;
  }

  getConfig(typeId) {
    return HAZARD_CONFIG.types?.[typeId] || null;
  }

  spawnHazard(typeId, x, y, options = null) {
    const cfg = this.getConfig(typeId);
    if (!cfg) return null;
    if (cfg.edition === "full" && !IS_FULL_EDITION) return null;

    const maxActive = HAZARD_CONFIG.maxActive || 16;
    if (this.list.length >= maxActive) {
      this.list.shift();
    }

    const telegraph =
      options && Number.isFinite(options.telegraph)
        ? Math.max(0, options.telegraph)
        : cfg.telegraphDuration || 1.2;
    const duration =
      options && Number.isFinite(options.duration)
        ? Math.max(1, options.duration)
        : cfg.duration || 20.0;

    const hazard = {
      id: this.nextId++,
      type: typeId,
      x,
      y,
      state: telegraph > 0 ? "telegraph" : "active",
      telegraphTimer: telegraph,
      maxTelegraph: Math.max(0.1, telegraph),
      life: duration,
      maxLife: duration,
      radius: 0,
      halfLen: 0,
      halfWidth: 0,
      dirX: 1,
      dirY: 0,
      charge: 0,
      overloadTimer: 0,
      wasPlayerInside: false,
    };

    if (typeId === "bog") {
      const rMin = cfg.radiusMin || 3.4;
      const rMax = cfg.radiusMax || 4.2;
      hazard.radius =
        options && Number.isFinite(options.radius)
          ? options.radius
          : rMin + Math.random() * Math.max(0, rMax - rMin);
    } else if (typeId === "frost_lane") {
      const lMin = cfg.lengthMin || 18;
      const lMax = cfg.lengthMax || 22;
      const len =
        options && Number.isFinite(options.length)
          ? options.length
          : lMin + Math.random() * Math.max(0, lMax - lMin);
      hazard.halfLen = len * 0.5;
      hazard.halfWidth = cfg.halfWidth || 1.65;

      const horizontal =
        options && typeof options.horizontal === "boolean"
          ? options.horizontal
          : Math.random() < 0.5;
      const sign =
        options && (options.sign === 1 || options.sign === -1)
          ? options.sign
          : Math.random() < 0.5
            ? 1
            : -1;
      hazard.dirX = horizontal ? sign : 0;
      hazard.dirY = horizontal ? 0 : sign;
    } else if (typeId === "verse_wall") {
      const lMin = cfg.lengthMin || 7;
      const lMax = cfg.lengthMax || 11;
      const len =
        options && Number.isFinite(options.length)
          ? options.length
          : lMin + Math.random() * Math.max(0, lMax - lMin);
      hazard.halfLen = len * 0.5;
      hazard.halfWidth = cfg.halfThickness || 0.72;
      const horizontal =
        options && typeof options.horizontal === "boolean"
          ? options.horizontal
          : Math.random() < 0.5;
      hazard.dirX = horizontal ? 1 : 0;
      hazard.dirY = horizontal ? 0 : 1;
    } else if (typeId === "resonance_circle") {
      hazard.radius =
        options && Number.isFinite(options.radius)
          ? options.radius
          : cfg.radius || 3.2;
    }

    this.list.push(hazard);
    return hazard;
  }

  spawnNearPlayer(typeId, playerX, playerY, dist = null, angle = null, options = null) {
    const a = angle !== null && angle !== undefined ? angle : Math.random() * Math.PI * 2;
    const minD = HAZARD_CONFIG.spawnMinDist || 9.0;
    const maxD = HAZARD_CONFIG.spawnMaxDist || 17.5;
    const d =
      dist !== null && dist !== undefined
        ? dist
        : minD + Math.random() * Math.max(1, maxD - minD);
    return this.spawnHazard(typeId, playerX + Math.cos(a) * d, playerY + Math.sin(a) * d, options);
  }

  pickWeightedType(stageHazards) {
    const types = Array.isArray(stageHazards?.types) && stageHazards.types.length > 0
      ? stageHazards.types
      : ["bog", "frost_lane", "verse_wall", "resonance_circle"];
    const weights = stageHazards?.weights || null;
    if (!weights) {
      return types[Math.floor(Math.random() * types.length)];
    }
    let total = 0;
    for (let i = 0; i < types.length; i++) {
      total += Math.max(0, Number(weights[types[i]]) || 0);
    }
    if (total <= 0) return types[0];
    let roll = Math.random() * total;
    for (let i = 0; i < types.length; i++) {
      roll -= Math.max(0, Number(weights[types[i]]) || 0);
      if (roll <= 0) return types[i];
    }
    return types[0];
  }

  isPointInOrientedBox(px, py, h, extraMargin = 0) {
    const dx = px - h.x;
    const dy = py - h.y;
    // dirX/dirY ovat akselisuuntaisia yksikkövektoreita (±1, 0) tai (0, ±1)
    const along = Math.abs(dx * h.dirX + dy * h.dirY);
    const perp = Math.abs(-dx * h.dirY + dy * h.dirX);
    return along <= h.halfLen + extraMargin && perp <= h.halfWidth + extraMargin;
  }

  pushOutOfWall(entity, h, entityRadius = 0.45) {
    const dx = entity.x - h.x;
    const dy = entity.y - h.y;
    const isHoriz = Math.abs(h.dirX) >= 0.5;
    const halfX = (isHoriz ? h.halfLen : h.halfWidth) + entityRadius;
    const halfY = (isHoriz ? h.halfWidth : h.halfLen) + entityRadius;

    if (Math.abs(dx) >= halfX || Math.abs(dy) >= halfY) {
      return false;
    }

    const penX = halfX - Math.abs(dx);
    const penY = halfY - Math.abs(dy);
    if (penX < penY) {
      entity.x += dx >= 0 ? penX + 0.02 : -(penX + 0.02);
      if (typeof entity.vx === "number" && ((dx >= 0 && entity.vx < 0) || (dx < 0 && entity.vx > 0))) {
        entity.vx = 0;
      }
    } else {
      entity.y += dy >= 0 ? penY + 0.02 : -(penY + 0.02);
      if (typeof entity.vy === "number" && ((dy >= 0 && entity.vy < 0) || (dy < 0 && entity.vy > 0))) {
        entity.vy = 0;
      }
    }
    return true;
  }

  resolvePlayerWalls(player) {
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const h = list[i];
      if (h.type === "verse_wall" && h.state === "active") {
        this.pushOutOfWall(player, h, 0.48);
      }
    }
  }

  shatterWallsNear(ox, oy, radius = 4.5, particles = null) {
    let shattered = 0;
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const h = list[i];
      if (h.type !== "verse_wall") continue;
      if (this.isPointInOrientedBox(ox, oy, h, radius)) {
        particles?.spawnPattern("shatter_shards", h.x, h.y, "runic_indigo", {
          scale: 1.15,
          count: 6,
          prio: 5,
        });
        list.splice(i, 1);
        shattered += 1;
      }
    }
    return shattered;
  }

  applyToEnemiesAndProjectiles(dt, enemyManager, particles = null, audio = null) {
    const list = this.list;
    if (list.length === 0) return;

    const enemies = enemyManager.list;
    const projs = enemyManager.projectiles;
    const bogCfg = this.getConfig("bog");
    const frostCfg = this.getConfig("frost_lane");
    const bogSlow = bogCfg?.enemySlowFactor ?? 0.2;
    const frostEnemyFlow = (frostCfg?.flowSpeed ?? 4.6) * (frostCfg?.enemyFlowMult ?? 0.5);

    for (let hi = list.length - 1; hi >= 0; hi--) {
      const h = list[hi];
      if (h.state !== "active") continue;

      if (h.type === "bog") {
        const r = h.radius;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (e.isBoss || e.isStationary) continue;
          const maxR = r + Math.max(0, (e.hitRadius || 0.55) - 0.55);
          const dx = e.x - h.x;
          const dy = e.y - h.y;
          if (dx * dx + dy * dy > maxR * maxR) continue;
          if (e.bogSpeedMult && e.bogSpeedMult > 1) {
            e.bogBoostTimer = 0.2;
          } else {
            enemyManager.applySlow(e, bogSlow, 0.25);
          }
        }
      } else if (h.type === "frost_lane") {
        const stepX = h.dirX * frostEnemyFlow * dt;
        const stepY = h.dirY * frostEnemyFlow * dt;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (e.isBoss || e.isStationary) continue;
          if (this.isPointInOrientedBox(e.x, e.y, h, 0.2)) {
            e.x += stepX;
            e.y += stepY;
          }
        }
      } else if (h.type === "verse_wall") {
        let crushedByBoss = false;
        let crashedElk = null;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (e.isStationary) continue;
          if (e.isBoss) {
            if (this.isPointInOrientedBox(e.x, e.y, h, (e.hitRadius || 1.65) + 0.2)) {
              crushedByBoss = true;
              if (e.bossArchetype === "elk" && e.aiState === "charging") {
                crashedElk = e;
              }
              break;
            }
          } else {
            this.pushOutOfWall(e, h, Math.max(0.45, (e.hitRadius || 0.55) * 0.85));
          }
        }

        if (crushedByBoss) {
          if (crashedElk && typeof enemyManager.triggerElkCrash === "function") {
            enemyManager.triggerElkCrash(crashedElk, h.x, h.y, particles, audio);
          } else {
            particles?.spawnPattern("shatter_shards", h.x, h.y, "ember_amber", {
              scale: 1.25,
              count: 7,
              prio: 5,
            });
          }
          list.splice(hi, 1);
          continue;
        }

        for (let pi = projs.length - 1; pi >= 0; pi--) {
          const p = projs[pi];
          if (this.isPointInOrientedBox(p.x, p.y, h, 0.2)) {
            particles?.spawnProjectileClear(p.x, p.y);
            const last = projs.length - 1;
            if (pi !== last) projs[pi] = projs[last];
            projs.pop();
          }
        }
      }
    }
  }

  update(dt, playerX, playerY, stage = null, particles = null, audio = null) {
    this.animTime += dt;
    this._releasePulses.length = 0;
    const sample = this._resetSample();

    const stageHazards = stage?.hazards || null;
    if (stageHazards && IS_FULL_EDITION) {
      const stageCap = Math.min(
        HAZARD_CONFIG.maxActive || 16,
        Math.max(1, stageHazards.maxActive || 4)
      );
      const interval = Math.max(2.5, stageHazards.interval || HAZARD_CONFIG.defaultSpawnInterval || 9.5);
      this.spawnTimer += dt;
      if (this.spawnTimer >= interval) {
        this.spawnTimer = 0;
        if (this.list.length < stageCap) {
          const typeId = this.pickWeightedType(stageHazards);
          this.spawnNearPlayer(typeId, playerX, playerY);
        }
      }
    }

    const list = this.list;
    if (list.length === 0) return sample;

    const despawnR = HAZARD_CONFIG.despawnRadius || 68.0;
    const despawnSq = despawnR * despawnR;
    const bogCfg = this.getConfig("bog");
    const frostCfg = this.getConfig("frost_lane");
    const resCfg = this.getConfig("resonance_circle");

    for (let i = list.length - 1; i >= 0; i--) {
      const h = list[i];

      const pdx = playerX - h.x;
      const pdy = playerY - h.y;
      const pDistSq = pdx * pdx + pdy * pdy;
      if (pDistSq > despawnSq) {
        list.splice(i, 1);
        continue;
      }

      if (h.state === "telegraph") {
        h.telegraphTimer -= dt;
        if (h.telegraphTimer <= 0) {
          h.telegraphTimer = 0;
          h.state = "active";
        }
        continue;
      }



      h.life -= dt;
      if (h.life <= 0) {
        list.splice(i, 1);
        continue;
      }

      if (h.type === "bog") {
        if (pDistSq <= h.radius * h.radius) {
          sample.inBog = true;
          sample.speedMult *= bogCfg?.playerSpeedMult ?? 0.68;
        }
      } else if (h.type === "frost_lane") {
        if (this.isPointInOrientedBox(playerX, playerY, h, 0.25)) {
          sample.inFrost = true;
          sample.frictionMult = Math.min(sample.frictionMult, frostCfg?.frictionMult ?? 0.24);
          sample.accelMult = Math.min(sample.accelMult, frostCfg?.accelMult ?? 0.58);
          sample.speedMult *= frostCfg?.tailwindSpeedMult ?? 1.2;
          const flow = frostCfg?.flowSpeed ?? 4.6;
          sample.flowX += h.dirX * flow;
          sample.flowY += h.dirY * flow;
        }
      } else if (h.type === "resonance_circle") {
        const inside = pDistSq <= h.radius * h.radius;
        const chargeTime = resCfg?.chargeDuration || 5.5;
        const releaseMin = resCfg?.releaseMinCharge || 0.7;

        if (inside) {
          sample.inResonance = true;
          sample.damageMult *= resCfg?.damageMult ?? 1.25;
          sample.fireRateMult *= resCfg?.fireRateMult ?? 1.18;
          h.charge = clamp(h.charge + dt / chargeTime, 0, 1);
          h.wasPlayerInside = true;
          if (h.charge > sample.resonanceCharge) {
            sample.resonanceCharge = h.charge;
          }
          if (h.charge >= 1.0) {
            particles?.spawnPattern("expanding_ring", h.x, h.y, "runic_indigo", {
              endRadius: h.radius + 0.8,
              speed: 18,
              prio: 4,
            });
            list.splice(i, 1);
            continue;
          }
        } else {
          if (h.wasPlayerInside && h.charge >= releaseMin && h.charge < 1.0) {
            this._releasePulses.push({
              x: h.x,
              y: h.y,
              radius: resCfg?.releasePulseRadius || 6.5,
              damage: resCfg?.releasePulseDamage || 24,
              knockback: resCfg?.releasePulseKnockback || 3.4,
            });
            sample.releasePulseCount += 1;
            particles?.spawnPattern("expanding_ring", h.x, h.y, "teal_echo", {
              endRadius: resCfg?.releasePulseRadius || 6.5,
              speed: 24,
              prio: 5,
            });
            audio?.playShoot("pulse");
            list.splice(i, 1);
            continue;
          }
          h.wasPlayerInside = false;
          if (h.charge > 0) {
            h.charge = Math.max(0, h.charge - dt * (resCfg?.chargeDecayRate || 0.25));
          }
        }
      }
    }

    return sample;
  }

  draw(grid, camX, camY) {
    const list = this.list;
    if (list.length === 0) return;

    const cols = grid.cols;
    const rows = grid.rows;
    const centerX = Math.floor(cols / 2);
    const centerY = Math.floor(rows / 2);
    const animPhase = Math.floor(this.animTime * 4);
    const fastBlink = Math.floor(this.animTime * 14) % 2 === 0;

    for (let i = 0; i < list.length; i++) {
      const h = list[i];
      const hsx = centerX + (h.x - camX);
      const hsy = centerY + (h.y - camY);
      const extent = h.radius > 0 ? h.radius + 1 : Math.max(h.halfLen, h.halfWidth) + 2;
      if (
        hsx + extent < -1 ||
        hsx - extent > cols + 1 ||
        hsy + extent < -1 ||
        hsy - extent > rows + 1
      ) {
        continue;
      }

      if (h.type === "bog") {
        this._drawBog(grid, h, hsx, hsy, cols, rows, animPhase);
      } else if (h.type === "frost_lane") {
        this._drawFrostLane(grid, h, hsx, hsy, cols, rows, animPhase);
      } else if (h.type === "verse_wall") {
        this._drawVerseWall(grid, h, hsx, hsy, cols, rows, fastBlink);
      } else if (h.type === "resonance_circle") {
        this._drawResonanceCircle(grid, h, hsx, hsy, cols, rows, animPhase, fastBlink);
      }
    }
  }

  _drawBog(grid, h, hsx, hsy, cols, rows, animPhase) {
    const rCeil = Math.ceil(h.radius);
    const rSq = h.radius * h.radius;
    const isTelegraph = h.state === "telegraph";
    const fading = !isTelegraph && h.life < 2.0;

    for (let oy = -rCeil; oy <= rCeil; oy++) {
      const sy = Math.round(hsy + oy);
      if (sy < 0 || sy >= rows) continue;
      const oySq = oy * oy;
      for (let ox = -rCeil; ox <= rCeil; ox++) {
        const dSq = ox * ox + oySq;
        if (dSq > rSq) continue;
        const sx = Math.round(hsx + ox);
        if (sx < 0 || sx >= cols) continue;

        const hash = Math.abs(((Math.round(h.x) + ox) * 31) ^ ((Math.round(h.y) + oy) * 17));
        if (isTelegraph) {
          if ((hash + animPhase) % 4 === 0) {
            grid.setCell(sx, sy, "·", PALETTE.weaponAcidDim, 2);
          }
          continue;
        }

        if (!fading || (hash + animPhase) % 2 === 0) {
          grid.setBg(sx, sy, "#162908", 1);
        }
        const m = (hash + animPhase) % 7;
        if (m === 0) {
          grid.setCell(sx, sy, "≈", PALETTE.weaponAcidDim, 2);
        } else if (m === 2) {
          grid.setCell(sx, sy, "~", PALETTE.weaponAcidDim, 2);
        } else if (m === 5 && dSq > rSq * 0.55) {
          grid.setCell(sx, sy, "░", PALETTE.weaponAcidDim, 2);
        }
      }
    }
  }

  _drawFrostLane(grid, h, hsx, hsy, cols, rows, animPhase) {
    const isHoriz = Math.abs(h.dirX) >= 0.5;
    const isTelegraph = h.state === "telegraph";
    const halfX = Math.ceil(isHoriz ? h.halfLen : h.halfWidth);
    const halfY = Math.ceil(isHoriz ? h.halfWidth : h.halfLen);
    const arrowCh = isHoriz ? (h.dirX > 0 ? "»" : "«") : h.dirY > 0 ? "▼" : "▲";
    const edgeCh = isHoriz ? "─" : "│";
    const scroll = animPhase * (isHoriz ? h.dirX : h.dirY);

    for (let oy = -halfY; oy <= halfY; oy++) {
      const sy = Math.round(hsy + oy);
      if (sy < 0 || sy >= rows) continue;
      const isEdgeY = isHoriz && Math.abs(oy) === halfY;

      for (let ox = -halfX; ox <= halfX; ox++) {
        const sx = Math.round(hsx + ox);
        if (sx < 0 || sx >= cols) continue;
        const isEdgeX = !isHoriz && Math.abs(ox) === halfX;

        if (isTelegraph) {
          if ((isEdgeX || isEdgeY) && (ox + oy + animPhase) % 2 === 0) {
            grid.setCell(sx, sy, "·", "#0369a1", 2);
          }
          continue;
        }

        grid.setBg(sx, sy, "#092036", 1);
        if (isEdgeX || isEdgeY) {
          grid.setCell(sx, sy, edgeCh, "#0369a1", 2);
        } else {
          const alongCoord = isHoriz ? ox : oy;
          const phase = (((alongCoord - scroll) % 3) + 3) % 3;
          if (phase === 0) {
            grid.setCell(sx, sy, arrowCh, "#38bdf8", 2);
          }
        }
      }
    }
  }

  _drawVerseWall(grid, h, hsx, hsy, cols, rows, fastBlink) {
    const isHoriz = Math.abs(h.dirX) >= 0.5;
    const isTelegraph = h.state === "telegraph";
    const halfLen = Math.round(h.halfLen);
    const wallCh = isHoriz ? "═" : "║";
    const fading = !isTelegraph && h.life < 1.6;

    for (let s = -halfLen; s <= halfLen; s++) {
      const sx = Math.round(hsx + (isHoriz ? s : 0));
      const sy = Math.round(hsy + (isHoriz ? 0 : s));
      if (sx < 0 || sx >= cols || sy < 0 || sy >= rows) continue;

      if (isTelegraph) {
        const ch = fastBlink ? "░" : "·";
        grid.setCell(sx, sy, ch, "#7cb3ff", 3);
        continue;
      }

      if (fading && fastBlink && s % 2 === 0) continue;
      const isEnd = Math.abs(s) === halfLen;
      const ch = isEnd ? "╬" : s % 3 === 0 ? "▓" : wallCh;
      grid.setCell(sx, sy, ch, "#a5b4fc", 3, "#10173b", false);
    }
  }

  _drawResonanceCircle(grid, h, hsx, hsy, cols, rows, animPhase, fastBlink) {
    const isTelegraph = h.state === "telegraph";
    const hotReady = !isTelegraph && h.charge >= 0.7;
    const r = h.radius;
    const rCeil = Math.ceil(r);
    const rSq = r * r;

    // Taustasävy vain aktiiviselle kehälle (0 atlassolua)
    if (!isTelegraph) {
      const bg = hotReady ? "#1b1033" : "#072624";
      for (let oy = -rCeil; oy <= rCeil; oy++) {
        const sy = Math.round(hsy + oy);
        if (sy < 0 || sy >= rows) continue;
        const oySq = oy * oy;
        for (let ox = -rCeil; ox <= rCeil; ox++) {
          if (ox * ox + oySq > rSq) continue;
          const sx = Math.round(hsx + ox);
          if (sx < 0 || sx >= cols) continue;
          grid.setBg(sx, sy, bg, 1);
        }
      }
    }

    const steps = Math.max(18, Math.ceil(2 * Math.PI * r * 1.9));
    const ringColor = hotReady
      ? fastBlink
        ? PALETTE.goldBright
        : PALETTE.weaponSpark
      : "#5eead4";

    for (let s = 0; s < steps; s++) {
      const a = (s / steps) * Math.PI * 2;
      const sx = hsx + Math.cos(a) * r;
      const sy = hsy + Math.sin(a) * r;
      let ch;
      if (isTelegraph) {
        if ((s + animPhase) % 2 !== 0) continue;
        ch = "·";
      } else {
        ch = (s + animPhase) % 2 === 0 ? "○" : "◌";
      }
      grid.setCell(sx, sy, ch, ringColor, 2);
    }

    if (!isTelegraph) {
      const coreCh = hotReady ? "✦" : "◎";
      grid.setCell(hsx, hsy, coreCh, ringColor, 3);
    }
  }

  exportState() {
    return {
      nextId: this.nextId,
      animTime: this.animTime,
      spawnTimer: this.spawnTimer,
      list: this.list.map((h) => ({ ...h })),
    };
  }

  importState(saved) {
    this.reset();
    if (!saved || typeof saved !== "object") return;
    this.nextId = Math.max(1, Math.floor(Number(saved.nextId) || 1));
    this.animTime = Math.max(0, Number(saved.animTime) || 0);
    this.spawnTimer = Math.max(0, Number(saved.spawnTimer) || 0);
    if (Array.isArray(saved.list)) {
      this.list = saved.list
        .filter((h) => h && HAZARD_CONFIG.types?.[h.type])
        .map((h) => ({ ...h }));
    }
  }
}