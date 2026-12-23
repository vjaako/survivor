import { ENEMY_CONFIG, ENEMY_TYPES, PALETTE } from "./config.js";

const ELITE_ORBIT_X = new Int8Array([1, 0, -1, 0]);
const ELITE_ORBIT_Y = new Int8Array([0, 1, 0, -1]);
const BOSS_ORBIT_X = new Int8Array([2, 2, 1, 0, -1, -2, -2, -2, -1, 0, 1, 2]);
const BOSS_ORBIT_Y = new Int8Array([0, 1, 2, 2, 2, 1, 0, -1, -2, -2, -2, -1]);

function normalizeAngleDiff(a, b) {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) {
    const dx = px - x1;
    const dy = py - y1;
    return dx * dx + dy * dy;
  }
  let t = ((px - x1) * vx + (py - y1) * vy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = x1 + vx * t;
  const cy = y1 + vy * t;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

export class EnemyManager {
  constructor() {
    this.list = [];
    this.projectiles = [];
    this.hazardRings = [];
    this.hazardZones = [];
    this.explodedZones = [];
    this.shatterBombs = [];
    this.detonatedShatterBlasts = [];
    this.elkPillars = [];
    this.breakerPads = [];
    this.swanCurrent = null;
    this.swanShoals = [];
    this.pikePools = [];
    this.sampoSectors = [];
    this.sampoTiles = [];
    this.pendingSungUnderBossIds = [];
    this.nextObstacleId = 1;
    this._tetherSegments = [];
    this._pairTetherSegments = [];
    this._loomBeamSegments = [];
    this._sampoPillarSegments = [];
    this._tetherSegPool = [];
    this._pairTetherSegPool = [];
    this._loomBeamSegPool = [];
    this._sampoPillarSegPool = [];
    this._sampoPillarByBoss = new Map();
    this._sampoPillarUsedArrs = [];
    this._updateResult = { playerPullX: 0, playerPullY: 0 };
    this._bossPullResult = { pullX: 0, pullY: 0 };
    this._obstaclePushResult = { x: 0, y: 0 };
    this.nextId = 1;
    this.animTime = 0;
    this.shooterGlobalCooldown = 0;
    this.cantorGlobalCooldown = 0;
    this.mirrorReflectGlobalCooldown = 0;
    this.lastPlayerX = 0;
    this.lastPlayerY = 0;
    this.playerVelX = 0;
    this.playerVelY = 0;

    this.maxEnemies = ENEMY_CONFIG.maxEnemies;
    this.separationRadius = ENEMY_CONFIG.separationRadius;
    this.separationStrength = ENEMY_CONFIG.separationStrength;
    this.minSpawnPlayerDist = ENEMY_CONFIG.minSpawnPlayerDist;
    this.minSpawnEnemyDist = ENEMY_CONFIG.minSpawnEnemyDist;
    this.spawnPadding = ENEMY_CONFIG.spawnPadding;
    this.activeRadius = ENEMY_CONFIG.activeRadius;
    this.despawnRadius = ENEMY_CONFIG.despawnRadius;

    // Uudelleenkäytettävät puskurit applySeparation()-silmukkaan (0 per-tick-allokaatiota)
    this._sepBuckets = new Map();
    this._sepUsedBuckets = [];
    this._sepActiveIndices = new Int32Array(256);
    this._sepActiveBx = new Int32Array(256);
    this._sepActiveBy = new Int32Array(256);
    this._sepPushX = new Float32Array(256);
    this._sepPushY = new Float32Array(256);
  }

  reset() {
    this.list = [];
    this.projectiles = [];
    this.hazardRings = [];
    this.hazardZones = [];
    this.explodedZones = [];
    this.shatterBombs = [];
    this.detonatedShatterBlasts = [];
    this.elkPillars = [];
    this.breakerPads = [];
    this.swanCurrent = null;
    this.swanShoals = [];
    this.pikePools = [];
    this.sampoSectors = [];
    this.sampoTiles = [];
    this.pendingSungUnderBossIds = [];
    this.nextObstacleId = 1;
    this._tetherSegments.length = 0;
    this._pairTetherSegments.length = 0;
    this._loomBeamSegments.length = 0;
    this._sampoPillarSegments.length = 0;
    this.nextId = 1;
    this.animTime = 0;
    this.shooterGlobalCooldown = 0;
    this.cantorGlobalCooldown = 0;
    this.mirrorReflectGlobalCooldown = 0;
    this.lastPlayerX = 0;
    this.lastPlayerY = 0;
    this.playerVelX = 0;
    this.playerVelY = 0;
    this._sepBuckets.clear();
    this._sepUsedBuckets.length = 0;
    this._sampoPillarByBoss.clear();
    this._sampoPillarUsedArrs.length = 0;
  }

  hasActiveBoss() {
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      if (list[i].isBoss) return true;
    }
    return false;
  }

  getActiveBoss() {
    for (let i = 0; i < this.list.length; i++) {
      if (this.list[i].isBoss) return this.list[i];
    }
    return null;
  }

  getActiveBosses() {
    const bosses = [];
    for (let i = 0; i < this.list.length; i++) {
      if (this.list[i].isBoss) bosses.push(this.list[i]);
    }
    return bosses;
  }

  getActiveHexCantor() {
    for (let i = 0; i < this.list.length; i++) {
      if (this.list[i].type === "hex_cantor") return this.list[i];
    }
    return null;
  }

  countPillarsForBoss(bossId) {
    let count = 0;
    for (let i = 0; i < this.elkPillars.length; i++) {
      if (this.elkPillars[i].ownerBossId === bossId) count += 1;
    }
    return count;
  }

  countBreakerPadsForBoss(bossId) {
    let count = 0;
    for (let i = 0; i < this.breakerPads.length; i++) {
      if (this.breakerPads[i].ownerBossId === bossId) count += 1;
    }
    return count;
  }

  countJawbonePillarsForBoss(bossId) {
    let count = 0;
    for (let i = 0; i < this.list.length; i++) {
      const e = this.list[i];
      if (e.type === "jawbone_pillar" && e.ownerBossId === bossId) count += 1;
    }
    return count;
  }

  countSampoPillarsForBoss(bossId) {
    let count = 0;
    for (let i = 0; i < this.list.length; i++) {
      const e = this.list[i];
      if (e.type === "sampo_pillar" && e.ownerBossId === bossId) count += 1;
    }
    return count;
  }

  spawnSampoPillars(boss, desiredTotal, playerX, playerY, particles = null) {
    if (!boss) return [];
    const base = ENEMY_TYPES.sampo_pillar;
    if (!base) return [];
    const cfg = boss.cfg || ENEMY_TYPES.boss_sampo;
    const existing = this.countSampoPillarsForBoss(boss.id);
    const needed = Math.max(0, desiredTotal - existing);
    if (needed <= 0) return [];

    const minD = cfg.grainPillarDistMin || 8.5;
    const maxD = cfg.grainPillarDistMax || 12.0;
    const baseAngle = Math.atan2(playerY - boss.y, playerX - boss.x) + Math.PI / Math.max(3, desiredTotal);
    const hpScale = Math.max(1, boss.hpScale || 1);
    const spawned = [];

    for (let k = 0; k < needed; k++) {
      let px = boss.x;
      let py = boss.y;
      let a = baseAngle + ((existing + k) / Math.max(2, desiredTotal)) * Math.PI * 2;
      const dist = minD + ((k % 2) * 0.45 + Math.random() * 0.45) * Math.max(1, maxD - minD);
      px = boss.x + Math.cos(a) * dist;
      py = boss.y + Math.sin(a) * dist;
      if (Math.hypot(px - playerX, py - playerY) < 4.5) {
        a += 0.58;
        px = boss.x + Math.cos(a) * dist;
        py = boss.y + Math.sin(a) * dist;
      }
      const pillar = this.createEnemy(base, px, py, hpScale);
      pillar.ownerBossId = boss.id;
      pillar.pillarOrder = existing + k;
      this.list.push(pillar);
      spawned.push(pillar);
      particles?.spawnFormationWarp(px, py, "solar_gold");
    }
    return spawned;
  }

  getActiveSampoPillarSegments() {
    const out = this._sampoPillarSegments;
    out.length = 0;
    const list = this.list;
    let foundAny = false;
    const byBoss = this._sampoPillarByBoss;
    const usedArrs = this._sampoPillarUsedArrs;

    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.type !== "sampo_pillar" || !e.ownerBossId) continue;
      if (!foundAny) {
        for (let u = 0; u < usedArrs.length; u++) usedArrs[u].length = 0;
        usedArrs.length = 0;
        if (byBoss.size > 16) byBoss.clear();
        foundAny = true;
      }
      let arr = byBoss.get(e.ownerBossId);
      if (!arr) {
        arr = [];
        byBoss.set(e.ownerBossId, arr);
      }
      if (arr.length === 0) usedArrs.push(arr);
      arr.push(e);
    }

    if (!foundAny) return out;

    const pool = this._sampoPillarSegPool;
    let segIdx = 0;

    for (let u = 0; u < usedArrs.length; u++) {
      const pillars = usedArrs[u];
      if (pillars.length === 0) continue;
      const bossId = pillars[0].ownerBossId;
      const owner = this.findBossById(bossId);
      if (!owner || owner.aiState === "stunned") continue;
      const dmg = owner.cfg?.grainTetherDamage || 2;
      for (let i = 0; i < pillars.length; i++) {
        const a = pillars[i];
        let seg = pool[segIdx];
        if (!seg) {
          seg = { x1: 0, y1: 0, x2: 0, y2: 0, damage: 2, bossId: 0, kind: "spoke" };
          pool[segIdx] = seg;
        }
        seg.x1 = owner.x;
        seg.y1 = owner.y;
        seg.x2 = a.x;
        seg.y2 = a.y;
        seg.damage = dmg;
        seg.bossId = bossId;
        seg.kind = "spoke";
        out.push(seg);
        segIdx += 1;

        if (pillars.length >= 2) {
          const b = pillars[(i + 1) % pillars.length];
          if (pillars.length > 2 || i === 0) {
            let rSeg = pool[segIdx];
            if (!rSeg) {
              rSeg = { x1: 0, y1: 0, x2: 0, y2: 0, damage: 2, bossId: 0, kind: "ring" };
              pool[segIdx] = rSeg;
            }
            rSeg.x1 = a.x;
            rSeg.y1 = a.y;
            rSeg.x2 = b.x;
            rSeg.y2 = b.y;
            rSeg.damage = dmg;
            rSeg.bossId = bossId;
            rSeg.kind = "ring";
            out.push(rSeg);
            segIdx += 1;
          }
        }
      }
    }
    return out;
  }

  checkSampoPillarTetherContact(px, py, hitRadius = 0.85) {
    const segs = this.getActiveSampoPillarSegments();
    if (segs.length === 0) return 0;
    const hitRSq = hitRadius * hitRadius;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (pointToSegmentDistSq(px, py, s.x1, s.y1, s.x2, s.y2) <= hitRSq) {
        return s.damage || 2;
      }
    }
    return 0;
  }

  spawnSampoSectorSweep(boss, playerX, playerY, isFinalVerse = false, particles = null) {
    if (!boss) return null;
    const cfg = boss.cfg || ENEMY_TYPES.boss_sampo;
    for (let i = this.sampoSectors.length - 1; i >= 0; i--) {
      if (this.sampoSectors[i].ownerBossId === boss.id) {
        this.sampoSectors.splice(i, 1);
      }
    }

    const sectorCount = cfg.sectorCount || 2;
    const playerAngle = Math.atan2(playerY - boss.y, playerX - boss.x);
    const startAngle = playerAngle + Math.PI / Math.max(2, sectorCount);
    const telegraph = isFinalVerse
      ? cfg.sectorPhase3Telegraph || 0.95
      : cfg.sectorTelegraph || 1.05;
    const activeDur = isFinalVerse
      ? cfg.sectorPhase3Duration || 3.8
      : cfg.sectorDuration || 3.4;

    const sec = {
      id: this.nextObstacleId++,
      ownerBossId: boss.id,
      angle: startAngle,
      sectorCount,
      halfWidth: isFinalVerse ? cfg.sectorPhase3HalfWidth || 0.28 : cfg.sectorHalfWidth || 0.32,
      radius: isFinalVerse ? cfg.sectorPhase3Radius || 23.0 : cfg.sectorRadius || 22.0,
      spinSpeed: isFinalVerse ? cfg.sectorPhase3SpinSpeed || 0.65 : cfg.sectorSpinSpeed || 0.52,
      spinDir: boss.attackIndex % 2 === 0 ? 1 : -1,
      state: "telegraph",
      timer: telegraph,
      maxTimer: telegraph,
      activeDuration: activeDur,
      damage: cfg.sectorDamage || 2,
    };
    this.sampoSectors.push(sec);
    particles?.spawnBossTelegraph(boss.x, boss.y, "colossus");
    return sec;
  }

  checkSampoSectorContact(px, py) {
    if (this.sampoSectors.length === 0) return 0;
    for (let i = 0; i < this.sampoSectors.length; i++) {
      const sec = this.sampoSectors[i];
      if (sec.state !== "active") continue;
      const owner = this.findBossById(sec.ownerBossId);
      if (!owner || owner.aiState === "stunned") continue;
      const dx = px - owner.x;
      const dy = py - owner.y;
      const dist = Math.hypot(dx, dy);
      const minR = (owner.hitRadius || 1.85) + 0.3;
      if (dist < minR || dist > sec.radius) continue;
      const pAng = Math.atan2(dy, dx);
      for (let k = 0; k < sec.sectorCount; k++) {
        const armA = sec.angle + (k * Math.PI * 2) / sec.sectorCount;
        if (Math.abs(normalizeAngleDiff(pAng, armA)) <= sec.halfWidth) {
          return sec.damage || 2;
        }
      }
    }
    return 0;
  }

  spawnSampoResonanceTile(boss, step, playerX, playerY, particles = null) {
    if (!boss) return null;
    const cfg = boss.cfg || ENEMY_TYPES.boss_sampo;
    for (let i = this.sampoTiles.length - 1; i >= 0; i--) {
      if (this.sampoTiles[i].ownerBossId === boss.id) {
        this.sampoTiles.splice(i, 1);
      }
    }

    const minD = cfg.finalVerseTileMinDist || 7.5;
    const maxD = cfg.finalVerseTileMaxDist || 11.5;
    const radius = cfg.finalVerseTileRadius || 2.35;
    const channelDuration = cfg.finalVerseTileChannel || 0.55;
    const totalSteps = cfg.finalVerseTarget || 3;

    let tx = playerX + minD;
    let ty = playerY;
    for (let attempt = 0; attempt < 10; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const d = minD + Math.random() * Math.max(1, maxD - minD);
      const cx = playerX + Math.cos(a) * d;
      const cy = playerY + Math.sin(a) * d;
      if (Math.hypot(cx - boss.x, cy - boss.y) < 4.5) continue;
      tx = cx;
      ty = cy;
      break;
    }

    const tile = {
      id: this.nextObstacleId++,
      ownerBossId: boss.id,
      step,
      totalSteps,
      x: tx,
      y: ty,
      radius,
      progress: 0,
      channelDuration,
    };
    this.sampoTiles.push(tile);
    particles?.spawnFormationWarp(tx, ty, "solar_gold");
    return tile;
  }

  spawnSampoGrainElites(boss, playerX, playerY, particles = null) {
    if (!boss) return [];
    const cfg = boss.cfg || ENEMY_TYPES.boss_sampo;
    const types = Array.isArray(cfg.grainEliteTypes) && cfg.grainEliteTypes.length > 0
      ? cfg.grainEliteTypes
      : ["burrower", "cantor", "shatter_hulk"];
    const hpScale = Math.max(1, boss.hpScale || 1);
    const baseA = Math.atan2(boss.y - playerY, boss.x - playerX) + 0.5;
    const spawned = [];

    for (let k = 0; k < types.length; k++) {
      if (this.list.length >= this.maxEnemies + 16) break;
      const base = ENEMY_TYPES[types[k]] || ENEMY_TYPES.charger;
      const a = baseA + (k / types.length) * Math.PI * 2;
      const d = 13.0 + (k % 2) * 2.0;
      const ex = playerX + Math.cos(a) * d;
      const ey = playerY + Math.sin(a) * d;
      const elite = this.createEnemy(base, ex, ey, hpScale, { isElite: true });
      this.list.push(elite);
      spawned.push(elite);
      particles?.spawnFormationWarp(ex, ey, "solar_gold");
    }
    return spawned;
  }

  getActiveSwanCurrent() {
    if (!this.swanCurrent || !this.swanCurrent.active) return null;
    return this.swanCurrent;
  }

  getPikePoolSlowMult(px, py) {
    let mult = 1;
    for (let i = 0; i < this.pikePools.length; i++) {
      const pool = this.pikePools[i];
      const dx = px - pool.x;
      const dy = py - pool.y;
      const r = pool.radius || 1.6;
      if (dx * dx + dy * dy <= r * r) {
        const m = pool.speedMult ?? 0.62;
        if (m < mult) mult = m;
      }
    }
    return mult;
  }

  spawnSwanShoal(boss, playerX, playerY, particles = null) {
    if (!boss) return null;
    const cfg = boss.cfg || ENEMY_TYPES.boss_swan;
    for (let i = this.swanShoals.length - 1; i >= 0; i--) {
      if (this.swanShoals[i].ownerBossId === boss.id) {
        this.swanShoals.splice(i, 1);
      }
    }

    const minD = cfg.shoalMinDist || 6.5;
    const maxD = cfg.shoalMaxDist || 10.0;
    const radius = cfg.shoalRadius || 2.35;
    const channelDuration = cfg.shoalChannelTime || 0.35;
    const diveX0 = Number.isFinite(boss.diveStartX) ? boss.diveStartX : boss.x;
    const diveY0 = Number.isFinite(boss.diveStartY) ? boss.diveStartY : boss.y;
    const diveX1 = Number.isFinite(boss.emergeX) ? boss.emergeX : boss.x;
    const diveY1 = Number.isFinite(boss.emergeY) ? boss.emergeY : boss.y;

    let sx = playerX + minD;
    let sy = playerY;
    let bestClear = -1;
    const baseAngle = Math.random() * Math.PI * 2;
    const samples = 16;
    for (let attempt = 0; attempt < samples; attempt++) {
      const a = baseAngle + (attempt / samples) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const d = minD + Math.random() * Math.max(1, maxD - minD);
      const cx = playerX + Math.cos(a) * d;
      const cy = playerY + Math.sin(a) * d;
      const distEmerge = Math.hypot(cx - diveX1, cy - diveY1);
      const distStart = Math.hypot(cx - diveX0, cy - diveY0);
      const distPath = Math.sqrt(pointToSegmentDistSq(cx, cy, diveX0, diveY0, diveX1, diveY1));
      const minClear = Math.min(distEmerge, distStart, distPath);
      if (minClear > bestClear) {
        bestClear = minClear;
        sx = cx;
        sy = cy;
      }
      if (distEmerge >= 5.5 && distStart >= 7.5 && distPath >= 6.5) {
        sx = cx;
        sy = cy;
        break;
      }
    }

    const shoal = {
      id: this.nextObstacleId++,
      ownerBossId: boss.id,
      x: sx,
      y: sy,
      radius,
      progress: 0,
      channelDuration,
      revealed: false,
    };
    this.swanShoals.push(shoal);
    particles?.spawnFormationWarp(sx, sy, "plasma_violet");
    return shoal;
  }

  spawnJawbonePillars(boss, desiredTotal, playerX, playerY, particles = null) {
    if (!boss) return [];
    const base = ENEMY_TYPES.jawbone_pillar;
    if (!base) return [];
    const cfg = boss.cfg || ENEMY_TYPES.boss_pike;
    const existing = this.countJawbonePillarsForBoss(boss.id);
    const needed = Math.max(0, desiredTotal - existing);
    if (needed <= 0) return [];

    const minD = cfg.jawPillarMinDist || 7.5;
    const maxD = cfg.jawPillarMaxDist || 13.0;
    const baseAngle = Math.atan2(boss.y - playerY, boss.x - playerX) + 0.6;
    const hpScale = Math.max(1, boss.hpScale || 1);
    const spawned = [];

    for (let k = 0; k < needed; k++) {
      let px = playerX;
      let py = playerY;
      let placed = false;
      for (let attempt = 0; attempt < 8; attempt++) {
        const a =
          baseAngle +
          ((existing + k) / Math.max(2, desiredTotal)) * Math.PI * 2 +
          attempt * 0.44;
        const d = minD + Math.random() * Math.max(1, maxD - minD);
        px = playerX + Math.cos(a) * d;
        py = playerY + Math.sin(a) * d;
        if (Math.hypot(px - playerX, py - playerY) < 4.5) continue;
        if (Math.hypot(px - boss.x, py - boss.y) < 3.8) continue;
        let overlap = false;
        for (let i = 0; i < this.list.length; i++) {
          const e = this.list[i];
          if (e.type === "jawbone_pillar" && Math.hypot(px - e.x, py - e.y) < 4.8) {
            overlap = true;
            break;
          }
        }
        if (!overlap) {
          placed = true;
          break;
        }
      }
      if (!placed) {
        const a = baseAngle + k * 2.1;
        px = playerX + Math.cos(a) * ((minD + maxD) * 0.5);
        py = playerY + Math.sin(a) * ((minD + maxD) * 0.5);
      }

      const pillar = this.createEnemy(base, px, py, hpScale);
      pillar.ownerBossId = boss.id;
      this.list.push(pillar);
      spawned.push(pillar);
      particles?.spawnFormationWarp(px, py, "ember_amber");
    }
    return spawned;
  }

  spawnPikePool(boss, x, y, particles = null) {
    if (!boss) return null;
    const cfg = boss.cfg || ENEMY_TYPES.boss_pike;
    const maxPools = cfg.bogMaxPools || 4;
    while (this.pikePools.length >= maxPools) {
      this.pikePools.shift();
    }
    const dur = cfg.bogPoolDuration || 11.5;
    const pool = {
      id: this.nextObstacleId++,
      ownerBossId: boss.id,
      x,
      y,
      radius: cfg.bogPoolStartRadius || 1.6,
      maxRadius: cfg.bogPoolMaxRadius || 4.6,
      growRate: cfg.bogPoolGrowRate || 0.75,
      timer: dur,
      maxTimer: dur,
      speedMult: cfg.bogPoolSpeedMult ?? 0.62,
    };
    this.pikePools.push(pool);
    particles?.spawnPattern("ground_wave_bg", x, y, "acid_venom", {
      scale: 0.9,
      prio: 3,
    });
    return pool;
  }

  triggerPikeCrash(boss, hitX, hitY, particles = null, audio = null) {
    if (!boss || boss.bossArchetype !== "pike") return false;
    const cfg = boss.cfg || ENEMY_TYPES.boss_pike;
    boss.shieldActive = false;
    boss.aiState = "stunned";
    boss.stateTimer = cfg.crashStunDuration || 3.8;
    boss.hitFlashTimer = 0.24;
    boss.volleyWavesLeft = 0;

    const bonusDmg = Math.max(1, Math.round((boss.maxHp || 1) * (cfg.crashBonusPct || 0.05)));
    boss.hp = Math.max(1, boss.hp - bonusDmg);

    const clearR = cfg.crashClearRadius || 14.5;
    const clearRSq = clearR * clearR;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const dx = p.x - boss.x;
      const dy = p.y - boss.y;
      if (dx * dx + dy * dy <= clearRSq) {
        particles?.spawnProjectileClear(p.x, p.y);
        const last = this.projectiles.length - 1;
        if (i !== last) this.projectiles[i] = this.projectiles[last];
        this.projectiles.pop();
      }
    }

    particles?.spawnPattern("shatter_shards", hitX, hitY, "acid_venom", {
      scale: 1.45,
      count: 10,
      prio: 5,
    });
    particles?.spawnBossThresholdPulse(boss.x, boss.y, 0.5, "solar_gold");
    particles?.triggerShake?.(3.2);
    if (audio?.playPikeCrash) {
      audio.playPikeCrash();
    } else if (audio?.playElkCrash) {
      audio.playElkCrash();
    } else {
      audio?.playShieldBreak?.();
    }
    return true;
  }

  spawnElkPillars(boss, desiredTotal, playerX, playerY, particles = null) {
    if (!boss) return [];
    const cfg = boss.cfg || ENEMY_TYPES.boss_elk;
    const existing = this.countPillarsForBoss(boss.id);
    const needed = Math.max(0, desiredTotal - existing);
    if (needed <= 0) return [];

    const minD = cfg.pillarMinDist || 7.5;
    const maxD = cfg.pillarMaxDist || 13.5;
    const telegraph = cfg.pillarTelegraph || 0.9;
    const radius = cfg.pillarRadius || 1.05;
    const baseAngle = Math.atan2(boss.y - playerY, boss.x - playerX) + 0.55;
    const spawned = [];

    for (let k = 0; k < needed; k++) {
      let px = playerX;
      let py = playerY;
      let placed = false;
      for (let attempt = 0; attempt < 8; attempt++) {
        const a =
          baseAngle +
          ((existing + k) / Math.max(2, desiredTotal)) * Math.PI * 2 +
          attempt * 0.42;
        const d = minD + Math.random() * Math.max(1, maxD - minD);
        px = playerX + Math.cos(a) * d;
        py = playerY + Math.sin(a) * d;
        if (Math.hypot(px - playerX, py - playerY) < 4.5) continue;
        if (Math.hypot(px - boss.x, py - boss.y) < 3.5) continue;
        let overlap = false;
        for (let i = 0; i < this.elkPillars.length; i++) {
          const op = this.elkPillars[i];
          if (Math.hypot(px - op.x, py - op.y) < 4.8) {
            overlap = true;
            break;
          }
        }
        if (!overlap) {
          placed = true;
          break;
        }
      }
      if (!placed) {
        const a = baseAngle + k * 2.1;
        px = playerX + Math.cos(a) * ((minD + maxD) * 0.5);
        py = playerY + Math.sin(a) * ((minD + maxD) * 0.5);
      }

      const pillar = {
        id: this.nextObstacleId++,
        ownerBossId: boss.id,
        x: px,
        y: py,
        radius,
        state: telegraph > 0 ? "telegraph" : "active",
        timer: telegraph,
        maxTimer: Math.max(0.1, telegraph),
      };
      this.elkPillars.push(pillar);
      spawned.push(pillar);
      particles?.spawnFormationWarp(px, py, "runic_indigo");
    }
    return spawned;
  }

  spawnBreakerPads(boss, count, playerX, playerY, particles = null) {
    if (!boss || count <= 0) return [];
    const cfg = boss.cfg || ENEMY_TYPES.boss_weaver;
    const minD = cfg.breakerPadDistMin || 8.0;
    const maxD = cfg.breakerPadDistMax || 13.0;
    const radius = cfg.breakerPadRadius || 1.85;
    const channelDuration = cfg.breakerPadChannel || 0.45;
    const baseAngle =
      Math.atan2(playerY - boss.y, playerX - boss.x) + Math.PI / Math.max(3, count);
    const spawned = [];

    for (let k = 0; k < count; k++) {
      let a = baseAngle + (k / count) * Math.PI * 2;
      const dist = minD + ((k % 2) * 0.5 + Math.random() * 0.45) * Math.max(1, maxD - minD);
      let px = boss.x + Math.cos(a) * dist;
      let py = boss.y + Math.sin(a) * dist;
      if (Math.hypot(px - playerX, py - playerY) < 4.0) {
        a += 0.55;
        px = boss.x + Math.cos(a) * dist;
        py = boss.y + Math.sin(a) * dist;
      }
      const pad = {
        id: this.nextObstacleId++,
        ownerBossId: boss.id,
        x: px,
        y: py,
        radius,
        progress: 0,
        channelDuration,
      };
      this.breakerPads.push(pad);
      spawned.push(pad);
      particles?.spawnFormationWarp(px, py, "frost_prism");
    }
    return spawned;
  }

  triggerElkCrash(boss, hitX, hitY, particles = null, audio = null) {
    if (!boss || boss.bossArchetype !== "elk") return false;
    const cfg = boss.cfg || ENEMY_TYPES.boss_elk;
    boss.aiState = "stunned";
    boss.stateTimer = cfg.crashStunDuration || 4.0;
    boss.hitFlashTimer = 0.22;

    const bonusDmg = Math.max(1, Math.round((boss.maxHp || 1) * (cfg.crashBonusPct || 0.045)));
    boss.hp = Math.max(1, boss.hp - bonusDmg);

    const clearR = cfg.crashClearRadius || 12.5;
    const clearRSq = clearR * clearR;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const dx = p.x - boss.x;
      const dy = p.y - boss.y;
      if (dx * dx + dy * dy <= clearRSq) {
        particles?.spawnProjectileClear(p.x, p.y);
        const last = this.projectiles.length - 1;
        if (i !== last) this.projectiles[i] = this.projectiles[last];
        this.projectiles.pop();
      }
    }

    particles?.spawnPattern("shatter_shards", hitX, hitY, "solar_gold", {
      scale: 1.4,
      count: 9,
      prio: 5,
    });
    particles?.spawnBossThresholdPulse(boss.x, boss.y, 0.5, "solar_gold");
    particles?.triggerShake?.(3.2);
    if (audio?.playElkCrash) {
      audio.playElkCrash();
    } else {
      audio?.playShieldBreak?.();
    }
    return true;
  }

  triggerTwinEnrage(boss, particles = null, audio = null) {
    if (!boss || boss.bossArchetype !== "forge_twin" || boss.enraged) return false;
    const cfg = boss.cfg || {};
    boss.enraged = true;
    boss.partnerId = null;
    boss.aiState = "enrage_roar";
    boss.stateTimer = cfg.enrageRoarDuration || 0.8;
    boss.attackTimer = 0.65;
    boss.hitFlashTimer = 0.28;

    particles?.spawnBossThresholdPulse(boss.x, boss.y, 0.25, "bismuth_prism");
    particles?.triggerShake?.(2.8);
    if (audio?.playTwinEnrage) {
      audio.playTwinEnrage();
    } else {
      audio?.playShieldUp?.();
    }
    return true;
  }

  onBossDied(deadBoss, particles = null, audio = null) {
    if (!deadBoss || !deadBoss.isBoss) return;
    const bossId = deadBoss.id;

    // 1. Forge Twins -parin raivostuminen
    if (deadBoss.bossArchetype === "forge_twin" && deadBoss.partnerId) {
      const partner = this.findBossById(deadBoss.partnerId);
      if (partner && !partner.enraged) {
        this.triggerTwinEnrage(partner, particles, audio);
      }
    }

    // 2. Siivoa kaikki tälle pomolle kuuluvat areenaesteet & tilat (kampanja, pendingSungUnderBossIds & Endless)
    for (let i = this.elkPillars.length - 1; i >= 0; i--) {
      if (this.elkPillars[i].ownerBossId === bossId) {
        particles?.spawnPattern("shatter_shards", this.elkPillars[i].x, this.elkPillars[i].y, "runic_indigo", {
          scale: 1.0,
          count: 5,
          prio: 5,
        });
        this.elkPillars.splice(i, 1);
      }
    }

    const padRamp = deadBoss.bossArchetype === "weaver" ? "frost_prism" : "solar_gold";
    for (let i = this.breakerPads.length - 1; i >= 0; i--) {
      if (this.breakerPads[i].ownerBossId === bossId) {
        particles?.spawnPattern("shatter_shards", this.breakerPads[i].x, this.breakerPads[i].y, padRamp, {
          scale: 1.0,
          count: 5,
          prio: 5,
        });
        this.breakerPads.splice(i, 1);
      }
    }

    if (this.swanCurrent && this.swanCurrent.ownerBossId === bossId) {
      this.swanCurrent = null;
    }
    for (let i = this.swanShoals.length - 1; i >= 0; i--) {
      if (this.swanShoals[i].ownerBossId === bossId) {
        this.swanShoals.splice(i, 1);
      }
    }

    for (let i = this.pikePools.length - 1; i >= 0; i--) {
      if (this.pikePools[i].ownerBossId === bossId) {
        this.pikePools.splice(i, 1);
      }
    }

    for (let i = this.sampoSectors.length - 1; i >= 0; i--) {
      if (this.sampoSectors[i].ownerBossId === bossId) {
        this.sampoSectors.splice(i, 1);
      }
    }

    for (let i = this.sampoTiles.length - 1; i >= 0; i--) {
      if (this.sampoTiles[i].ownerBossId === bossId) {
        this.sampoTiles.splice(i, 1);
      }
    }

    for (let i = this.pendingSungUnderBossIds.length - 1; i >= 0; i--) {
      if (this.pendingSungUnderBossIds[i] === bossId) {
        this.pendingSungUnderBossIds.splice(i, 1);
      }
    }

    // 3. Siivoa kaikki tälle pomolle kuuluvat apupylväät (Warden, Pike, Sampo)
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (e.ownerBossId !== bossId) continue;
      if (
        e.type === "shield_pylon" ||
        e.type === "jawbone_pillar" ||
        e.type === "sampo_pillar"
      ) {
        const ramp = e.type === "jawbone_pillar" ? "ember_amber" : "solar_gold";
        particles?.spawnPattern("shatter_shards", e.x, e.y, ramp, {
          scale: 1.0,
          count: 5,
          prio: 5,
        });
        this.list.splice(i, 1);
      }
    }
  }

  getActiveTetherSegments() {
    const out = this._tetherSegments;
    out.length = 0;
    const pool = this._tetherSegPool;
    let segIdx = 0;
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.isBoss || a.bossArchetype !== "forge_twin" || !a.isPrimaryTwin) continue;
      if (a.aiState !== "tether_active" || !a.partnerId) continue;
      const b = this.findBossById(a.partnerId);
      if (!b || b.aiState !== "tether_active") continue;
      let seg = pool[segIdx];
      if (!seg) {
        seg = { x1: 0, y1: 0, x2: 0, y2: 0, damage: 2, bossAId: 0, bossBId: 0 };
        pool[segIdx] = seg;
      }
      seg.x1 = a.x;
      seg.y1 = a.y;
      seg.x2 = b.x;
      seg.y2 = b.y;
      seg.damage = a.cfg?.tetherDamage || 2;
      seg.bossAId = a.id;
      seg.bossBId = b.id;
      out.push(seg);
      segIdx += 1;
    }
    return out;
  }

  checkTetherContact(px, py, hitRadius = 0.95) {
    const segs = this.getActiveTetherSegments();
    if (segs.length === 0) return 0;
    const hitRSq = hitRadius * hitRadius;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (pointToSegmentDistSq(px, py, s.x1, s.y1, s.x2, s.y2) <= hitRSq) {
        return s.damage || 2;
      }
    }
    return 0;
  }

  getActiveLoomBeams() {
    const out = this._loomBeamSegments;
    out.length = 0;
    const pool = this._loomBeamSegPool;
    let segIdx = 0;
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b.isBoss || b.bossArchetype !== "weaver" || b.aiState !== "loom_sweep") continue;
      const arms = b.activeLoomArms || b.cfg?.loomArms || 4;
      const len = b.cfg?.loomLength || 22.0;
      const dmg = b.cfg?.loomDamage || 2;
      for (let arm = 0; arm < arms; arm++) {
        const a = b.loomAngle + (arm * Math.PI * 2) / arms;
        let seg = pool[segIdx];
        if (!seg) {
          seg = { x1: 0, y1: 0, x2: 0, y2: 0, angle: 0, damage: 2, bossId: 0 };
          pool[segIdx] = seg;
        }
        seg.x1 = b.x;
        seg.y1 = b.y;
        seg.x2 = b.x + Math.cos(a) * len;
        seg.y2 = b.y + Math.sin(a) * len;
        seg.angle = a;
        seg.damage = dmg;
        seg.bossId = b.id;
        out.push(seg);
        segIdx += 1;
      }
    }
    return out;
  }

  checkLoomBeamContact(px, py, hitRadius = 0.9) {
    const segs = this.getActiveLoomBeams();
    if (segs.length === 0) return 0;
    const hitRSq = hitRadius * hitRadius;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (pointToSegmentDistSq(px, py, s.x1, s.y1, s.x2, s.y2) <= hitRSq) {
        return s.damage || 2;
      }
    }
    return 0;
  }

  findEnemyById(id) {
    if (!id) return null;
    for (let i = 0; i < this.list.length; i++) {
      if (this.list[i].id === id) return this.list[i];
    }
    return null;
  }

  findBossById(id) {
    for (let i = 0; i < this.list.length; i++) {
      const e = this.list[i];
      if (e.isBoss && e.id === id) return e;
    }
    return null;
  }

  getActivePairTetherSegments() {
    const out = this._pairTetherSegments;
    out.length = 0;
    const pool = this._pairTetherSegPool;
    let segIdx = 0;
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.type !== "tether_pair" || !a.isPrimaryTether || !a.partnerId) continue;
      const b = this.findEnemyById(a.partnerId);
      if (!b || b.type !== "tether_pair") continue;
      let seg = pool[segIdx];
      if (!seg) {
        seg = { x1: 0, y1: 0, x2: 0, y2: 0, damage: 1, hitRadius: 0.72, aId: 0, bId: 0 };
        pool[segIdx] = seg;
      }
      seg.x1 = a.x;
      seg.y1 = a.y;
      seg.x2 = b.x;
      seg.y2 = b.y;
      seg.damage = Math.max(a.cfg?.wireDamage || 1, a.isElite || b.isElite ? 2 : 1);
      seg.hitRadius = a.cfg?.wireHitRadius || 0.72;
      seg.aId = a.id;
      seg.bId = b.id;
      out.push(seg);
      segIdx += 1;
    }
    return out;
  }

  checkPairTetherContact(px, py, extraRadius = 0) {
    const segs = this.getActivePairTetherSegments();
    if (segs.length === 0) return 0;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const hitR = (s.hitRadius || 0.72) + extraRadius;
      if (pointToSegmentDistSq(px, py, s.x1, s.y1, s.x2, s.y2) <= hitR * hitR) {
        return s.damage || 1;
      }
    }
    return 0;
  }

  countPylonsForBoss(bossId) {
    let count = 0;
    for (let i = 0; i < this.list.length; i++) {
      const e = this.list[i];
      if (e.type === "shield_pylon" && e.ownerBossId === bossId) {
        count += 1;
      }
    }
    return count;
  }

  spawnShieldPylons(boss, count, playerX, playerY, particles = null) {
    const base = ENEMY_TYPES.shield_pylon;
    if (!base) return [];
    const dist = boss.cfg?.shieldPylonDist || 10.5;
    const baseAngle =
      Math.atan2(playerY - boss.y, playerX - boss.x) +
      Math.PI / Math.max(2, count);
    const hpScale = Math.max(1, boss.hpScale || 1);
    const spawned = [];

    for (let k = 0; k < count; k++) {
      let a = baseAngle + (k / count) * Math.PI * 2;
      let px = boss.x + Math.cos(a) * dist;
      let py = boss.y + Math.sin(a) * dist;
      if (Math.hypot(px - playerX, py - playerY) < 4.5) {
        a += 0.65;
        px = boss.x + Math.cos(a) * dist;
        py = boss.y + Math.sin(a) * dist;
      }
      const pylon = this.createEnemy(base, px, py, hpScale);
      pylon.ownerBossId = boss.id;
      this.list.push(pylon);
      spawned.push(pylon);
      particles?.spawnFormationWarp(px, py, "solar_gold");
    }
    return spawned;
  }

  canSpawnAt(x, y, playerX, playerY, minEnemyDist = this.minSpawnEnemyDist, avoidBoss = false) {
    const pdx = x - playerX;
    const pdy = y - playerY;
    const minPlayerSafe = this.minSpawnPlayerDist + 1e-6;
    if (
      pdx * pdx + pdy * pdy < minPlayerSafe * minPlayerSafe &&
      Math.hypot(pdx, pdy) < this.minSpawnPlayerDist
    ) {
      return false;
    }

    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const enemy = list[i];
      const dx = x - enemy.x;
      const dy = y - enemy.y;
      const distSq = dx * dx + dy * dy;
      const needed = minEnemyDist + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
      const neededSafe = needed + 1e-6;
      if (distSq < neededSafe * neededSafe && Math.hypot(dx, dy) < needed) {
        return false;
      }
      if (avoidBoss && enemy.isBoss) {
        const minBossDist =
          (enemy.hitRadius || 1.65) + (enemy.cfg?.escortClearRadius || 3.4) + 2.0;
        const bossSafe = minBossDist + 1e-6;
        if (distSq < bossSafe * bossSafe && Math.hypot(dx, dy) < minBossDist) {
          return false;
        }
      }
    }
    return true;
  }

  createEnemy(base, x, y, hpScale = 1, options = null) {
    const isElite = Boolean(options?.isElite) && !base.isBoss;
    const eliteCfg = ENEMY_CONFIG.elite || {};
    const effCfg = isElite
      ? {
          ...base,
          shootRange: base.shootRange
            ? base.shootRange * (eliteCfg.shootRangeMult || 1.12)
            : base.shootRange,
          projectileDamage: base.projectileDamage
            ? Math.max(base.projectileDamage, eliteCfg.projectileDamage || 2)
            : base.projectileDamage,
          chargeTriggerRange: base.chargeTriggerRange
            ? base.chargeTriggerRange * (eliteCfg.chargeRangeMult || 1.15)
            : base.chargeTriggerRange,
          chargeDuration: base.chargeDuration
            ? base.chargeDuration * (eliteCfg.chargeDurationMult || 1.24)
            : base.chargeDuration,
        }
      : base;

    const hpMult = isElite ? eliteCfg.hpMult || 3.4 : 1;
    const speedMult = isElite ? eliteCfg.speedMult || 1.18 : 1;
    const scaledHp = Math.round(base.hp * hpScale * hpMult);
    const enemy = {
      id: this.nextId++,
      type: base.id,
      name: isElite ? `ELIITTI-${base.name}` : base.name,
      isBoss: Boolean(base.isBoss),
      isElite,
      isStationary: Boolean(base.isStationary),
      bossArchetype: base.bossArchetype || (base.isBoss ? "warden" : null),
      x,
      y,
      speed: (base.speed + Math.random() * (base.speedVariance || 0)) * speedMult,
      hp: scaledHp,
      maxHp: scaledHp,
      hpScale,
      damage: isElite ? Math.max(base.damage, eliteCfg.minDamage || 2) : base.damage,
      xpValue: Math.round(base.xpValue * (isElite ? eliteCfg.xpMult || 3 : 1)),
      ch: isElite ? base.eliteCh || (base.ch ? base.ch.toUpperCase() : null) : base.ch || null,
      windupCh: base.windupCh || null,
      chargeCh: base.chargeCh || null,
      glyphs: base.glyphs || null,
      windupGlyphs: base.windupGlyphs || null,
      color: isElite ? PALETTE.dangerWarning : base.color,
      hpTiers: base.hpTiers || PALETTE.enemyHpTiers,
      material: base.material,
      vfxMaterial: base.vfx?.material || base.material || "flesh",
      vfxRamp: base.vfx?.ramp || null,
      size: base.size || 1,
      hitRadius: base.hitRadius || 0.55,
      knockbackResist: isElite
        ? Math.max(base.knockbackResist || 0, eliteCfg.minKnockbackResist || 0.86)
        : base.knockbackResist || 0,
      slowResist: isElite
        ? Math.max(base.slowResist || 0, eliteCfg.minSlowResist || 0.45)
        : base.slowResist || 0,
      pullResist: base.pullResist || 0,
      bogSpeedMult: base.bogSpeedMult || 1,
      bogBoostTimer: 0,
      hasteTimer: 0,
      hasteBonus: 0,
      slowTimer: 0,
      slowFactor: 0,
      hitFlashTimer: 0,
      spawnAnimTimer: options?.skipSpawnAnim ? 0 : base.isBoss ? 0.36 : 0.24,
      hitsTaken: 0,
      maxSingleHit: 0,
      dpsBucket: 0,
      cfg: effCfg,
    };

    if (base.id === "shooter") {
      enemy.shootTimer = effCfg.shootCooldown * (isElite ? 0.25 : 0.4 + Math.random() * 0.5);
      enemy.windupTimer = 0;
      enemy.strafeDir = Math.random() < 0.5 ? -1 : 1;
    }

    if (base.id === "charger") {
      enemy.aiState = "chase";
      enemy.stateTimer = 0;
      enemy.chargeTimer = effCfg.chargeCooldown * (isElite ? 0.22 : 0.35 + Math.random() * 0.45);
      enemy.chargeDirX = 0;
      enemy.chargeDirY = 0;
      enemy.trailAccum = 0;
    }

    if (base.id === "cantor") {
      const initDelay = effCfg.initialCastDelay || 0.55;
      enemy.castTimer = initDelay * (isElite ? 0.35 : 0.4 + Math.random() * 0.6);
      enemy.windupTimer = 0;
      enemy.strafeDir = Math.random() < 0.5 ? -1 : 1;
    }

    if (base.id === "hex_cantor") {
      enemy.brandTimer = effCfg.initialBrandDelay || 1.6;
      enemy.windupTimer = 0;
      enemy.strafeDir = Math.random() < 0.5 ? -1 : 1;
    }

    if (base.id === "mirror_shell") {
      const initOpen = effCfg.initialOpenDuration || 0.65;
      enemy.aiState = "open";
      enemy.stateTimer = initOpen * (0.4 + Math.random() * 0.6);
      enemy.reflectCooldownTimer = 0;
      enemy.reflectsLeft = 0;
    }

    if (base.id === "tether_pair") {
      enemy.partnerId = null;
      enemy.isPrimaryTether = false;
      enemy.tetherBroken = false;
    }

    if (base.id === "burrower") {
      enemy.aiState = "surface";
      enemy.isSubmerged = false;
      enemy.surfaceTimer = (effCfg.surfaceDuration || 2.4) * (0.4 + Math.random() * 0.45);
      enemy.stateTimer = 0;
      enemy.tunnelStartX = x;
      enemy.tunnelStartY = y;
      enemy.emergeX = x;
      enemy.emergeY = y;
      enemy.tunnelTotalTime = effCfg.submergeDuration || 1.15;
      enemy.emergeLungeTimer = 0;
      enemy.trailAccum = 0;
    }

    if (base.isBoss) {
      enemy.shortName = base.shortName || base.name;
      enemy.aiState = "chase";
      enemy.stateTimer = 0;
      enemy.attackTimer = 1.0;
      enemy.attackIndex = 0;
      enemy.radialSpin = 0;
      enemy.radialWavesLeft = 0;
      enemy.radialWaveTimer = 0;
      enemy.chargeDirX = 0;
      enemy.chargeDirY = 0;
      enemy.trailAccum = 0;
      enemy.spiralWavesLeft = 0;
      enemy.spiralWaveTimer = 0;
      enemy.crossAngle = 0;
      enemy.pullTriggered = false;
      enemy.slamGapAngle = 0;
      enemy.volleyAngle = 0;
      enemy.vfxThresholdsHit = 0;
      enemy.shieldActive = false;
      enemy.shieldPhaseIndex = 0;
      enemy.sweepWavesLeft = 0;
      enemy.sweepWaveTimer = 0;
      enemy.sweepAngle = 0;
      enemy.shuttleWavesLeft = 0;
      enemy.shuttleWaveTimer = 0;
      enemy.shuttleAngle = 0;
      enemy.netWavesLeft = 0;
      enemy.netWaveTimer = 0;
      enemy.netAngle = 0;
      enemy.loomAngle = 0;
      enemy.loomSpinDir = 1;
      enemy.activeLoomArms = base.loomArms || 4;
      enemy.elkPillarsInitialized = false;
      enemy.twinRole = base.twinRole || null;
      enemy.partnerId = null;
      enemy.isPrimaryTwin = base.twinRole === "hammer";
      enemy.enraged = false;
      enemy.tetherTimer = base.tetherInterval ? base.tetherInterval * 0.55 : 4.2;
      enemy.tetherAnchorAngle = 0;
      enemy.tetherSpinDir = 1;
      enemy.tetherSparkTimer = 0;
      enemy.fanAngle = 0;
      enemy.slagWavesLeft = 0;
      enemy.slagWaveTimer = 0;
      enemy.slagAngle = 0;
      enemy.isSubmerged = false;
      enemy.diveStartX = x;
      enemy.diveStartY = y;
      enemy.emergeX = x;
      enemy.emergeY = y;
      enemy.diveTotalTime = base.diveDuration || 2.5;
      enemy.diveWakeTimer = 0;
      enemy.emergeRevealed = false;
      enemy.fanWavesLeft = 0;
      enemy.fanWaveTimer = 0;
      enemy.ringWavesLeft = 0;
      enemy.ringWaveTimer = 0;
      enemy.ringAngle = 0;
      enemy.pikePillarsInitialized = false;
      enemy.chargeWakeTimer = 0;
      enemy.volleyWavesLeft = 0;
      enemy.volleyWaveTimer = 0;
      enemy.sampoInitialized = false;
      enemy.sampoPhase = 1;
      enemy.sampoSaltRecastTimer = 0;
      enemy.sampoGrainWaveSpawned = false;
      enemy.finalVerseActive = false;
      enemy.finalVerseCount = 0;
      enemy.finalVerseTarget = base.finalVerseTarget || 3;
      enemy.finalVerseCompleted = false;
    }

    return enemy;
  }

  applySlow(enemy, factor = 0.3, duration = 0.75, resistBypass = 0) {
    if (!enemy || enemy.isSubmerged) return;
    const baseResist = Math.max(0, Math.min(1, enemy.slowResist || 0));
    const bypass = Math.max(0, Math.min(1, resistBypass || 0));
    const resist = baseResist * (1 - bypass);
    const effective = Math.max(0, Math.min(0.75, factor * (1 - resist)));
    if (effective <= 0) return;

    if (enemy.slowTimer <= 0 || effective >= enemy.slowFactor) {
      enemy.slowFactor = effective;
    }
    enemy.slowTimer = Math.max(enemy.slowTimer, duration);
  }

  getSpeedMult(enemy) {
    if (!enemy) return 1;
    let mult = 1;
    if (enemy.slowTimer > 0) {
      mult *= Math.max(0.25, 1 - enemy.slowFactor);
    }
    if (enemy.hasteTimer > 0 && enemy.hasteBonus > 0) {
      mult *= 1 + enemy.hasteBonus;
    }
    if (enemy.bogBoostTimer > 0 && enemy.bogSpeedMult > 1) {
      mult *= enemy.bogSpeedMult;
    }
    return mult;
  }

  pickEdgeSpawnPos(cols, rows, playerX, playerY, extraPad = 0, allowForwardBias = true) {
    const baseRadius = Math.max(
      20.0,
      (ENEMY_CONFIG.spawnRadius ?? 20.0) + extraPad
    );
    const jitter = Math.max(0, ENEMY_CONFIG.spawnRadiusJitter ?? 2.5);
    let angle = Math.random() * Math.PI * 2;
    if (allowForwardBias) {
      const biasChance = ENEMY_CONFIG.forwardBiasChance ?? 0;
      const moveSpdSq = this.playerVelX * this.playerVelX + this.playerVelY * this.playerVelY;
      if (biasChance > 0 && moveSpdSq >= 6.25 && Math.random() < biasChance) {
        const moveAngle = Math.atan2(this.playerVelY, this.playerVelX);
        const arc = ENEMY_CONFIG.forwardBiasArc ?? Math.PI * 0.85;
        angle = moveAngle + (Math.random() - 0.5) * arc;
      }
    }
    const radius = baseRadius + Math.random() * jitter;
    return {
      x: playerX + Math.cos(angle) * radius,
      y: playerY + Math.sin(angle) * radius,
    };
  }

  spawnTetherPair(
    playerX,
    playerY,
    dist = 10.5,
    hpScale = 1,
    angle = null,
    particles = null,
    options = null
  ) {
    const base = ENEMY_TYPES.tether_pair;
    if (!base) return [];
    const a = angle !== null ? angle : Math.random() * Math.PI * 2;
    const cx = playerX + Math.cos(a) * dist;
    const cy = playerY + Math.sin(a) * dist;
    const perpX = -Math.sin(a);
    const perpY = Math.cos(a);
    const halfSpan = (base.preferredSpan || 11.5) * 0.5;

    const first = this.createEnemy(
      base,
      cx + perpX * halfSpan,
      cy + perpY * halfSpan,
      hpScale,
      options
    );
    const second = this.createEnemy(
      base,
      cx - perpX * halfSpan,
      cy - perpY * halfSpan,
      hpScale,
      options
    );
    first.partnerId = second.id;
    second.partnerId = first.id;
    first.isPrimaryTether = true;
    second.isPrimaryTether = false;

    this.list.push(first, second);
    if (particles) {
      particles.spawnEnemyWarp(first.x, first.y, first, 0, 0, playerX, playerY);
      particles.spawnEnemyWarp(second.x, second.y, second, 0, 0, playerX, playerY);
    }
    return [first, second];
  }

  spawnInSector(
    cols,
    rows,
    playerX,
    playerY,
    typeId = "swarmer",
    hpScale = 1,
    centerAngle = 0,
    arcSpread = 1.45,
    depthMin = 0,
    depthMax = 9.5,
    avoidBoss = false,
    particles = null
  ) {
    if (this.list.length >= this.maxEnemies) {
      return false;
    }

    const base = ENEMY_TYPES[typeId] || ENEMY_TYPES.swarmer;
    const minEnemyDist =
      Math.max(this.minSpawnEnemyDist, 2.35) + Math.max(0, (base.hitRadius || 0.55) - 0.55);
    const baseRadius = Math.max(20.0, (ENEMY_CONFIG.spawnRadius ?? 20.0) + (base.size > 1 ? 1.5 : 0));
    const dLo = Math.max(0, depthMin || 0);
    const dSpan = Math.max(1.5, (depthMax || 0) - dLo);
    const attempts = 6;

    for (let attempt = 0; attempt < attempts; attempt++) {
      const spreadMult = attempt < 3 ? 1.0 : 1.35;
      const bellOffset = (Math.random() + Math.random() - 1.0) * 0.5;
      const angle = centerAngle + bellOffset * arcSpread * spreadMult;
      const radius = baseRadius + dLo + Math.random() * dSpan;
      const x = playerX + Math.cos(angle) * radius;
      const y = playerY + Math.sin(angle) * radius;

      if (
        attempt < attempts - 1 &&
        !this.canSpawnAt(x, y, playerX, playerY, minEnemyDist, avoidBoss)
      ) {
        continue;
      }

      if (typeId === "tether_pair") {
        this.spawnTetherPair(playerX, playerY, radius, hpScale, angle, particles);
        return true;
      }

      const enemy = this.createEnemy(base, x, y, hpScale);
      this.list.push(enemy);
      particles?.spawnEnemyWarp(enemy.x, enemy.y, enemy, cols, rows, playerX, playerY);
      return true;
    }

    return false;
  }

  spawnAroundPlayer(
    cols,
    rows,
    playerX,
    playerY,
    typeId = "swarmer",
    hpScale = 1,
    avoidBoss = false,
    particles = null
  ) {
    if (this.list.length >= this.maxEnemies) {
      return false;
    }

    const base = ENEMY_TYPES[typeId] || ENEMY_TYPES.swarmer;
    const minEnemyDist = this.minSpawnEnemyDist + Math.max(0, (base.hitRadius || 0.55) - 0.55);
    const attempts = 8;

    for (let attempt = 0; attempt < attempts; attempt++) {
      const pos = this.pickEdgeSpawnPos(cols, rows, playerX, playerY, base.size > 1 ? 1.5 : 0);
      if (
        attempt < attempts - 1 &&
        !this.canSpawnAt(pos.x, pos.y, playerX, playerY, minEnemyDist, avoidBoss)
      ) {
        continue;
      }

      if (typeId === "tether_pair") {
        const ang = Math.atan2(pos.y - playerY, pos.x - playerX);
        const dist = Math.hypot(pos.x - playerX, pos.y - playerY);
        this.spawnTetherPair(playerX, playerY, dist, hpScale, ang, particles);
        return true;
      }

      const enemy = this.createEnemy(base, pos.x, pos.y, hpScale);
      this.list.push(enemy);
      particles?.spawnEnemyWarp(enemy.x, enemy.y, enemy, cols, rows, playerX, playerY);
      return true;
    }

    return false;
  }

  spawnNearPlayer(
    playerX,
    playerY,
    typeId = "swarmer",
    dist = 9.5,
    hpScale = 1,
    angle = null,
    particles = null
  ) {
    const base = ENEMY_TYPES[typeId];
    if (!base) return null;

    if (typeId === "tether_pair") {
      const pair = this.spawnTetherPair(playerX, playerY, dist, hpScale, angle, particles);
      return pair[0] || null;
    }

    const a = angle !== null ? angle : Math.random() * Math.PI * 2;
    const x = playerX + Math.cos(a) * dist;
    const y = playerY + Math.sin(a) * dist;
    const enemy = this.createEnemy(base, x, y, hpScale);
    this.list.push(enemy);
    if (particles) {
      if (enemy.isBoss) particles.spawnBossWarp(enemy.x, enemy.y, enemy);
      else particles.spawnEnemyWarp(enemy.x, enemy.y, enemy, 0, 0, playerX, playerY);
    }
    return enemy;
  }

  spawnBoss(
    cols,
    rows,
    playerX,
    playerY,
    typeId = "boss_warden",
    hpScale = 1,
    particles = null,
    spawnAngle = null
  ) {
    const base = ENEMY_TYPES[typeId] || ENEMY_TYPES.boss_warden;
    let pos;
    if (spawnAngle !== null && spawnAngle !== undefined) {
      const dist = Math.max(20.0, (ENEMY_CONFIG.spawnRadius ?? 22.5) + 0.5);
      pos = {
        x: playerX + Math.cos(spawnAngle) * dist,
        y: playerY + Math.sin(spawnAngle) * dist,
      };
    } else {
      pos = this.pickEdgeSpawnPos(cols, rows, playerX, playerY, 0.5);
    }
    const boss = this.createEnemy(base, pos.x, pos.y, hpScale);
    this.list.push(boss);
    particles?.spawnBossWarp(boss.x, boss.y, boss);
    return boss;
  }

  spawnForgeTwins(cols, rows, playerX, playerY, hpScale = 1, particles = null) {
    const baseAngle = Math.random() * Math.PI * 2;
    const twinA = this.spawnBoss(
      cols,
      rows,
      playerX,
      playerY,
      "boss_forge_a",
      hpScale,
      particles,
      baseAngle
    );
    const twinB = this.spawnBoss(
      cols,
      rows,
      playerX,
      playerY,
      "boss_forge_b",
      hpScale,
      particles,
      baseAngle + Math.PI
    );
    twinA.partnerId = twinB.id;
    twinB.partnerId = twinA.id;
    twinA.isPrimaryTwin = true;
    twinB.isPrimaryTwin = false;
    twinA.attackTimer = 1.1;
    twinB.attackTimer = 2.6;
    return [twinA, twinB];
  }

  spawnSplitChildren(deadEnemy, particles = null, audio = null) {
    const cfg = deadEnemy?.cfg;
    if (!cfg || !cfg.splitInto) return [];

    const childBase = ENEMY_TYPES[cfg.splitInto];
    if (!childBase) return [];

    const minC = Math.max(1, cfg.splitMin || 2);
    const maxC = Math.max(minC, cfg.splitMax || 3);
    const count = minC + Math.floor(Math.random() * (maxC - minC + 1));
    const spread = cfg.splitSpreadRadius || 1.35;
    const baseAngle = Math.random() * Math.PI * 2;
    const childScale = Math.max(1, deadEnemy.hpScale || 1);
    const spawned = [];

    for (let k = 0; k < count; k++) {
      if (this.list.length >= this.maxEnemies + 8) break;
      const a = baseAngle + (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const sx = deadEnemy.x + Math.cos(a) * spread;
      const sy = deadEnemy.y + Math.sin(a) * spread;
      const child = this.createEnemy(childBase, sx, sy, childScale, { skipSpawnAnim: true });
      this.list.push(child);
      spawned.push(child);
    }

    if (spawned.length > 0) {
      particles?.spawnSplitterBurst(deadEnemy.x, deadEnemy.y);
      audio?.playSplit();
    }
    return spawned;
  }

  spawnProjectile(x, y, dirX, dirY, speed, range, damage = 1, sourceType = null) {
    if (this.projectiles.length >= ENEMY_CONFIG.maxEnemyProjectiles) {
      this.projectiles.shift();
    }
    this.projectiles.push({
      x,
      y,
      vx: dirX * speed,
      vy: dirY * speed,
      dx: dirX,
      dy: dirY,
      traveled: 0,
      maxRange: range,
      damage,
      sourceType,
      ch: "●",
    });
  }

  spawnHazardRing(x, y, maxRadius, speed, thickness, gapAngle, gapHalfAngle, damage = 1) {
    if (this.hazardRings.length >= 6) {
      this.hazardRings.shift();
    }
    this.hazardRings.push({
      x,
      y,
      radius: 2.0,
      maxRadius,
      speed,
      thickness,
      gapAngle,
      gapHalfAngle,
      damage,
    });
  }

  spawnHazardZone(kind, x, y, radius, delay, damage = 1, extra = null) {
    if (this.hazardZones.length >= 12) {
      this.hazardZones.shift();
    }
    this.hazardZones.push({
      kind,
      x,
      y,
      radius,
      timer: delay,
      maxTimer: Math.max(0.1, delay),
      damage,
      hasteBonus: extra?.hasteBonus || 0,
      hasteDuration: extra?.hasteDuration || 0,
    });
  }

  onEnemyDied(deadEnemy, playerX, playerY, particles = null, audio = null) {
    if (!deadEnemy) return;

    if (deadEnemy.type === "tether_pair" && deadEnemy.partnerId) {
      const partner = this.findEnemyById(deadEnemy.partnerId);
      if (partner && partner.type === "tether_pair") {
        partner.partnerId = null;
        partner.isPrimaryTether = false;
        partner.tetherBroken = true;
        particles?.spawnPattern("shatter_shards", partner.x, partner.y, "sakura_spark", {
          scale: 0.9,
          count: 5,
          prio: 5,
        });
      }
      audio?.playTetherSnap?.();
      return;
    }

    if (deadEnemy.type === "shatter_hulk") {
      const cfg = deadEnemy.cfg || ENEMY_TYPES.shatter_hulk;
      const fuse = cfg.fuseDuration || 1.2;
      const enemyDmg = Math.max(
        95,
        Math.round((deadEnemy.maxHp || 240) * (cfg.blastEnemyHpRatio || 0.72))
      );
      if (this.shatterBombs.length >= 16) {
        this.shatterBombs.shift();
      }
      this.shatterBombs.push({
        x: deadEnemy.x,
        y: deadEnemy.y,
        timer: fuse,
        maxTimer: fuse,
        radius: cfg.blastRadius || 4.8,
        playerDamage: cfg.blastPlayerDamage || 2,
        enemyDamage: enemyDmg,
        bossDamageMult: cfg.blastBossMult ?? 0.35,
        knockback: cfg.blastKnockback || 4.2,
      });
      particles?.spawnPattern("fountain_arc", deadEnemy.x, deadEnemy.y, "ember_amber", {
        scale: 1.05,
        prio: 5,
      });
      audio?.playShatterFuse?.();
      return;
    }

    if (deadEnemy.type === "hex_cantor") {
      for (let i = this.hazardZones.length - 1; i >= 0; i--) {
        if (this.hazardZones[i].kind === "hex_brand") {
          particles?.spawnProjectileClear(this.hazardZones[i].x, this.hazardZones[i].y);
          this.hazardZones.splice(i, 1);
        }
      }
      particles?.spawnPattern("shatter_shards", deadEnemy.x, deadEnemy.y, "solar_gold", {
        scale: 1.35,
        count: 9,
        prio: 5,
      });
      return;
    }

    if (deadEnemy.type !== "mire_leech") return;
    const cfg = deadEnemy.cfg || ENEMY_TYPES.mire_leech;
    const triggerDist = cfg?.deathZoneTriggerDist ?? 6.8;
    const dx = playerX - deadEnemy.x;
    const dy = playerY - deadEnemy.y;
    if (dx * dx + dy * dy <= triggerDist * triggerDist) {
      const maxActive = cfg?.deathZoneMaxActive ?? 3;
      const minSpacing = cfg?.deathZoneMinSpacing ?? 2.4;
      const minSpacingSq = minSpacing * minSpacing;
      let activeIchor = 0;
      for (let i = 0; i < this.hazardZones.length; i++) {
        const z = this.hazardZones[i];
        if (z.kind !== "ichor_burst") continue;
        activeIchor += 1;
        const zdx = z.x - deadEnemy.x;
        const zdy = z.y - deadEnemy.y;
        if (zdx * zdx + zdy * zdy < minSpacingSq) {
          return;
        }
      }
      if (activeIchor >= maxActive) return;

      this.spawnHazardZone(
        "ichor_burst",
        deadEnemy.x,
        deadEnemy.y,
        cfg?.deathZoneRadius || 2.0,
        cfg?.deathZoneDelay || 0.90,
        cfg?.deathZoneDamage || 1
      );
      particles?.spawnPattern("fountain_arc", deadEnemy.x, deadEnemy.y, "ember_amber", {
        scale: 0.8,
        prio: 5,
      });
    }
  }

  breakMirrorShieldsNear(ox, oy, radius, particles = null, audio = null) {
    let broken = 0;
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.type !== "mirror_shell") continue;
      if (e.aiState !== "shielded" && e.aiState !== "shield_windup") continue;
      const dx = e.x - ox;
      const dy = e.y - oy;
      const maxR = radius + Math.max(0, (e.hitRadius || 1.15) - 0.55);
      if (dx * dx + dy * dy <= maxR * maxR) {
        e.aiState = "stunned";
        e.stateTimer = e.cfg?.surgeStunDuration || 2.0;
        e.reflectsLeft = 0;
        particles?.spawnPattern("shatter_shards", e.x, e.y, "solar_gold", {
          scale: 1.1,
          count: 6,
          prio: 5,
        });
        broken += 1;
      }
    }
    if (broken > 0) {
      audio?.playMirrorShieldBreak?.();
    }
    return broken;
  }

  damageEnemy(index, amount, knockbackX = 0, knockbackY = 0) {
    const enemy = this.list[index];
    if (!enemy || enemy.isSubmerged) return null;

    let applied = amount;
    if (enemy.type === "mirror_shell" && enemy.aiState === "shielded" && applied > 0) {
      const cfg = enemy.cfg || ENEMY_TYPES.mirror_shell;
      applied = Math.max(1, applied * (cfg?.shieldDamageMult ?? 0.35));
      if (
        enemy.reflectCooldownTimer <= 0 &&
        enemy.reflectsLeft > 0 &&
        this.mirrorReflectGlobalCooldown <= 0
      ) {
        enemy.reflectsLeft -= 1;
        enemy.reflectCooldownTimer = cfg?.reflectCooldown || 0.75;
        this.mirrorReflectGlobalCooldown = ENEMY_CONFIG.mirrorReflectGlobalCooldown ?? 0.55;
        const rdx = this.lastPlayerX - enemy.x;
        const rdy = this.lastPlayerY - enemy.y;
        const rLen = Math.max(0.001, Math.hypot(rdx, rdy));
        this.spawnProjectile(
          enemy.x,
          enemy.y,
          rdx / rLen,
          rdy / rLen,
          cfg?.reflectProjSpeed || 9.8,
          cfg?.reflectProjRange || 20.0,
          cfg?.reflectProjDamage || 1,
          "mirror_shell_reflect"
        );
      }
    }

    if (enemy.isBoss && applied > 0) {
      let vulnMult = 1;
      if (enemy.shieldActive) {
        applied *= enemy.cfg?.shieldDamageMult ?? 0.2;
      } else if (enemy.aiState === "stunned") {
        vulnMult = enemy.cfg?.shieldStunDamageMult ?? 1.5;
        applied *= vulnMult;
      } else if (enemy.cfg?.normalDamageMult && enemy.cfg.normalDamageMult !== 1) {
        applied *= enemy.cfg.normalDamageMult;
      }

      const maxHp = Math.max(1, enemy.maxHp || 1);
      const maxHitPct = (ENEMY_CONFIG.bossMaxHitPct || 0) * vulnMult;
      if (maxHitPct > 0) {
        applied = Math.min(applied, maxHp * maxHitPct);
      }

      const softRate = maxHp * (ENEMY_CONFIG.bossDpsSoftCapRate || 0) * vulnMult;
      if (softRate > 0) {
        const bucketMax = maxHp * (ENEMY_CONFIG.bossDpsBucketMax || 0.04) * vulnMult;
        const excessMult = ENEMY_CONFIG.bossDpsExcessMult ?? 0.14;
        const freeSpace = Math.max(0, bucketMax - (enemy.dpsBucket || 0));
        const fullPart = Math.min(applied, freeSpace);
        const excessPart = Math.max(0, applied - fullPart);
        applied = Math.max(1, fullPart + excessPart * excessMult);
        enemy.dpsBucket = Math.min(bucketMax, (enemy.dpsBucket || 0) + applied);
      }
    }

    const hpBefore = enemy.hp;
    enemy.lastHitHpBefore = hpBefore;
    enemy.lastHitApplied = applied;
    enemy.lastHitDirX = knockbackX;
    enemy.lastHitDirY = knockbackY;
    enemy.hp -= applied;
    if (
      enemy.bossArchetype === "sampo" &&
      enemy.finalVerseActive &&
      !enemy.finalVerseCompleted &&
      enemy.hp < 1
    ) {
      enemy.hp = 1;
    }
    enemy.hitsTaken = (enemy.hitsTaken || 0) + 1;
    if (applied > (enemy.maxSingleHit || 0)) {
      enemy.maxSingleHit = applied;
    }
    enemy.hitFlashTimer = ENEMY_CONFIG.hitFlashDuration;

    const kbFactor = 1 - Math.max(0, Math.min(1, enemy.knockbackResist || 0));
    enemy.x += knockbackX * kbFactor;
    enemy.y += knockbackY * kbFactor;

    if (enemy.hp <= 0) {
      this.list.splice(index, 1);
      return enemy;
    }
    return null;
  }

  pushEnemiesAway(x, y, radius, pushDist) {
    for (const enemy of this.list) {
      if (enemy.isStationary) continue;
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      const dist = Math.hypot(dx, dy);
      const effectiveRadius = radius + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
      if (dist < effectiveRadius) {
        const angle = dist > 0.001 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
        const move = Math.max(pushDist, effectiveRadius - dist + 2.0);
        enemy.x += Math.cos(angle) * move;
        enemy.y += Math.sin(angle) * move;
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (Math.hypot(p.x - x, p.y - y) < radius + 5) {
        this.projectiles.splice(i, 1);
      }
    }

    this.hazardRings = [];
    this.hazardZones = [];
    this.explodedZones = [];
    this.shatterBombs = [];
    this.detonatedShatterBlasts = [];
    this.pikePools = [];
    this.sampoSectors = [];
  }

  keepBossClearance() {
    const list = this.list;
    const len = list.length;
    for (let bIdx = 0; bIdx < len; bIdx++) {
      const boss = list[bIdx];
      if (!boss.isBoss) continue;
      const clearRadius = (boss.hitRadius || 1.65) + (boss.cfg?.escortClearRadius || 3.4);
      const clearSafeSq = (clearRadius + 1e-6) * (clearRadius + 1e-6);

      for (let i = 0; i < len; i++) {
        const e = list[i];
        if (e.id === boss.id || e.isBoss || e.isStationary) continue;
        const dx = e.x - boss.x;
        const dy = e.y - boss.y;
        const distSq = dx * dx + dy * dy;
        if (distSq >= clearSafeSq) continue;
        const dist = Math.hypot(dx, dy);
        if (dist < clearRadius) {
          const angle = dist > 0.001 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
          e.x = boss.x + Math.cos(angle) * clearRadius;
          e.y = boss.y + Math.sin(angle) * clearRadius;
        }
      }
    }
  }

  isWindupState(enemy) {
    if (enemy.type === "shooter" && enemy.windupTimer > 0) return true;
    if (enemy.type === "cantor" && enemy.windupTimer > 0) return true;
    if (enemy.type === "hex_cantor" && enemy.windupTimer > 0) return true;
    if (enemy.type === "charger" && enemy.aiState === "charge_windup") return true;
    if (enemy.type === "burrower" && enemy.aiState === "emerge_windup") return true;
    if (enemy.type === "mirror_shell" && enemy.aiState === "shield_windup") return true;
    if (enemy.isBoss) {
      return (
        enemy.aiState === "radial_windup" ||
        enemy.aiState === "charge_windup" ||
        enemy.aiState === "spiral_windup" ||
        enemy.aiState === "pulse_windup" ||
        enemy.aiState === "slam_windup" ||
        enemy.aiState === "volley_windup" ||
        enemy.aiState === "stamp_windup" ||
        enemy.aiState === "sweep_windup" ||
        enemy.aiState === "loom_windup" ||
        enemy.aiState === "net_windup" ||
        enemy.aiState === "shuttle_windup" ||
        enemy.aiState === "fan_windup" ||
        enemy.aiState === "slag_windup" ||
        enemy.aiState === "tether_windup" ||
        enemy.aiState === "enrage_roar" ||
        enemy.aiState === "dive_windup" ||
        enemy.aiState === "emerge_windup" ||
        enemy.aiState === "ring_windup" ||
        enemy.aiState === "bog_windup" ||
        enemy.aiState === "sector_windup"
      );
    }
    return false;
  }

  getEnemyColor(enemy, isBook2Plus = false) {
    if (enemy.hitFlashTimer > 0) return PALETTE.hitFlash;

    if (
      enemy.type === "shield_pylon" ||
      enemy.type === "jawbone_pillar" ||
      enemy.type === "sampo_pillar"
    ) {
      return Math.floor(this.animTime * 8) % 2 === 0
        ? PALETTE.goldBright
        : PALETTE.dangerOrange;
    }

    if (enemy.type === "hex_cantor") {
      return Math.floor(this.animTime * 10) % 2 === 0
        ? PALETTE.goldBright
        : PALETTE.dangerWarning;
    }

    if (enemy.isBoss && enemy.aiState === "stunned") {
      if (
        enemy.bossArchetype === "swan" ||
        enemy.bossArchetype === "pike" ||
        enemy.bossArchetype === "sampo"
      ) {
        return Math.floor(this.animTime * 10) % 2 === 0
          ? PALETTE.dangerWarning
          : PALETTE.bossHpTiers[3];
      }
      return Math.floor(this.animTime * 12) % 2 === 0
        ? PALETTE.goldBright
        : PALETTE.weaponIce;
    }

    if (enemy.isBoss && enemy.shieldActive) {
      if (enemy.bossArchetype === "weaver") {
        return Math.floor(this.animTime * 8) % 2 === 0
          ? "#e0f2fe"
          : "#38bdf8";
      }
      return Math.floor(this.animTime * 8) % 2 === 0
        ? PALETTE.gold
        : PALETTE.dangerOrange;
    }

    if (enemy.type === "shatter_hulk" && enemy.hp <= enemy.maxHp * 0.5) {
      return Math.floor(this.animTime * 12) % 2 === 0
        ? PALETTE.dangerWarning
        : PALETTE.dangerOrange;
    }

    if (enemy.type === "mirror_shell") {
      if (enemy.aiState === "stunned") {
        return isBook2Plus
          ? PALETTE.tankHpTiers[2]
          : Math.floor(this.animTime * 10) % 2 === 0
            ? PALETTE.goldBright
            : PALETTE.weaponIce;
      }
      if (enemy.aiState === "shielded") {
        return isBook2Plus
          ? PALETTE.playerTrail[0]
          : Math.floor(this.animTime * 10) % 2 === 0
            ? PALETTE.goldBright
            : PALETTE.dangerWarning;
      }
      if (isBook2Plus && enemy.aiState === "shield_windup") {
        return PALETTE.chargerHpTiers[1];
      }
    }

    if (this.isWindupState(enemy)) {
      if (enemy.bossArchetype === "swan") {
        return Math.floor(this.animTime * 14) % 2 === 0
          ? PALETTE.dangerWarning
          : PALETTE.dangerOrange;
      }
      return Math.floor(this.animTime * 14) % 2 === 0
        ? isBook2Plus
          ? PALETTE.goldBright
          : PALETTE.dangerWarning
        : isBook2Plus
          ? PALETTE.dangerWarning
          : PALETTE.dangerOrange;
    }

    if (enemy.isElite) {
      if (isBook2Plus) return PALETTE.dangerWarning;
      return Math.floor(this.animTime * 8) % 2 === 0
        ? PALETTE.dangerWarning
        : PALETTE.dangerOrange;
    }

    const tiers = enemy.hpTiers || PALETTE.enemyHpTiers;
    if (!tiers || tiers.length < 4) return enemy.color;

    const ratio = enemy.hp / Math.max(1, enemy.maxHp);
    if (ratio > 0.75) return tiers[0];
    if (ratio > 0.5) return tiers[1];
    if (ratio > 0.25) return tiers[2];
    return tiers[3];
  }

  pruneDistantEnemies(playerX, playerY) {
    const despawnR = this.despawnRadius;
    const despawnSafeSq = (despawnR - 1e-6) * (despawnR - 1e-6);
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (e.isBoss || e.type === "hex_cantor") continue;
      if (
        e.type === "shield_pylon" ||
        e.type === "jawbone_pillar" ||
        e.type === "sampo_pillar"
      ) {
        if (!e.ownerBossId || !this.findBossById(e.ownerBossId)) {
          list.splice(i, 1);
        }
        continue;
      }
      const dx = e.x - playerX;
      const dy = e.y - playerY;
      if (dx * dx + dy * dy <= despawnSafeSq) continue;
      if (Math.hypot(dx, dy) > despawnR) {
        list.splice(i, 1);
      }
    }
  }

  applySeparation(dt, playerX, playerY) {
    const list = this.list;
    const count = list.length;
    if (count < 2) return;

    if (this._sepActiveIndices.length < count) {
      const cap = Math.max(count, this._sepActiveIndices.length * 2, 256);
      this._sepActiveIndices = new Int32Array(cap);
      this._sepActiveBx = new Int32Array(cap);
      this._sepActiveBy = new Int32Array(cap);
      this._sepPushX = new Float32Array(cap);
      this._sepPushY = new Float32Array(cap);
    }

    const buckets = this._sepBuckets;
    const usedBuckets = this._sepUsedBuckets;
    for (let u = 0; u < usedBuckets.length; u++) {
      usedBuckets[u].length = 0;
    }
    usedBuckets.length = 0;
    if (buckets.size > 640) {
      buckets.clear();
    }

    const bucketSize = 3.2;
    const activeR = this.activeRadius;
    const activeSafeSq = (activeR - 1e-6) * (activeR - 1e-6);
    const activeIndices = this._sepActiveIndices;
    const activeBx = this._sepActiveBx;
    const activeBy = this._sepActiveBy;
    let activeCount = 0;

    for (let i = 0; i < count; i++) {
      const e = list[i];
      if (e.isStationary || e.isSubmerged) continue;
      if (!e.isBoss) {
        const pdx = e.x - playerX;
        const pdy = e.y - playerY;
        if (pdx * pdx + pdy * pdy > activeSafeSq && Math.hypot(pdx, pdy) > activeR) {
          continue;
        }
      }
      const bx = Math.floor(e.x / bucketSize);
      const by = Math.floor(e.y / bucketSize);
      activeIndices[activeCount] = i;
      activeBx[activeCount] = bx;
      activeBy[activeCount] = by;
      activeCount += 1;

      const key = (bx + 32768) * 65536 + (by + 32768);
      let arr = buckets.get(key);
      if (!arr) {
        arr = [];
        buckets.set(key, arr);
      }
      if (arr.length === 0) {
        usedBuckets.push(arr);
      }
      arr.push(i);
    }

    if (activeCount < 2) return;

    const pushX = this._sepPushX;
    const pushY = this._sepPushY;
    pushX.fill(0, 0, count);
    pushY.fill(0, 0, count);

    const sepRadius = this.separationRadius;
    const sepStrengthDt = this.separationStrength * dt;

    for (let idx = 0; idx < activeCount; idx++) {
      const i = activeIndices[idx];
      const a = list[i];
      const bx = activeBx[idx];
      const by = activeBy[idx];
      const aExtra = Math.max(0, a.hitRadius - 0.55);
      const massA = a.size * a.size * (a.isBoss ? 4 : 1);

      for (let ox = -1; ox <= 1; ox++) {
        const nbxKey = (bx + ox + 32768) * 65536;
        for (let oy = -1; oy <= 1; oy++) {
          const neighborIndices = buckets.get(nbxKey + (by + oy + 32768));
          if (!neighborIndices || neighborIndices.length === 0) continue;

          for (let n = 0; n < neighborIndices.length; n++) {
            const j = neighborIndices[n];
            if (j <= i) continue;
            const b = list[j];

            const pairR = sepRadius + aExtra + Math.max(0, b.hitRadius - 0.55);
            let dx = a.x - b.x;
            let dy = a.y - b.y;
            const pairRSafe = pairR + 1e-6;
            if (dx * dx + dy * dy >= pairRSafe * pairRSafe) continue;

            let dist = Math.hypot(dx, dy);
            if (dist < pairR) {
              if (dist < 0.0001) {
                const angle = (i * 2.39996) % (Math.PI * 2);
                dx = Math.cos(angle);
                dy = Math.sin(angle);
                dist = 0.0001;
              }

              const overlap = (pairR - dist) / pairR;
              const nx = dx / dist;
              const ny = dy / dist;
              const force = overlap * sepStrengthDt;

              const massB = b.size * b.size * (b.isBoss ? 4 : 1);
              const totalMass = massA + massB;
              const shareA = massB / totalMass;
              const shareB = massA / totalMass;

              pushX[i] += nx * force * shareA;
              pushY[i] += ny * force * shareA;
              pushX[j] -= nx * force * shareB;
              pushY[j] -= ny * force * shareB;
            }
          }
        }
      }
    }

    for (let idx = 0; idx < activeCount; idx++) {
      const i = activeIndices[idx];
      const e = list[i];
      e.x += pushX[i];
      e.y += pushY[i];
    }
  }

  updateShooter(enemy, dt, dx, dy, dist, speedMult, audio, activeShooterWindups = 0) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.windupTimer > 0) {
      enemy.windupTimer -= dt;
      if (enemy.windupTimer <= 0) {
        this.spawnProjectile(
          enemy.x,
          enemy.y,
          nx,
          ny,
          cfg.projectileSpeed,
          cfg.projectileRange,
          cfg.projectileDamage || 1,
          "shooter"
        );
        audio?.playEnemyShoot();
        enemy.shootTimer = cfg.shootCooldown;
      }
      return false;
    }

    if (dist > cfg.preferredRange) {
      enemy.x += nx * moveSpd * dt;
      enemy.y += ny * moveSpd * dt;
    } else if (dist < cfg.preferredRange * 0.55) {
      enemy.x += (-nx * 0.35 - ny * 0.65 * enemy.strafeDir) * moveSpd * dt;
      enemy.y += (-ny * 0.35 + nx * 0.65 * enemy.strafeDir) * moveSpd * dt;
    } else {
      enemy.x += -ny * enemy.strafeDir * moveSpd * 0.45 * dt;
      enemy.y += nx * enemy.strafeDir * moveSpd * 0.45 * dt;
    }

    enemy.shootTimer -= dt;
    const maxConcurrent = ENEMY_CONFIG.maxConcurrentShooterWindups ?? 2;
    if (
      enemy.shootTimer <= 0 &&
      dist <= cfg.shootRange &&
      activeShooterWindups < maxConcurrent &&
      this.shooterGlobalCooldown <= 0
    ) {
      enemy.windupTimer = cfg.windupDuration;
      return true;
    }
    return false;
  }

  updateCharger(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.aiState === "chase") {
      if (dist > 0.001) {
        enemy.x += nx * moveSpd * dt;
        enemy.y += ny * moveSpd * dt;
      }
      enemy.chargeTimer -= dt;
      if (
        enemy.chargeTimer <= 0 &&
        dist <= cfg.chargeTriggerRange &&
        dist >= (cfg.chargeMinRange || 2.0)
      ) {
        enemy.aiState = "charge_windup";
        enemy.stateTimer = cfg.chargeWindup;
        enemy.chargeDirX = nx;
        enemy.chargeDirY = ny;
        particles?.spawnBossTelegraph(enemy.x, enemy.y, "charger");
      }
      return;
    }

    if (enemy.aiState === "charge_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "charging";
        enemy.stateTimer = cfg.chargeDuration;
        enemy.trailAccum = 0;
        audio?.playChargerDash();
      }
      return;
    }

    if (enemy.aiState === "charging") {
      const chargeSlow = 1 - (1 - speedMult) * 0.45;
      enemy.x += enemy.chargeDirX * cfg.chargeSpeed * chargeSlow * dt;
      enemy.y += enemy.chargeDirY * cfg.chargeSpeed * chargeSlow * dt;
      enemy.stateTimer -= dt;
      enemy.trailAccum += dt;

      if (enemy.trailAccum >= 0.055) {
        enemy.trailAccum = 0;
        particles?.spawnChargerTrail(enemy.x, enemy.y);
      }

      if (enemy.stateTimer <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return;
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.25 * dt;
      enemy.y += ny * moveSpd * 0.25 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.chargeTimer = cfg.chargeCooldown;
      }
    }
  }

  updateBossWarden(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.shieldActive) {
      if (this.countPylonsForBoss(enemy.id) === 0) {
        enemy.shieldActive = false;
        enemy.aiState = "stunned";
        enemy.stateTimer = cfg.shieldStunDuration || 3.5;
        enemy.radialWavesLeft = 0;
        const clearR = cfg.shieldBreakClearRadius || 16.0;
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
          const p = this.projectiles[i];
          if (Math.hypot(p.x - enemy.x, p.y - enemy.y) <= clearR) {
            particles?.spawnProjectileClear(p.x, p.y);
            this.projectiles.splice(i, 1);
          }
        }
        particles?.spawnBossThresholdPulse(enemy.x, enemy.y, 0.5, "solar_gold");
        audio?.playShieldBreak();
        return;
      }
    } else if (enemy.aiState === "stunned") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = 1.2;
      }
      return;
    } else if (Array.isArray(cfg.shieldThresholds)) {
      const phaseIdx = enemy.shieldPhaseIndex || 0;
      if (phaseIdx < cfg.shieldThresholds.length) {
        const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
        if (hpRatio <= cfg.shieldThresholds[phaseIdx]) {
          const counts = cfg.shieldPylonCounts || [2, 3];
          const pylonCount = counts[Math.min(phaseIdx, counts.length - 1)] || 2;
          enemy.shieldPhaseIndex = phaseIdx + 1;
          enemy.shieldActive = true;
          enemy.aiState = "chase";
          enemy.attackTimer = Math.max(enemy.attackTimer, 1.35);
          enemy.radialWavesLeft = 0;
          this.spawnShieldPylons(enemy, pylonCount, enemy.x + dx, enemy.y + dy, particles);
          particles?.spawnBossThresholdPulse(enemy.x, enemy.y, hpRatio, "ember_amber");
          audio?.playShieldUp();
        }
      }
    }

    if (enemy.aiState === "chase") {
      const catchup = dist > 10.5 ? 1.85 : 1.0;
      enemy.x += nx * moveSpd * catchup * dt;
      enemy.y += ny * moveSpd * catchup * dt;

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 18.0) {
        const useRadial = enemy.attackIndex % 2 === 0 || dist > 11.5;
        enemy.attackIndex += 1;

        if (useRadial) {
          enemy.aiState = "radial_windup";
          enemy.stateTimer = cfg.radialWindup;
        } else {
          enemy.aiState = "charge_windup";
          enemy.stateTimer = cfg.chargeWindup;
          enemy.chargeDirX = nx;
          enemy.chargeDirY = ny;
        }
        particles?.spawnBossTelegraph(enemy.x, enemy.y, "default");
      }
      return;
    }

    if (enemy.aiState === "radial_windup") {
      enemy.x += nx * moveSpd * 0.25 * dt;
      enemy.y += ny * moveSpd * 0.25 * dt;
      enemy.stateTimer -= dt;

      if (enemy.stateTimer <= 0) {
        enemy.aiState = "radial_fire";
        enemy.radialWavesLeft = cfg.radialWaves || 2;
        enemy.radialWaveTimer = 0;
      }
      return;
    }

    if (enemy.aiState === "radial_fire") {
      enemy.x += nx * moveSpd * 0.2 * dt;
      enemy.y += ny * moveSpd * 0.2 * dt;
      enemy.radialWaveTimer -= dt;

      if (enemy.radialWaveTimer <= 0 && enemy.radialWavesLeft > 0) {
        const count = cfg.radialCount || 10;
        const aimAngle = Math.atan2(dy, dx);
        for (let k = 0; k < count; k++) {
          const angle = aimAngle + (k / count) * Math.PI * 2;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(angle),
            Math.sin(angle),
            cfg.radialSpeed,
            cfg.radialRange,
            cfg.radialDamage || 1
          );
        }
        enemy.radialWavesLeft -= 1;
        enemy.radialWaveTimer = cfg.radialWaveInterval || 0.66;
        audio?.playBossAttack("radial");
      }

      if (enemy.radialWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return;
    }

    if (enemy.aiState === "charge_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "charging";
        enemy.stateTimer = cfg.chargeDuration;
        enemy.trailAccum = 0;
        audio?.playBossAttack("charge");
      }
      return;
    }

    if (enemy.aiState === "charging") {
      const chargeSlow = 1 - (1 - speedMult) * 0.5;
      enemy.x += enemy.chargeDirX * cfg.chargeSpeed * chargeSlow * dt;
      enemy.y += enemy.chargeDirY * cfg.chargeSpeed * chargeSlow * dt;
      enemy.stateTimer -= dt;
      enemy.trailAccum += dt;

      if (enemy.trailAccum >= 0.06) {
        enemy.trailAccum = 0;
        particles?.spawnBossChargeTrail(enemy.x, enemy.y);
      }

      if (enemy.stateTimer <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return;
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.3 * dt;
      enemy.y += ny * moveSpd * 0.3 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = cfg.attackCooldown;
      }
    }
  }

  updateBossVortex(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;
    let pullX = 0;
    let pullY = 0;

    if (enemy.aiState === "chase") {
      const catchup = dist > 12 ? 1.95 : 1.0;
      enemy.x += nx * moveSpd * catchup * dt;
      enemy.y += ny * moveSpd * catchup * dt;

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 20) {
        const useSpiral = enemy.attackIndex % 2 === 0;
        enemy.attackIndex += 1;

        if (useSpiral) {
          enemy.aiState = "spiral_windup";
          enemy.stateTimer = cfg.spiralWindup;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "vortex");
        } else {
          enemy.aiState = "pulse_windup";
          enemy.stateTimer = cfg.pulseWindup;
          enemy.crossAngle = Math.atan2(dy, dx);
          enemy.pullTriggered = false;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "vortex");
        }
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "spiral_windup") {
      enemy.x += nx * moveSpd * 0.25 * dt;
      enemy.y += ny * moveSpd * 0.25 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "spiral_fire";
        enemy.radialSpin = Math.atan2(dy, dx);
        enemy.spiralWavesLeft = cfg.spiralWaves || 3;
        enemy.spiralWaveTimer = 0;
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "spiral_fire") {
      enemy.x += nx * moveSpd * 0.42 * dt;
      enemy.y += ny * moveSpd * 0.42 * dt;
      enemy.spiralWaveTimer -= dt;

      if (enemy.spiralWaveTimer <= 0 && enemy.spiralWavesLeft > 0) {
        const count = cfg.spiralCount || 8;
        for (let k = 0; k < count; k++) {
          const a = enemy.radialSpin + (k / count) * Math.PI * 2;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.spiralSpeed,
            cfg.spiralRange,
            cfg.spiralDamage || 1
          );
        }
        enemy.radialSpin += (Math.PI / count) * 0.65;
        enemy.spiralWavesLeft -= 1;
        enemy.spiralWaveTimer = cfg.spiralWaveInterval || 0.24;
        audio?.playBossAttack("spiral");
      }

      if (enemy.spiralWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "pulse_windup") {
      enemy.stateTimer -= dt;
      const lockRem = cfg.crossLockRemaining ?? 0.62;
      const pullRem = cfg.pullStartRemaining ?? 0.78;

      if (enemy.stateTimer > lockRem) {
        enemy.crossAngle = Math.atan2(dy, dx);
      }

      if (enemy.stateTimer <= pullRem) {
        if (!enemy.pullTriggered) {
          enemy.pullTriggered = true;
          particles?.spawnBossPullPulse(enemy.x, enemy.y, Math.min(16.0, cfg.pullRadius * 0.75));
        }
        if (dist <= cfg.pullRadius && dist > enemy.hitRadius + 0.35) {
          pullX = -nx * cfg.pullStrength * dt;
          pullY = -ny * cfg.pullStrength * dt;
        }
      }

      if (enemy.stateTimer <= 0) {
        const arms = cfg.crossArms || 6;
        const speedMults = [0.72, 0.9, 1.08, 1.26];
        for (let arm = 0; arm < arms; arm++) {
          const a = enemy.crossAngle + (arm * Math.PI * 2) / arms;
          const ax = Math.cos(a);
          const ay = Math.sin(a);
          for (const sm of speedMults) {
            this.spawnProjectile(
              enemy.x,
              enemy.y,
              ax,
              ay,
              cfg.crossSpeed * sm,
              cfg.crossRange,
              cfg.crossDamage || 1
            );
          }
        }
        audio?.playBossAttack("pulse");
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.3 * dt;
      enemy.y += ny * moveSpd * 0.3 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = cfg.attackCooldown;
      }
    }

    return { pullX, pullY };
  }

  updateBossColossus(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.aiState === "chase") {
      const catchup = dist > 14 ? 1.75 : 1.0;
      enemy.x += nx * moveSpd * catchup * dt;
      enemy.y += ny * moveSpd * catchup * dt;

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 24) {
        const pattern = enemy.attackIndex % 3;
        enemy.attackIndex += 1;

        if (pattern === 0) {
          enemy.aiState = "slam_windup";
          enemy.stateTimer = cfg.slamWindup;
          const playerAngle = Math.atan2(dy, dx);
          enemy.slamGapAngle = playerAngle + (Math.random() < 0.5 ? 0.55 : -0.55);
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
        } else if (pattern === 1) {
          enemy.aiState = "charge_windup";
          enemy.stateTimer = cfg.chargeWindup;
          enemy.chargeDirX = nx;
          enemy.chargeDirY = ny;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
        } else {
          enemy.aiState = "volley_windup";
          enemy.stateTimer = cfg.volleyWindup;
          enemy.volleyAngle = Math.atan2(dy, dx);
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
        }
      }
      return;
    }

    if (enemy.aiState === "slam_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        this.spawnHazardRing(
          enemy.x,
          enemy.y,
          cfg.slamMaxRadius,
          cfg.slamSpeed,
          cfg.slamThickness,
          enemy.slamGapAngle,
          cfg.slamGapHalfAngle,
          cfg.slamDamage || 1
        );
        particles?.spawnBossShockwave(enemy.x, enemy.y);
        audio?.playBossAttack("slam");
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return;
    }

    if (enemy.aiState === "charge_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "charging";
        enemy.stateTimer = cfg.chargeDuration;
        enemy.trailAccum = 0;
        audio?.playBossAttack("charge");
      }
      return;
    }

    if (enemy.aiState === "charging") {
      const chargeSlow = 1 - (1 - speedMult) * 0.5;
      enemy.x += enemy.chargeDirX * cfg.chargeSpeed * chargeSlow * dt;
      enemy.y += enemy.chargeDirY * cfg.chargeSpeed * chargeSlow * dt;
      enemy.stateTimer -= dt;
      enemy.trailAccum += dt;

      if (enemy.trailAccum >= 0.055) {
        enemy.trailAccum = 0;
        particles?.spawnBossChargeTrail(enemy.x, enemy.y);
      }

      if (enemy.stateTimer <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return;
    }

    if (enemy.aiState === "volley_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        const frontCount = cfg.volleyFanCount || 5;
        const spread = cfg.volleySpread || 0.18;
        for (let k = 0; k < frontCount; k++) {
          const offset = (k - (frontCount - 1) / 2) * spread;
          const a = enemy.volleyAngle + offset;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.volleySpeed,
            cfg.volleyRange,
            cfg.volleyDamage || 1
          );
        }
        const backCount = Math.max(3, frontCount - 2);
        for (let k = 0; k < backCount; k++) {
          const offset = (k - (backCount - 1) / 2) * (spread * 1.1);
          const a = enemy.volleyAngle + offset;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.volleySpeed * 0.76,
            cfg.volleyRange,
            cfg.volleyDamage || 1
          );
        }
        audio?.playBossAttack("volley");
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration;
      }
      return;
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.28 * dt;
      enemy.y += ny * moveSpd * 0.28 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = cfg.attackCooldown;
      }
    }
  }

  updateBossElk(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;
    const playerX = enemy.x + dx;
    const playerY = enemy.y + dy;

    if (!enemy.elkPillarsInitialized) {
      enemy.elkPillarsInitialized = true;
      this.spawnElkPillars(enemy, cfg.pillarCount || 3, playerX, playerY, particles);
    }

    if (enemy.aiState === "stunned") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = 1.15;
      }
      return;
    }

    if (enemy.aiState === "chase") {
      const catchup = dist > 13 ? 1.7 : 1.0;
      enemy.x += nx * moveSpd * catchup * dt;
      enemy.y += ny * moveSpd * catchup * dt;

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 25) {
        const pillarsLeft = this.countPillarsForBoss(enemy.id);
        let pattern;
        if (pillarsLeft < 2) {
          pattern = 2;
        } else {
          pattern = enemy.attackIndex % 3;
          enemy.attackIndex += 1;
        }

        if (pattern === 0) {
          enemy.aiState = "charge_windup";
          enemy.stateTimer = cfg.chargeWindup || 0.92;
          enemy.chargeDirX = nx;
          enemy.chargeDirY = ny;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
        } else if (pattern === 1) {
          enemy.aiState = "sweep_windup";
          enemy.stateTimer = cfg.sweepWindup || 0.76;
          enemy.sweepAngle =
            Math.atan2(dy, dx) + (enemy.attackIndex % 2 === 0 ? 0.38 : -0.38);
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "default");
        } else {
          enemy.aiState = "stamp_windup";
          enemy.stateTimer = cfg.stampWindup || 0.78;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
        }
      }
      return;
    }

    if (enemy.aiState === "stamp_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        this.spawnElkPillars(enemy, cfg.pillarCount || 3, playerX, playerY, particles);
        const count = cfg.stampArcCount || 8;
        const baseA = Math.atan2(dy, dx) + Math.PI / count;
        for (let k = 0; k < count; k++) {
          const a = baseA + (k / count) * Math.PI * 2;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.stampSpeed || 11.4,
            cfg.stampRange || 24.0,
            cfg.stampDamage || 1
          );
        }
        particles?.spawnBossShockwave(enemy.x, enemy.y);
        audio?.playBossAttack("slam");
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.55;
      }
      return;
    }

    if (enemy.aiState === "charge_windup") {
      enemy.stateTimer -= dt;
      const lockRem = cfg.chargeLockRemaining ?? 0.34;
      if (enemy.stateTimer > lockRem && dist > 0.001) {
        enemy.chargeDirX = nx;
        enemy.chargeDirY = ny;
      }
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "charging";
        enemy.stateTimer = cfg.chargeDuration || 0.95;
        enemy.trailAccum = 0;
        audio?.playBossAttack("charge");
      }
      return;
    }

    if (enemy.aiState === "charging") {
      const chargeSlow = 1 - (1 - speedMult) * 0.45;
      enemy.x += enemy.chargeDirX * (cfg.chargeSpeed || 19.5) * chargeSlow * dt;
      enemy.y += enemy.chargeDirY * (cfg.chargeSpeed || 19.5) * chargeSlow * dt;
      enemy.stateTimer -= dt;
      enemy.trailAccum += dt;

      if (enemy.trailAccum >= 0.05) {
        enemy.trailAccum = 0;
        particles?.spawnBossChargeTrail(enemy.x, enemy.y);
      }

      for (let pi = this.elkPillars.length - 1; pi >= 0; pi--) {
        const p = this.elkPillars[pi];
        if (p.state !== "active") continue;
        const crashDist = (enemy.hitRadius || 1.75) + (p.radius || 1.05) + 0.35;
        const pdx = enemy.x - p.x;
        const pdy = enemy.y - p.y;
        if (pdx * pdx + pdy * pdy <= crashDist * crashDist) {
          this.elkPillars.splice(pi, 1);
          this.triggerElkCrash(enemy, p.x, p.y, particles, audio);
          return;
        }
      }

      if (enemy.stateTimer <= 0) {
        const count = cfg.chargeSkidCount || 5;
        const spread = cfg.chargeSkidSpread || 0.28;
        const baseA = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
        for (let k = 0; k < count; k++) {
          const offset = (k - (count - 1) / 2) * spread;
          const a = baseA + offset;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.chargeSkidSpeed || 11.0,
            22.0,
            1
          );
        }
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.55;
      }
      return;
    }

    if (enemy.aiState === "sweep_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "sweep_fire";
        enemy.sweepWavesLeft = cfg.sweepWaves || 2;
        enemy.sweepWaveTimer = 0;
      }
      return;
    }

    if (enemy.aiState === "sweep_fire") {
      enemy.x += nx * moveSpd * 0.25 * dt;
      enemy.y += ny * moveSpd * 0.25 * dt;
      enemy.sweepWaveTimer -= dt;

      if (enemy.sweepWaveTimer <= 0 && enemy.sweepWavesLeft > 0) {
        const perSide = cfg.sweepSideCount || 4;
        const gap = cfg.sweepGapHalfAngle || 0.32;
        const step = cfg.sweepStepAngle || 0.2;
        const shift = enemy.sweepWavesLeft === 1 ? 0.08 : 0;
        for (let side = -1; side <= 1; side += 2) {
          for (let k = 0; k < perSide; k++) {
            const a = enemy.sweepAngle + side * (gap + shift + k * step);
            this.spawnProjectile(
              enemy.x,
              enemy.y,
              Math.cos(a),
              Math.sin(a),
              cfg.sweepSpeed || 12.2,
              cfg.sweepRange || 26.0,
              cfg.sweepDamage || 1
            );
          }
        }
        enemy.sweepWavesLeft -= 1;
        enemy.sweepWaveTimer = cfg.sweepWaveInterval || 0.36;
        audio?.playBossAttack("volley");
      }

      if (enemy.sweepWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.55;
      }
      return;
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.28 * dt;
      enemy.y += ny * moveSpd * 0.28 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = cfg.attackCooldown || 2.05;
      }
    }
  }

  updateBossWeaver(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;
    const playerX = enemy.x + dx;
    const playerY = enemy.y + dy;

    if (enemy.shieldActive) {
      if (this.countBreakerPadsForBoss(enemy.id) === 0) {
        enemy.shieldActive = false;
        enemy.aiState = "stunned";
        enemy.stateTimer = cfg.shieldStunDuration || 4.2;
        enemy.shuttleWavesLeft = 0;
        enemy.netWavesLeft = 0;
        const clearR = cfg.shieldBreakClearRadius || 16.0;
        const clearRSq = clearR * clearR;
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
          const p = this.projectiles[i];
          const pdx = p.x - enemy.x;
          const pdy = p.y - enemy.y;
          if (pdx * pdx + pdy * pdy <= clearRSq) {
            particles?.spawnProjectileClear(p.x, p.y);
            const last = this.projectiles.length - 1;
            if (i !== last) this.projectiles[i] = this.projectiles[last];
            this.projectiles.pop();
          }
        }
        particles?.spawnBossThresholdPulse(enemy.x, enemy.y, 0.5, "frost_prism");
        particles?.triggerShake?.(2.6);
        audio?.playShieldBreak?.();
        return;
      }
    } else if (enemy.aiState === "stunned") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = 1.2;
      }
      return;
    } else if (Array.isArray(cfg.shieldThresholds)) {
      const phaseIdx = enemy.shieldPhaseIndex || 0;
      if (phaseIdx < cfg.shieldThresholds.length) {
        const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
        if (hpRatio <= cfg.shieldThresholds[phaseIdx]) {
          const counts = cfg.breakerPadCounts || [3, 4];
          const padCount = counts[Math.min(phaseIdx, counts.length - 1)] || 3;
          enemy.shieldPhaseIndex = phaseIdx + 1;
          enemy.shieldActive = true;
          enemy.aiState = "chase";
          enemy.attackTimer = Math.max(enemy.attackTimer, 1.4);
          enemy.shuttleWavesLeft = 0;
          enemy.netWavesLeft = 0;
          this.spawnBreakerPads(enemy, padCount, playerX, playerY, particles);
          particles?.spawnBossThresholdPulse(enemy.x, enemy.y, hpRatio, "frost_prism");
          audio?.playShieldUp?.();
        }
      }
    }

    if (enemy.aiState === "chase") {
      if (dist > 14) {
        enemy.x += nx * moveSpd * 1.75 * dt;
        enemy.y += ny * moveSpd * 1.75 * dt;
      } else if (dist > 9.5) {
        enemy.x += nx * moveSpd * dt;
        enemy.y += ny * moveSpd * dt;
      } else {
        enemy.x += (-ny * 0.7 + nx * 0.25) * moveSpd * dt;
        enemy.y += (nx * 0.7 + ny * 0.25) * moveSpd * dt;
      }

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 26) {
        const pattern = enemy.attackIndex % 3;
        enemy.attackIndex += 1;

        if (pattern === 0) {
          const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
          enemy.activeLoomArms =
            hpRatio <= 0.5 ? cfg.loomArmsEnraged || 5 : cfg.loomArms || 4;
          enemy.loomSpinDir = enemy.attackIndex % 2 === 0 ? 1 : -1;
          enemy.loomAngle = Math.atan2(dy, dx) + Math.PI / enemy.activeLoomArms;
          enemy.aiState = "loom_windup";
          enemy.stateTimer = cfg.loomWindup || 1.05;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "vortex");
        } else if (pattern === 1) {
          enemy.aiState = "net_windup";
          enemy.stateTimer = cfg.netWindup || 0.78;
          enemy.netAngle = Math.atan2(dy, dx);
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "vortex");
        } else {
          enemy.aiState = "shuttle_windup";
          enemy.stateTimer = cfg.shuttleWindup || 0.72;
          enemy.shuttleAngle = Math.atan2(dy, dx);
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "vortex");
        }
      }
      return;
    }

    if (enemy.aiState === "loom_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "loom_sweep";
        enemy.stateTimer = cfg.loomSweepDuration || 2.35;
        audio?.playBossAttack("pulse");
      }
      return;
    }

    if (enemy.aiState === "loom_sweep") {
      const spinSpd = (cfg.loomSpinSpeed || 0.62) * (enemy.shieldActive ? 0.85 : 1.0);
      enemy.loomAngle += (enemy.loomSpinDir || 1) * spinSpd * dt;
      enemy.x += nx * moveSpd * 0.12 * dt;
      enemy.y += ny * moveSpd * 0.12 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.48;
      }
      return;
    }

    if (enemy.aiState === "net_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "net_fire";
        enemy.netWavesLeft = cfg.netWaves || 2;
        enemy.netWaveTimer = 0;
      }
      return;
    }

    if (enemy.aiState === "net_fire") {
      enemy.x += nx * moveSpd * 0.25 * dt;
      enemy.y += ny * moveSpd * 0.25 * dt;
      enemy.netWaveTimer -= dt;

      if (enemy.netWaveTimer <= 0 && enemy.netWavesLeft > 0) {
        const spd = cfg.netSpeed || 11.4;
        const rng = cfg.netRange || 28.0;
        const dmg = cfg.netDamage || 2;
        if (enemy.netWavesLeft === (cfg.netWaves || 2)) {
          // Aalto 1: selkeät sivupihdit varoituslinjojen mukaan (keskellä käytävä)
          for (let side = -1; side <= 1; side += 2) {
            for (let k = 0; k < 4; k++) {
              const a = enemy.netAngle + side * (0.34 + k * 0.19);
              this.spawnProjectile(enemy.x, enemy.y, Math.cos(a), Math.sin(a), spd, rng, dmg);
            }
          }
        } else {
          // Aalto 2: keskisukkula sulkee keskikäytävän + 4 hidasta selusta-ammusta
          for (let k = -2; k <= 2; k++) {
            const a = enemy.netAngle + k * 0.14;
            this.spawnProjectile(enemy.x, enemy.y, Math.cos(a), Math.sin(a), spd * 1.06, rng, dmg);
          }
          const backOffsets = [Math.PI - 0.55, Math.PI + 0.55, 1.48, -1.48];
          for (let k = 0; k < backOffsets.length; k++) {
            const a = enemy.netAngle + backOffsets[k];
            this.spawnProjectile(enemy.x, enemy.y, Math.cos(a), Math.sin(a), spd * 0.76, rng, 1);
          }
        }
        particles?.spawnPattern("cross_star", enemy.x, enemy.y, "frost_prism", {
          scale: 1.0,
          prio: 5,
        });
        enemy.netWavesLeft -= 1;
        enemy.netWaveTimer = cfg.netWaveInterval || 0.55;
        audio?.playBossAttack("spiral");
      }

      if (enemy.netWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.48;
      }
      return;
    }

    if (enemy.aiState === "shuttle_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "shuttle_fire";
        enemy.shuttleWavesLeft = cfg.shuttleWaves || 2;
        enemy.shuttleWaveTimer = 0;
      }
      return;
    }

    if (enemy.aiState === "shuttle_fire") {
      enemy.x += nx * moveSpd * 0.25 * dt;
      enemy.y += ny * moveSpd * 0.25 * dt;
      enemy.shuttleWaveTimer -= dt;

      if (enemy.shuttleWaveTimer <= 0 && enemy.shuttleWavesLeft > 0) {
        const count =
          enemy.shuttleWavesLeft % 2 === 0
            ? cfg.shuttleCount || 5
            : Math.max(3, (cfg.shuttleCount || 5) - 1);
        const spread = cfg.shuttleSpread || 0.2;
        for (let k = 0; k < count; k++) {
          const offset = (k - (count - 1) / 2) * spread;
          const a = enemy.shuttleAngle + offset;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.shuttleSpeed || 12.0,
            cfg.shuttleRange || 26.0,
            cfg.shuttleDamage || 1
          );
        }
        enemy.shuttleWavesLeft -= 1;
        enemy.shuttleWaveTimer = cfg.shuttleWaveInterval || 0.34;
        audio?.playBossAttack("volley");
      }

      if (enemy.shuttleWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.48;
      }
      return;
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.3 * dt;
      enemy.y += ny * moveSpd * 0.3 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = enemy.shieldActive
          ? (cfg.attackCooldown || 2.0) * 1.15
          : cfg.attackCooldown || 2.0;
      }
    }
  }

  updateBossForgeTwin(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const enrageMult = enemy.enraged ? cfg.enrageSpeedMult || 1.22 : 1.0;
    const moveSpd = enemy.speed * speedMult * enrageMult;
    const playerX = enemy.x + dx;
    const playerY = enemy.y + dy;
    const partner = enemy.partnerId ? this.findBossById(enemy.partnerId) : null;

    if (!partner && enemy.partnerId && !enemy.enraged) {
      this.triggerTwinEnrage(enemy, particles, audio);
    }

    if (enemy.aiState === "enrage_roar") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        if (enemy.twinRole === "hammer") {
          this.spawnHazardRing(
            enemy.x,
            enemy.y,
            cfg.slamMaxRadius || 18.0,
            cfg.slamSpeed || 13.5,
            cfg.slamThickness || 1.2,
            Math.atan2(dy, dx) + 0.5,
            cfg.slamGapHalfAngle || 0.36,
            cfg.slamDamage || 2
          );
          particles?.spawnBossShockwave(enemy.x, enemy.y);
          audio?.playBossAttack("slam");
        } else {
          const count = 12;
          const baseA = Math.atan2(dy, dx);
          for (let k = 0; k < count; k++) {
            const a = baseA + (k / count) * Math.PI * 2;
            this.spawnProjectile(
              enemy.x,
              enemy.y,
              Math.cos(a),
              Math.sin(a),
              11.8,
              26.0,
              2,
              "forge_twin_enraged"
            );
          }
          audio?.playBossAttack("radial");
        }
        enemy.aiState = "chase";
        enemy.attackTimer = 0.55;
      }
      return;
    }

    if (partner && enemy.isPrimaryTwin) {
      const bothReady =
        (enemy.aiState === "chase" || enemy.aiState === "recover") &&
        (partner.aiState === "chase" || partner.aiState === "recover");
      if (bothReady) {
        enemy.tetherTimer -= dt;
        const twinDist = Math.hypot(partner.x - enemy.x, partner.y - enemy.y);
        if (enemy.tetherTimer <= 0 && twinDist <= (cfg.tetherMaxDist || 30.0)) {
          const windup = cfg.tetherWindup || 1.05;
          const startAng = Math.atan2(enemy.y - playerY, enemy.x - playerX);
          const spinDir = enemy.attackIndex % 2 === 0 ? 1 : -1;
          enemy.aiState = "tether_windup";
          enemy.stateTimer = windup;
          enemy.tetherAnchorAngle = startAng;
          enemy.tetherSpinDir = spinDir;
          enemy.tetherSparkTimer = 0.45;
          partner.aiState = "tether_windup";
          partner.stateTimer = windup;
          partner.tetherAnchorAngle = startAng + Math.PI;
          partner.tetherSpinDir = spinDir;
          enemy.tetherTimer = cfg.tetherInterval || 5.8;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
          particles?.spawnBossTelegraph(partner.x, partner.y, "colossus");
          if (audio?.playTwinTether) {
            audio.playTwinTether("windup");
          } else {
            audio?.playBossAttack("pulse");
          }
          return;
        }
      }
    }

    if (enemy.aiState === "tether_windup") {
      if (!partner) {
        enemy.aiState = "chase";
        enemy.attackTimer = 0.5;
        return;
      }
      const targetR = cfg.tetherTargetDist || 11.5;
      const tx = playerX + Math.cos(enemy.tetherAnchorAngle) * targetR;
      const ty = playerY + Math.sin(enemy.tetherAnchorAngle) * targetR;
      const tdx = tx - enemy.x;
      const tdy = ty - enemy.y;
      const tLen = Math.hypot(tdx, tdy);
      if (tLen > 0.2) {
        const step = Math.min(tLen, moveSpd * 2.3 * dt);
        enemy.x += (tdx / tLen) * step;
        enemy.y += (tdy / tLen) * step;
      }
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "tether_active";
        enemy.stateTimer = cfg.tetherDuration || 3.0;
        enemy.tetherSparkTimer = 0.35;
        if (enemy.isPrimaryTwin) {
          if (audio?.playTwinTether) {
            audio.playTwinTether("active");
          } else {
            audio?.playBossAttack("slam");
          }
        }
      }
      return;
    }

    if (enemy.aiState === "tether_active") {
      if (!partner) {
        enemy.aiState = "chase";
        enemy.attackTimer = 0.5;
        return;
      }
      const spinSpd = cfg.tetherSpinSpeed || 0.76;
      enemy.tetherAnchorAngle += (enemy.tetherSpinDir || 1) * spinSpd * dt;
      const targetR = cfg.tetherTargetDist || 11.5;
      const tx = playerX + Math.cos(enemy.tetherAnchorAngle) * targetR;
      const ty = playerY + Math.sin(enemy.tetherAnchorAngle) * targetR;
      const tdx = tx - enemy.x;
      const tdy = ty - enemy.y;
      const tLen = Math.hypot(tdx, tdy);
      if (tLen > 0.15) {
        const step = Math.min(tLen, moveSpd * 2.15 * dt);
        enemy.x += (tdx / tLen) * step;
        enemy.y += (tdy / tLen) * step;
      }

      if (enemy.isPrimaryTwin) {
        enemy.tetherSparkTimer -= dt;
        if (enemy.tetherSparkTimer <= 0) {
          enemy.tetherSparkTimer = cfg.tetherSparkInterval || 0.68;
          const wx = partner.x - enemy.x;
          const wy = partner.y - enemy.y;
          const wLen = Math.max(0.001, Math.hypot(wx, wy));
          const perpX = -wy / wLen;
          const perpY = wx / wLen;
          const sSpd = cfg.tetherSparkSpeed || 10.2;
          const fracs = [0.33, 0.67];
          for (let fi = 0; fi < fracs.length; fi++) {
            const sx = enemy.x + wx * fracs[fi];
            const sy = enemy.y + wy * fracs[fi];
            this.spawnProjectile(sx, sy, perpX, perpY, sSpd, 18.0, 1);
            this.spawnProjectile(sx, sy, -perpX, -perpY, sSpd, 18.0, 1);
          }
        }
      }

      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = 0.5;
      }
      return;
    }

    if (enemy.aiState === "chase") {
      const pref = cfg.preferredRange || 10.5;
      if (dist > 15) {
        enemy.x += nx * moveSpd * 1.75 * dt;
        enemy.y += ny * moveSpd * 1.75 * dt;
      } else if (dist > pref) {
        enemy.x += nx * moveSpd * dt;
        enemy.y += ny * moveSpd * dt;
      } else {
        const orbitDir = enemy.twinRole === "hammer" ? 1 : -1;
        enemy.x += (-ny * orbitDir * 0.65 + nx * 0.2) * moveSpd * dt;
        enemy.y += (nx * orbitDir * 0.65 + ny * 0.2) * moveSpd * dt;
      }

      if (partner) {
        const pdx = enemy.x - partner.x;
        const pdy = enemy.y - partner.y;
        const pDist = Math.hypot(pdx, pdy);
        if (pDist < 12.0 && pDist > 0.001) {
          enemy.x += (pdx / pDist) * moveSpd * 0.45 * dt;
          enemy.y += (pdy / pDist) * moveSpd * 0.45 * dt;
        }
      }

      const partnerTethering =
        partner &&
        (partner.aiState === "tether_windup" || partner.aiState === "tether_active");
      if (!partnerTethering) {
        enemy.attackTimer -= dt;
      }

      if (enemy.attackTimer <= 0 && dist <= 25 && !partnerTethering) {
        const isHammer = enemy.twinRole === "hammer";
        const mod = enemy.enraged ? 3 : 2;
        const pattern = enemy.attackIndex % mod;
        enemy.attackIndex += 1;

        if (isHammer) {
          if (pattern === 0) {
            enemy.aiState = "charge_windup";
            enemy.stateTimer = cfg.chargeWindup || 0.82;
            enemy.chargeDirX = nx;
            enemy.chargeDirY = ny;
          } else if (pattern === 1) {
            enemy.aiState = "slam_windup";
            enemy.stateTimer = cfg.slamWindup || 0.88;
            enemy.slamGapAngle = Math.atan2(dy, dx) + (Math.random() < 0.5 ? 0.5 : -0.5);
          } else {
            enemy.aiState = "fan_windup";
            enemy.stateTimer = cfg.fanWindup || 0.74;
            enemy.fanAngle = Math.atan2(dy, dx);
          }
        } else {
          if (pattern === 0) {
            enemy.aiState = "fan_windup";
            enemy.stateTimer = cfg.fanWindup || 0.76;
            enemy.fanAngle = Math.atan2(dy, dx);
          } else if (pattern === 1) {
            enemy.aiState = "slag_windup";
            enemy.stateTimer = cfg.slagWindup || 0.72;
          } else {
            enemy.aiState = "charge_windup";
            enemy.stateTimer = cfg.chargeWindup || 0.82;
            enemy.chargeDirX = nx;
            enemy.chargeDirY = ny;
          }
        }
        particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
      }
      return;
    }

    if (enemy.aiState === "charge_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "charging";
        enemy.stateTimer = cfg.chargeDuration || 0.66;
        enemy.trailAccum = 0;
        audio?.playBossAttack("charge");
      }
      return;
    }

    if (enemy.aiState === "charging") {
      const chargeSlow = 1 - (1 - speedMult) * 0.45;
      enemy.x += enemy.chargeDirX * (cfg.chargeSpeed || 16.0) * chargeSlow * dt;
      enemy.y += enemy.chargeDirY * (cfg.chargeSpeed || 16.0) * chargeSlow * dt;
      enemy.stateTimer -= dt;
      enemy.trailAccum += dt;
      if (enemy.trailAccum >= 0.055) {
        enemy.trailAccum = 0;
        particles?.spawnBossChargeTrail(enemy.x, enemy.y);
      }
      if (enemy.stateTimer <= 0) {
        const count = cfg.chargeBurstCount || 6;
        const baseA = Math.atan2(dy, dx);
        for (let k = 0; k < count; k++) {
          const a = baseA + (k / count) * Math.PI * 2;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.chargeBurstSpeed || 10.6,
            cfg.chargeBurstRange || 20.0,
            1,
            enemy.enraged ? "forge_twin_enraged" : "boss_forge"
          );
        }
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.48;
      }
      return;
    }

    if (enemy.aiState === "slam_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        this.spawnHazardRing(
          enemy.x,
          enemy.y,
          cfg.slamMaxRadius || 16.5,
          cfg.slamSpeed || 13.0,
          cfg.slamThickness || 1.15,
          enemy.slamGapAngle,
          cfg.slamGapHalfAngle || 0.38,
          cfg.slamDamage || 2
        );
        particles?.spawnBossShockwave(enemy.x, enemy.y);
        audio?.playBossAttack("slam");
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.48;
      }
      return;
    }

    if (enemy.aiState === "fan_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        const count = (cfg.fanCount || 5) + (enemy.enraged ? 2 : 0);
        const spread = cfg.fanSpread || 0.19;
        for (let k = 0; k < count; k++) {
          const offset = (k - (count - 1) / 2) * spread;
          const a = enemy.fanAngle + offset;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.fanSpeed || 11.8,
            cfg.fanRange || 26.0,
            cfg.fanDamage || 1,
            enemy.enraged ? "forge_twin_enraged" : "boss_forge"
          );
        }
        audio?.playBossAttack("volley");
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.48;
      }
      return;
    }

    if (enemy.aiState === "slag_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "slag_fire";
        enemy.slagAngle = Math.atan2(dy, dx);
        enemy.slagWavesLeft = cfg.slagWaves || 2;
        enemy.slagWaveTimer = 0;
      }
      return;
    }

    if (enemy.aiState === "slag_fire") {
      enemy.x += nx * moveSpd * 0.25 * dt;
      enemy.y += ny * moveSpd * 0.25 * dt;
      enemy.slagWaveTimer -= dt;

      if (enemy.slagWaveTimer <= 0 && enemy.slagWavesLeft > 0) {
        const count = (cfg.slagRingCount || 9) + (enemy.enraged ? 2 : 0);
        const shift = enemy.slagWavesLeft % 2 === 1 ? Math.PI / count : 0;
        for (let k = 0; k < count; k++) {
          const a = enemy.slagAngle + shift + (k / count) * Math.PI * 2;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.slagRingSpeed || 11.2,
            cfg.slagRingRange || 26.0,
            cfg.slagRingDamage || 2,
            enemy.enraged ? "forge_twin_enraged" : "boss_forge"
          );
        }
        enemy.slagWavesLeft -= 1;
        enemy.slagWaveTimer = cfg.slagWaveInterval || 0.42;
        audio?.playBossAttack("radial");
      }

      if (enemy.slagWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.48;
      }
      return;
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.28 * dt;
      enemy.y += ny * moveSpd * 0.28 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        const cdMult = enemy.enraged ? cfg.enrageCooldownMult || 0.72 : 1.0;
        enemy.aiState = "chase";
        enemy.attackTimer = (cfg.attackCooldown || 2.3) * cdMult;
      }
    }
  }

  updateBossSwan(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg || ENEMY_TYPES.boss_swan;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;
    const playerX = enemy.x + dx;
    const playerY = enemy.y + dy;

    const enraged = enemy.hp <= enemy.maxHp * 0.5;
    const curSpd = enraged ? cfg.currentEnragedSpeed || 6.2 : cfg.currentSpeed || 5.2;

    if (!this.swanCurrent || this.swanCurrent.ownerBossId !== enemy.id) {
      const initAngle = Math.random() * Math.PI * 2;
      this.swanCurrent = {
        ownerBossId: enemy.id,
        angle: initAngle,
        nextAngle: initAngle,
        speed: curSpd,
        projPush: cfg.currentProjPush || 6.8,
        switchTimer: cfg.currentSwitchInterval || 6.2,
        warnTimer: 0,
        active: true,
      };
    }

    const cur = this.swanCurrent;
    cur.speed = curSpd;
    cur.active = enemy.aiState !== "stunned";
    if (cur.warnTimer > 0) {
      cur.warnTimer -= dt;
      if (cur.warnTimer <= 0) {
        cur.warnTimer = 0;
        cur.angle = cur.nextAngle;
        cur.switchTimer = cfg.currentSwitchInterval || 6.2;
        particles?.spawnBossThresholdPulse(enemy.x, enemy.y, 0.75, "teal_echo");
        audio?.playSwanCurrentShift?.();
      }
    } else {
      cur.switchTimer -= dt;
      if (cur.switchTimer <= 0) {
        const turnSign = Math.random() < 0.5 ? 1 : -1;
        cur.nextAngle = cur.angle + turnSign * (Math.PI * 0.65 + Math.random() * Math.PI * 0.45);
        cur.warnTimer = cfg.currentWarnDuration || 1.1;
      }
    }

    const pullX = cur.active ? Math.cos(cur.angle) * cur.speed * dt : 0;
    const pullY = cur.active ? Math.sin(cur.angle) * cur.speed * dt : 0;

    if (enemy.aiState === "stunned") {
      enemy.isSubmerged = false;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = 0.85;
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "chase") {
      enemy.isSubmerged = false;
      if (dist > 11.5) {
        enemy.x += nx * moveSpd * 1.85 * dt;
        enemy.y += ny * moveSpd * 1.85 * dt;
      } else if (dist > 7.2) {
        enemy.x += nx * moveSpd * 1.15 * dt;
        enemy.y += ny * moveSpd * 1.15 * dt;
      } else {
        enemy.x += (-ny * 0.78 + nx * 0.32) * moveSpd * dt;
        enemy.y += (nx * 0.78 + ny * 0.32) * moveSpd * dt;
      }

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 32) {
        const pattern = enemy.attackIndex % 3;
        enemy.attackIndex += 1;

        if (pattern === 0) {
          enemy.aiState = "dive_windup";
          enemy.stateTimer = cfg.diveWindup || 0.62;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "vortex");
        } else if (pattern === 1) {
          enemy.aiState = "fan_windup";
          enemy.stateTimer = cfg.fanWindup || 0.64;
          enemy.fanAngle = Math.atan2(dy, dx);
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "vortex");
        } else {
          enemy.aiState = "ring_windup";
          enemy.stateTimer = cfg.ringWindup || 0.66;
          enemy.ringAngle = Math.atan2(dy, dx);
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "default");
        }
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "dive_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        const diveDur = cfg.diveDuration || 2.5;
        const emergeAng = Math.atan2(dy, dx) + (Math.random() < 0.5 ? 0.65 : -0.65);
        const emergeDist = 4.6 + Math.random() * 2.0;
        enemy.diveStartX = enemy.x;
        enemy.diveStartY = enemy.y;
        enemy.emergeX = playerX + Math.cos(emergeAng) * emergeDist;
        enemy.emergeY = playerY + Math.sin(emergeAng) * emergeDist;
        enemy.diveTotalTime = diveDur;
        enemy.diveWakeTimer = 0.28;
        enemy.emergeRevealed = false;
        enemy.aiState = "submerged";
        enemy.isSubmerged = true;
        enemy.stateTimer = diveDur;
        this.spawnSwanShoal(enemy, playerX, playerY, particles);
        particles?.spawnPattern("spiral_vortex", enemy.x, enemy.y, "teal_echo", {
          scale: 1.35,
          prio: 5,
        });
        if (audio?.playSwanDive) {
          audio.playSwanDive();
        } else {
          audio?.playBurrowDive?.();
        }
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "submerged") {
      enemy.isSubmerged = true;
      enemy.stateTimer -= dt;
      const total = Math.max(0.1, enemy.diveTotalTime || cfg.diveDuration || 2.5);
      const frac = Math.max(0, Math.min(1, 1 - enemy.stateTimer / total));
      enemy.x = enemy.diveStartX + (enemy.emergeX - enemy.diveStartX) * frac;
      enemy.y = enemy.diveStartY + (enemy.emergeY - enemy.diveStartY) * frac;

      enemy.diveWakeTimer -= dt;
      if (enemy.diveWakeTimer <= 0) {
        enemy.diveWakeTimer = cfg.diveWakeInterval || 1.38;
        if (!enemy.emergeRevealed) {
          let activeShoal = null;
          for (let si = 0; si < this.swanShoals.length; si++) {
            const sh = this.swanShoals[si];
            if (sh.ownerBossId === enemy.id && !sh.revealed) {
              activeShoal = sh;
              break;
            }
          }
          const shoalTooClose =
            activeShoal &&
            Math.hypot(activeShoal.x - enemy.x, activeShoal.y - enemy.y) <
              (activeShoal.radius || 2.65) + 3.2;
          if (!shoalTooClose) {
            const gapA = activeShoal
              ? Math.atan2(activeShoal.y - enemy.y, activeShoal.x - enemy.x)
              : Math.atan2(playerY - enemy.y, playerX - enemy.x) + (Math.random() < 0.5 ? 0.34 : -0.34);
            this.spawnHazardRing(
              enemy.x,
              enemy.y,
              cfg.diveRingMaxRadius || 18.5,
              cfg.diveRingSpeed || 10.6,
              1.15,
              gapA,
              cfg.diveRingGapHalfAngle || 0.56,
              2
            );
            particles?.spawnBossShockwave(enemy.x, enemy.y);
            audio?.playBossAttack("slam");
          }
        }
      }

      if (enemy.stateTimer <= 0) {
        enemy.x = enemy.emergeX;
        enemy.y = enemy.emergeY;
        enemy.aiState = "emerge_windup";
        enemy.stateTimer = cfg.emergeWindup || 0.45;
        audio?.playBurrowAlert?.();
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "emerge_windup") {
      enemy.isSubmerged = true;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.x = enemy.emergeX;
        enemy.y = enemy.emergeY;
        enemy.isSubmerged = false;

        for (let i = this.swanShoals.length - 1; i >= 0; i--) {
          if (this.swanShoals[i].ownerBossId === enemy.id) {
            this.swanShoals.splice(i, 1);
          }
        }

        if (enemy.emergeRevealed) {
          enemy.aiState = "stunned";
          enemy.stateTimer = cfg.counterStunDuration || 3.0;
          enemy.hitFlashTimer = 0.24;
          const clearR = cfg.counterClearRadius || 18.0;
          const clearRSq = clearR * clearR;
          for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            const pdx = p.x - enemy.x;
            const pdy = p.y - enemy.y;
            if (pdx * pdx + pdy * pdy <= clearRSq) {
              particles?.spawnProjectileClear(p.x, p.y);
              const last = this.projectiles.length - 1;
              if (i !== last) this.projectiles[i] = this.projectiles[last];
              this.projectiles.pop();
            }
          }
          this.hazardRings = [];
          particles?.spawnBossThresholdPulse(enemy.x, enemy.y, 0.5, "teal_echo");
          particles?.triggerShake?.(2.6);
          audio?.playShieldBreak?.();
        } else {
          const count = cfg.emergeBurstCount || 12;
          const spd = cfg.emergeBurstSpeed || 11.8;
          const rng = cfg.emergeBurstRange || 36.0;
          const dmg = cfg.emergeBurstDamage || 2;
          const baseA = Math.atan2(playerY - enemy.y, playerX - enemy.x);
          for (let k = 0; k < count; k++) {
            const a = baseA + (k / count) * Math.PI * 2;
            this.spawnProjectile(enemy.x, enemy.y, Math.cos(a), Math.sin(a), spd, rng, dmg, "swan_emerge");
          }
          for (let k = -1; k <= 1; k++) {
            const a = baseA + k * 0.18;
            this.spawnProjectile(enemy.x, enemy.y, Math.cos(a), Math.sin(a), spd * 1.08, rng, dmg, "swan_emerge");
          }
          particles?.spawnBossShockwave(enemy.x, enemy.y);
          audio?.playBossAttack("slam");
          enemy.aiState = "recover";
          enemy.stateTimer = cfg.recoverDuration || 0.38;
        }
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "fan_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "fan_fire";
        enemy.fanWavesLeft = cfg.fanWaves || 2;
        enemy.fanWaveTimer = 0;
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "fan_fire") {
      enemy.x += nx * moveSpd * 0.3 * dt;
      enemy.y += ny * moveSpd * 0.3 * dt;
      enemy.fanWaveTimer -= dt;

      if (enemy.fanWaveTimer <= 0 && enemy.fanWavesLeft > 0) {
        const count =
          enemy.fanWavesLeft % 2 === 0
            ? cfg.fanCount || 11
            : Math.max(9, (cfg.fanCount || 11) - 1);
        const spread = cfg.fanSpread || 0.14;
        const aimA = enemy.fanWavesLeft === 1 ? Math.atan2(dy, dx) : enemy.fanAngle;
        for (let k = 0; k < count; k++) {
          const offset = (k - (count - 1) / 2) * spread;
          const a = aimA + offset;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.fanSpeed || 13.8,
            cfg.fanRange || 38.0,
            cfg.fanDamage || 2
          );
        }
        enemy.fanWavesLeft -= 1;
        enemy.fanWaveTimer = cfg.fanWaveInterval || 0.32;
        audio?.playBossAttack("volley");
      }

      if (enemy.fanWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.38;
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "ring_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "ring_fire";
        enemy.ringWavesLeft = cfg.ringWaves || 3;
        enemy.ringWaveTimer = 0;
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "ring_fire") {
      enemy.x += nx * moveSpd * 0.28 * dt;
      enemy.y += ny * moveSpd * 0.28 * dt;
      enemy.ringWaveTimer -= dt;

      if (enemy.ringWaveTimer <= 0 && enemy.ringWavesLeft > 0) {
        const count = cfg.ringCount || 16;
        const spd = cfg.ringSpeed || 13.2;
        const rng = cfg.ringRange || 38.0;
        const dmg = cfg.ringDamage || 2;
        const shift = ((cfg.ringWaves || 3) - enemy.ringWavesLeft) * (Math.PI / count) * 0.7;
        for (let k = 0; k < count; k++) {
          const a = enemy.ringAngle + shift + (k / count) * Math.PI * 2;
          this.spawnProjectile(enemy.x, enemy.y, Math.cos(a), Math.sin(a), spd, rng, dmg);
        }
        const aimA = Math.atan2(dy, dx);
        for (let k = -2; k <= 2; k++) {
          const a = aimA + k * 0.13;
          this.spawnProjectile(enemy.x, enemy.y, Math.cos(a), Math.sin(a), spd * 1.1, rng, dmg);
        }
        enemy.ringWavesLeft -= 1;
        enemy.ringWaveTimer = cfg.ringWaveInterval || 0.28;
        audio?.playBossAttack("radial");
      }

      if (enemy.ringWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.38;
      }
      return { pullX, pullY };
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.35 * dt;
      enemy.y += ny * moveSpd * 0.35 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = cfg.attackCooldown || 1.35;
      }
    }

    return { pullX, pullY };
  }

  updateBossPike(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg || ENEMY_TYPES.boss_pike;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;
    const playerX = enemy.x + dx;
    const playerY = enemy.y + dy;

    if (!enemy.pikePillarsInitialized) {
      enemy.pikePillarsInitialized = true;
      const initCount = cfg.initialPillarCount || 2;
      this.spawnJawbonePillars(enemy, initCount, playerX, playerY, particles);
      enemy.shieldActive = this.countJawbonePillarsForBoss(enemy.id) > 0;
    }

    if (enemy.shieldActive) {
      if (this.countJawbonePillarsForBoss(enemy.id) === 0) {
        enemy.shieldActive = false;
        enemy.aiState = "stunned";
        enemy.stateTimer = cfg.shieldStunDuration || 3.4;
        enemy.volleyWavesLeft = 0;
        const clearR = cfg.shieldBreakClearRadius || 15.5;
        const clearRSq = clearR * clearR;
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
          const p = this.projectiles[i];
          const pdx = p.x - enemy.x;
          const pdy = p.y - enemy.y;
          if (pdx * pdx + pdy * pdy <= clearRSq) {
            particles?.spawnProjectileClear(p.x, p.y);
            const last = this.projectiles.length - 1;
            if (i !== last) this.projectiles[i] = this.projectiles[last];
            this.projectiles.pop();
          }
        }
        particles?.spawnBossThresholdPulse(enemy.x, enemy.y, 0.5, "solar_gold");
        particles?.triggerShake?.(2.6);
        audio?.playShieldBreak?.();
        return;
      }
    } else if (enemy.aiState === "stunned") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = 1.15;
      }
      return;
    } else if (Array.isArray(cfg.shieldThresholds)) {
      const phaseIdx = enemy.shieldPhaseIndex || 0;
      if (phaseIdx < cfg.shieldThresholds.length) {
        const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
        if (hpRatio <= cfg.shieldThresholds[phaseIdx]) {
          const counts = cfg.jawPillarCounts || [3, 3];
          const pillarCount = counts[Math.min(phaseIdx, counts.length - 1)] || 3;
          enemy.shieldPhaseIndex = phaseIdx + 1;
          enemy.aiState = "chase";
          enemy.attackTimer = Math.max(enemy.attackTimer, 1.3);
          enemy.volleyWavesLeft = 0;
          this.spawnJawbonePillars(enemy, pillarCount, playerX, playerY, particles);
          enemy.shieldActive = this.countJawbonePillarsForBoss(enemy.id) > 0;
          particles?.spawnBossThresholdPulse(enemy.x, enemy.y, hpRatio, "acid_venom");
          audio?.playShieldUp?.();
        }
      }
    }

    const enraged = enemy.hp <= enemy.maxHp * 0.5;

    if (enemy.aiState === "chase") {
      const catchup = dist > 12.0 ? 1.9 : 1.1;
      enemy.x += nx * moveSpd * catchup * dt;
      enemy.y += ny * moveSpd * catchup * dt;

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 32) {
        const pattern = enemy.attackIndex % 3;
        enemy.attackIndex += 1;

        if (pattern === 0) {
          enemy.aiState = "charge_windup";
          enemy.stateTimer = cfg.chargeWindup || 0.68;
          enemy.chargeDirX = nx;
          enemy.chargeDirY = ny;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
        } else if (pattern === 1) {
          enemy.aiState = "bog_windup";
          enemy.stateTimer = cfg.bogWindup || 0.6;
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "default");
        } else {
          enemy.aiState = "volley_windup";
          enemy.stateTimer = cfg.volleyWindup || 0.6;
          enemy.volleyAngle = Math.atan2(dy, dx);
          particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
        }
      }
      return;
    }

    if (enemy.aiState === "charge_windup") {
      enemy.stateTimer -= dt;
      const lockRem = cfg.chargeLockRemaining ?? 0.26;
      if (enemy.stateTimer > lockRem && dist > 0.001) {
        enemy.chargeDirX = nx;
        enemy.chargeDirY = ny;
      }
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "charging";
        enemy.stateTimer = cfg.chargeDuration || 1.05;
        enemy.trailAccum = 0;
        enemy.chargeWakeTimer = cfg.chargeWakeInterval || 0.2;
        audio?.playBossAttack("charge");
      }
      return;
    }

    if (enemy.aiState === "charging") {
      const chargeSlow = 1 - (1 - speedMult) * 0.4;
      const rushSpd = enraged ? cfg.chargeEnragedSpeed || 29.5 : cfg.chargeSpeed || 26.5;
      enemy.x += enemy.chargeDirX * rushSpd * chargeSlow * dt;
      enemy.y += enemy.chargeDirY * rushSpd * chargeSlow * dt;
      enemy.stateTimer -= dt;
      enemy.trailAccum += dt;
      enemy.chargeWakeTimer -= dt;

      if (enemy.trailAccum >= 0.04) {
        enemy.trailAccum = 0;
        particles?.spawnBossChargeTrail(enemy.x, enemy.y);
      }

      for (let pi = this.list.length - 1; pi >= 0; pi--) {
        const p = this.list[pi];
        if (p.type !== "jawbone_pillar") continue;
        const crashDist = (enemy.hitRadius || 1.8) + (p.hitRadius || 0.8) + 0.45;
        const pdx = enemy.x - p.x;
        const pdy = enemy.y - p.y;
        if (pdx * pdx + pdy * pdy <= crashDist * crashDist) {
          const hitX = p.x;
          const hitY = p.y;
          this.list.splice(pi, 1);
          this.triggerPikeCrash(enemy, hitX, hitY, particles, audio);
          return;
        }
      }

      if (enemy.chargeWakeTimer <= 0) {
        enemy.chargeWakeTimer = cfg.chargeWakeInterval || 0.28;
        const baseA = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
        const wSpd = cfg.chargeWakeSpeed || 11.8;
        const wRng = cfg.chargeWakeRange || 32.0;
        for (let side = -1; side <= 1; side += 2) {
          const a = baseA + side * 1.65;
          this.spawnProjectile(enemy.x, enemy.y, Math.cos(a), Math.sin(a), wSpd, wRng, 2);
        }
      }

      if (enemy.stateTimer <= 0) {
        const count = cfg.chargeSkidCount || 7;
        const spread = cfg.chargeSkidSpread || 0.19;
        const skidSpd = cfg.chargeSkidSpeed || 14.2;
        const skidRng = cfg.chargeSkidRange || 44.0;
        const baseA = Math.atan2(dy, dx);
        for (let k = 0; k < count; k++) {
          const offset = (k - (count - 1) / 2) * spread;
          const a = baseA + offset;
          this.spawnProjectile(enemy.x, enemy.y, Math.cos(a), Math.sin(a), skidSpd, skidRng, 2);
        }
        particles?.spawnBossShockwave(enemy.x, enemy.y);
        audio?.playBossAttack("slam");
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.38;
      }
      return;
    }

    if (enemy.aiState === "bog_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        const poolCount = cfg.bogPoolCount || 3;
        const aimAngle = Math.atan2(dy, dx);
        for (let k = 0; k < poolCount; k++) {
          const side = k === 0 ? 0 : k % 2 === 1 ? 1 : -1;
          const pAng = aimAngle + side * (0.72 + Math.floor(k / 2) * 0.25);
          const pDist = k === 0 ? 3.8 : 5.4 + k * 1.4;
          const bx = playerX + Math.cos(pAng) * pDist;
          const by = playerY + Math.sin(pAng) * pDist;
          this.spawnPikePool(enemy, bx, by, particles);
        }

        if (this.countJawbonePillarsForBoss(enemy.id) < 2) {
          this.spawnJawbonePillars(enemy, 2, playerX, playerY, particles);
        }

        const count = cfg.bogSpoutCount || 7;
        const spread = cfg.bogSpoutSpread || 0.18;
        for (let k = 0; k < count; k++) {
          const offset = (k - (count - 1) / 2) * spread;
          const a = aimAngle + offset;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.bogSpoutSpeed || 14.0,
            cfg.bogSpoutRange || 46.0,
            cfg.bogSpoutDamage || 2
          );
        }
        particles?.spawnBossShockwave(enemy.x, enemy.y);
        if (audio?.playPikeSpout) {
          audio.playPikeSpout();
        } else {
          audio?.playBossAttack("slam");
        }
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.34;
      }
      return;
    }

    if (enemy.aiState === "volley_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "volley_fire";
        enemy.volleyWavesLeft = cfg.volleyWaves || 3;
        enemy.volleyWaveTimer = 0;
      }
      return;
    }

    if (enemy.aiState === "volley_fire") {
      enemy.x += nx * moveSpd * 0.32 * dt;
      enemy.y += ny * moveSpd * 0.32 * dt;
      enemy.volleyWaveTimer -= dt;

      if (enemy.volleyWaveTimer <= 0 && enemy.volleyWavesLeft > 0) {
        const count = cfg.volleyCount || 6;
        const spread = cfg.volleySpread || 0.18;
        const spd = cfg.volleySpeed || 14.8;
        const rng = cfg.volleyRange || 48.0;
        const dmg = cfg.volleyDamage || 2;
        const liveAim = Math.atan2(dy, dx);
        const shift = enemy.volleyWavesLeft % 2 === 1 ? 0.09 : -0.09;
        for (let k = 0; k < count; k++) {
          const offset = (k - (count - 1) / 2) * spread + shift;
          const a = liveAim + offset;
          this.spawnProjectile(enemy.x, enemy.y, Math.cos(a), Math.sin(a), spd, rng, dmg);
        }
        enemy.volleyWavesLeft -= 1;
        enemy.volleyWaveTimer = cfg.volleyWaveInterval || 0.3;
        audio?.playBossAttack("volley");
      }

      if (enemy.volleyWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.34;
      }
      return;
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.35 * dt;
      enemy.y += ny * moveSpd * 0.35 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        const cdMult = enraged ? cfg.enrageCooldownMult || 0.85 : 1.0;
        enemy.aiState = "chase";
        enemy.attackTimer = (cfg.attackCooldown || 1.18) * cdMult;
      }
    }
  }

  updateBossSampo(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg || ENEMY_TYPES.boss_sampo;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;
    const playerX = enemy.x + dx;
    const playerY = enemy.y + dy;
    const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);

    // Vaihe 1 (Salt) alustus
    if (!enemy.sampoInitialized) {
      enemy.sampoInitialized = true;
      enemy.sampoPhase = 1;
      enemy.sampoSaltRecastTimer = cfg.saltWardRecastDelay || 14.0;
      this.spawnBreakerPads(enemy, cfg.saltBreakerPadCount || 2, playerX, playerY, particles);
      enemy.shieldActive = this.countBreakerPadsForBoss(enemy.id) > 0;
    }

    // Vaihesiirtymä 1 -> 2 (Grain, <= 65% HP)
    if (enemy.sampoPhase < 2 && hpRatio <= (cfg.phase2Threshold ?? 0.65)) {
      enemy.sampoPhase = 2;
      for (let i = this.breakerPads.length - 1; i >= 0; i--) {
        if (this.breakerPads[i].ownerBossId === enemy.id) this.breakerPads.splice(i, 1);
      }
      for (let i = this.sampoSectors.length - 1; i >= 0; i--) {
        if (this.sampoSectors[i].ownerBossId === enemy.id) this.sampoSectors.splice(i, 1);
      }
      enemy.volleyWavesLeft = 0;
      enemy.spiralWavesLeft = 0;
      enemy.aiState = "chase";
      enemy.attackTimer = 0.95;

      if (!enemy.sampoGrainWaveSpawned) {
        enemy.sampoGrainWaveSpawned = true;
        this.spawnSampoGrainElites(enemy, playerX, playerY, particles);
      }
      this.spawnSampoPillars(enemy, cfg.grainPillarCount || 3, playerX, playerY, particles);
      enemy.shieldActive = this.countSampoPillarsForBoss(enemy.id) > 0;
      particles?.spawnBossThresholdPulse(enemy.x, enemy.y, 0.65, "solar_gold");
      particles?.triggerShake?.(2.8);
      if (audio?.playSampoPhase) {
        audio.playSampoPhase(2);
      } else {
        audio?.playShieldUp?.();
      }
    }

    // Vaihesiirtymä 2 -> 3 (Final Verse, <= 30% HP)
    if (enemy.sampoPhase < 3 && hpRatio <= (cfg.phase3Threshold ?? 0.3)) {
      enemy.sampoPhase = 3;
      enemy.shieldActive = false;
      for (let i = this.breakerPads.length - 1; i >= 0; i--) {
        if (this.breakerPads[i].ownerBossId === enemy.id) this.breakerPads.splice(i, 1);
      }
      for (let i = this.sampoSectors.length - 1; i >= 0; i--) {
        if (this.sampoSectors[i].ownerBossId === enemy.id) this.sampoSectors.splice(i, 1);
      }
      for (let i = this.list.length - 1; i >= 0; i--) {
        const e = this.list[i];
        if (e.type === "sampo_pillar" && e.ownerBossId === enemy.id) {
          particles?.spawnPattern("shatter_shards", e.x, e.y, "solar_gold", {
            scale: 1.0,
            count: 5,
            prio: 5,
          });
          this.list.splice(i, 1);
        }
      }
      enemy.volleyWavesLeft = 0;
      enemy.spiralWavesLeft = 0;
      enemy.finalVerseActive = true;
      enemy.finalVerseCount = 0;
      enemy.finalVerseTarget = cfg.finalVerseTarget || 3;
      enemy.finalVerseCompleted = false;
      enemy.aiState = "chase";
      enemy.attackTimer = 0.85;

      this.spawnSampoResonanceTile(enemy, 1, playerX, playerY, particles);
      particles?.spawnBossThresholdPulse(enemy.x, enemy.y, 0.3, "bismuth_prism");
      particles?.triggerShake?.(3.2);
      if (audio?.playSampoPhase) {
        audio.playSampoPhase(3);
      } else {
        audio?.playShieldUp?.();
      }
    }

    // Vaihe 1 & 2 Ward-purku
    if (enemy.shieldActive) {
      const wardBroken =
        (enemy.sampoPhase === 1 && this.countBreakerPadsForBoss(enemy.id) === 0) ||
        (enemy.sampoPhase === 2 && this.countSampoPillarsForBoss(enemy.id) === 0);
      if (wardBroken) {
        enemy.shieldActive = false;
        enemy.aiState = "stunned";
        enemy.stateTimer = cfg.shieldStunDuration || 3.2;
        enemy.hitFlashTimer = 0.24;
        enemy.volleyWavesLeft = 0;
        enemy.spiralWavesLeft = 0;
        enemy.sampoSaltRecastTimer = cfg.saltWardRecastDelay || 14.0;
        for (let i = this.sampoSectors.length - 1; i >= 0; i--) {
          if (this.sampoSectors[i].ownerBossId === enemy.id) this.sampoSectors.splice(i, 1);
        }
        const chunk = Math.max(1, Math.round((enemy.maxHp || 1) * (cfg.shieldBreakBonusPct || 0.05)));
        enemy.hp = Math.max(1, enemy.hp - chunk);
        const clearR = cfg.shieldBreakClearRadius || 16.5;
        const clearRSq = clearR * clearR;
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
          const p = this.projectiles[i];
          const pdx = p.x - enemy.x;
          const pdy = p.y - enemy.y;
          if (pdx * pdx + pdy * pdy <= clearRSq) {
            particles?.spawnProjectileClear(p.x, p.y);
            const last = this.projectiles.length - 1;
            if (i !== last) this.projectiles[i] = this.projectiles[last];
            this.projectiles.pop();
          }
        }
        particles?.spawnBossThresholdPulse(enemy.x, enemy.y, 0.5, "solar_gold");
        particles?.triggerShake?.(2.8);
        audio?.playShieldBreak?.();
        return;
      }
    } else if (enemy.sampoPhase === 1 && enemy.aiState !== "stunned") {
      enemy.sampoSaltRecastTimer -= dt;
      if (enemy.sampoSaltRecastTimer <= 0) {
        enemy.sampoSaltRecastTimer = cfg.saltWardRecastDelay || 14.0;
        this.spawnBreakerPads(enemy, cfg.saltBreakerPadCount || 2, playerX, playerY, particles);
        enemy.shieldActive = this.countBreakerPadsForBoss(enemy.id) > 0;
        audio?.playShieldUp?.();
      }
    }

    if (enemy.aiState === "stunned") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "chase";
        enemy.attackTimer = 0.9;
      }
      return;
    }

    if (enemy.aiState === "chase") {
      if (dist > 13.5) {
        enemy.x += nx * moveSpd * 1.75 * dt;
        enemy.y += ny * moveSpd * 1.75 * dt;
      } else if (dist > 8.5) {
        enemy.x += nx * moveSpd * dt;
        enemy.y += ny * moveSpd * dt;
      } else {
        enemy.x += (-ny * 0.65 + nx * 0.2) * moveSpd * dt;
        enemy.y += (nx * 0.65 + ny * 0.2) * moveSpd * dt;
      }

      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0 && dist <= 32) {
        const idx = enemy.attackIndex;
        enemy.attackIndex += 1;

        if (enemy.sampoPhase === 1) {
          // Vaihe 1 (Salt): pyörivät vaarasektorit + suolaviuhka
          if (idx % 2 === 0) {
            enemy.aiState = "sector_windup";
            enemy.stateTimer = cfg.sectorWindup || 0.65;
            particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
          } else {
            enemy.aiState = "volley_windup";
            enemy.stateTimer = cfg.volleyWindup || 0.62;
            enemy.volleyAngle = Math.atan2(dy, dx);
            particles?.spawnBossTelegraph(enemy.x, enemy.y, "default");
          }
        } else if (enemy.sampoPhase === 2) {
          // Vaihe 2 (Grain): aukollinen shokkirengas + viljaspiraali
          if (idx % 2 === 0) {
            enemy.aiState = "slam_windup";
            enemy.stateTimer = cfg.slamWindup || 0.72;
            enemy.slamGapAngle = Math.atan2(dy, dx) + (idx % 4 === 0 ? 0.55 : -0.55);
            particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
          } else {
            enemy.aiState = "spiral_windup";
            enemy.stateTimer = cfg.spiralWindup || 0.64;
            particles?.spawnBossTelegraph(enemy.x, enemy.y, "vortex");
          }
        } else {
          // Vaihe 3 (Final Verse): kaaoskierto (sektorit + shokkirengas + ristiviuhka)
          const pat = idx % 3;
          if (pat === 0) {
            enemy.aiState = "sector_windup";
            enemy.stateTimer = cfg.sectorWindup || 0.6;
            particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
          } else if (pat === 1) {
            enemy.aiState = "slam_windup";
            enemy.stateTimer = cfg.slamWindup || 0.68;
            enemy.slamGapAngle = Math.atan2(dy, dx) + (idx % 2 === 0 ? 0.52 : -0.52);
            particles?.spawnBossTelegraph(enemy.x, enemy.y, "colossus");
          } else {
            enemy.aiState = "volley_windup";
            enemy.stateTimer = cfg.volleyWindup || 0.58;
            enemy.volleyAngle = Math.atan2(dy, dx);
            particles?.spawnBossTelegraph(enemy.x, enemy.y, "vortex");
          }
        }
      }
      return;
    }

    if (enemy.aiState === "sector_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        const isFinal = enemy.sampoPhase >= 3;
        this.spawnSampoSectorSweep(enemy, playerX, playerY, isFinal, particles);
        const count = (cfg.saltRingCount || 10) + (isFinal ? 2 : 0);
        const baseA = Math.atan2(dy, dx);
        for (let k = 0; k < count; k++) {
          const a = baseA + (k / count) * Math.PI * 2;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.saltRingSpeed || 12.8,
            cfg.saltRingRange || 38.0,
            cfg.saltRingDamage || 2
          );
        }
        audio?.playBossAttack("radial");
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.38;
      }
      return;
    }

    if (enemy.aiState === "slam_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        const isFinal = enemy.sampoPhase >= 3;
        this.spawnHazardRing(
          enemy.x,
          enemy.y,
          (cfg.slamMaxRadius || 25.0) + (isFinal ? 1.5 : 0),
          (cfg.slamSpeed || 14.0) + (isFinal ? 0.6 : 0),
          cfg.slamThickness || 1.25,
          enemy.slamGapAngle,
          cfg.slamGapHalfAngle || 0.4,
          cfg.slamDamage || 2
        );
        particles?.spawnBossShockwave(enemy.x, enemy.y);
        audio?.playBossAttack("slam");
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.38;
      }
      return;
    }

    if (enemy.aiState === "spiral_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "spiral_fire";
        enemy.radialSpin = Math.atan2(dy, dx);
        enemy.spiralWavesLeft = cfg.spiralWaves || 3;
        enemy.spiralWaveTimer = 0;
      }
      return;
    }

    if (enemy.aiState === "spiral_fire") {
      enemy.x += nx * moveSpd * 0.3 * dt;
      enemy.y += ny * moveSpd * 0.3 * dt;
      enemy.spiralWaveTimer -= dt;

      if (enemy.spiralWaveTimer <= 0 && enemy.spiralWavesLeft > 0) {
        const count = cfg.spiralCount || 10;
        for (let k = 0; k < count; k++) {
          const a = enemy.radialSpin + (k / count) * Math.PI * 2;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.spiralSpeed || 12.8,
            cfg.spiralRange || 38.0,
            cfg.spiralDamage || 2
          );
        }
        enemy.radialSpin += (Math.PI / count) * 0.72;
        enemy.spiralWavesLeft -= 1;
        enemy.spiralWaveTimer = cfg.spiralWaveInterval || 0.28;
        audio?.playBossAttack("spiral");
      }

      if (enemy.spiralWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.38;
      }
      return;
    }

    if (enemy.aiState === "volley_windup") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "volley_fire";
        enemy.volleyWavesLeft = cfg.volleyWaves || 2;
        enemy.volleyWaveTimer = 0;
      }
      return;
    }

    if (enemy.aiState === "volley_fire") {
      enemy.x += nx * moveSpd * 0.28 * dt;
      enemy.y += ny * moveSpd * 0.28 * dt;
      enemy.volleyWaveTimer -= dt;

      if (enemy.volleyWaveTimer <= 0 && enemy.volleyWavesLeft > 0) {
        const isFinal = enemy.sampoPhase >= 3;
        const count = isFinal ? cfg.volleyPhase3Count || 9 : cfg.volleyCount || 7;
        const spread = cfg.volleySpread || 0.17;
        const aimA = enemy.volleyWavesLeft === 1 ? Math.atan2(dy, dx) : enemy.volleyAngle;
        for (let k = 0; k < count; k++) {
          const offset = (k - (count - 1) / 2) * spread;
          const a = aimA + offset;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.volleySpeed || 13.4,
            cfg.volleyRange || 40.0,
            cfg.volleyDamage || 2
          );
        }
        enemy.volleyWavesLeft -= 1;
        enemy.volleyWaveTimer = cfg.volleyWaveInterval || 0.34;
        audio?.playBossAttack("volley");
      }

      if (enemy.volleyWavesLeft <= 0) {
        enemy.aiState = "recover";
        enemy.stateTimer = cfg.recoverDuration || 0.38;
      }
      return;
    }

    if (enemy.aiState === "recover") {
      enemy.x += nx * moveSpd * 0.3 * dt;
      enemy.y += ny * moveSpd * 0.3 * dt;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        const cdMult = enemy.sampoPhase >= 3 ? cfg.phase3CooldownMult || 0.85 : 1.0;
        enemy.aiState = "chase";
        enemy.attackTimer = (cfg.attackCooldown || 1.35) * cdMult;
      }
    }
  }

  updateBossObstacles(dt, playerX, playerY, particles = null, audio = null) {
    let pushX = 0;
    let pushY = 0;

    // 1. Iron Elk Crag-Pillars (estää vihollisammukset ja työntää pehmeästi pelaajaa/perusvihollisia)
    for (let i = this.elkPillars.length - 1; i >= 0; i--) {
      const p = this.elkPillars[i];
      if (!p.ownerBossId || !this.findBossById(p.ownerBossId)) {
        this.elkPillars.splice(i, 1);
        continue;
      }
      if (p.state === "telegraph") {
        p.timer -= dt;
        if (p.timer <= 0) {
          p.timer = 0;
          p.state = "active";
        }
        continue;
      }

      const pdx = playerX - p.x;
      const pdy = playerY - p.y;
      const pMin = (p.radius || 1.05) + 0.48;
      const pDistSq = pdx * pdx + pdy * pdy;
      if (pDistSq < pMin * pMin) {
        const pDist = Math.hypot(pdx, pdy);
        if (pDist > 0.001) {
          const pen = pMin - pDist + 0.02;
          pushX += (pdx / pDist) * pen;
          pushY += (pdy / pDist) * pen;
        }
      }

      for (let ei = 0; ei < this.list.length; ei++) {
        const e = this.list[ei];
        if (e.isBoss || e.isStationary) continue;
        const edx = e.x - p.x;
        const edy = e.y - p.y;
        const eMin = (p.radius || 1.05) + Math.max(0.45, (e.hitRadius || 0.55) * 0.85);
        if (edx * edx + edy * edy < eMin * eMin) {
          const eDist = Math.hypot(edx, edy);
          if (eDist > 0.001) {
            const pen = eMin - eDist + 0.02;
            e.x += (edx / eDist) * pen;
            e.y += (edy / eDist) * pen;
          }
        }
      }

      for (let pi = this.projectiles.length - 1; pi >= 0; pi--) {
        const proj = this.projectiles[pi];
        const jdx = proj.x - p.x;
        const jdy = proj.y - p.y;
        const jR = (p.radius || 1.05) + 0.15;
        if (jdx * jdx + jdy * jdy <= jR * jR) {
          particles?.spawnProjectileClear(proj.x, proj.y);
          const last = this.projectiles.length - 1;
          if (pi !== last) this.projectiles[pi] = this.projectiles[last];
          this.projectiles.pop();
        }
      }
    }

    // 2. Frost Weaver Breaker Pads (0.45 s pikanavointi sisällä purkaa laatan)
    for (let i = this.breakerPads.length - 1; i >= 0; i--) {
      const pad = this.breakerPads[i];
      const owner = pad.ownerBossId ? this.findBossById(pad.ownerBossId) : null;
      if (!owner) {
        this.breakerPads.splice(i, 1);
        continue;
      }

      const bdx = owner.x - pad.x;
      const bdy = owner.y - pad.y;
      const bDist = Math.hypot(bdx, bdy);
      if (bDist > 22.0) {
        const pull = Math.min(bDist - 22.0, (owner.speed || 2.65) * 2.2 * dt);
        pad.x += (bdx / bDist) * pull;
        pad.y += (bdy / bDist) * pull;
      }

      const pdx = playerX - pad.x;
      const pdy = playerY - pad.y;
      const stepR = (pad.radius || 1.85) + 0.35;
      if (pdx * pdx + pdy * pdy <= stepR * stepR) {
        if (!pad.stepSparked) {
          pad.stepSparked = true;
          particles?.spawnPattern("cross_star", pad.x, pad.y, "frost_prism", {
            scale: 0.8,
            prio: 4,
          });
        }
        pad.progress += dt / Math.max(0.15, pad.channelDuration || 0.45);
        if (pad.progress >= 1.0) {
          const clearR = owner.cfg?.breakerPadClearRadius || 4.8;
          const clearRSq = clearR * clearR;
          for (let pi = this.projectiles.length - 1; pi >= 0; pi--) {
            const proj = this.projectiles[pi];
            const jdx = proj.x - pad.x;
            const jdy = proj.y - pad.y;
            if (jdx * jdx + jdy * jdy <= clearRSq) {
              particles?.spawnProjectileClear(proj.x, proj.y);
              const last = this.projectiles.length - 1;
              if (pi !== last) this.projectiles[pi] = this.projectiles[last];
              this.projectiles.pop();
            }
          }
          particles?.spawnPattern("shatter_shards", pad.x, pad.y, "frost_prism", {
            scale: 1.2,
            count: 7,
            prio: 5,
          });
          if (audio?.playBreakerPadBreak) {
            audio.playBreakerPadBreak();
          } else {
            audio?.playFieldItem?.("verse_shrine");
          }
          this.breakerPads.splice(i, 1);
        }
      } else if (pad.progress > 0) {
        pad.progress = Math.max(0, pad.progress - dt * 0.25);
        if (pad.progress <= 0.05) {
          pad.stepSparked = false;
        }
      }
    }

    // 3. Black Swan Tuoni-virtaus & valaistu särkkä (▒)
    if (this.swanCurrent && (!this.swanCurrent.ownerBossId || !this.findBossById(this.swanCurrent.ownerBossId))) {
      this.swanCurrent = null;
    }

    for (let i = this.swanShoals.length - 1; i >= 0; i--) {
      const shoal = this.swanShoals[i];
      const owner = shoal.ownerBossId ? this.findBossById(shoal.ownerBossId) : null;
      if (!owner || (owner.aiState !== "submerged" && owner.aiState !== "emerge_windup")) {
        this.swanShoals.splice(i, 1);
        continue;
      }

      if (!shoal.revealed) {
        const pdx = playerX - shoal.x;
        const pdy = playerY - shoal.y;
        const standR = (shoal.radius || 2.35) + 0.35;
        if (pdx * pdx + pdy * pdy <= standR * standR) {
          shoal.progress += dt / Math.max(0.1, shoal.channelDuration || 0.35);
          if (shoal.progress >= 1.0) {
            shoal.progress = 1.0;
            shoal.revealed = true;
            owner.emergeRevealed = true;
            this.hazardRings = [];
            particles?.spawnPattern("cross_star", owner.emergeX, owner.emergeY, "ichor_crimson", {
              scale: 1.35,
              prio: 5,
            });
            particles?.spawnPattern("expanding_ring", shoal.x, shoal.y, "plasma_violet", {
              scale: 1.0,
              prio: 5,
            });
            if (audio?.playSwanReveal) {
              audio.playSwanReveal();
            } else {
              audio?.playFieldItem?.("verse_shrine");
            }
          }
        } else if (shoal.progress > 0) {
          shoal.progress = Math.max(0, shoal.progress - dt * 0.5);
        }
      }
    }

    // 4. Abyssal Pike laajenevat suoaltaat
    for (let i = this.pikePools.length - 1; i >= 0; i--) {
      const pool = this.pikePools[i];
      if (!pool.ownerBossId || !this.findBossById(pool.ownerBossId)) {
        this.pikePools.splice(i, 1);
        continue;
      }
      pool.timer -= dt;
      if (pool.timer <= 0) {
        this.pikePools.splice(i, 1);
        continue;
      }
      if (pool.radius < pool.maxRadius) {
        pool.radius = Math.min(pool.maxRadius, pool.radius + (pool.growRate || 0.75) * dt);
      }
    }

    // 5. Broken Sampo pyörivät vaarasektorit
    for (let i = this.sampoSectors.length - 1; i >= 0; i--) {
      const sec = this.sampoSectors[i];
      const owner = sec.ownerBossId ? this.findBossById(sec.ownerBossId) : null;
      if (!owner || owner.aiState === "stunned") {
        this.sampoSectors.splice(i, 1);
        continue;
      }
      sec.timer -= dt;
      if (sec.state === "telegraph") {
        if (sec.timer <= 0) {
          sec.state = "active";
          sec.timer = sec.activeDuration || 3.4;
          sec.maxTimer = sec.timer;
          if (audio?.playSampoSector) {
            audio.playSampoSector();
          } else {
            audio?.playBossAttack?.("pulse");
          }
        }
      } else {
        sec.angle += (sec.spinDir || 1) * (sec.spinSpeed || 0.52) * dt;
        if (sec.timer <= 0) {
          this.sampoSectors.splice(i, 1);
        }
      }
    }

    // 6. Broken Sampo Final Verse -resonanssilaatat (3 peräkkäistä laattaa laulaa Sammon maahan)
    for (let i = this.sampoTiles.length - 1; i >= 0; i--) {
      const tile = this.sampoTiles[i];
      const owner = tile.ownerBossId ? this.findBossById(tile.ownerBossId) : null;
      if (!owner || !owner.finalVerseActive) {
        this.sampoTiles.splice(i, 1);
        continue;
      }

      const pdx = playerX - tile.x;
      const pdy = playerY - tile.y;
      const standR = (tile.radius || 2.35) + 0.35;
      if (pdx * pdx + pdy * pdy <= standR * standR) {
        tile.progress += dt / Math.max(0.15, tile.channelDuration || 0.55);
        if (tile.progress >= 1.0) {
          const cfg = owner.cfg || ENEMY_TYPES.boss_sampo;
          const stepDone = (owner.finalVerseCount || 0) + 1;
          owner.finalVerseCount = stepDone;

          const clearR = cfg.finalVerseTileClearRadius || 14.5;
          const clearRSq = clearR * clearR;
          for (let pi = this.projectiles.length - 1; pi >= 0; pi--) {
            const proj = this.projectiles[pi];
            const jdx = proj.x - tile.x;
            const jdy = proj.y - tile.y;
            if (jdx * jdx + jdy * jdy <= clearRSq) {
              particles?.spawnProjectileClear(proj.x, proj.y);
              const last = this.projectiles.length - 1;
              if (pi !== last) this.projectiles[pi] = this.projectiles[last];
              this.projectiles.pop();
            }
          }
          for (let si = this.sampoSectors.length - 1; si >= 0; si--) {
            if (this.sampoSectors[si].ownerBossId === owner.id) {
              this.sampoSectors.splice(si, 1);
            }
          }
          this.hazardRings = [];

          particles?.spawnPattern("verse_scatter", tile.x, tile.y, "solar_gold", {
            scale: 1.4,
            count: 10,
            prio: 5,
          });
          particles?.spawnBossThresholdPulse(owner.x, owner.y, 0.25, "bismuth_prism");
          particles?.triggerShake?.(2.8);
          if (audio?.playSampoTile) {
            audio.playSampoTile(stepDone);
          } else {
            audio?.playShieldBreak?.();
          }

          this.sampoTiles.splice(i, 1);

          const targetSteps = owner.finalVerseTarget || cfg.finalVerseTarget || 3;
          if (stepDone < targetSteps) {
            const chunk = Math.max(1, Math.round((owner.maxHp || 1) * (cfg.finalVerseTileChunkPct || 0.1)));
            owner.hp = Math.max(1, owner.hp - chunk);
            owner.hitFlashTimer = 0.22;
            this.spawnSampoResonanceTile(owner, stepDone + 1, playerX, playerY, particles);
          } else {
            owner.finalVerseActive = false;
            owner.finalVerseCompleted = true;
            owner.hp = Math.min(owner.hp, 1);
            if (!this.pendingSungUnderBossIds.includes(owner.id)) {
              this.pendingSungUnderBossIds.push(owner.id);
            }
          }
        }
      } else if (tile.progress > 0) {
        tile.progress = Math.max(0, tile.progress - dt * 0.15);
      }
    }

    this._obstaclePushResult.x = pushX;
    this._obstaclePushResult.y = pushY;
    return this._obstaclePushResult;
  }

  updateBoss(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const out = this._bossPullResult;
    out.pullX = 0;
    out.pullY = 0;
    if (enemy.bossArchetype === "vortex") {
      return this.updateBossVortex(enemy, dt, dx, dy, dist, speedMult, particles, audio);
    }
    if (enemy.bossArchetype === "colossus") {
      this.updateBossColossus(enemy, dt, dx, dy, dist, speedMult, particles, audio);
      return out;
    }
    if (enemy.bossArchetype === "elk") {
      this.updateBossElk(enemy, dt, dx, dy, dist, speedMult, particles, audio);
      return out;
    }
    if (enemy.bossArchetype === "weaver") {
      this.updateBossWeaver(enemy, dt, dx, dy, dist, speedMult, particles, audio);
      return out;
    }
    if (enemy.bossArchetype === "forge_twin") {
      this.updateBossForgeTwin(enemy, dt, dx, dy, dist, speedMult, particles, audio);
      return out;
    }
    if (enemy.bossArchetype === "swan") {
      return this.updateBossSwan(enemy, dt, dx, dy, dist, speedMult, particles, audio);
    }
    if (enemy.bossArchetype === "pike") {
      this.updateBossPike(enemy, dt, dx, dy, dist, speedMult, particles, audio);
      return out;
    }
    if (enemy.bossArchetype === "sampo") {
      this.updateBossSampo(enemy, dt, dx, dy, dist, speedMult, particles, audio);
      return out;
    }
    this.updateBossWarden(enemy, dt, dx, dy, dist, speedMult, particles, audio);
    return out;
  }

  updateProjectiles(dt, playerX, playerY, slowZones = null) {
    const activeR = this.activeRadius;
    const activeSafeSq = (activeR - 1e-6) * (activeR - 1e-6);
    const projs = this.projectiles;
    const hasSlowZones = Array.isArray(slowZones) && slowZones.length > 0;

    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      let spdMult = 1;
      if (hasSlowZones) {
        for (let z = 0; z < slowZones.length; z++) {
          const zone = slowZones[z];
          const zdx = p.x - zone.x;
          const zdy = p.y - zone.y;
          const zr = zone.radius || 10.5;
          if (zdx * zdx + zdy * zdy <= zr * zr) {
            const mult = zone.projSpeedMult ?? 0.35;
            if (mult < spdMult) spdMult = mult;
          }
        }
      }
      const cur = this.swanCurrent && this.swanCurrent.active ? this.swanCurrent : null;
      const curVx = cur ? Math.cos(cur.angle) * (cur.projPush || 4.8) : 0;
      const curVy = cur ? Math.sin(cur.angle) * (cur.projPush || 4.8) : 0;
      const stepX = (p.vx + curVx) * spdMult * dt;
      const stepY = (p.vy + curVy) * spdMult * dt;
      p.x += stepX;
      p.y += stepY;
      p.traveled += Math.hypot(stepX, stepY);

      if (p.traveled >= p.maxRange) {
        projs.splice(i, 1);
        continue;
      }

      const pdx = p.x - playerX;
      const pdy = p.y - playerY;
      if (pdx * pdx + pdy * pdy > activeSafeSq && Math.hypot(pdx, pdy) > activeR) {
        projs.splice(i, 1);
      }
    }
  }

  updateCantor(enemy, dt, dx, dy, dist, speedMult, activeRangedWindups, particles, audio) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.windupTimer > 0) {
      enemy.windupTimer -= dt;
      if (enemy.windupTimer <= 0) {
        const fanCount = cfg.fanCount || 3;
        const spread = cfg.fanSpread || 0.2;
        const baseA = Math.atan2(dy, dx);
        for (let k = 0; k < fanCount; k++) {
          const offset = (k - (fanCount - 1) / 2) * spread;
          const a = baseA + offset;
          this.spawnProjectile(
            enemy.x,
            enemy.y,
            Math.cos(a),
            Math.sin(a),
            cfg.projectileSpeed || 10.8,
            cfg.projectileRange || 25.0,
            cfg.projectileDamage || 1
          );
        }

        const hasteR = cfg.hasteRadius || 9.0;
        const hasteRSq = hasteR * hasteR;
        const hasteBonus = cfg.hasteBonus || 0.32;
        const hasteDur = cfg.hasteDuration || 2.5;
        for (let ei = 0; ei < this.list.length; ei++) {
          const e = this.list[ei];
          if (e.id === enemy.id || e.isBoss || e.isStationary) continue;
          const edx = e.x - enemy.x;
          const edy = e.y - enemy.y;
          if (edx * edx + edy * edy <= hasteRSq) {
            e.hasteBonus = Math.max(e.hasteBonus || 0, hasteBonus);
            e.hasteTimer = Math.max(e.hasteTimer || 0, hasteDur);
          }
        }

        particles?.spawnPattern("verse_scatter", enemy.x, enemy.y, "sakura_spark", {
          scale: 0.85,
          prio: 5,
        });
        audio?.playEnemyShoot();
        enemy.castTimer = cfg.castCooldown || 2.9;
      }
      return false;
    }

    const pref = cfg.preferredRange || 15.5;
    if (dist > pref) {
      enemy.x += nx * moveSpd * dt;
      enemy.y += ny * moveSpd * dt;
    } else if (dist < pref * 0.65) {
      enemy.x += (-nx * 0.45 - ny * 0.55 * enemy.strafeDir) * moveSpd * dt;
      enemy.y += (-ny * 0.45 + nx * 0.55 * enemy.strafeDir) * moveSpd * dt;
    } else {
      enemy.x += -ny * enemy.strafeDir * moveSpd * 0.45 * dt;
      enemy.y += nx * enemy.strafeDir * moveSpd * 0.45 * dt;
    }

    enemy.castTimer -= dt;
    const maxWindups = ENEMY_CONFIG.maxConcurrentShooterWindups ?? 2;
    if (
      enemy.castTimer <= 0 &&
      dist <= (cfg.castRange || 22.5) &&
      activeRangedWindups < maxWindups &&
      this.shooterGlobalCooldown <= 0 &&
      this.cantorGlobalCooldown <= 0
    ) {
      enemy.windupTimer = cfg.windupDuration || 0.55;
      return true;
    }
    return false;
  }

  updateHexCantor(enemy, dt, dx, dy, dist, speedMult, playerX, playerY, particles, audio) {
    const cfg = enemy.cfg || ENEMY_TYPES.hex_cantor;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.windupTimer > 0) {
      enemy.windupTimer -= dt;
      if (enemy.windupTimer <= 0) {
        this.spawnHazardZone(
          "hex_brand",
          playerX,
          playerY,
          cfg.brandRadius || 2.45,
          cfg.brandDelay || 1.45,
          cfg.brandDamage || 1
        );
        particles?.spawnPattern("verse_scatter", enemy.x, enemy.y, "solar_gold", {
          scale: 0.9,
          prio: 5,
        });
        audio?.playEnemyShoot();
        enemy.brandTimer = cfg.brandCooldown || 2.8;
      }
      return;
    }

    const pref = cfg.preferredRange || 13.5;
    if (dist > 20.0) {
      enemy.x += nx * moveSpd * 1.75 * dt;
      enemy.y += ny * moveSpd * 1.75 * dt;
    } else if (dist > pref) {
      enemy.x += nx * moveSpd * dt;
      enemy.y += ny * moveSpd * dt;
    } else if (dist < 7.5) {
      enemy.x += (-nx * 0.4 - ny * 0.6 * enemy.strafeDir) * moveSpd * dt;
      enemy.y += (-ny * 0.4 + nx * 0.6 * enemy.strafeDir) * moveSpd * dt;
    } else {
      enemy.x += -ny * enemy.strafeDir * moveSpd * 0.55 * dt;
      enemy.y += nx * enemy.strafeDir * moveSpd * 0.55 * dt;
    }

    enemy.brandTimer -= dt;
    if (enemy.brandTimer <= 0) {
      enemy.windupTimer = cfg.windupDuration || 0.55;
    }
  }

  updateMirrorShell(enemy, dt, dx, dy, dist, speedMult) {
    const cfg = enemy.cfg;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.reflectCooldownTimer > 0) {
      enemy.reflectCooldownTimer = Math.max(0, enemy.reflectCooldownTimer - dt);
    }

    if (enemy.aiState === "stunned") {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "open";
        enemy.stateTimer = cfg.openDuration || 3.2;
      }
      return;
    }

    const moveFactor = enemy.aiState === "shielded" ? 0.72 : 1.0;
    if (dist > 0.001) {
      enemy.x += nx * moveSpd * moveFactor * dt;
      enemy.y += ny * moveSpd * moveFactor * dt;
    }

    enemy.stateTimer -= dt;
    if (enemy.stateTimer <= 0) {
      if (enemy.aiState === "open") {
        enemy.aiState = "shield_windup";
        enemy.stateTimer = cfg.windupDuration || 0.7;
      } else if (enemy.aiState === "shield_windup") {
        enemy.aiState = "shielded";
        enemy.stateTimer = cfg.shieldDuration || 2.2;
        enemy.reflectsLeft = cfg.maxReflectsPerCycle || 3;
        enemy.reflectCooldownTimer = 0;
      } else {
        enemy.aiState = "open";
        enemy.stateTimer = cfg.openDuration || 3.2;
        enemy.reflectsLeft = 0;
      }
    }
  }

  updateHazardZones(dt, playerX, playerY, particles = null, audio = null) {
    this.explodedZones.length = 0;
    const zones = this.hazardZones;
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i];
      z.timer -= dt;
      if (z.timer > 0) {
        if (Math.hypot(z.x - playerX, z.y - playerY) > this.activeRadius) {
          zones.splice(i, 1);
        }
        continue;
      }

      this.explodedZones.push(z);
      particles?.spawnPattern(
        "cross_star",
        z.x,
        z.y,
        z.kind === "hex_brand" ? "sakura_spark" : "ember_amber",
        { scale: 1.0, prio: 5 }
      );
      audio?.playHit("energy");
      zones.splice(i, 1);
    }
  }

  updateHazardRings(dt, playerX, playerY) {
    for (let i = this.hazardRings.length - 1; i >= 0; i--) {
      const r = this.hazardRings[i];
      r.radius += r.speed * dt;
      if (
        r.radius >= r.maxRadius ||
        Math.hypot(r.x - playerX, r.y - playerY) > this.activeRadius
      ) {
        this.hazardRings.splice(i, 1);
      }
    }
  }

  updateTetherPair(enemy, dt, dx, dy, dist, speedMult, particles, audio) {
    const cfg = enemy.cfg || ENEMY_TYPES.tether_pair;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.tetherBroken || !enemy.partnerId) {
      const soloMult = cfg.soloSpeedMult || 1.25;
      if (dist > 0.001) {
        enemy.x += nx * moveSpd * soloMult * dt;
        enemy.y += ny * moveSpd * soloMult * dt;
      }
      return;
    }

    const partner = this.findEnemyById(enemy.partnerId);
    if (!partner || partner.type !== "tether_pair") {
      enemy.partnerId = null;
      enemy.isPrimaryTether = false;
      enemy.tetherBroken = true;
      audio?.playTetherSnap?.();
      if (dist > 0.001) {
        enemy.x += nx * moveSpd * (cfg.soloSpeedMult || 1.25) * dt;
        enemy.y += ny * moveSpd * (cfg.soloSpeedMult || 1.25) * dt;
      }
      return;
    }

    const pairDx = partner.x - enemy.x;
    const pairDy = partner.y - enemy.y;
    const pairDist = Math.hypot(pairDx, pairDy);
    const maxDist = cfg.maxTetherDist || 18.5;
    if (pairDist > maxDist) {
      enemy.partnerId = null;
      enemy.isPrimaryTether = false;
      enemy.tetherBroken = true;
      partner.partnerId = null;
      partner.isPrimaryTether = false;
      partner.tetherBroken = true;
      particles?.spawnPattern("shatter_shards", (enemy.x + partner.x) * 0.5, (enemy.y + partner.y) * 0.5, "sakura_spark", {
        scale: 0.9,
        count: 5,
        prio: 5,
      });
      audio?.playTetherSnap?.();
      return;
    }

    const playerX = enemy.x + dx;
    const playerY = enemy.y + dy;
    const midX = (enemy.x + partner.x) * 0.5;
    const midY = (enemy.y + partner.y) * 0.5;
    const mdx = playerX - midX;
    const mdy = playerY - midY;
    const mDist = Math.max(0.001, Math.hypot(mdx, mdy));
    const fdx = mdx / mDist;
    const fdy = mdy / mDist;
    const basePerpX = -fdy;
    const basePerpY = fdx;

    // Pidä puoliskot omalla puolellaan (estää risteämisen ja kasaan kutistumisen)
    const curSideDot = (enemy.x - midX) * basePerpX + (enemy.y - midY) * basePerpY;
    const sideSign =
      Math.abs(curSideDot) > 0.15
        ? curSideDot >= 0
          ? 1
          : -1
        : enemy.isPrimaryTether
          ? 1
          : -1;
    const prefSpan = cfg.preferredSpan || 11.5;
    const halfSpan = prefSpan * 0.5;

    // Tähtää keskipiste hieman pelaajan läpi, jotta leikkaava lanka pyyhkäisee @-merkin yli
    const leadX = playerX + fdx * 2.0;
    const leadY = playerY + fdy * 2.0;
    const targetX = leadX + basePerpX * sideSign * halfSpan;
    const targetY = leadY + basePerpY * sideSign * halfSpan;
    let vx = targetX - enemy.x;
    let vy = targetY - enemy.y;
    const vLen = Math.hypot(vx, vy);
    if (vLen > 0.05) {
      vx /= vLen;
      vy /= vLen;
    } else {
      vx = fdx;
      vy = fdy;
    }

    // Aktiivinen levitysjousi jos tönäisy puristaa parin alle 88% leveydestä
    if (pairDist < prefSpan * 0.88) {
      const outX = pairDist > 0.01 ? -pairDx / pairDist : basePerpX * sideSign;
      const outY = pairDist > 0.01 ? -pairDy / pairDist : basePerpY * sideSign;
      const spreadWeight = Math.min(1.4, (prefSpan - pairDist) / Math.max(1, halfSpan));
      vx += outX * spreadWeight;
      vy += outY * spreadWeight;
      const nLen = Math.max(0.001, Math.hypot(vx, vy));
      vx /= nLen;
      vy /= nLen;
    }

    enemy.x += vx * moveSpd * dt;
    enemy.y += vy * moveSpd * dt;
  }

  updateBurrower(enemy, dt, dx, dy, dist, speedMult, playerX, playerY, particles, audio) {
    const cfg = enemy.cfg || ENEMY_TYPES.burrower;
    const nx = dx / Math.max(0.001, dist);
    const ny = dy / Math.max(0.001, dist);
    const moveSpd = enemy.speed * speedMult;

    if (enemy.aiState === "surface") {
      enemy.isSubmerged = false;
      let lungeMult = 1;
      if (enemy.emergeLungeTimer > 0) {
        enemy.emergeLungeTimer = Math.max(0, enemy.emergeLungeTimer - dt);
        lungeMult = cfg.emergeLungeMult || 1.45;
      }
      if (dist > 0.001) {
        enemy.x += nx * moveSpd * lungeMult * dt;
        enemy.y += ny * moveSpd * lungeMult * dt;
      }

      enemy.surfaceTimer -= dt;
      const minR = cfg.diveMinRange || 2.6;
      const maxR = cfg.diveMaxRange || 20.0;
      if (enemy.surfaceTimer <= 0 && dist >= minR && dist <= maxR) {
        const leadTime = 0.45;
        const leadX = playerX + this.playerVelX * leadTime;
        const leadY = playerY + this.playerVelY * leadTime;
        let tdx = leadX - enemy.x;
        let tdy = leadY - enemy.y;
        let tDist = Math.hypot(tdx, tdy);
        if (tDist < 0.001) {
          tdx = nx;
          tdy = ny;
          tDist = 1;
        }
        const minTunnel = cfg.minTunnelDist || 3.4;
        const maxTunnel = cfg.maxTunnelDist || 9.5;
        const clampedDist = Math.max(minTunnel, Math.min(maxTunnel, tDist));
        let emergeX = enemy.x + (tdx / tDist) * clampedDist;
        let emergeY = enemy.y + (tdy / tDist) * clampedDist;

        const pEmergeDx = emergeX - playerX;
        const pEmergeDy = emergeY - playerY;
        const pEmergeDist = Math.hypot(pEmergeDx, pEmergeDy);
        const minEmergeGap = cfg.emergeMinDist || 1.45;
        if (pEmergeDist < minEmergeGap) {
          const pushAng =
            pEmergeDist > 0.001
              ? Math.atan2(pEmergeDy, pEmergeDx)
              : Math.atan2(-ny, -nx);
          emergeX = playerX + Math.cos(pushAng) * minEmergeGap;
          emergeY = playerY + Math.sin(pushAng) * minEmergeGap;
        }

        const subDur = cfg.submergeDuration || 1.15;
        enemy.aiState = "submerged";
        enemy.isSubmerged = true;
        enemy.tunnelStartX = enemy.x;
        enemy.tunnelStartY = enemy.y;
        enemy.emergeX = emergeX;
        enemy.emergeY = emergeY;
        enemy.tunnelTotalTime = subDur;
        enemy.stateTimer = subDur;
        enemy.trailAccum = 0;

        particles?.spawnPattern("ground_wave_bg", enemy.x, enemy.y, "ember_amber", {
          scale: 0.75,
          prio: 3,
        });
        audio?.playBurrowDive?.();
      }
      return;
    }

    if (enemy.aiState === "submerged") {
      enemy.isSubmerged = true;
      enemy.stateTimer -= dt;
      const total = Math.max(0.1, enemy.tunnelTotalTime || cfg.submergeDuration || 1.15);
      const progress = Math.max(0, Math.min(1, 1 - enemy.stateTimer / total));
      enemy.x = enemy.tunnelStartX + (enemy.emergeX - enemy.tunnelStartX) * progress;
      enemy.y = enemy.tunnelStartY + (enemy.emergeY - enemy.tunnelStartY) * progress;

      enemy.trailAccum += dt;
      if (enemy.trailAccum >= 0.14) {
        enemy.trailAccum = 0;
        particles?.spawnPattern("ground_wave_bg", enemy.x, enemy.y, "ember_amber", {
          scale: 0.45,
          prio: 2,
        });
      }

      if (enemy.stateTimer <= 0) {
        enemy.x = enemy.emergeX;
        enemy.y = enemy.emergeY;
        enemy.aiState = "emerge_windup";
        enemy.stateTimer = cfg.emergeWindup || 0.8;
        audio?.playBurrowAlert?.();
      }
      return;
    }

    if (enemy.aiState === "emerge_windup") {
      enemy.isSubmerged = true;
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = "surface";
        enemy.isSubmerged = false;
        enemy.surfaceTimer = cfg.surfaceDuration || 2.4;
        enemy.emergeLungeTimer = cfg.emergeLungeDuration || 0.45;
        particles?.spawnPattern("shatter_shards", enemy.x, enemy.y, "ember_amber", {
          scale: 1.05,
          count: 6,
          prio: 5,
        });
        audio?.playBurrowEmerge?.();
      }
    }
  }

  updateShatterBombs(dt, particles = null, audio = null) {
    this.detonatedShatterBlasts.length = 0;
    const bombs = this.shatterBombs;
    for (let i = bombs.length - 1; i >= 0; i--) {
      const b = bombs[i];
      b.timer -= dt;
      if (b.timer > 0) continue;

      this.detonatedShatterBlasts.push(b);
      particles?.spawnPattern("shatter_shards", b.x, b.y, "ember_amber", {
        scale: 1.45,
        count: 10,
        prio: 5,
      });
      particles?.spawnBossThresholdPulse(b.x, b.y, 0.5, "ember_amber");
      particles?.triggerShake?.(2.4);
      audio?.playShatterBlast?.();
      bombs.splice(i, 1);
    }
  }

  update(dt, playerX, playerY, cols, rows, particles = null, audio = null, slowZones = null) {
    this.animTime += dt;
    if (dt > 1e-4) {
      const rawVx = Math.max(-25, Math.min(25, (playerX - this.lastPlayerX) / dt));
      const rawVy = Math.max(-25, Math.min(25, (playerY - this.lastPlayerY) / dt));
      this.playerVelX = this.playerVelX * 0.7 + rawVx * 0.3;
      this.playerVelY = this.playerVelY * 0.7 + rawVy * 0.3;
    }
    this.lastPlayerX = playerX;
    this.lastPlayerY = playerY;
    if (this.shooterGlobalCooldown > 0) {
      this.shooterGlobalCooldown = Math.max(0, this.shooterGlobalCooldown - dt);
    }
    if (this.cantorGlobalCooldown > 0) {
      this.cantorGlobalCooldown = Math.max(0, this.cantorGlobalCooldown - dt);
    }
    if (this.mirrorReflectGlobalCooldown > 0) {
      this.mirrorReflectGlobalCooldown = Math.max(0, this.mirrorReflectGlobalCooldown - dt);
    }
    let playerPullX = 0;
    let playerPullY = 0;

    const list = this.list;
    let activeRangedWindups = 0;
    let pendingUnlinkedTether = null;
    for (let i = 0; i < list.length; i++) {
      const unit = list[i];
      if ((unit.type === "shooter" || unit.type === "cantor") && unit.windupTimer > 0) {
        activeRangedWindups += 1;
      } else if (unit.type === "tether_pair" && !unit.partnerId && !unit.tetherBroken) {
        if (!pendingUnlinkedTether) {
          pendingUnlinkedTether = unit;
        } else {
          pendingUnlinkedTether.partnerId = unit.id;
          unit.partnerId = pendingUnlinkedTether.id;
          pendingUnlinkedTether.isPrimaryTether = true;
          unit.isPrimaryTether = false;
          pendingUnlinkedTether = null;
        }
      }
    }
    const activeR = this.activeRadius;
    const activeSafeSq = (activeR - 1e-6) * (activeR - 1e-6);

    for (let i = 0; i < list.length; i++) {
      const enemy = list[i];
      if (enemy.hitFlashTimer > 0) {
        enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      }
      if (enemy.spawnAnimTimer > 0) {
        enemy.spawnAnimTimer = Math.max(0, enemy.spawnAnimTimer - dt);
      }
      if (enemy.isBoss && enemy.dpsBucket > 0) {
        const vulnMult =
          enemy.aiState === "stunned" ? enemy.cfg?.shieldStunDamageMult ?? 1.5 : 1;
        const softRate =
          Math.max(1, enemy.maxHp || 1) * (ENEMY_CONFIG.bossDpsSoftCapRate || 0.068) * vulnMult;
        enemy.dpsBucket = Math.max(0, enemy.dpsBucket - softRate * dt);
      }
      if (enemy.slowTimer > 0) {
        enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
        if (enemy.slowTimer <= 0) {
          enemy.slowFactor = 0;
        }
      }
      if (enemy.hasteTimer > 0) {
        enemy.hasteTimer = Math.max(0, enemy.hasteTimer - dt);
        if (enemy.hasteTimer <= 0) {
          enemy.hasteBonus = 0;
        }
      }
      if (enemy.bogBoostTimer > 0) {
        enemy.bogBoostTimer = Math.max(0, enemy.bogBoostTimer - dt);
      }

      if (
        enemy.type === "shield_pylon" ||
        enemy.type === "jawbone_pillar" ||
        enemy.type === "sampo_pillar"
      ) {
        const owner = enemy.ownerBossId ? this.findBossById(enemy.ownerBossId) : null;
        if (owner) {
          const bdx = owner.x - enemy.x;
          const bdy = owner.y - enemy.y;
          const bDist = Math.hypot(bdx, bdy);
          const maxTether =
            enemy.type === "jawbone_pillar" || enemy.type === "sampo_pillar" ? 24.0 : 22.0;
          if (bDist > maxTether) {
            const pull = Math.min(bDist - maxTether, (owner.speed || 2.6) * 2.2 * dt);
            enemy.x += (bdx / bDist) * pull;
            enemy.y += (bdy / bDist) * pull;
          }
        }
        continue;
      }

      const dx = playerX - enemy.x;
      const dy = playerY - enemy.y;
      if (!enemy.isBoss && enemy.type !== "hex_cantor" && dx * dx + dy * dy > activeSafeSq) {
        if (Math.hypot(dx, dy) > activeR) continue;
      }

      const dist = Math.hypot(dx, dy);
      const speedMult = this.getSpeedMult(enemy);

      if (enemy.isBoss) {
        if (particles && enemy.hp > 0) {
          const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
          const mask = enemy.vfxThresholdsHit || 0;
          if (hpRatio <= 0.75 && !(mask & 1)) {
            enemy.vfxThresholdsHit = mask | 1;
            particles.spawnBossThresholdPulse(enemy.x, enemy.y, 0.75, enemy.vfxRamp || "ember_amber");
          } else if (hpRatio <= 0.5 && !(mask & 2)) {
            enemy.vfxThresholdsHit = mask | 2;
            particles.spawnBossThresholdPulse(enemy.x, enemy.y, 0.5, enemy.vfxRamp || "sakura_spark");
          } else if (hpRatio <= 0.25 && !(mask & 4)) {
            enemy.vfxThresholdsHit = mask | 4;
            particles.spawnBossThresholdPulse(enemy.x, enemy.y, 0.25, "bismuth_prism");
          }
        }
        const res = this.updateBoss(enemy, dt, dx, dy, dist, speedMult, particles, audio);
        if (res) {
          playerPullX += res.pullX;
          playerPullY += res.pullY;
        }
      } else if (enemy.type === "shooter") {
        if (this.updateShooter(enemy, dt, dx, dy, dist, speedMult, audio, activeRangedWindups)) {
          activeRangedWindups += 1;
          this.shooterGlobalCooldown = ENEMY_CONFIG.shooterStaggerCooldown ?? 0.38;
        }
      } else if (enemy.type === "charger") {
        this.updateCharger(enemy, dt, dx, dy, dist, speedMult, particles, audio);
      } else if (enemy.type === "cantor") {
        if (
          this.updateCantor(
            enemy,
            dt,
            dx,
            dy,
            dist,
            speedMult,
            activeRangedWindups,
            particles,
            audio
          )
        ) {
          activeRangedWindups += 1;
          this.cantorGlobalCooldown = ENEMY_CONFIG.cantorGlobalCooldown ?? 0.65;
          this.shooterGlobalCooldown = Math.max(
            this.shooterGlobalCooldown,
            ENEMY_CONFIG.shooterStaggerCooldown ?? 0.46
          );
        }
      } else if (enemy.type === "hex_cantor") {
        this.updateHexCantor(
          enemy,
          dt,
          dx,
          dy,
          dist,
          speedMult,
          playerX,
          playerY,
          particles,
          audio
        );
      } else if (enemy.type === "mirror_shell") {
        this.updateMirrorShell(enemy, dt, dx, dy, dist, speedMult);
      } else if (enemy.type === "tether_pair") {
        this.updateTetherPair(enemy, dt, dx, dy, dist, speedMult, particles, audio);
      } else if (enemy.type === "burrower") {
        this.updateBurrower(enemy, dt, dx, dy, dist, speedMult, playerX, playerY, particles, audio);
      } else if (enemy.type === "shatter_hulk" && dist > 0.001) {
        const unstableMult =
          enemy.hp <= enemy.maxHp * 0.5 ? enemy.cfg?.enrageSpeedMult || 1.38 : 1.0;
        enemy.x += (dx / dist) * enemy.speed * speedMult * unstableMult * dt;
        enemy.y += (dy / dist) * enemy.speed * speedMult * unstableMult * dt;
      } else if (dist > 0.001) {
        let mvX = dx / dist;
        let mvY = dy / dist;
        if (
          (enemy.type === "runner" || enemy.type === "shard" || enemy.type === "mire_leech") &&
          dist > 4.2 &&
          dist < 19.0
        ) {
          const lead = Math.min(0.48, dist / 24.0);
          const ldx = dx + this.playerVelX * lead;
          const ldy = dy + this.playerVelY * lead;
          const lDist = Math.hypot(ldx, ldy);
          if (lDist > 0.01) {
            const lx = ldx / lDist;
            const ly = ldy / lDist;
            const flankSign = (enemy.id & 1) === 0 ? 1 : -1;
            const flankW = Math.min(0.32, (dist - 4.2) * 0.045);
            const fx = lx - ly * flankSign * flankW;
            const fy = ly + lx * flankSign * flankW;
            const fLen = Math.hypot(fx, fy) || 1;
            mvX = fx / fLen;
            mvY = fy / fLen;
          }
        } else if (dist > 5.0 && dist < 24.0) {
          const lane = ((enemy.id % 5) - 2) * 0.17;
          if (lane !== 0) {
            const laneW = lane * Math.min(1, (dist - 5.0) / 6.0);
            const fx = mvX - mvY * laneW;
            const fy = mvY + mvX * laneW;
            const fLen = Math.hypot(fx, fy) || 1;
            mvX = fx / fLen;
            mvY = fy / fLen;
          }
        }
        enemy.x += mvX * enemy.speed * speedMult * dt;
        enemy.y += mvY * enemy.speed * speedMult * dt;
      }
    }

    this.applySeparation(dt, playerX, playerY);
    this.keepBossClearance();
    this.updateProjectiles(dt, playerX, playerY, slowZones);
    this.updateHazardRings(dt, playerX, playerY);
    this.updateHazardZones(dt, playerX, playerY, particles, audio);
    this.updateShatterBombs(dt, particles, audio);
    const obstaclePush = this.updateBossObstacles(dt, playerX, playerY, particles, audio);
    playerPullX += obstaclePush.x;
    playerPullY += obstaclePush.y;
    this.pruneDistantEnemies(playerX, playerY);

    this._updateResult.playerPullX = playerPullX;
    this._updateResult.playerPullY = playerPullY;
    return this._updateResult;
  }

  getIndicatorMinY(grid) {
    return Math.max(3, Math.min(Math.floor(grid.rows * 0.35), grid.hudTopRows || 3));
  }

  drawBossIndicator(grid, sx, sy, isBook2Plus = false) {
    const minY = this.getIndicatorMinY(grid);
    const maxY = grid.rows - 2;
    const minX = 1;
    const maxX = grid.cols - 2;

    if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return;

    const ix = Math.max(minX, Math.min(maxX, Math.round(sx)));
    const iy = Math.max(minY, Math.min(maxY, Math.round(sy)));

    const dx = sx - grid.cols / 2;
    const dy = sy - grid.rows / 2;
    let arrow = "▲";
    if (Math.abs(dx) > Math.abs(dy)) {
      arrow = dx > 0 ? "►" : "◄";
    } else {
      arrow = dy > 0 ? "▼" : "▲";
    }

    const color =
      Math.floor(this.animTime * 8) % 2 === 0
        ? PALETTE.dangerWarning
        : isBook2Plus
          ? PALETTE.goldBright
          : PALETTE.dangerOrange;

    grid.setCell(ix, iy, arrow, color, 9, PALETTE.bossBg, true);
  }

  drawPylonIndicator(grid, sx, sy) {
    const minY = this.getIndicatorMinY(grid);
    const maxY = grid.rows - 2;
    const minX = 1;
    const maxX = grid.cols - 2;

    if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return;

    const ix = Math.max(minX, Math.min(maxX, Math.round(sx)));
    const iy = Math.max(minY, Math.min(maxY, Math.round(sy)));
    const color =
      Math.floor(this.animTime * 8) % 2 === 0
        ? PALETTE.goldBright
        : PALETTE.dangerOrange;
    grid.setCell(ix, iy, "╫", color, 8, PALETTE.eliteBg, true);
  }

  drawBreakerPadIndicator(grid, sx, sy) {
    const minY = this.getIndicatorMinY(grid);
    const maxY = grid.rows - 2;
    const minX = 1;
    const maxX = grid.cols - 2;

    if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return;

    const ix = Math.max(minX, Math.min(maxX, Math.round(sx)));
    const iy = Math.max(minY, Math.min(maxY, Math.round(sy)));
    const color = Math.floor(this.animTime * 8) % 2 === 0 ? "#5eead4" : "#38bdf8";
    grid.setCell(ix, iy, "◈", color, 8, "#092036", true);
  }

  drawHexCantorIndicator(grid, sx, sy) {
    const minY = this.getIndicatorMinY(grid);
    const maxY = grid.rows - 2;
    const minX = 1;
    const maxX = grid.cols - 2;

    if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return;

    const ix = Math.max(minX, Math.min(maxX, Math.round(sx)));
    const iy = Math.max(minY, Math.min(maxY, Math.round(sy)));
    const color =
      Math.floor(this.animTime * 10) % 2 === 0
        ? PALETTE.goldBright
        : PALETTE.dangerWarning;
    grid.setCell(ix, iy, "§", color, 9, PALETTE.bossBg, true);
  }

  drawElkPillars(grid, centerX, centerY, camX, camY, cols, rows) {
    if (this.elkPillars.length === 0) return;
    let elkCharging = false;
    for (let i = 0; i < this.list.length; i++) {
      const e = this.list[i];
      if (
        e.isBoss &&
        e.bossArchetype === "elk" &&
        (e.aiState === "charge_windup" || e.aiState === "charging")
      ) {
        elkCharging = true;
        break;
      }
    }
    const fastBlink = Math.floor(this.animTime * 12) % 2 === 0;

    for (let i = 0; i < this.elkPillars.length; i++) {
      const p = this.elkPillars[i];
      const sx = centerX + (p.x - camX);
      const sy = centerY + (p.y - camY);
      if (sx < -2 || sx >= cols + 2 || sy < -2 || sy >= rows + 2) continue;

      if (p.state === "telegraph") {
        const ch = fastBlink ? "░" : "·";
        grid.setCell(sx, sy, ch, "#7cb3ff", 4);
        continue;
      }

      const bracketCol = elkCharging
        ? fastBlink
          ? PALETTE.goldBright
          : PALETTE.weaponSpark
        : "#7cb3ff";
      grid.setCell(sx - 1, sy, elkCharging ? "[" : ":", bracketCol, 5);
      grid.setCell(sx + 1, sy, elkCharging ? "]" : ":", bracketCol, 5);
      grid.setCell(sx, sy - 1, "─", bracketCol, 4);
      grid.setCell(sx, sy + 1, "─", bracketCol, 4);
      grid.setCell(
        sx,
        sy,
        "▓",
        elkCharging && fastBlink ? PALETTE.goldBright : "#a5b4fc",
        6,
        "#10173b",
        true
      );
    }
  }

  drawBreakerPads(grid, centerX, centerY, camX, camY, cols, rows) {
    if (this.breakerPads.length === 0) return;
    const tetherPhase = Math.floor(this.animTime * 10);
    const blink = Math.floor(this.animTime * 10) % 2 === 0;
    const slowBlink = Math.floor(this.animTime * 4) % 2 === 0;

    for (let i = 0; i < this.breakerPads.length; i++) {
      const pad = this.breakerPads[i];
      const sx = centerX + (pad.x - camX);
      const sy = centerY + (pad.y - camY);
      const owner = pad.ownerBossId ? this.findBossById(pad.ownerBossId) : null;
      const channeling = pad.progress > 0.02;

      if (owner) {
        const bx = centerX + (owner.x - camX);
        const by = centerY + (owner.y - camY);
        const tdx = bx - sx;
        const tdy = by - sy;
        const tSteps = Math.max(3, Math.ceil(Math.hypot(tdx, tdy)));
        for (let s = 1; s < tSteps; s++) {
          const frac = s / tSteps;
          const lx = sx + tdx * frac;
          const ly = sy + tdy * frac;
          if (lx < -1 || lx >= cols + 1 || ly < -1 || ly >= rows + 1) continue;
          const pulse = (((s - tetherPhase) % 3) + 3) % 3 === 0;
          if (channeling) {
            grid.setCell(
              lx,
              ly,
              pulse ? "✦" : "·",
              pulse ? PALETTE.goldBright : "#5eead4",
              4
            );
          } else {
            grid.setCell(lx, ly, pulse ? "◦" : "·", pulse ? "#e0f2fe" : "#38bdf8", 3);
          }
        }
      }

      if (sx >= -3 && sx < cols + 3 && sy >= -3 && sy < rows + 3) {
        const ringCol = channeling
          ? blink
            ? PALETTE.goldBright
            : "#5eead4"
          : blink
            ? "#5eead4"
            : "#38bdf8";
        const r = pad.radius || 1.85;
        const rCeil = Math.ceil(r);
        const rSq = r * r;
        for (let oy = -rCeil; oy <= rCeil; oy++) {
          const gy = Math.round(sy + oy);
          if (gy < 0 || gy >= rows) continue;
          for (let ox = -rCeil; ox <= rCeil; ox++) {
            if (ox * ox + oy * oy > rSq) continue;
            const gx = Math.round(sx + ox);
            if (gx < 0 || gx >= cols) continue;
            grid.setBg(gx, gy, "#092036", 2);
          }
        }

        const steps = 16;
        for (let s = 0; s < steps; s++) {
          const a = (s / steps) * Math.PI * 2;
          const ch = channeling
            ? pad.progress >= 0.5
              ? "▓"
              : "▒"
            : s % 2 === 0
              ? "○"
              : "·";
          grid.setCell(sx + Math.cos(a) * r, sy + Math.sin(a) * r, ch, ringCol, 4);
        }

        const coreCh = channeling
          ? pad.progress >= 0.5
            ? "✦"
            : "◈"
          : slowBlink
            ? "◎"
            : "◌";
        const coreCol = channeling ? PALETTE.goldBright : "#5eead4";
        if (channeling) {
          grid.setCell(sx - 1, sy, "[", PALETTE.goldBright, 4);
          grid.setCell(sx + 1, sy, "]", PALETTE.goldBright, 4);
        }
        grid.setCell(sx, sy, coreCh, coreCol, 5, "#092036", true);
      }

      this.drawBreakerPadIndicator(grid, sx, sy);
    }
  }

  drawLoomBeams(grid, centerX, centerY, camX, camY, cols, rows, warnColor) {
    const segs = this.getActiveLoomBeams();
    if (segs.length === 0) return;
    const beamPhase = Math.floor(this.animTime * 16);

    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const ax = centerX + (seg.x1 - camX);
      const ay = centerY + (seg.y1 - camY);
      const bx = centerX + (seg.x2 - camX);
      const by = centerY + (seg.y2 - camY);
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy);
      const steps = Math.max(6, Math.ceil(len * 1.35));
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);
      const lineCh =
        absDx > absDy * 2.0
          ? "═"
          : absDy > absDx * 2.0
            ? "║"
            : dx * dy >= 0
              ? "╲"
              : "╱";

      for (let s = 2; s <= steps; s++) {
        const frac = s / steps;
        const lx = ax + dx * frac;
        const ly = ay + dy * frac;
        if (lx < -1 || lx >= cols + 1 || ly < -1 || ly >= rows + 1) continue;
        const pulse = (s + beamPhase) % 3;
        const ch = pulse === 0 ? "▓" : pulse === 1 ? lineCh : "✦";
        const col = pulse === 2 ? PALETTE.goldBright : warnColor;
        grid.setCell(lx, ly, ch, col, 7, PALETTE.hazardZoneHotBg, true);
      }
    }
  }

  drawForgeTethers(grid, centerX, centerY, camX, camY, cols, rows, warnColor) {
    const beamPhase = Math.floor(this.animTime * 16);
    for (let i = 0; i < this.list.length; i++) {
      const a = this.list[i];
      if (!a.isBoss || a.bossArchetype !== "forge_twin" || !a.isPrimaryTwin || !a.partnerId) {
        continue;
      }
      if (a.aiState !== "tether_windup" && a.aiState !== "tether_active") continue;
      const b = this.findBossById(a.partnerId);
      if (!b || (b.aiState !== "tether_windup" && b.aiState !== "tether_active")) continue;

      const ax = centerX + (a.x - camX);
      const ay = centerY + (a.y - camY);
      const bx = centerX + (b.x - camX);
      const by = centerY + (b.y - camY);
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy);
      const steps = Math.max(4, Math.ceil(len * 1.4));
      const isActive = a.aiState === "tether_active" && b.aiState === "tether_active";
      const horiz = Math.abs(dx) >= Math.abs(dy);

      for (let s = 2; s < steps - 1; s++) {
        const frac = s / steps;
        const lx = ax + dx * frac;
        const ly = ay + dy * frac;
        if (lx < -1 || lx >= cols + 1 || ly < -1 || ly >= rows + 1) continue;
        if (isActive) {
          const pulse = (s + beamPhase) % 3;
          const ch = pulse === 0 ? "▓" : pulse === 1 ? (horiz ? "═" : "║") : "✦";
          const col = pulse === 2 ? PALETTE.goldBright : warnColor;
          grid.setCell(lx, ly, ch, col, 7, PALETTE.hazardZoneHotBg, true);
        } else {
          const ch = (s + beamPhase) % 3 === 0 ? "!" : "·";
          grid.setCell(lx, ly, ch, warnColor, 5);
        }
      }
    }
  }

  drawShatterBombs(grid, centerX, centerY, camX, camY, cols, rows, warnColor, isBook2Plus = false) {
    const bombs = this.shatterBombs;
    if (bombs.length === 0) return;
    const fastBlink = Math.floor(this.animTime * 14) % 2 === 0;

    for (let i = 0; i < bombs.length; i++) {
      const b = bombs[i];
      const bx = centerX + (b.x - camX);
      const by = centerY + (b.y - camY);
      const r = b.radius || 4.8;
      const rCeil = Math.ceil(r);
      if (
        bx + rCeil < -1 ||
        bx - rCeil > cols + 1 ||
        by + rCeil < -1 ||
        by - rCeil > rows + 1
      ) {
        continue;
      }

      const hot = b.timer <= 0.45;
      const bg = hot ? PALETTE.hazardZoneHotBg : PALETTE.hazardZoneBg;
      const rSq = r * r;
      for (let oy = -rCeil; oy <= rCeil; oy++) {
        const sy = Math.round(by + oy);
        if (sy < 0 || sy >= rows) continue;
        const oySq = oy * oy;
        for (let ox = -rCeil; ox <= rCeil; ox++) {
          if (ox * ox + oySq > rSq) continue;
          const sx = Math.round(bx + ox);
          if (sx < 0 || sx >= cols) continue;
          grid.setBg(sx, sy, bg, 4);
        }
      }

      const steps = Math.max(18, Math.ceil(2 * Math.PI * r * 1.9));
      const rimCol = hot
        ? warnColor
        : isBook2Plus
          ? fastBlink
            ? PALETTE.goldBright
            : PALETTE.dangerWarning
          : PALETTE.dangerOrange;
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const ch = hot ? (s % 2 === 0 ? "▓" : "!") : s % 2 === 0 ? "▒" : "○";
        grid.setCell(bx + Math.cos(a) * r, by + Math.sin(a) * r, ch, rimCol, 5);
      }

      const coreCh = b.timer <= 0.4 ? "!" : b.timer <= 0.8 ? "▒" : "▓";
      const coreCol = hot && fastBlink ? PALETTE.goldBright : warnColor;
      grid.setCell(bx, by, coreCh, coreCol, 7, PALETTE.hazardZoneHotBg, true);
    }
  }

  drawPairTethers(grid, centerX, centerY, camX, camY, cols, rows, warnColor) {
    const segs = this.getActivePairTetherSegments();
    if (segs.length === 0) return;
    const phase = Math.floor(this.animTime * 14);

    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const ax = centerX + (seg.x1 - camX);
      const ay = centerY + (seg.y1 - camY);
      const bx = centerX + (seg.x2 - camX);
      const by = centerY + (seg.y2 - camY);
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy);
      if (len < 1.2) continue;
      const steps = Math.max(3, Math.ceil(len * 1.35));
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);
      const lineCh =
        absDx > absDy * 2.0
          ? "─"
          : absDy > absDx * 2.0
            ? "│"
            : dx * dy >= 0
              ? "╲"
              : "╱";

      for (let s = 1; s < steps; s++) {
        const frac = s / steps;
        const lx = ax + dx * frac;
        const ly = ay + dy * frac;
        if (lx < -1 || lx >= cols + 1 || ly < -1 || ly >= rows + 1) continue;
        const mod = (s + phase) % 4;
        const ch = mod === 0 ? "✦" : lineCh;
        const col = mod === 0 ? PALETTE.goldBright : PALETTE.dangerWarning;
        const bg = mod === 0 ? PALETTE.hazardZoneBg : null;
        grid.setCell(lx, ly, ch, col, 6, bg, mod === 0);
      }
    }
  }

  drawShoalIndicator(grid, sx, sy) {
    const minY = this.getIndicatorMinY(grid);
    const maxY = grid.rows - 2;
    const minX = 1;
    const maxX = grid.cols - 2;
    if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return;

    const ix = Math.max(minX, Math.min(maxX, Math.round(sx)));
    const iy = Math.max(minY, Math.min(maxY, Math.round(sy)));
    const color = Math.floor(this.animTime * 10) % 2 === 0 ? "#ffffff" : "#e879f9";
    grid.setCell(ix, iy, "◆", color, 8, "#230b38", true);
  }

  drawJawPillarIndicator(grid, sx, sy) {
    const minY = this.getIndicatorMinY(grid);
    const maxY = grid.rows - 2;
    const minX = 1;
    const maxX = grid.cols - 2;
    if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return;

    const ix = Math.max(minX, Math.min(maxX, Math.round(sx)));
    const iy = Math.max(minY, Math.min(maxY, Math.round(sy)));
    const color =
      Math.floor(this.animTime * 8) % 2 === 0 ? PALETTE.goldBright : PALETTE.dangerOrange;
    grid.setCell(ix, iy, "╥", color, 8, PALETTE.eliteBg, true);
  }

  drawSwanCurrent(grid, camX, camY, cols, rows) {
    const cur = this.swanCurrent;
    if (!cur || !cur.active) return;

    const warming = cur.warnTimer > 0;
    const ang = warming ? cur.nextAngle : cur.angle;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    let ch = "~";
    if (Math.abs(cosA) >= Math.abs(sinA) * 1.5) {
      ch = cosA >= 0 ? "»" : "«";
    } else if (Math.abs(sinA) >= Math.abs(cosA) * 1.5) {
      ch = sinA >= 0 ? "v" : "^";
    } else {
      ch = cosA * sinA >= 0 ? "\\" : "/";
    }

    const col = warming
      ? Math.floor(this.animTime * 12) % 2 === 0
        ? PALETTE.goldBright
        : "#5eead4"
      : "#0e7490";
    const step = 5;
    const drift = this.animTime * (cur.speed || 5.2);
    const ox = drift * cosA;
    const oy = drift * sinA;
    const centerX = Math.floor(cols / 2);
    const centerY = Math.floor(rows / 2);
    const minWx = Math.floor((camX - centerX - ox) / step) * step;
    const maxWx = camX + centerX - ox + step;
    const minWy = Math.floor((camY - centerY - oy) / step) * step;
    const maxWy = camY + centerY - oy + step;

    for (let wy = minWy; wy <= maxWy; wy += step) {
      for (let wx = minWx; wx <= maxWx; wx += step) {
        const sx = centerX + (wx + ox - camX);
        const sy = centerY + (wy + oy - camY);
        if (sx < 1 || sx >= cols - 1 || sy < 2 || sy >= rows - 1) continue;
        grid.setCell(sx, sy, ch, col, 2);
      }
    }
  }

  drawSwanShoals(grid, centerX, centerY, camX, camY, cols, rows) {
    if (this.swanShoals.length === 0) return;
    const blink = Math.floor(this.animTime * 10) % 2 === 0;

    for (let i = 0; i < this.swanShoals.length; i++) {
      const shoal = this.swanShoals[i];
      const sx = centerX + (shoal.x - camX);
      const sy = centerY + (shoal.y - camY);
      const r = shoal.radius || 2.35;
      const rCeil = Math.ceil(r);

      if (
        sx + rCeil >= -2 &&
        sx - rCeil <= cols + 2 &&
        sy + rCeil >= -2 &&
        sy - rCeil <= rows + 2
      ) {
        const bg = "#230b38";
        const rSq = r * r;
        for (let oy = -rCeil; oy <= rCeil; oy++) {
          const gy = Math.round(sy + oy);
          if (gy < 0 || gy >= rows) continue;
          for (let ox = -rCeil; ox <= rCeil; ox++) {
            if (ox * ox + oy * oy > rSq) continue;
            const gx = Math.round(sx + ox);
            if (gx < 0 || gx >= cols) continue;
            grid.setBg(gx, gy, bg, 2);
            if ((Math.abs(ox) + Math.abs(oy)) % 2 === 0) {
              const fillCh = shoal.revealed ? "·" : "░";
              const fillCol = shoal.revealed ? "#e879f9" : "#c084fc";
              grid.setCell(gx, gy, fillCh, fillCol, 3);
            }
          }
        }

        const steps = 16;
        const cornerCol = blink ? "#ffffff" : "#e879f9";
        const rimCol = shoal.revealed ? "#ffffff" : blink ? "#e879f9" : "#c084fc";
        for (let s = 0; s < steps; s++) {
          const a = (s / steps) * Math.PI * 2;
          const isCardinal = s % 4 === 0;
          const isDiag = s % 4 === 2;
          const ch = isCardinal ? "◆" : isDiag ? "◇" : "·";
          grid.setCell(
            sx + Math.cos(a) * r,
            sy + Math.sin(a) * r,
            ch,
            isCardinal ? cornerCol : rimCol,
            4,
            isCardinal ? bg : null,
            isCardinal
          );
        }
        grid.setCell(sx - 1, sy, "[", rimCol, 5, bg, true);
        grid.setCell(sx + 1, sy, "]", rimCol, 5, bg, true);
        grid.setCell(
          sx,
          sy,
          shoal.revealed ? "✦" : "◆",
          blink ? "#ffffff" : "#e879f9",
          5,
          bg,
          true
        );
      }

      this.drawShoalIndicator(grid, sx, sy);
    }
  }

  drawPikePools(grid, centerX, centerY, camX, camY, cols, rows) {
    if (this.pikePools.length === 0) return;
    const phase = Math.floor(this.animTime * 4);

    for (let i = 0; i < this.pikePools.length; i++) {
      const pool = this.pikePools[i];
      const sx = centerX + (pool.x - camX);
      const sy = centerY + (pool.y - camY);
      const r = pool.radius || 1.6;
      const rCeil = Math.ceil(r);
      if (
        sx + rCeil < -1 ||
        sx - rCeil > cols + 1 ||
        sy + rCeil < -1 ||
        sy - rCeil > rows + 1
      ) {
        continue;
      }

      const rSq = r * r;
      for (let oy = -rCeil; oy <= rCeil; oy++) {
        const gy = Math.round(sy + oy);
        if (gy < 0 || gy >= rows) continue;
        const oySq = oy * oy;
        for (let ox = -rCeil; ox <= rCeil; ox++) {
          if (ox * ox + oySq > rSq) continue;
          const gx = Math.round(sx + ox);
          if (gx < 0 || gx >= cols) continue;
          grid.setBg(gx, gy, "#162908", 2);
          if ((Math.abs(ox * 3 + oy * 5 + phase) % 7) === 0) {
            grid.setCell(gx, gy, "~", PALETTE.weaponAcidDim, 2);
          }
        }
      }

      const steps = Math.max(14, Math.ceil(2 * Math.PI * r * 1.55));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const ch = (s + phase) % 3 === 0 ? "≈" : "~";
        grid.setCell(
          sx + Math.cos(a) * r,
          sy + Math.sin(a) * r,
          ch,
          s % 2 === 0 ? PALETTE.weaponAcid : PALETTE.weaponAcidDim,
          2
        );
      }
    }
  }

  drawSampoTileIndicator(grid, sx, sy) {
    const minY = this.getIndicatorMinY(grid);
    const maxY = grid.rows - 2;
    const minX = 1;
    const maxX = grid.cols - 2;
    if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return;

    const ix = Math.max(minX, Math.min(maxX, Math.round(sx)));
    const iy = Math.max(minY, Math.min(maxY, Math.round(sy)));
    const color = Math.floor(this.animTime * 10) % 2 === 0 ? PALETTE.goldBright : "#5eead4";
    grid.setCell(ix, iy, "♪", color, 9, PALETTE.chestBg, true);
  }

  drawSampoSectors(grid, centerX, centerY, camX, camY, cols, rows, warnColor) {
    if (this.sampoSectors.length === 0) return;
    const blink = Math.floor(this.animTime * 14) % 2 === 0;

    for (let i = 0; i < this.sampoSectors.length; i++) {
      const sec = this.sampoSectors[i];
      const owner = sec.ownerBossId ? this.findBossById(sec.ownerBossId) : null;
      if (!owner || owner.aiState === "stunned") continue;
      const bx = centerX + (owner.x - camX);
      const by = centerY + (owner.y - camY);
      const maxR = sec.radius || 22.0;
      const isActive = sec.state === "active";

      for (let k = 0; k < sec.sectorCount; k++) {
        const armA = sec.angle + (k * Math.PI * 2) / sec.sectorCount;
        const edgeAngles = [armA - sec.halfWidth, armA + sec.halfWidth];

        // Reunaviivat
        for (let ei = 0; ei < edgeAngles.length; ei++) {
          const ea = edgeAngles[ei];
          const cosE = Math.cos(ea);
          const sinE = Math.sin(ea);
          for (let r = 2.6; r <= maxR; r += 1.35) {
            const gx = Math.round(bx + cosE * r);
            const gy = Math.round(by + sinE * r);
            if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) continue;
            if (isActive) {
              grid.setCell(gx, gy, blink ? "▓" : "▒", warnColor, 5, PALETTE.hazardZoneHotBg, true);
            } else {
              const ch = Math.floor(r) % 3 === 0 ? "!" : "·";
              grid.setCell(gx, gy, ch, warnColor, 4, PALETTE.hazardZoneBg, false);
            }
          }
        }

        // Aktiivisen sektorin täyttö & ulkokaari
        if (isActive) {
          const rayCount = 3;
          for (let ri = 0; ri < rayCount; ri++) {
            const frac = (ri + 1) / (rayCount + 1);
            const ra = armA - sec.halfWidth + sec.halfWidth * 2 * frac;
            const cosR = Math.cos(ra);
            const sinR = Math.sin(ra);
            for (let r = 3.2; r <= maxR; r += 1.8) {
              const gx = Math.round(bx + cosR * r);
              const gy = Math.round(by + sinR * r);
              if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) continue;
              grid.setBg(gx, gy, PALETTE.hazardZoneBg, 3);
              if ((Math.floor(r) + ri) % 2 === 0) {
                grid.setCell(gx, gy, "░", PALETTE.dangerOrange, 4);
              }
            }
          }
        }
      }
    }
  }

  drawSampoPillarTethers(grid, centerX, centerY, camX, camY, cols, rows, warnColor) {
    const segs = this.getActiveSampoPillarSegments();
    if (segs.length === 0) return;
    const phase = Math.floor(this.animTime * 14);

    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const ax = centerX + (seg.x1 - camX);
      const ay = centerY + (seg.y1 - camY);
      const bx = centerX + (seg.x2 - camX);
      const by = centerY + (seg.y2 - camY);
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy);
      if (len < 1.5) continue;
      const steps = Math.max(4, Math.ceil(len * 1.3));
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);
      const lineCh =
        absDx > absDy * 2.0
          ? "═"
          : absDy > absDx * 2.0
            ? "║"
            : dx * dy >= 0
              ? "╲"
              : "╱";

      for (let s = 2; s < steps - 1; s++) {
        const frac = s / steps;
        const lx = ax + dx * frac;
        const ly = ay + dy * frac;
        if (lx < -1 || lx >= cols + 1 || ly < -1 || ly >= rows + 1) continue;
        const pulse = (s + phase) % 3;
        const ch = pulse === 0 ? "✦" : lineCh;
        const col = pulse === 0 ? PALETTE.goldBright : warnColor;
        grid.setCell(lx, ly, ch, col, 6, PALETTE.hazardZoneHotBg, true);
      }
    }
  }

  drawSampoTiles(grid, centerX, centerY, camX, camY, cols, rows) {
    if (this.sampoTiles.length === 0) return;
    const blink = Math.floor(this.animTime * 10) % 2 === 0;

    for (let i = 0; i < this.sampoTiles.length; i++) {
      const tile = this.sampoTiles[i];
      const sx = centerX + (tile.x - camX);
      const sy = centerY + (tile.y - camY);
      const r = tile.radius || 2.35;
      const rCeil = Math.ceil(r);

      if (
        sx + rCeil >= -2 &&
        sx - rCeil <= cols + 2 &&
        sy + rCeil >= -2 &&
        sy - rCeil <= rows + 2
      ) {
        const charging = tile.progress > 0.02;
        const bg = charging ? "#1b1033" : PALETTE.chestBg;
        const rSq = r * r;
        for (let oy = -rCeil; oy <= rCeil; oy++) {
          const gy = Math.round(sy + oy);
          if (gy < 0 || gy >= rows) continue;
          for (let ox = -rCeil; ox <= rCeil; ox++) {
            if (ox * ox + oy * oy > rSq) continue;
            const gx = Math.round(sx + ox);
            if (gx < 0 || gx >= cols) continue;
            grid.setBg(gx, gy, bg, 3);
          }
        }

        const steps = 16;
        const ringCol = charging
          ? blink
            ? "#ffffff"
            : "#5eead4"
          : blink
            ? PALETTE.goldBright
            : PALETTE.gold;
        for (let s = 0; s < steps; s++) {
          const a = (s / steps) * Math.PI * 2;
          const ch = charging
            ? tile.progress >= 0.5
              ? "▓"
              : "▒"
            : s % 2 === 0
              ? "○"
              : "✦";
          grid.setCell(sx + Math.cos(a) * r, sy + Math.sin(a) * r, ch, ringCol, 5);
        }

        grid.setCell(sx - 1, sy, "[", ringCol, 6, bg, true);
        grid.setCell(sx, sy, "♪", charging ? "#ffffff" : PALETTE.goldBright, 6, bg, true);
        grid.setCell(sx + 1, sy, String(tile.step || 1), "#5eead4", 6, bg, true);
      }

      this.drawSampoTileIndicator(grid, sx, sy);
    }
  }

  drawWarningLine(grid, sx, sy, dirX, dirY, startStep, endStep, color, isBook2Plus = false) {
    const phase = Math.floor(this.animTime * 14);
    for (let step = startStep; step <= endStep; step++) {
      const lx = sx + dirX * step;
      const ly = sy + dirY * step;
      const mod = (((step - phase) % 3) + 3) % 3;
      if (isBook2Plus) {
        if (mod === 0) {
          grid.setCell(lx, ly, "!", color, 5, PALETTE.hazardZoneHotBg, true);
        } else if (mod === 1) {
          grid.setCell(lx, ly, "·", PALETTE.goldBright, 5, PALETTE.hazardZoneBg, false);
        } else {
          grid.setCell(lx, ly, "░", PALETTE.dangerWarning, 5, PALETTE.hazardZoneBg, false);
        }
      } else {
        const ch = mod === 0 ? "!" : mod === 1 ? "·" : "░";
        grid.setCell(lx, ly, ch, color, 5);
      }
    }
  }

  draw(grid, camX, camY, visualBook = 1) {
    const cols = grid.cols;
    const rows = grid.rows;
    const centerX = Math.floor(cols / 2);
    const centerY = Math.floor(rows / 2);
    const isBook2Plus = visualBook >= 2;
    const warnColor = isBook2Plus
      ? Math.floor(this.animTime * 14) % 2 === 0
        ? PALETTE.goldBright
        : PALETTE.dangerWarning
      : Math.floor(this.animTime * 16) % 2 === 0
        ? PALETTE.dangerWarning
        : PALETTE.dangerOrange;

    // 1. Laajenevat aukolliset vaararenkaat (Ydinkolossi)
    for (const r of this.hazardRings) {
      const rx = centerX + (r.x - camX);
      const ry = centerY + (r.y - camY);
      if (
        rx + r.radius < -2 ||
        rx - r.radius > cols + 2 ||
        ry + r.radius < -2 ||
        ry - r.radius > rows + 2
      ) {
        continue;
      }

      const steps = Math.max(24, Math.ceil(2 * Math.PI * r.radius * 2.2));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        if (Math.abs(normalizeAngleDiff(a, r.gapAngle)) <= r.gapHalfAngle) {
          continue;
        }
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const ch = s % 2 === 0 ? "▓" : "▒";
        grid.setCell(
          rx + cosA * r.radius,
          ry + sinA * r.radius,
          ch,
          warnColor,
          7,
          PALETTE.hazardZoneHotBg,
          true
        );

        if (r.radius > 2.6 && s % 2 === 0) {
          const ir = r.radius - 1.0;
          grid.setCell(rx + cosA * ir, ry + sinA * ir, "░", PALETTE.dangerRed, 5);
        }
      }
    }

    // 1b. Maavaaravyöhykkeet (Cantor Sigil & Mire-Leech Ichor Pulse, prio 5 vihollisten alla)
    for (let zi = 0; zi < this.hazardZones.length; zi++) {
      const z = this.hazardZones[zi];
      const zx = centerX + (z.x - camX);
      const zy = centerY + (z.y - camY);
      const rCeil = Math.ceil(z.radius);
      if (
        zx + rCeil < -1 ||
        zx - rCeil > cols + 1 ||
        zy + rCeil < -1 ||
        zy - rCeil > rows + 1
      ) {
        continue;
      }
      const hot = z.timer <= Math.min(0.42, z.maxTimer * 0.4);
      const bg = hot ? PALETTE.hazardZoneHotBg : PALETTE.hazardZoneBg;
      const rSq = z.radius * z.radius;
      for (let oy = -rCeil; oy <= rCeil; oy++) {
        const sy = Math.round(zy + oy);
        if (sy < 0 || sy >= rows) continue;
        const oySq = oy * oy;
        for (let ox = -rCeil; ox <= rCeil; ox++) {
          if (ox * ox + oySq > rSq) continue;
          const sx = Math.round(zx + ox);
          if (sx < 0 || sx >= cols) continue;
          grid.setBg(sx, sy, bg, 4);
        }
      }

      const steps = Math.max(14, Math.ceil(2 * Math.PI * z.radius * 1.8));
      const rimCol = hot
        ? warnColor
        : isBook2Plus
          ? Math.floor(this.animTime * 8) % 2 === 0
            ? PALETTE.goldBright
            : PALETTE.dangerWarning
          : PALETTE.dangerOrange;
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const ch = hot ? (s % 2 === 0 ? "!" : "▓") : s % 2 === 0 ? "▒" : "·";
        grid.setCell(zx + Math.cos(a) * z.radius, zy + Math.sin(a) * z.radius, ch, rimCol, 5);
      }
      const zoneGlyph = hot ? "!" : z.kind === "ichor_burst" ? "¤" : "§";
      if (isBook2Plus) {
        grid.setCell(zx, zy, zoneGlyph, warnColor, 5, bg, true);
      } else {
        grid.setCell(zx, zy, zoneGlyph, warnColor, 5);
      }
    }

    // 1c. Book II & III ruudukkomekaniikat (Tuoni-virtaus, suoaltaat, särkät, pilarit, Breaker Pads, Loom Beams, Tetherit, Shatter Bombs)
    this.drawSwanCurrent(grid, camX, camY, cols, rows);
    this.drawPikePools(grid, centerX, centerY, camX, camY, cols, rows);
    this.drawSwanShoals(grid, centerX, centerY, camX, camY, cols, rows);
    this.drawElkPillars(grid, centerX, centerY, camX, camY, cols, rows);
    this.drawBreakerPads(grid, centerX, centerY, camX, camY, cols, rows);
    this.drawLoomBeams(grid, centerX, centerY, camX, camY, cols, rows, warnColor);
    this.drawForgeTethers(grid, centerX, centerY, camX, camY, cols, rows, warnColor);
    this.drawShatterBombs(grid, centerX, centerY, camX, camY, cols, rows, warnColor, isBook2Plus);
    this.drawPairTethers(grid, centerX, centerY, camX, camY, cols, rows, warnColor);
    this.drawSampoSectors(grid, centerX, centerY, camX, camY, cols, rows, warnColor);
    this.drawSampoPillarTethers(grid, centerX, centerY, camX, camY, cols, rows, warnColor);
    this.drawSampoTiles(grid, centerX, centerY, camX, camY, cols, rows);

    // 2. Viholliset ja telegrafointivaroitukset (viewport culling tavallisille vihollisille)
    const list = this.list;
    const tetherPhase = Math.floor(this.animTime * 10);
    const nt = ENEMY_CONFIG.nearThreat;
    const ntEnabled = Boolean(nt && nt.enabled);
    const innerR = nt?.innerRadius ?? 4.8;
    const outerR = nt?.outerRadius ?? 7.5;
    const innerRSq = innerR > 0 ? innerR * innerR : -1;
    const outerRSq = outerR > innerR ? outerR * outerR : innerRSq;
    const innerPrio = Math.min(8, Math.max(6, nt?.innerPrio ?? 8));
    const outerPrio = Math.min(8, Math.max(6, nt?.outerPrio ?? 7));
    const px = this.lastPlayerX;
    const py = this.lastPlayerY;

    for (let i = 0; i < list.length; i++) {
      const enemy = list[i];
      const sx = centerX + (enemy.x - camX);
      const sy = centerY + (enemy.y - camY);

      if (enemy.type === "shield_pylon") {
        const owner = enemy.ownerBossId ? this.findBossById(enemy.ownerBossId) : null;
        if (owner) {
          const bx = centerX + (owner.x - camX);
          const by = centerY + (owner.y - camY);
          const tdx = bx - sx;
          const tdy = by - sy;
          const tLen = Math.hypot(tdx, tdy);
          const tSteps = Math.max(3, Math.ceil(tLen));
          for (let s = 1; s < tSteps; s++) {
            const frac = s / tSteps;
            const lx = sx + tdx * frac;
            const ly = sy + tdy * frac;
            if (lx < -1 || lx >= cols + 1 || ly < -1 || ly >= rows + 1) continue;
            const pulse = (((s - tetherPhase) % 3) + 3) % 3 === 0;
            grid.setCell(
              lx,
              ly,
              pulse ? "◦" : "·",
              pulse ? PALETTE.goldBright : PALETTE.dangerOrange,
              3
            );
          }
        }
        const pylonColor = this.getEnemyColor(enemy);
        if (sx >= -2 && sx < cols + 2 && sy >= -2 && sy < rows + 2) {
          const sparkColor =
            Math.floor(this.animTime * 6) % 2 === 0
              ? PALETTE.goldBright
              : PALETTE.dangerOrange;
          grid.setCell(sx - 1, sy, ":", sparkColor, 5);
          grid.setCell(sx + 1, sy, ":", sparkColor, 5);
          grid.setCell(sx, sy, enemy.ch || "╫", pylonColor, 7, PALETTE.eliteBg, true);
        }
        this.drawPylonIndicator(grid, sx, sy);
        continue;
      }

      if (enemy.type === "jawbone_pillar") {
        const owner = enemy.ownerBossId ? this.findBossById(enemy.ownerBossId) : null;
        const pikeCharging =
          owner &&
          (owner.aiState === "charge_windup" || owner.aiState === "charging");
        if (owner && owner.shieldActive) {
          const bx = centerX + (owner.x - camX);
          const by = centerY + (owner.y - camY);
          const tdx = bx - sx;
          const tdy = by - sy;
          const tSteps = Math.max(3, Math.ceil(Math.hypot(tdx, tdy)));
          for (let s = 1; s < tSteps; s++) {
            const frac = s / tSteps;
            const lx = sx + tdx * frac;
            const ly = sy + tdy * frac;
            if (lx < -1 || lx >= cols + 1 || ly < -1 || ly >= rows + 1) continue;
            const pulse = (((s - tetherPhase) % 3) + 3) % 3 === 0;
            grid.setCell(
              lx,
              ly,
              pulse ? "◦" : "·",
              pulse ? PALETTE.goldBright : PALETTE.weaponAcid,
              3
            );
          }
        }
        const jawColor = this.getEnemyColor(enemy);
        if (sx >= -2 && sx < cols + 2 && sy >= -2 && sy < rows + 2) {
          const fastBlink = Math.floor(this.animTime * 12) % 2 === 0;
          const sideCol = pikeCharging
            ? fastBlink
              ? PALETTE.goldBright
              : PALETTE.weaponSpark
            : PALETTE.dangerOrange;
          grid.setCell(sx - 1, sy, pikeCharging ? "[" : ":", sideCol, 5);
          grid.setCell(sx + 1, sy, pikeCharging ? "]" : ":", sideCol, 5);
          grid.setCell(sx, sy, enemy.ch || "╥", jawColor, 7, PALETTE.eliteBg, true);
        }
        this.drawJawPillarIndicator(grid, sx, sy);
        continue;
      }

      if (enemy.type === "sampo_pillar") {
        const sampoPillarCol = this.getEnemyColor(enemy);
        if (sx >= -2 && sx < cols + 2 && sy >= -2 && sy < rows + 2) {
          const sparkCol =
            Math.floor(this.animTime * 8) % 2 === 0
              ? PALETTE.goldBright
              : PALETTE.dangerOrange;
          grid.setCell(sx - 1, sy, "[", sparkCol, 5);
          grid.setCell(sx + 1, sy, "]", sparkCol, 5);
          grid.setCell(sx, sy, enemy.ch || "╫", sampoPillarCol, 7, PALETTE.eliteBg, true);
        }
        this.drawPylonIndicator(grid, sx, sy);
        continue;
      }

      if (enemy.type === "hex_cantor") {
        const pxS = centerX + (this.lastPlayerX - camX);
        const pyS = centerY + (this.lastPlayerY - camY);
        const tdx = pxS - sx;
        const tdy = pyS - sy;
        const tSteps = Math.max(4, Math.ceil(Math.hypot(tdx, tdy)));
        for (let s = 2; s < tSteps - 1; s += 2) {
          const frac = s / tSteps;
          const lx = sx + tdx * frac;
          const ly = sy + tdy * frac;
          if (lx < -1 || lx >= cols + 1 || ly < -1 || ly >= rows + 1) continue;
          const pulse = (((s - tetherPhase) % 6) + 6) % 6 === 0;
          grid.setCell(
            lx,
            ly,
            pulse ? "§" : "·",
            pulse ? PALETTE.dangerWarning : PALETTE.dangerCrimson,
            3
          );
        }
        this.drawHexCantorIndicator(grid, sx, sy);
        if (sx < -3 || sx >= cols + 3 || sy < -3 || sy >= rows + 3) {
          continue;
        }
      } else if (!enemy.isBoss) {
        const pad = enemy.type === "charger" && enemy.aiState === "charge_windup" ? 8 : 3;
        if (sx < -pad || sx >= cols + pad || sy < -pad || sy >= rows + pad) {
          continue;
        }
      }

      const color = this.getEnemyColor(enemy, isBook2Plus);

      if (enemy.type === "charger" && enemy.aiState === "charge_windup") {
        this.drawWarningLine(grid, sx, sy, enemy.chargeDirX, enemy.chargeDirY, 1, 6, warnColor, isBook2Plus);
      }

      if (enemy.isBoss) {
        if (enemy.aiState === "charge_windup") {
          const lineLen = enemy.bossArchetype === "pike" ? 16 : 12;
          this.drawWarningLine(grid, sx, sy, enemy.chargeDirX, enemy.chargeDirY, 2, lineLen, warnColor, isBook2Plus);
        } else if (enemy.aiState === "pulse_windup") {
          const arms = enemy.cfg?.crossArms || 6;
          for (let arm = 0; arm < arms; arm++) {
            const a = enemy.crossAngle + (arm * Math.PI * 2) / arms;
            this.drawWarningLine(grid, sx, sy, Math.cos(a), Math.sin(a), 2, 12, warnColor, isBook2Plus);
          }
        } else if (enemy.aiState === "slam_windup") {
          const previewR = 3.2;
          const steps = 28;
          for (let s = 0; s < steps; s++) {
            const a = (s / steps) * Math.PI * 2;
            if (Math.abs(normalizeAngleDiff(a, enemy.slamGapAngle)) <= enemy.cfg.slamGapHalfAngle) {
              continue;
            }
            if (isBook2Plus) {
              grid.setCell(
                sx + Math.cos(a) * previewR,
                sy + Math.sin(a) * previewR,
                s % 2 === 0 ? "!" : "·",
                warnColor,
                5,
                s % 2 === 0 ? PALETTE.hazardZoneHotBg : PALETTE.hazardZoneBg,
                s % 2 === 0
              );
            } else {
              grid.setCell(
                sx + Math.cos(a) * previewR,
                sy + Math.sin(a) * previewR,
                s % 2 === 0 ? "!" : "·",
                warnColor,
                5
              );
            }
          }
        } else if (enemy.aiState === "volley_windup") {
          const spread = (enemy.cfg.volleySpread || 0.18) * 2;
          for (let k = -1; k <= 1; k++) {
            const a = enemy.volleyAngle + k * spread;
            this.drawWarningLine(grid, sx, sy, Math.cos(a), Math.sin(a), 2, 9, warnColor, isBook2Plus);
          }
        } else if (enemy.aiState === "sweep_windup") {
          const gap = enemy.cfg.sweepGapHalfAngle || 0.32;
          for (let side = -1; side <= 1; side += 2) {
            const a = enemy.sweepAngle + side * (gap + 0.25);
            this.drawWarningLine(grid, sx, sy, Math.cos(a), Math.sin(a), 2, 10, warnColor, isBook2Plus);
          }
        } else if (enemy.aiState === "loom_windup") {
          const arms = enemy.activeLoomArms || enemy.cfg.loomArms || 4;
          const beamLen = Math.round(enemy.cfg.loomLength || 26);
          for (let arm = 0; arm < arms; arm++) {
            const a = enemy.loomAngle + (arm * Math.PI * 2) / arms;
            this.drawWarningLine(grid, sx, sy, Math.cos(a), Math.sin(a), 2, beamLen, warnColor, isBook2Plus);
          }
        } else if (enemy.aiState === "net_windup") {
          const baseA = enemy.netAngle;
          for (let side = -1; side <= 1; side += 2) {
            this.drawWarningLine(grid, sx, sy, Math.cos(baseA + side * 0.34), Math.sin(baseA + side * 0.34), 2, 13, warnColor, isBook2Plus);
            this.drawWarningLine(grid, sx, sy, Math.cos(baseA + side * 0.74), Math.sin(baseA + side * 0.74), 2, 11, warnColor, isBook2Plus);
          }
        } else if (enemy.aiState === "net_fire" && enemy.netWavesLeft === 1) {
          const baseA = enemy.netAngle;
          for (let k = -1; k <= 1; k++) {
            const a = baseA + k * 0.22;
            this.drawWarningLine(grid, sx, sy, Math.cos(a), Math.sin(a), 2, 12, warnColor, isBook2Plus);
          }
        } else if (enemy.aiState === "shuttle_windup" || enemy.aiState === "fan_windup") {
          const baseA =
            enemy.aiState === "shuttle_windup" ? enemy.shuttleAngle : enemy.fanAngle;
          const spread = (enemy.cfg.shuttleSpread || enemy.cfg.fanSpread || 0.2) * 2;
          for (let k = -1; k <= 1; k++) {
            const a = baseA + k * spread;
            this.drawWarningLine(grid, sx, sy, Math.cos(a), Math.sin(a), 2, 9, warnColor, isBook2Plus);
          }
        } else if (enemy.aiState === "dive_windup") {
          const ringR = 2.6;
          for (let s = 0; s < 12; s++) {
            const a = (s / 12) * Math.PI * 2;
            grid.setCell(sx + Math.cos(a) * ringR, sy + Math.sin(a) * ringR, "~", "#5eead4", 5);
          }
        } else if (enemy.aiState === "bog_windup") {
          const ringR = 2.6;
          for (let s = 0; s < 12; s++) {
            const a = (s / 12) * Math.PI * 2;
            grid.setCell(
              sx + Math.cos(a) * ringR,
              sy + Math.sin(a) * ringR,
              s % 2 === 0 ? "≈" : "!",
              PALETTE.weaponAcid,
              5
            );
          }
        } else if (enemy.aiState === "sector_windup") {
          const ringR = 3.2;
          for (let s = 0; s < 16; s++) {
            const a = (s / 16) * Math.PI * 2;
            grid.setCell(
              sx + Math.cos(a) * ringR,
              sy + Math.sin(a) * ringR,
              s % 2 === 0 ? "!" : "✦",
              warnColor,
              5
            );
          }
        }
      }

      if (
        enemy.bossArchetype === "swan" &&
        (enemy.aiState === "submerged" || enemy.aiState === "emerge_windup")
      ) {
        if (enemy.emergeRevealed || enemy.aiState === "emerge_windup") {
          const ex = centerX + (enemy.emergeX - camX);
          const ey = centerY + (enemy.emergeY - camY);
          const markCol =
            Math.floor(this.animTime * 14) % 2 === 0
              ? PALETTE.dangerWarning
              : PALETTE.dangerOrange;
          const markBg = PALETTE.hazardZoneHotBg;
          if (ex >= -3 && ex < cols + 3 && ey >= -3 && ey < rows + 3) {
            for (let s = 0; s < 12; s++) {
              const a = (s / 12) * Math.PI * 2;
              grid.setCell(ex + Math.cos(a) * 2.1, ey + Math.sin(a) * 2.1, s % 2 === 0 ? "○" : "·", markCol, 6);
            }
            grid.setCell(ex - 1, ey, "[", markCol, 7, markBg, true);
            grid.setCell(ex + 1, ey, "]", markCol, 7, markBg, true);
            grid.setCell(ex, ey, "!", markCol, 7, markBg, true);
          }
          this.drawBossIndicator(grid, ex, ey);
        } else if (sx >= -2 && sx < cols + 2 && sy >= -2 && sy < rows + 2) {
          const rippleCh = Math.floor(this.animTime * 8) % 2 === 0 ? "~" : "·";
          grid.setCell(sx, sy, rippleCh, "#0e7490", 2);
        }
        continue;
      }

      if (enemy.glyphs) {
        let glyphRows = enemy.glyphs;
        if (enemy.isBoss) {
          if (enemy.aiState === "stunned" && enemy.cfg?.stunnedGlyphs) {
            glyphRows = enemy.cfg.stunnedGlyphs;
          } else if (enemy.shieldActive && enemy.cfg?.shieldGlyphs) {
            glyphRows = enemy.cfg.shieldGlyphs;
          } else if (enemy.aiState === "charging" && enemy.cfg?.chargeGlyphs) {
            glyphRows = enemy.cfg.chargeGlyphs;
          } else if (enemy.windupGlyphs && this.isWindupState(enemy)) {
            glyphRows = enemy.windupGlyphs;
          } else if (
            enemy.bossArchetype === "sampo" &&
            enemy.sampoPhase >= 3 &&
            enemy.cfg?.phase3Glyphs
          ) {
            glyphRows = enemy.cfg.phase3Glyphs;
          } else if (enemy.enraged && enemy.cfg?.enragedGlyphs) {
            glyphRows = enemy.cfg.enragedGlyphs;
          }
        } else if (enemy.type === "mirror_shell") {
          if (enemy.aiState === "stunned" && enemy.cfg?.stunnedGlyphs) {
            glyphRows = enemy.cfg.stunnedGlyphs;
          } else if (enemy.aiState === "shielded" && enemy.cfg?.shieldGlyphs) {
            glyphRows = enemy.cfg.shieldGlyphs;
          } else if (enemy.aiState === "shield_windup" && enemy.cfg?.windupGlyphs) {
            glyphRows = enemy.cfg.windupGlyphs;
          }
        } else if (enemy.type === "hex_cantor" && enemy.windupTimer > 0 && enemy.cfg?.windupGlyphs) {
          glyphRows = enemy.cfg.windupGlyphs;
        }

        if (enemy.isBoss && enemy.shieldActive) {
          const isWeaverShield = enemy.bossArchetype === "weaver";
          let weaverDisrupting = false;
          if (isWeaverShield) {
            for (let pi = 0; pi < this.breakerPads.length; pi++) {
              const pad = this.breakerPads[pi];
              if (pad.ownerBossId === enemy.id && pad.progress > 0.02) {
                weaverDisrupting = true;
                break;
              }
            }
          }
          const shieldArcColor = isWeaverShield
            ? weaverDisrupting
              ? Math.floor(this.animTime * 14) % 2 === 0
                ? PALETTE.goldBright
                : "#ffffff"
              : Math.floor(this.animTime * 8) % 2 === 0
                ? "#5eead4"
                : "#38bdf8"
            : Math.floor(this.animTime * 8) % 2 === 0
              ? PALETTE.goldBright
              : PALETTE.dangerOrange;
          grid.setCell(sx - 2, sy, "(", shieldArcColor, 5);
          grid.setCell(sx + 2, sy, ")", shieldArcColor, 5);
          grid.setCell(sx, sy - 2, "─", shieldArcColor, 5);
          grid.setCell(sx, sy + 2, "─", shieldArcColor, 5);
        }
        const h = glyphRows.length;
        const w = glyphRows[0].length;
        const startX = Math.round(sx - (w - 1) / 2);
        const startY = Math.round(sy - (h - 1) / 2);

        const bossEnraged =
          enemy.isBoss &&
          enemy.hp / Math.max(1, enemy.maxHp) <= 0.25 &&
          Math.floor(this.animTime * 10) % 2 === 0;
        const multiBg = enemy.isBoss
          ? bossEnraged
            ? PALETTE.hazardZoneHotBg
            : PALETTE.bossBg
          : enemy.isElite || enemy.type === "hex_cantor"
            ? PALETTE.eliteBg
            : null;
        const spawnT = enemy.spawnAnimTimer;
        const isSpawningMulti = spawnT > 0.06;
        const bossCoreBeat =
          enemy.isBoss &&
          !isSpawningMulti &&
          enemy.hitFlashTimer <= 0 &&
          enemy.aiState !== "stunned" &&
          Math.floor(this.animTime * 5 + enemy.id) % 5 === 0;
        const bossCoreCol =
          enemy.bossArchetype === "swan"
            ? PALETTE.dangerWarning
            : enemy.shieldActive || bossEnraged || enemy.sampoPhase >= 3
              ? PALETTE.goldBright
              : this.isWindupState(enemy)
                ? PALETTE.dangerWarning
                : PALETTE.hitFlash;

        if (enemy.isBoss && !isSpawningMulti && enemy.aiState !== "stunned") {
          const orbitIdx = Math.floor(this.animTime * 6 + enemy.id) % 12;
          const oppIdx = (orbitIdx + 6) % 12;
          const auraCol =
            enemy.bossArchetype === "swan" || enemy.bossArchetype === "weaver"
              ? "#5eead4"
              : enemy.shieldActive || bossEnraged || enemy.sampoPhase >= 3
                ? PALETTE.goldBright
                : PALETTE.dangerOrange;
          const auraCh = (orbitIdx & 1) === 0 ? "◦" : "·";
          grid.setCell(sx + BOSS_ORBIT_X[orbitIdx], sy + BOSS_ORBIT_Y[orbitIdx], auraCh, auraCol, 3);
          grid.setCell(sx + BOSS_ORBIT_X[oppIdx], sy + BOSS_ORBIT_Y[oppIdx], "·", auraCol, 3);
        }

        if (enemy.slowTimer > 0 && (Math.floor(this.animTime * 6 + enemy.id) & 1) === 0) {
          grid.setCell(sx, sy - (enemy.isBoss ? 2 : 1), "·", PALETTE.weaponIce, 3);
        }

        let multiPrio = 6;
        let multiColor = color;
        const mirrorShielded =
          isBook2Plus && enemy.type === "mirror_shell" && enemy.aiState === "shielded";
        let effectiveMultiBg =
          multiBg ||
          (mirrorShielded
            ? PALETTE.mirrorShieldBg
            : isBook2Plus && !isSpawningMulti
              ? PALETTE.smallEnemyBg
              : null);
        const multiBold = !isBook2Plus
          ? true
          : Boolean(
              enemy.isBoss ||
                enemy.isElite ||
                enemy.type === "hex_cantor" ||
                enemy.hitFlashTimer > 0 ||
                (enemy.type === "shatter_hulk" && enemy.hp <= enemy.maxHp * 0.5)
            );
        if (ntEnabled && nt.include2x2 && !enemy.isBoss && !isSpawningMulti && innerRSq > 0) {
          const mdx = enemy.x - px;
          const mdy = enemy.y - py;
          if (mdx * mdx + mdy * mdy <= innerRSq) {
            multiPrio = innerPrio;
            const hasSpecialColor =
              enemy.isElite ||
              enemy.type === "hex_cantor" ||
              (enemy.type === "mirror_shell" && enemy.aiState !== "open") ||
              (enemy.type === "shatter_hulk" && enemy.hp <= enemy.maxHp * 0.5) ||
              this.isWindupState(enemy);
            if (enemy.hitFlashTimer <= 0 && !hasSpecialColor && enemy.hpTiers) {
              multiColor = enemy.hpTiers[0];
            }
            if (!effectiveMultiBg) {
              effectiveMultiBg = PALETTE.eliteBg;
            }
          }
        }

        for (let cy = 0; cy < h; cy++) {
          for (let cx = 0; cx < w; cx++) {
            const ch = glyphRows[cy][cx];
            if (ch !== " ") {
              let drawCh = ch;
              if (isSpawningMulti) {
                drawCh = spawnT > 0.24 ? "·" : spawnT > 0.14 ? "░" : "▒";
              }
              const cellCol =
                bossCoreBeat && cx === 1 && cy === 1 ? bossCoreCol : multiColor;
              grid.setCell(startX + cx, startY + cy, drawCh, cellCol, multiPrio, effectiveMultiBg, multiBold);
            }
          }
        }
      } else {
        let ch = enemy.ch;
        let isWindup = false;
        const spawnT = enemy.spawnAnimTimer;
        if (spawnT > 0.04) {
          ch = enemy.isElite && spawnT > 0.14
            ? "✦"
            : spawnT > 0.17
              ? "·"
              : spawnT > 0.1
                ? "░"
                : "▒";
          isWindup = true;
        } else if (enemy.type === "charger") {
          if (enemy.aiState === "charge_windup" && enemy.windupCh) {
            ch = enemy.windupCh;
            isWindup = true;
          } else if (enemy.aiState === "charging" && enemy.chargeCh) {
            ch = enemy.chargeCh;
            isWindup = true;
          }
        } else if (enemy.type === "burrower") {
          if (enemy.aiState === "submerged") {
            const rippleCh = Math.floor(this.animTime * 10) % 2 === 0 ? "·" : ",";
            grid.setCell(sx, sy, rippleCh, PALETTE.dangerOrange, 2);
            continue;
          }
          if (enemy.aiState === "emerge_windup") {
            if (isBook2Plus) {
              grid.setCell(sx - 1, sy, "[", warnColor, 6, PALETTE.hazardZoneBg, true);
              grid.setCell(sx + 1, sy, "]", warnColor, 6, PALETTE.hazardZoneBg, true);
              grid.setCell(sx, sy, "!", warnColor, 7, PALETTE.hazardZoneHotBg, true);
            } else {
              grid.setCell(sx - 1, sy, ":", warnColor, 5);
              grid.setCell(sx + 1, sy, ":", warnColor, 5);
              grid.setCell(sx, sy, "!", warnColor, 7, PALETTE.hazardZoneHotBg, true);
            }
            continue;
          }
        } else if (enemy.type === "tether_pair" && enemy.tetherBroken && !enemy.isElite) {
          ch = enemy.cfg?.brokenCh || "◦";
        } else if (enemy.windupCh && enemy.windupTimer > 0) {
          ch = enemy.windupCh;
          isWindup = true;
        }

        if (enemy.isElite && spawnT <= 0.04) {
          const eStep = Math.floor(this.animTime * 7 + enemy.id) & 3;
          grid.setCell(
            sx + ELITE_ORBIT_X[eStep],
            sy + ELITE_ORBIT_Y[eStep],
            (eStep & 1) === 0 ? "✦" : "·",
            (eStep & 1) === 0 ? PALETTE.goldBright : PALETTE.dangerOrange,
            3
          );
        } else if (enemy.hasteTimer > 0 && (Math.floor(this.animTime * 8 + enemy.id) & 1) === 0) {
          grid.setCell(sx, sy - 1, "·", PALETTE.dangerWarning, 3);
        }

        const isCasterWindup =
          isWindup && (enemy.type === "shooter" || enemy.type === "cantor");
        let drawColor = color;
        let unitPrio = 6;
        let unitBg = enemy.isElite
          ? PALETTE.eliteBg
          : isCasterWindup || (isBook2Plus && isWindup)
            ? PALETTE.hazardZoneHotBg
            : isBook2Plus && spawnT <= 0.04
              ? PALETTE.smallEnemyBg
              : null;
        let unitBold = Boolean(
          enemy.isElite || isWindup || spawnT > 0 || enemy.hitFlashTimer > 0
        );

        if (
          isBook2Plus &&
          spawnT <= 0.04 &&
          enemy.hitFlashTimer <= 0 &&
          !enemy.isElite &&
          !isWindup
        ) {
          if (enemy.hpTiers && enemy.hpTiers[0]) {
            drawColor = enemy.hpTiers[0];
          }
          if (enemy.hp > enemy.maxHp * 0.5) {
            unitBold = true;
          }
        }

        if (ntEnabled && spawnT <= 0.04) {
          const ndx = enemy.x - px;
          const ndy = enemy.y - py;
          const nDistSq = ndx * ndx + ndy * ndy;

          if (nDistSq <= innerRSq) {
            unitPrio = innerPrio;
            unitBold = nt.innerBold !== false;
            drawColor = nt.invertedFg || PALETTE.bg;
            if (enemy.hitFlashTimer > 0) {
              unitBg = nt.invertedHitBg || PALETTE.hitFlash;
            } else if (enemy.isElite) {
              unitBg = nt.invertedEliteBg || PALETTE.gold;
            } else if (isWindup) {
              unitBg = warnColor;
            } else {
              unitBg = nt.useEnemyColorBg
                ? (enemy.hpTiers && enemy.hpTiers[0]) || enemy.color
                : nt.invertedBg || PALETTE.nearThreatBg;
            }
          } else if (nDistSq <= outerRSq) {
            unitPrio = outerPrio;
            if (nt.outerBold !== false) unitBold = true;
            if (enemy.hitFlashTimer <= 0 && !enemy.isElite && !isWindup && enemy.hpTiers) {
              drawColor = enemy.hpTiers[0];
            }
          }
        }

        grid.setCell(sx, sy, ch, drawColor, unitPrio, unitBg, unitBold);
      }

      if (enemy.isBoss) {
        this.drawBossIndicator(grid, sx, sy, isBook2Plus && enemy.bossArchetype !== "swan");
      }
    }

    // 3. Vihollisammukset (viewport culling + korkeakontrastinen ydin ja prio 7 häntä)
    const altPhase = Math.floor(this.animTime * 12) % 2 === 0;
    const projColor = altPhase ? PALETTE.hitFlash : PALETTE.goldBright;
    const projs = this.projectiles;

    for (let i = 0; i < projs.length; i++) {
      const p = projs[i];
      const sx = centerX + (p.x - camX);
      const sy = centerY + (p.y - camY);
      if (sx < -1 || sx >= cols + 1 || sy < -1 || sy >= rows + 1) continue;
      if (p.dx !== undefined) {
        grid.setCell(sx - p.dx * 0.95, sy - p.dy * 0.95, "•", PALETTE.dangerWarning, 7);
      }
      grid.setCell(sx, sy, p.ch, projColor, 9, PALETTE.enemyProjBg, true);
    }
  }
}