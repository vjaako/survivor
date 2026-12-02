import {
  PLAYER_CONFIG,
  WEAPONS,
  PASSIVES,
  EVOLUTIONS,
  WAVE_CONFIG,
  META_CONFIG,
} from "./config.js";
import { GameSimulation, FIXED_DT } from "./sim.js";
import { createRng } from "./rng.js";

const BOSS_TYPE_ORDER = ["boss_warden", "boss_vortex", "boss_colossus"];
const AFK_LIMIT_SEC = 20.0;
const BOSS_TTK_MIN_SEC = 10.0;
const BOSS_TTK_MEDIAN_MIN_SEC = 15.0;
const BOSS_TTK_MEDIAN_MAX_SEC = 95.0;

function nowMs() {
  return globalThis.performance?.now ? globalThis.performance.now() : Date.now();
}

function normalizeAngleDiff(a, b) {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(total / 60)).padStart(2, "0");
  const secs = String(total % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function calcMedian(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return null;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function calcAvg(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return null;
  return arr.reduce((sum, v) => sum + v, 0) / arr.length;
}

function pointToSegmentDist(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / abLenSq));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

function isOnScreen(x, y, px, py, cols, rows) {
  const halfW = cols / 2;
  const halfH = rows / 2;
  const dx = x - px;
  const dy = y - py;
  // Ylä-HUD peittää ~2.5 riviä ruudun yläreunasta
  return Math.abs(dx) <= halfW && dy >= -(halfH - 2.5) && dy <= halfH;
}

function normalizeSkill(skill) {
  const k = String(skill || "human_optimal").toLowerCase().trim();
  if (k === "average") return "average";
  if (k === "afk") return "afk";
  if (k === "superhuman") return "superhuman";
  return "human_optimal";
}

// 4 build-profiilia: 3 täysin erillistä pääbuildia (kaikki 6 asetta & evoluutiota katettu) + sopeutuva build
export const BUILD_PROFILES = {
  adaptive: {
    id: "adaptive",
    name: "Sopeutuva",
    coreWeapons: [],
    supportWeapons: [],
    corePassives: ["might", "haste", "speed", "vitality", "magnet", "area"],
    idealMin: 5.8,
    idealMax: 10.6,
  },
  pulse_orbit: {
    id: "pulse_orbit",
    name: "Pulssi + Kiertorata",
    coreWeapons: ["pulse", "orbit"],
    supportWeapons: ["lance", "lightning"],
    corePassives: ["haste", "speed", "might", "vitality"],
    idealMin: 5.8,
    idealMax: 10.6,
  },
  lightning_lance: {
    id: "lightning_lance",
    name: "Salama + Kiskosäde",
    coreWeapons: ["lightning", "lance"],
    supportWeapons: ["orbit", "pulse"],
    corePassives: ["magnet", "might", "vitality", "haste"],
    idealMin: 7.4,
    idealMax: 12.2,
  },
  shockwave_acid: {
    id: "shockwave_acid",
    name: "Iskuaalto + Happo",
    coreWeapons: ["shockwave", "acid"],
    supportWeapons: ["orbit", "lightning"],
    corePassives: ["vitality", "area", "might", "speed"],
    idealMin: 5.4,
    idealMax: 10.2,
  },
};

function normalizeBuild(build) {
  const k = String(build || "adaptive").toLowerCase().trim();
  return BUILD_PROFILES[k] ? k : "adaptive";
}

// Tukee sekä uusia laskevan hyödyn steps-taulukoita että vanhaa stepValue-arvoa
export function getMetaUpgradeTotal(cfg, level) {
  const lv = Math.max(0, Math.min(cfg?.maxLevel || 0, Math.floor(level || 0)));
  if (lv <= 0 || !cfg) return 0;
  if (Array.isArray(cfg.steps) && cfg.steps.length > 0) {
    let sum = 0;
    for (let i = 0; i < lv; i++) {
      const idx = Math.min(cfg.steps.length - 1, i);
      sum += Number(cfg.steps[idx]) || 0;
    }
    return sum;
  }
  return lv * (Number(cfg.stepValue) || 0);
}

// Rakentaa MetaManager.getModifiers()-yhteensopivan kerroinpaketin koskematta localStorageen
export function buildMetaModifiers(preset = "none") {
  const catalog = META_CONFIG.upgrades || {};
  const levels = {};

  if (typeof preset === "number" && Number.isFinite(preset)) {
    const lv = Math.max(0, Math.floor(preset));
    for (const cfg of Object.values(catalog)) {
      levels[cfg.id] = Math.min(cfg.maxLevel, lv);
    }
  } else if (typeof preset === "string") {
    const key = preset.toLowerCase().trim();
    const uniformLv =
      key === "max" || key === "full"
        ? 99
        : key === "high"
          ? 3
          : key === "mid" || key === "medium"
            ? 2
            : key === "low"
              ? 1
              : 0;
    for (const cfg of Object.values(catalog)) {
      levels[cfg.id] = Math.min(cfg.maxLevel, uniformLv);
    }
  } else if (preset && typeof preset === "object") {
    for (const cfg of Object.values(catalog)) {
      const raw = Number(preset[cfg.id] || 0);
      levels[cfg.id] = Math.max(0, Math.min(cfg.maxLevel, Math.floor(raw)));
    }
  }

  const totals = {
    maxHpBonus: 0,
    damageBonus: 0,
    fireRateBonus: 0,
    speedBonus: 0,
    pickupBonus: 0,
    areaBonus: 0,
    xpBonus: 0,
    currencyBonus: 0,
  };

  let totalLevels = 0;
  let maxTotalLevels = 0;

  for (const cfg of Object.values(catalog)) {
    const lv = levels[cfg.id] || 0;
    totalLevels += lv;
    maxTotalLevels += cfg.maxLevel || 0;
    if (lv > 0 && cfg.effect && cfg.effect in totals) {
      totals[cfg.effect] += getMetaUpgradeTotal(cfg, lv);
    }
  }

  return {
    ...totals,
    damageMult: 1 + totals.damageBonus,
    fireRateMult: 1 + totals.fireRateBonus,
    speedMult: 1 + totals.speedBonus,
    pickupMult: 1 + totals.pickupBonus,
    areaMult: 1 + totals.areaBonus,
    xpMult: 1 + totals.xpBonus,
    currencyMult: 1 + totals.currencyBonus,
    _levels: levels,
    _totalLevels: totalLevels,
    _maxTotalLevels: maxTotalLevels,
    _label: describeMetaPreset(preset, totalLevels, maxTotalLevels),
  };
}

export function describeMetaPreset(preset, totalLevels = null, maxTotalLevels = null) {
  let name = "0-meta";
  if (typeof preset === "string") {
    const k = preset.toLowerCase().trim();
    if (k === "max" || k === "full") name = "täysi-meta";
    else if (k === "high") name = "korkea-meta";
    else if (k === "mid" || k === "medium") name = "keski-meta";
    else if (k === "low") name = "alku-meta";
    else name = "0-meta";
  } else if (typeof preset === "number") {
    name = `Lv${Math.floor(preset)}-meta`;
  } else if (preset && typeof preset === "object") {
    name = "oma-meta";
  }
  if (totalLevels !== null && maxTotalLevels !== null) {
    return `${name} (${totalLevels}/${maxTotalLevels})`;
  }
  return name;
}

export function calculateCreditsForRun(
  { runTime = 0, runKills = 0, runBosses = 0, victory = false } = {},
  metaModifiers = null
) {
  const rewards = META_CONFIG.rewards || {};
  const raw =
    (Math.max(0, runTime) / 60) * (rewards.perMinute || 0) +
    Math.max(0, Math.floor(runKills)) * (rewards.perKill || 0) +
    Math.max(0, Math.floor(runBosses)) * (rewards.perBoss || 0) +
    (victory ? rewards.victoryBonus || 0 : 0);

  const mult = metaModifiers?.currencyMult || 1;
  return Math.floor(raw * mult + 1e-9);
}

// 16 kiinteää liikesuuntaa + paikallaanolo (ei pikselintarkkaa kulma-oikopolkua)
const BASE_CANDIDATES = (() => {
  const dirs = [];
  const count = 16;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    dirs.push({ x: Math.cos(a), y: Math.sin(a) });
  }
  dirs.push({ x: 0, y: 0 });
  return dirs;
})();

const SUPERHUMAN_CANDIDATES = (() => {
  const dirs = [];
  const count = 32;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    dirs.push({ x: Math.cos(a), y: Math.sin(a) });
  }
  dirs.push({ x: 0, y: 0 });
  return dirs;
})();

const WEAPON_PRIORITY = {
  orbit: 34,
  pulse: 32,
  lightning: 31,
  lance: 29,
  shockwave: 27,
  acid: 25,
};

const PASSIVE_PRIORITY = {
  might: 28,
  haste: 26,
  speed: 24,
  vitality: 22,
  magnet: 20,
  area: 19,
};

export class SurvivorBot {
  constructor({ skill = "human_optimal", build = "adaptive", rng = null } = {}) {
    this.skill = normalizeSkill(skill);
    this.build = normalizeBuild(build);
    this.profile = BUILD_PROFILES[this.build];

    if (this.skill === "average") {
      this.reactionRange = [0.28, 0.36];
      this.perceptionDelay = 0.3;
      this.steerJitterRad = 0.32;
    } else if (this.skill === "superhuman") {
      this.reactionRange = [0, 0];
      this.perceptionDelay = 0;
      this.steerJitterRad = 0;
    } else {
      // Lukittu kriteeri: "täydellinen mutta ihmismäinen" 200–250 ms reaktio- ja havaintoviive
      this.reactionRange = [0.2, 0.245];
      this.perceptionDelay = 0.22;
      this.steerJitterRad = 0.045;
    }

    this.reset(rng);
  }

  reset(rng = null) {
    this.rng = typeof rng === "function" ? rng : null;
    this.lastDirX = 1;
    this.lastDirY = 0;
    this.decisionTimer = 0;
    this.cachedMoveX = 0;
    this.cachedMoveY = 0;

    // Havaintoviiveiden seuranta: uusi uhka ruudulla havaitaan vasta perceptionDelay:n jälkeen
    this.enemySeenAt = new Map();
    this.telegraphSeenAt = new Map();
    this.projSeenAt = new WeakMap();
    this.ringSeenAt = new WeakMap();
    this.zoneSeenAt = new WeakMap();
  }

  rand() {
    return this.rng ? this.rng() : Math.random();
  }

  nextReactionInterval() {
    const [lo, hi] = this.reactionRange;
    return lo + this.rand() * Math.max(0, hi - lo);
  }

  // Lukee VAIN ruudulla näkyvät kohteet + ruudun ulkopuolelta vain reunasuuntamerkit
  // (Pomo, Pomoarkku ▣, kenttäesineet ◉/Ø/»). Ei lue tulevia spawneja eikä piilotettua tietoa.
  buildSpatialContext(sim, cols = 50, rows = 34) {
    const px = sim.player.x;
    const py = sim.player.y;
    const now = sim.elapsedTime;
    const delay = this.perceptionDelay;
    const halfW = cols / 2;
    const halfH = rows / 2;

    const nearEnemies = [];
    const telegraphs = [];
    const activeEnemyIds = new Set();
    const activeTelegraphKeys = new Set();

    let visibleBoss = null;
    let bossEdgeDir = null;
    let nearestEnemy = null;
    let nearestEnemyDist = Infinity;
    let visibleEnemyCount = 0;

    for (const e of sim.enemies.list) {
      const dx = e.x - px;
      const dy = e.y - py;
      const onScreen = isOnScreen(e.x, e.y, px, py, cols, rows);

      if (!onScreen) {
        if (e.isBoss) {
          const len = Math.max(0.001, Math.hypot(dx, dy));
          bossEdgeDir = { x: dx / len, y: dy / len };
        }
        continue;
      }

      visibleEnemyCount += 1;
      activeEnemyIds.add(e.id);

      let firstSeen = this.enemySeenAt.get(e.id);
      if (firstSeen === undefined) {
        firstSeen = now;
        this.enemySeenAt.set(e.id, firstSeen);
      }

      const perceived = now - firstSeen >= delay;
      if (!perceived) {
        continue;
      }

      const dist = Math.hypot(dx, dy);
      if (e.isBoss) visibleBoss = e;
      if (dist < nearestEnemyDist) {
        nearestEnemyDist = dist;
        nearestEnemy = e;
      }
      nearEnemies.push({ e, dist });

      const isTelegraphState =
        ((e.type === "charger" || e.isBoss) &&
          (e.aiState === "charge_windup" || e.aiState === "charging")) ||
        (e.isBoss &&
          (e.aiState === "pulse_windup" ||
            e.aiState === "volley_windup" ||
            e.aiState === "slam_windup"));

      if (isTelegraphState) {
        const tKey = `${e.id}:${e.aiState}`;
        activeTelegraphKeys.add(tKey);
        let tSeen = this.telegraphSeenAt.get(tKey);
        if (tSeen === undefined) {
          tSeen = now;
          this.telegraphSeenAt.set(tKey, tSeen);
        }

        if (now - tSeen >= delay) {
          if (e.aiState === "charge_windup" || e.aiState === "charging") {
            const len = e.isBoss ? 13.5 : 8.5;
            telegraphs.push({
              kind: "line",
              x1: e.x,
              y1: e.y,
              x2: e.x + e.chargeDirX * len,
              y2: e.y + e.chargeDirY * len,
              width: (e.hitRadius || 0.55) + (e.isBoss ? 2.0 : 1.45),
              weight: e.isBoss ? 260 : 165,
            });
          } else if (e.aiState === "pulse_windup") {
            for (let arm = 0; arm < 4; arm++) {
              const a = e.crossAngle + (arm * Math.PI) / 2;
              telegraphs.push({
                kind: "line",
                x1: e.x,
                y1: e.y,
                x2: e.x + Math.cos(a) * 14,
                y2: e.y + Math.sin(a) * 14,
                width: 1.85,
                weight: 185,
              });
            }
          } else if (e.aiState === "volley_windup") {
            telegraphs.push({
              kind: "cone",
              x: e.x,
              y: e.y,
              angle: e.volleyAngle,
              halfSpread: (e.cfg?.volleySpread || 0.18) * 2.5 + 0.14,
              range: 15,
              weight: 145,
            });
          } else if (e.aiState === "slam_windup") {
            telegraphs.push({
              kind: "slam_windup",
              x: e.x,
              y: e.y,
              gapAngle: e.slamGapAngle,
              gapHalfAngle: e.cfg?.slamGapHalfAngle || 0.34,
              maxRadius: e.cfg?.slamMaxRadius || 11.5,
            });
          }
        }
      }
    }

    for (const id of this.enemySeenAt.keys()) {
      if (!activeEnemyIds.has(id)) this.enemySeenAt.delete(id);
    }
    for (const key of this.telegraphSeenAt.keys()) {
      if (!activeTelegraphKeys.has(key)) this.telegraphSeenAt.delete(key);
    }

    const nearProjs = [];
    let visibleProjectileCount = 0;
    for (const p of sim.enemies.projectiles) {
      if (!isOnScreen(p.x, p.y, px, py, cols, rows)) continue;
      visibleProjectileCount += 1;

      let pSeen = this.projSeenAt.get(p);
      if (pSeen === undefined) {
        pSeen = now;
        this.projSeenAt.set(p, pSeen);
      }
      if (now - pSeen >= delay) {
        nearProjs.push(p);
      }
    }

    const rings = [];
    for (const r of sim.enemies.hazardRings) {
      const intersectsScreen =
        Math.abs(r.x - px) <= halfW + r.radius + 1 &&
        Math.abs(r.y - py) <= halfH + r.radius + 1;
      if (!intersectsScreen) continue;

      let rSeen = this.ringSeenAt.get(r);
      if (rSeen === undefined) {
        rSeen = now;
        this.ringSeenAt.set(r, rSeen);
      }
      if (now - rSeen >= delay * 0.85) {
        rings.push(r);
      }
    }

    const zones = [];
    for (const z of sim.enemies.hazardZones || []) {
      const intersectsScreen =
        Math.abs(z.x - px) <= halfW + z.radius + 1 &&
        Math.abs(z.y - py) <= halfH + z.radius + 1;
      if (!intersectsScreen) continue;

      let zSeen = this.zoneSeenAt.get(z);
      if (zSeen === undefined) {
        zSeen = now;
        this.zoneSeenAt.set(z, zSeen);
      }
      if (now - zSeen >= delay) {
        zones.push(z);
      }
    }

    let visibleChest = null;
    let chestEdgeDir = null;
    const visibleFieldItems = [];
    const fieldItemEdgeIndicators = [];
    const nearXp = [];
    let visibleXpCount = 0;

    for (const p of sim.pickups.list) {
      const onScreen = isOnScreen(p.x, p.y, px, py, cols, rows);

      if (p.type === "chest") {
        if (onScreen) {
          visibleChest = p;
        } else {
          const dx = p.x - px;
          const dy = p.y - py;
          const len = Math.max(0.001, Math.hypot(dx, dy));
          chestEdgeDir = { x: dx / len, y: dy / len };
        }
      } else if (p.type === "field_item") {
        if (onScreen) {
          visibleFieldItems.push({ p, dist: Math.hypot(p.x - px, p.y - py) });
        } else if (p.cfg?.showIndicator) {
          const dx = p.x - px;
          const dy = p.y - py;
          const len = Math.max(0.001, Math.hypot(dx, dy));
          fieldItemEdgeIndicators.push({
            itemId: p.itemId,
            x: dx / len,
            y: dy / len,
          });
        }
      } else if (p.type === "xp" && onScreen) {
        visibleXpCount += 1;
        if (!p.magnetized) {
          nearXp.push({ p, dist: Math.hypot(p.x - px, p.y - py) });
        }
      }
    }

    const hasOrbit =
      (sim.upgrades.weaponLevels.orbit || 0) > 0 || Boolean(sim.upgrades.evolutions.orbit);

    return {
      px,
      py,
      speed: sim.player.maxSpeed || PLAYER_CONFIG.maxSpeed,
      hp: sim.player.hp,
      maxHp: sim.player.maxHp,
      hpRatio: sim.player.hp / Math.max(1, sim.player.maxHp),
      visibleEnemyCount,
      visibleProjectileCount,
      nearEnemies,
      nearestEnemy,
      nearestEnemyDist,
      nearProjs,
      rings,
      zones,
      telegraphs,
      visibleBoss,
      bossEdgeDir,
      visibleChest,
      chestEdgeDir,
      visibleFieldItems,
      fieldItemEdgeIndicators,
      nearXp,
      visibleXpCount,
      hasOrbit,
    };
  }

  evaluateDirection(sim, dirX, dirY, ctx) {
    const isAverage = this.skill === "average";
    const isSuperhuman = this.skill === "superhuman";
    const dodgeScale = isAverage ? 0.44 : isSuperhuman ? 1.35 : 1.0;

    const tHalf = 0.11;
    const tShort = 0.22;
    const tMid = 0.45;

    const p0x = ctx.px + dirX * ctx.speed * tHalf;
    const p0y = ctx.py + dirY * ctx.speed * tHalf;
    const p1x = ctx.px + dirX * ctx.speed * tShort;
    const p1y = ctx.py + dirY * ctx.speed * tShort;
    const p2x = ctx.px + dirX * ctx.speed * tMid;
    const p2y = ctx.py + dirY * ctx.speed * tMid;
    const tLong = 0.85;
    const p3x = ctx.px + dirX * ctx.speed * tLong;
    const p3y = ctx.py + dirY * ctx.speed * tLong;

    let score = 0;

    let crowdAhead = 0;
    let crowdFar = 0;
    const hardMult = isAverage ? 0.68 : 1.0;

    for (let i = 0; i < ctx.nearEnemies.length; i++) {
      const { e } = ctx.nearEnemies[i];
      const extraR = Math.max(0, (e.hitRadius || 0.55) - 0.55);
      const isFast = e.type === "runner" || e.type === "shard" || e.aiState === "charging";
      const safeR =
        PLAYER_CONFIG.contactRadius +
        extraR +
        (e.isBoss ? 2.55 : isFast ? 1.35 : 0.95);

      const edx = ctx.px - e.x;
      const edy = ctx.py - e.y;
      const edist = Math.max(0.001, Math.hypot(edx, edy));
      const eSpd = e.aiState === "charging" ? e.cfg?.chargeSpeed || 14 : e.speed;
      const vx = e.aiState === "charging" ? e.chargeDirX * eSpd : (edx / edist) * eSpd;
      const vy = e.aiState === "charging" ? e.chargeDirY * eSpd : (edy / edist) * eSpd;

      const d0 = Math.hypot(p0x - (e.x + vx * tHalf * 0.75), p0y - (e.y + vy * tHalf * 0.75));
      const d1 = Math.hypot(p1x - (e.x + vx * tShort * 0.75), p1y - (e.y + vy * tShort * 0.75));
      const dMin = Math.min(d0, d1);

      if (dMin < safeR) {
        const pen = safeR - dMin;
        score -= (185 + pen * 210) * pen * (e.isBoss ? 1.6 : 1.0) * hardMult;
      } else if (dMin < safeR + 2.5) {
        const soft = (safeR + 2.5 - dMin) / 2.5;
        score -= soft * soft * (e.isBoss ? 36 : 12) * hardMult;
      }

      const d2 = Math.hypot(p2x - (e.x + vx * tMid * 0.6), p2y - (e.y + vy * tMid * 0.6));
      if (d2 < safeR + 0.8) {
        crowdAhead += e.isBoss ? 3.2 : e.size >= 2 ? 1.5 : 0.85;
      }
      if (!isAverage) {
        const d3 = Math.hypot(p3x - (e.x + vx * tLong * 0.55), p3y - (e.y + vy * tLong * 0.55));
        if (d3 < safeR + 1.8) {
          crowdFar += e.isBoss ? 3.8 : e.size >= 2 ? 1.8 : 1.0;
        }
      }
    }

    score -= crowdAhead * (isAverage ? 7 : 16);
    if (!isAverage) {
      score -= crowdFar * (isSuperhuman ? 20 : 15);
    }

    const vxP = dirX * ctx.speed;
    const vyP = dirY * ctx.speed;
    const projMargin = isAverage ? 1.6 : isSuperhuman ? 2.35 : 2.15;

    for (let i = 0; i < ctx.nearProjs.length; i++) {
      const p = ctx.nearProjs[i];
      const rx = p.x - ctx.px;
      const ry = p.y - ctx.py;
      const rvx = p.vx - vxP;
      const rvy = p.vy - vyP;
      const rvSq = rvx * rvx + rvy * rvy;
      let tClose = 0;
      if (rvSq > 1e-4) {
        const tMaxProj = isSuperhuman ? 0.95 : 0.68;
        tClose = Math.max(0, Math.min(tMaxProj, -(rx * rvx + ry * rvy) / rvSq));
      }
      const cx = rx + rvx * tClose;
      const cy = ry + rvy * tClose;
      const minDist = Math.hypot(cx, cy);

      if (minDist < projMargin) {
        const urgency = 1 / (tClose + 0.14);
        const depth = projMargin - minDist;
        score -= depth * depth * 84 * urgency * dodgeScale;
      }
    }

    for (let i = 0; i < ctx.rings.length; i++) {
      const r = ctx.rings[i];
      const dNow = Math.hypot(ctx.px - r.x, ctx.py - r.y);
      const d1 = Math.hypot(p1x - r.x, p1y - r.y);
      const d2 = Math.hypot(p2x - r.x, p2y - r.y);
      const r1 = r.radius + r.speed * tShort;
      const r2 = r.radius + r.speed * tMid;
      const a1 = Math.atan2(p1y - r.y, p1x - r.x);
      const a2 = Math.atan2(p2y - r.y, p2x - r.x);
      const safeGap = Math.max(0.1, r.gapHalfAngle - 0.08);
      const err1 = Math.abs(normalizeAngleDiff(a1, r.gapAngle));
      const err2 = Math.abs(normalizeAngleDiff(a2, r.gapAngle));

      if (dNow > r.maxRadius - 0.8 && d2 > r.maxRadius + 1.2) {
        score += 46 * dodgeScale;
        continue;
      }

      const hitBand = (r.thickness || 1.05) + 1.15;
      if (Math.abs(d1 - r1) <= hitBand && err1 > safeGap) {
        score -= 440 * dodgeScale;
      }
      if (Math.abs(d2 - r2) <= hitBand + 0.5 && err2 > safeGap) {
        score -= 240 * dodgeScale;
      }

      if (r.radius < dNow + 1.5 && dNow <= r.maxRadius + 1.5) {
        const curErr = Math.abs(
          normalizeAngleDiff(Math.atan2(ctx.py - r.y, ctx.px - r.x), r.gapAngle)
        );
        score += (curErr - err2) * 280 * dodgeScale;
        if (err2 <= safeGap * 0.8) {
          score += 105 * dodgeScale;
        }
      }
    }

    for (let i = 0; i < (ctx.zones || []).length; i++) {
      const z = ctx.zones[i];
      const safeR = (z.radius || 1.9) + 0.95;
      const dNow = Math.hypot(ctx.px - z.x, ctx.py - z.y);
      const d0 = Math.hypot(p0x - z.x, p0y - z.y);
      const d1 = Math.hypot(p1x - z.x, p1y - z.y);
      const d2 = Math.hypot(p2x - z.x, p2y - z.y);
      const urgent = z.state === "active" ? 2.8 : z.timer <= 0.95 ? 2.2 : 1.4;

      const dMin = Math.min(d0, d1);
      if (dMin < safeR) {
        score -= (safeR - dMin) * 260 * urgent * dodgeScale;
      }
      if (d2 < safeR) {
        score -= (safeR - d2) * 160 * urgent * dodgeScale;
      }
      if (dNow < safeR + 0.4 && d2 > dNow) {
        score += (d2 - dNow) * 145 * urgent * dodgeScale;
      }
    }

    for (let i = 0; i < ctx.telegraphs.length; i++) {
      const t = ctx.telegraphs[i];
      if (t.kind === "line") {
        const d1 = pointToSegmentDist(p1x, p1y, t.x1, t.y1, t.x2, t.y2);
        const d2 = pointToSegmentDist(p2x, p2y, t.x1, t.y1, t.x2, t.y2);
        if (d1 < t.width) {
          score -= (t.width - d1) * t.weight * dodgeScale;
        }
        if (d2 < t.width) {
          score -= (t.width - d2) * t.weight * 0.55 * dodgeScale;
        }
      } else if (t.kind === "cone") {
        const dist = Math.hypot(p2x - t.x, p2y - t.y);
        if (dist <= t.range) {
          const ang = Math.atan2(p2y - t.y, p2x - t.x);
          const diff = Math.abs(normalizeAngleDiff(ang, t.angle));
          if (diff < t.halfSpread) {
            score -= (1 - diff / t.halfSpread) * t.weight * dodgeScale;
          }
        }
      } else if (t.kind === "slam_windup") {
        const d2 = Math.hypot(p2x - t.x, p2y - t.y);
        if (d2 <= t.maxRadius + 1.0) {
          const curA = Math.atan2(ctx.py - t.y, ctx.px - t.x);
          const nextA = Math.atan2(p2y - t.y, p2x - t.x);
          const curErr = Math.abs(normalizeAngleDiff(curA, t.gapAngle));
          const nextErr = Math.abs(normalizeAngleDiff(nextA, t.gapAngle));
          score += (curErr - nextErr) * 200 * dodgeScale;
          if (nextErr <= t.gapHalfAngle * 0.75) {
            score += 60 * dodgeScale;
          }
        } else {
          score += 40 * dodgeScale;
        }
      }
    }

    if (ctx.visibleBoss) {
      const b = ctx.visibleBoss;
      const curD = Math.hypot(ctx.px - b.x, ctx.py - b.y);
      const nextD = Math.hypot(p2x - b.x, p2y - b.y);
      const idealMin = ctx.hasOrbit ? Math.min(this.profile.idealMin, 5.2) : this.profile.idealMin;
      const idealMax = this.profile.idealMax;
      if (curD > idealMax && nextD < curD) {
        score += (curD - nextD) * 14;
      } else if (curD < idealMin && nextD > curD) {
        score += (nextD - curD) * 11;
      }
    } else if (ctx.bossEdgeDir) {
      score += (dirX * ctx.bossEdgeDir.x + dirY * ctx.bossEdgeDir.y) * 14;
    } else if (!isAverage && ctx.nearestEnemy && ctx.nearestEnemyDist > this.profile.idealMax) {
      const e = ctx.nearestEnemy;
      const nextD = Math.hypot(p2x - e.x, p2y - e.y);
      score += (ctx.nearestEnemyDist - nextD) * 7.5;
    }

    if (ctx.visibleChest) {
      const curD = Math.hypot(ctx.px - ctx.visibleChest.x, ctx.py - ctx.visibleChest.y);
      const nextD = Math.hypot(p2x - ctx.visibleChest.x, p2y - ctx.visibleChest.y);
      score += (curD - nextD) * 36;
    } else if (ctx.chestEdgeDir) {
      score += (dirX * ctx.chestEdgeDir.x + dirY * ctx.chestEdgeDir.y) * 32;
    }

    for (let i = 0; i < ctx.visibleFieldItems.length; i++) {
      const { p, dist } = ctx.visibleFieldItems[i];
      const nextD = Math.hypot(p2x - p.x, p2y - p.y);
      const delta = dist - nextD;
      let priority = 0;

      if (p.itemId === "heal") {
        if (ctx.hp < ctx.maxHp) {
          priority = ctx.hp <= 2 ? 42 : ctx.hpRatio <= 0.65 ? 25 : 11;
        }
      } else if (p.itemId === "emp_bomb") {
        const highPressure =
          ctx.visibleEnemyCount >= 12 || ctx.visibleProjectileCount >= 5 || ctx.hp <= 2;
        if (highPressure) {
          priority = 30;
        } else if (dist < 3.6) {
          priority = -10;
        }
      } else if (p.itemId === "magnet_pulse") {
        if (ctx.visibleXpCount >= 7) {
          priority = 22;
        } else if (ctx.visibleXpCount >= 3) {
          priority = 11;
        }
      } else if (p.itemId === "overdrive") {
        priority = ctx.visibleBoss || ctx.visibleEnemyCount >= 7 ? 22 : 13;
      }

      if (priority !== 0) {
        score += delta * priority * (1 / (1 + dist * 0.035));
      }
    }

    for (let i = 0; i < ctx.fieldItemEdgeIndicators.length; i++) {
      const ind = ctx.fieldItemEdgeIndicators[i];
      const dot = dirX * ind.x + dirY * ind.y;
      if (ind.itemId === "overdrive" && (ctx.visibleBoss || ctx.visibleEnemyCount >= 6)) {
        score += dot * 9;
      } else if (
        ind.itemId === "emp_bomb" &&
        (ctx.visibleEnemyCount >= 14 || ctx.hp <= 2)
      ) {
        score += dot * 11;
      } else if (ind.itemId === "magnet_pulse" && ctx.visibleXpCount >= 5) {
        score += dot * 8;
      }
    }

    if (ctx.nearXp.length > 0) {
      let xpPull = 0;
      const limit = Math.min(36, ctx.nearXp.length);
      for (let i = 0; i < limit; i++) {
        const { p, dist } = ctx.nearXp[i];
        const nextD = Math.hypot(p2x - p.x, p2y - p.y);
        const weight = Math.min(10, p.value || 1) / (dist + 2.2);
        xpPull += (dist - nextD) * weight;
      }
      const dangerThrottle =
        !isAverage && (ctx.nearestEnemyDist < 4.2 || crowdAhead >= 2.0 || crowdFar >= 4.0)
          ? 0.25
          : 1.0;
      const xpGainMult = (isAverage ? 7.5 : 12.0) * dangerThrottle;
      const xpCap = isAverage ? 35 : 32 * dangerThrottle;
      score += Math.min(xpCap, xpPull * xpGainMult);
    }

    if (dirX !== 0 || dirY !== 0) {
      score += (dirX * this.lastDirX + dirY * this.lastDirY) * 3.5 + 1.2;
    } else {
      score -= 6.5;
    }

    return score;
  }

  getMoveVector(sim, dt = FIXED_DT, cols = 50, rows = 34) {
    if (this.skill === "afk") {
      return { x: 0, y: 0 };
    }

    const isSuperhuman = this.skill === "superhuman";
    this.decisionTimer -= dt;
    const ctx = this.buildSpatialContext(sim, cols, rows);

    if (this.decisionTimer > 0) {
      return { x: this.cachedMoveX, y: this.cachedMoveY };
    }
    this.decisionTimer = isSuperhuman ? 0.05 : this.nextReactionInterval();

    let bestScore = -Infinity;
    let bestX = 0;
    let bestY = 0;
    const candidates = isSuperhuman ? SUPERHUMAN_CANDIDATES : BASE_CANDIDATES;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      let s = this.evaluateDirection(sim, c.x, c.y, ctx);
      if (this.skill === "average") {
        s += (this.rand() - 0.5) * 26;
      } else if (!isSuperhuman) {
        s += (this.rand() - 0.5) * 1.5;
      }
      if (s > bestScore) {
        bestScore = s;
        bestX = c.x;
        bestY = c.y;
      }
    }

    if ((bestX !== 0 || bestY !== 0) && this.steerJitterRad > 0) {
      const angle = Math.atan2(bestY, bestX) + (this.rand() - 0.5) * this.steerJitterRad;
      bestX = Math.cos(angle);
      bestY = Math.sin(angle);
    }

    if (bestX !== 0 || bestY !== 0) {
      this.lastDirX = bestX;
      this.lastDirY = bestY;
    }
    this.cachedMoveX = bestX;
    this.cachedMoveY = bestY;
    return { x: bestX, y: bestY };
  }

  // Build-profiilin mukainen Level Up- ja Pomoarkku-valinta
  chooseUpgrade(choices, upgrades, player, mode = "levelup") {
    if (!Array.isArray(choices) || choices.length === 0) return 0;

    const profile = this.profile;
    const coreWeapons = new Set(profile.coreWeapons || []);
    const supportWeapons = new Set(profile.supportWeapons || []);
    const corePassives = new Set(profile.corePassives || []);
    const hasForcedCore = coreWeapons.size > 0;

    let ownedWeaponCount = 0;
    let ownedCoreCount = 0;
    let allCoreMaxed = hasForcedCore;
    let highestNonEvoLv = 0;
    let focusWeaponId = null;

    for (const wId of Object.keys(WEAPONS)) {
      const lv = upgrades.weaponLevels[wId] || 0;
      const isEvo = Boolean(upgrades.evolutions[wId]);
      if (lv > 0 || isEvo) {
        ownedWeaponCount += 1;
        if (coreWeapons.has(wId)) {
          ownedCoreCount += 1;
        }
      }
      if (coreWeapons.has(wId) && !isEvo && lv < WEAPONS[wId].maxLevel) {
        allCoreMaxed = false;
      }
      const isFocusEligible = !hasForcedCore || coreWeapons.has(wId);
      if (
        isFocusEligible &&
        !isEvo &&
        lv > 0 &&
        lv < WEAPONS[wId].maxLevel &&
        lv >= highestNonEvoLv
      ) {
        highestNonEvoLv = lv;
        focusWeaponId = wId;
      }
    }

    const missingCoreCount = Math.max(0, coreWeapons.size - ownedCoreCount);
    const projectedWeaponCount = ownedWeaponCount + missingCoreCount;
    const hpRatio = player.hp / Math.max(1, player.maxHp);
    let bestIdx = 0;
    let bestScore = -Infinity;

    choices.forEach((choice, idx) => {
      let score = 0;
      const [kind, key] = choice.id.split(":");

      if (kind === "evolution") {
        const evo = EVOLUTIONS[key];
        const isCoreEvo = evo && coreWeapons.has(evo.baseWeaponId);
        score = 10000 + (isCoreEvo ? 500 : 0);
      } else if (kind === "bonus") {
        if (key === "heal") {
          score = hpRatio < 0.7 ? 120 : 10;
        } else {
          score = 55;
        }
      } else if (kind === "weapon") {
        const lv = upgrades.weaponLevels[key] || 0;
        const maxLv = WEAPONS[key]?.maxLevel || 5;
        const evo = upgrades.getEvolutionForWeapon(key);
        const hasPairPassive = evo ? (upgrades.passiveLevels[evo.passiveId] || 0) >= 1 : false;
        const basePri = WEAPON_PRIORITY[key] || 20;

        if (hasForcedCore) {
          if (coreWeapons.has(key)) {
            score = lv === 0 ? 230 : 165 + lv * 26;
            if (key === focusWeaponId) score += 55;
            if (lv === maxLv - 1) score += 70;
            if (hasPairPassive) score += 35;
          } else if (supportWeapons.has(key)) {
            if (lv > 0) {
              score = allCoreMaxed ? 160 + lv * 22 : 105 + lv * 16;
              if (hasPairPassive) score += 20;
            } else {
              score = projectedWeaponCount < 3 ? 145 : 12;
            }
          } else {
            score = lv > 0 ? 30 + lv * 6 : 6;
          }
        } else if (lv > 0) {
          score = 72 + basePri + lv * 18;
          if (key === focusWeaponId) score += 28;
          if (lv === maxLv - 1) score += 52;
          if (hasPairPassive) score += 32;
        } else {
          if (ownedWeaponCount < 3) {
            score = 56 + basePri;
          } else if (ownedWeaponCount === 3) {
            score = 26 + basePri * 0.6;
          } else {
            score = 8 + basePri * 0.3;
          }
          if (hasPairPassive) score += 18;
        }
      } else if (kind === "passive") {
        const lv = upgrades.passiveLevels[key] || 0;
        const evo = upgrades.getEvolutionForPassive(key);
        const baseWpnId = evo?.baseWeaponId;
        const wpnLv = baseWpnId ? upgrades.weaponLevels[baseWpnId] || 0 : 0;
        const wpnMax = baseWpnId ? WEAPONS[baseWpnId]?.maxLevel || 5 : 5;
        const alreadyEvo = baseWpnId ? Boolean(upgrades.evolutions[baseWpnId]) : false;
        const basePri = PASSIVE_PRIORITY[key] || 18;

        score = 32 + basePri - lv * 4;

        const isCorePair = Boolean(baseWpnId && coreWeapons.has(baseWpnId));
        if (hasForcedCore && corePassives.has(key)) {
          score += 20;
        }

        if (!alreadyEvo && lv === 0 && wpnLv >= wpnMax) {
          score += isCorePair ? 270 : 185;
        } else if (!alreadyEvo && lv === 0 && wpnLv >= 3) {
          score += isCorePair ? 135 : 88;
        } else if (!alreadyEvo && lv === 0 && wpnLv >= 1) {
          score += isCorePair ? 35 : 30;
        }

        if (key === "vitality" && hpRatio <= 0.65) {
          score += 56;
        }
        if (key === "magnet" && lv === 0) {
          score += 22;
        }
      }

      if (this.skill === "average" && kind !== "evolution") {
        score += (this.rand() - 0.5) * 90;
      }
      if (mode === "chest" && kind === "evolution") {
        score += 5000;
      }

      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    });

    return bestIdx;
  }
}

export function summarizeWeapons(sim) {
  const active = sim.weapons.getActiveWeapons();
  const evolutions = [];
  const weapons = [];

  for (const w of active) {
    if (w.evolved) {
      evolutions.push(`${w.icon} ${w.name}`);
      weapons.push(`${w.icon}★`);
    } else {
      weapons.push(`${w.icon}${w.level}`);
    }
  }

  return {
    evolutionsCount: evolutions.length,
    evolutionsText: evolutions.length > 0 ? evolutions.join(", ") : "-",
    weaponsText: weapons.join(" "),
  };
}

export function buildDeathsByStage(results = []) {
  const timeline = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  const totalStages = Math.max(1, timeline.length);
  const byIndex = new Map();

  for (let i = 0; i < totalStages; i++) {
    const st = timeline[i];
    byIndex.set(i + 1, {
      stage: i + 1,
      id: st?.id || `stage_${i + 1}`,
      type: st?.type || "normal",
      deaths: 0,
    });
  }

  let wins = 0;
  let timeouts = 0;

  for (const r of results) {
    if (r.victory) {
      wins += 1;
    } else if (r.outcome === "timeout" || r.outcome === "afk_survived") {
      timeouts += 1;
    } else {
      const s = Math.max(1, Math.min(totalStages, r.stageReached || 1));
      const entry = byIndex.get(s);
      if (entry) entry.deaths += 1;
    }
  }

  const stages = Array.from(byIndex.values());
  const counts = {};
  for (const s of stages) {
    if (s.deaths > 0) {
      counts[`V${s.stage}:${s.id}`] = s.deaths;
    }
  }

  return {
    wins,
    timeouts,
    totalDeaths: results.length - wins - timeouts,
    stages,
    counts,
  };
}

export function formatDeathsByStage(deathsByStage) {
  if (!deathsByStage) return "-";
  const nonZero = (deathsByStage.stages || []).filter((s) => s.deaths > 0);
  if (nonZero.length === 0) return "ei kuolemia";
  return nonZero
    .map((s) => {
      const tag = s.type === "boss" ? `V${s.stage}(POMO)` : `V${s.stage}`;
      return `${tag}:${s.deaths}`;
    })
    .join(" ");
}

function aggregateStageMetrics(results = []) {
  const timeline = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  const totalStages = Math.max(1, timeline.length);
  const stages = [];

  for (let i = 0; i < totalStages; i++) {
    const st = timeline[i];
    let reached = 0;
    let sumAvgEnemies = 0;
    let sumAvgVisible = 0;
    let sumPeakEnemies = 0;
    let maxPeakEnemies = 0;
    let sumPeakVisible = 0;
    let sumHits = 0;
    let sumDamage = 0;

    for (const r of results) {
      const m = r.stageMetrics?.[i];
      if (!m || !m.reached) continue;
      reached += 1;
      sumAvgEnemies += m.avgEnemies || 0;
      sumAvgVisible += m.avgVisible || 0;
      sumPeakEnemies += m.peakEnemies || 0;
      if ((m.peakEnemies || 0) > maxPeakEnemies) {
        maxPeakEnemies = m.peakEnemies || 0;
      }
      sumPeakVisible += m.peakVisible || 0;
      sumHits += m.hits || 0;
      sumDamage += m.damage || 0;
    }

    const denom = Math.max(1, reached);
    stages.push({
      stage: i + 1,
      id: st?.id || `stage_${i + 1}`,
      type: st?.type || "normal",
      reached,
      avgEnemies: reached > 0 ? sumAvgEnemies / denom : 0,
      avgVisible: reached > 0 ? sumAvgVisible / denom : 0,
      avgPeakEnemies: reached > 0 ? sumPeakEnemies / denom : 0,
      maxPeakEnemies,
      avgPeakVisible: reached > 0 ? sumPeakVisible / denom : 0,
      avgHits: reached > 0 ? sumHits / denom : 0,
      avgDamage: reached > 0 ? sumDamage / denom : 0,
    });
  }

  return stages;
}

function aggregateBossMetrics(results = []) {
  const byType = {};
  for (const bType of BOSS_TYPE_ORDER) {
    byType[bType] = {
      type: bType,
      kills: 0,
      ttks: [],
      hits: [],
      maxHitPcts: [],
    };
  }

  for (const r of results) {
    const kills = Array.isArray(r.bossKills) ? r.bossKills : [];
    for (const k of kills) {
      if (!k || !k.type) continue;
      if (!byType[k.type]) {
        byType[k.type] = { type: k.type, kills: 0, ttks: [], hits: [], maxHitPcts: [] };
      }
      const bucket = byType[k.type];
      bucket.kills += 1;
      if (Number.isFinite(k.ttk)) bucket.ttks.push(k.ttk);
      if (Number.isFinite(k.hitsTaken)) bucket.hits.push(k.hitsTaken);
      if (Number.isFinite(k.maxSingleHitPct)) bucket.maxHitPcts.push(k.maxSingleHitPct);
    }
  }

  const summary = {};
  for (const [bType, b] of Object.entries(byType)) {
    const minTtk = b.ttks.length > 0 ? Math.min(...b.ttks) : null;
    const maxTtk = b.ttks.length > 0 ? Math.max(...b.ttks) : null;
    const medianTtk = calcMedian(b.ttks);
    const avgTtk = calcAvg(b.ttks);
    const minHits = b.hits.length > 0 ? Math.min(...b.hits) : null;
    const medianHits = calcMedian(b.hits);
    const avgHits = calcAvg(b.hits);
    const avgMaxHitPct = calcAvg(b.maxHitPcts);
    const peakMaxHitPct = b.maxHitPcts.length > 0 ? Math.max(...b.maxHitPcts) : null;

    summary[bType] = {
      type: bType,
      kills: b.kills,
      minTtk,
      medianTtk,
      avgTtk,
      maxTtk,
      minHits,
      medianHits,
      avgHits,
      avgMaxHitPct,
      peakMaxHitPct,
    };
  }

  return summary;
}

export function formatStageMetricsTable(stageMetrics = []) {
  return stageMetrics.map((s) => ({
    vaihe: s.type === "boss" ? `V${s.stage}(POMO)` : `V${s.stage}`,
    id: s.id,
    saavutettu: s.reached,
    kaVih: Number(s.avgEnemies.toFixed(1)),
    kaRuudulla: Number(s.avgVisible.toFixed(1)),
    kaHuippu: Number(s.avgPeakEnemies.toFixed(1)),
    maxHuippu: s.maxPeakEnemies,
    kaOsumat: Number(s.avgHits.toFixed(2)),
    kaVahinko: Number(s.avgDamage.toFixed(2)),
  }));
}

export function formatBossMetricsTable(scenarios = []) {
  const rows = [];
  for (const sc of scenarios) {
    if (!sc || !sc.bossMetrics) continue;
    for (const bType of BOSS_TYPE_ORDER) {
      const m = sc.bossMetrics[bType];
      if (!m || m.kills === 0) continue;
      rows.push({
        skenaario: sc.id || `${sc.summary?.profiili}/${sc.summary?.build}`,
        pomo: bType.replace("boss_", ""),
        kaadot: m.kills,
        minTtk: `${m.minTtk.toFixed(1)} s`,
        medTtk: `${m.medianTtk.toFixed(1)} s`,
        kaTtk: `${m.avgTtk.toFixed(1)} s`,
        maxTtk: `${m.maxTtk.toFixed(1)} s`,
        minOsumat: m.minHits,
        medOsumat: Math.round(m.medianHits),
        maxOsumaPct: m.peakMaxHitPct !== null ? `${(m.peakMaxHitPct * 100).toFixed(1)}%` : "-",
      });
    }
  }
  return rows;
}

export function formatAfkProbeTable(afkProbe) {
  if (!afkProbe || !Array.isArray(afkProbe.rows)) return [];
  return afkProbe.rows.map((r) => ({
    meta: r.metaLabel,
    vaihe: r.stageType === "boss" ? `V${r.stage}(POMO)` : `V${r.stage}`,
    id: r.stageId,
    saavutettu: `${r.reached}/${r.tested}`,
    minS: r.minSec !== null ? `${r.minSec.toFixed(1)} s` : "-",
    medS: r.medianSec !== null ? `${r.medianSec.toFixed(1)} s` : "-",
    maxS: r.maxSec !== null ? `${r.maxSec.toFixed(1)} s` : "-",
    "yli20s": `${r.survived20s}/${r.reached}`,
    tila: r.pass ? "PASS" : "FAIL",
  }));
}

export function runHeadlessRun({
  seed = null,
  meta = "none",
  skill = "human_optimal",
  build = "adaptive",
  maxTime = 900,
  cols = 50,
  rows = 34,
  stopOnVictory = true,
  afkAtStage = null,
  afkStageOffset = 0,
  afkMaxWatch = 45,
  collectStageMetrics = true,
  verbose = true,
} = {}) {
  const t0 = nowMs();
  const normSkill = normalizeSkill(skill);
  const normBuild = normalizeBuild(build);
  const metaMods = buildMetaModifiers(meta);

  const simRng = seed !== null && seed !== undefined ? createRng(seed) : null;
  const botRng = simRng ? simRng.fork("bot") : null;

  const sim = new GameSimulation({ particles: null, audio: null });
  const bot = new SurvivorBot({ skill: normSkill, build: normBuild, rng: botRng });

  sim.reset(metaMods, simRng ? { seed, rng: simRng } : null);

  const timeline = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  const totalStagesInit = Math.max(1, timeline.length);
  const stageBuckets = Array.from({ length: totalStagesInit }, () => ({
    reached: false,
    samples: 0,
    sumEnemies: 0,
    peakEnemies: 0,
    sumVisible: 0,
    peakVisible: 0,
    hits: 0,
    damage: 0,
    timeSec: 0,
  }));

  const activeBossTracks = new Map();
  const bossKills = [];

  const targetAfkStage =
    afkAtStage !== null && afkAtStage !== undefined ? Math.max(1, Math.floor(afkAtStage)) : null;
  let afkActive = normSkill === "afk";
  let afkElapsed = 0;
  let afkBossActiveElapsed = 0;
  let afkResult = null;

  let outcome = "timeout";
  let ticks = 0;
  const maxTicks = Math.ceil(Math.max(10, maxTime) / FIXED_DT);

  while (ticks < maxTicks) {
    // Tarkista vaihekohtaisen AFK-luotaimen laukaisu ennen liikepäätöstä
    if (!afkActive && targetAfkStage !== null) {
      const stIdxNow = sim.waves.stageIndex || 0;
      const stNumNow = stIdxNow + 1;
      if (stNumNow === targetAfkStage) {
        const stObj = sim.waves.getCurrentStage();
        if (stObj?.type === "boss") {
          if (sim.waves.bossState === "active") {
            if (afkBossActiveElapsed >= afkStageOffset) {
              afkActive = true;
            }
            afkBossActiveElapsed += FIXED_DT;
          }
        } else if (sim.waves.stageTimer >= afkStageOffset) {
          afkActive = true;
        }
      }
    }

    const move = afkActive
      ? { x: 0, y: 0 }
      : bot.getMoveVector(sim, FIXED_DT, cols, rows);

    const dmgBefore = sim.damageTaken;
    const stageIdxBefore = Math.min(totalStagesInit - 1, Math.max(0, sim.waves.stageIndex || 0));
    const tick = sim.step(FIXED_DT, move.x, move.y, cols, rows);
    ticks += 1;

    // Vaihekohtaisen vihollistiheyden ja paineen keruu (15 tickin / 0.25 s näytteistys)
    if (collectStageMetrics && !sim.waves.endlessMode) {
      const bucket = stageBuckets[stageIdxBefore];
      if (bucket) {
        bucket.reached = true;
        bucket.timeSec += FIXED_DT;
        if (tick.playerDamaged) {
          bucket.hits += 1;
          bucket.damage += Math.max(0, sim.damageTaken - dmgBefore);
        }
        if (ticks % 15 === 1) {
          const totalE = sim.enemies.list.length;
          let visE = 0;
          const px = sim.player.x;
          const py = sim.player.y;
          for (let i = 0; i < totalE; i++) {
            const e = sim.enemies.list[i];
            if (isOnScreen(e.x, e.y, px, py, cols, rows)) {
              visE += 1;
            }
          }
          bucket.samples += 1;
          bucket.sumEnemies += totalE;
          if (totalE > bucket.peakEnemies) bucket.peakEnemies = totalE;
          bucket.sumVisible += visE;
          if (visE > bucket.peakVisible) bucket.peakVisible = visE;
        }
      }
    }

    // Pomojen TTK- ja osumaseuranta
    if (tick.bossSpawned && tick.bossSpawned.id) {
      activeBossTracks.set(tick.bossSpawned.id, {
        type: tick.bossSpawned.type || "",
        name: tick.bossSpawned.name || "",
        spawnedAt: sim.elapsedTime,
      });
    }
    if (Array.isArray(tick.killedEnemies) && tick.killedEnemies.length > 0) {
      for (const dead of tick.killedEnemies) {
        if (!dead.isBoss) continue;
        const track = activeBossTracks.get(dead.id);
        const ttk = track ? Math.max(0, sim.elapsedTime - track.spawnedAt) : null;
        const maxHp = Math.max(1, dead.maxHp || 1);
        bossKills.push({
          id: dead.id,
          type: dead.type || track?.type || "",
          name: dead.name || track?.name || "",
          ttk,
          hitsTaken: dead.hitsTaken || 0,
          maxSingleHit: dead.maxSingleHit || 0,
          maxSingleHitPct: (dead.maxSingleHit || 0) / maxHp,
          maxHp,
          spawnedAt: track ? track.spawnedAt : null,
          killedAt: sim.elapsedTime,
        });
        activeBossTracks.delete(dead.id);
      }
    }

    if (afkActive) {
      afkElapsed += FIXED_DT;
    }

    if (tick.victoryBossName) {
      if (afkActive && targetAfkStage !== null) {
        afkResult = {
          stage: targetAfkStage,
          offset: afkStageOffset,
          reached: true,
          died: false,
          wonWhileAfk: true,
          survivalSec: afkElapsed,
          survived20s: true,
        };
        outcome = "victory";
        break;
      }
      if (stopOnVictory) {
        outcome = "victory";
        break;
      }
      sim.withRng(() => sim.waves.enterEndlessMode(null));
    }

    if (tick.chestOpened) {
      const choices = sim.getUpgradeChoices("chest", 3);
      const idx = bot.chooseUpgrade(choices, sim.upgrades, sim.player, "chest");
      if (choices[idx]) {
        sim.applyUpgradeChoice(choices[idx].id, false);
      }
    }

    while (sim.upgrades.pendingLevelUps > 0) {
      const choices = sim.getUpgradeChoices("levelup", 3);
      const idx = bot.chooseUpgrade(choices, sim.upgrades, sim.player, "levelup");
      if (!choices[idx]) break;
      sim.applyUpgradeChoice(choices[idx].id, true);
    }

    if (tick.gameOver) {
      outcome = "gameover";
      if (afkActive) {
        afkResult = {
          stage: targetAfkStage || 1,
          offset: afkStageOffset,
          reached: true,
          died: true,
          wonWhileAfk: false,
          survivalSec: afkElapsed,
          survived20s: afkElapsed > AFK_LIMIT_SEC,
        };
      }
      break;
    }

    if (afkActive && (targetAfkStage !== null || normSkill === "afk") && afkElapsed >= afkMaxWatch) {
      outcome = "afk_survived";
      afkResult = {
        stage: targetAfkStage || 1,
        offset: afkStageOffset,
        reached: true,
        died: false,
        wonWhileAfk: false,
        survivalSec: afkElapsed,
        survived20s: true,
      };
      break;
    }
  }

  if (targetAfkStage !== null && !afkResult) {
    afkResult = {
      stage: targetAfkStage,
      offset: afkStageOffset,
      reached: false,
      died: false,
      wonWhileAfk: false,
      survivalSec: null,
      survived20s: false,
    };
  }

  const stageInfo = sim.waves.getStageSummary();
  const totalStages = Math.max(1, stageInfo.total);
  const stageNum = outcome === "victory" ? totalStages : stageInfo.index + 1;
  const wpnSummary = summarizeWeapons(sim);
  const creditsEarned = calculateCreditsForRun(
    {
      runTime: sim.elapsedTime,
      runKills: sim.weapons.kills,
      runBosses: sim.runBossesDefeated,
      victory: sim.runVictoryEarned,
    },
    metaMods
  );
  const runtimeMs = Math.round(nowMs() - t0);

  const stageMetrics = stageBuckets.map((b, i) => ({
    stage: i + 1,
    reached: b.reached,
    avgEnemies: b.samples > 0 ? b.sumEnemies / b.samples : 0,
    peakEnemies: b.peakEnemies,
    avgVisible: b.samples > 0 ? b.sumVisible / b.samples : 0,
    peakVisible: b.peakVisible,
    hits: b.hits,
    damage: b.damage,
    timeSec: b.timeSec,
  }));

  const report = {
    seed: seed ?? null,
    metaLabel: metaMods._label,
    skill: normSkill,
    build: normBuild,
    outcome,
    victory: outcome === "victory",
    stageReached: stageNum,
    stageId: stageInfo.id || `stage_${stageNum}`,
    totalStages,
    stageLabel:
      outcome === "victory"
        ? `${totalStages}/${totalStages} (VOITTO)`
        : `${stageNum}/${totalStages} (${stageInfo.id || stageInfo.title})`,
    elapsedTime: sim.elapsedTime,
    timeFormatted: formatTime(sim.elapsedTime),
    level: sim.upgrades.level,
    kills: sim.weapons.kills,
    bossesDefeated: sim.runBossesDefeated,
    damageTaken: sim.damageTaken,
    hitsTaken: sim.hitsTaken,
    creditsEarned,
    chestsOpened: sim.chestsOpened,
    evolutionsCount: wpnSummary.evolutionsCount,
    evolutions: wpnSummary.evolutionsText,
    weapons: wpnSummary.weaponsText,
    fieldItems: { ...sim.fieldItemsCollected },
    stageMetrics,
    bossKills,
    afkResult,
    runtimeMs,
  };

  if (verbose) {
    console.table([
      {
        siemen: report.seed ?? "satunnainen",
        profiili: report.metaLabel,
        taito: report.skill,
        build: report.build,
        tulos: report.victory ? "VOITTO" : report.outcome === "gameover" ? "GAME OVER" : report.outcome.toUpperCase(),
        vaihe: report.stageLabel,
        aika: report.timeFormatted,
        taso: `LV ${report.level}`,
        tapot: report.kills,
        pomot: report.bossesDefeated,
        vahinko: `${report.damageTaken} (${report.hitsTaken} os.)`,
        krediitit: `+${report.creditsEarned} ¢`,
        evoluutiot: report.evolutions,
        aseet: report.weapons,
        kestoMs: `${report.runtimeMs} ms`,
      },
    ]);
  }

  return report;
}

function summarizeBatchResults({ results, meta, skill, build, totalMs }) {
  const count = Math.max(1, results.length);
  const wins = results.filter((r) => r.victory).length;
  const winRate = wins / count;
  const avg = (fn) => results.reduce((acc, r) => acc + fn(r), 0) / count;
  const deathsByStage = buildDeathsByStage(results);
  const deathsText = formatDeathsByStage(deathsByStage);
  const stageMetrics = aggregateStageMetrics(results);
  const bossMetrics = aggregateBossMetrics(results);

  const avgTime = avg((r) => r.elapsedTime);
  const avgStage = avg((r) => r.stageReached);
  const avgCredits = avg((r) => r.creditsEarned);
  const avgDamage = avg((r) => r.damageTaken);

  const summary = {
    profiili: results[0]?.metaLabel || describeMetaPreset(meta),
    taito: normalizeSkill(skill),
    build: normalizeBuild(build),
    siemenet: count,
    "läpäisy%": `${Math.round(winRate * 100)}% (${wins}/${count})`,
    kaVaihe: `${avgStage.toFixed(1)}/${results[0]?.totalStages || 11}`,
    kaAika: formatTime(avgTime),
    kaTaso: Number(avg((r) => r.level).toFixed(1)),
    kaTapot: Math.round(avg((r) => r.kills)),
    kaPomot: Number(avg((r) => r.bossesDefeated).toFixed(2)),
    kaVahinko: Number(avgDamage.toFixed(1)),
    kaKrediitit: `${Math.round(avgCredits)} ¢`,
    kaEvoluutiot: Number(avg((r) => r.evolutionsCount).toFixed(2)),
    kuolemat: deathsText,
    suoritusMs: `${totalMs} ms`,
  };

  return {
    summary,
    deathsByStage,
    deathsText,
    stageMetrics,
    bossMetrics,
    winRate,
    wins,
    count,
    avgStage,
    avgCredits,
    avgDamage,
    results,
    totalMs,
  };
}

export function runHeadlessBatch({
  runs = 10,
  seedStart = 1,
  seeds = null,
  meta = "none",
  skill = "human_optimal",
  build = "adaptive",
  maxTime = 900,
  cols = 50,
  rows = 34,
  verbose = true,
} = {}) {
  const seedList = Array.isArray(seeds) && seeds.length > 0
    ? seeds
    : Array.from(
        { length: Math.max(1, Math.min(500, Math.floor(runs || 10))) },
        (_, i) => seedStart + i
      );

  const t0 = nowMs();
  const results = [];

  for (let i = 0; i < seedList.length; i++) {
    results.push(
      runHeadlessRun({
        seed: seedList[i],
        meta,
        skill,
        build,
        maxTime,
        cols,
        rows,
        stopOnVictory: true,
        verbose: false,
      })
    );
  }

  const totalMs = Math.round(nowMs() - t0);
  const report = summarizeBatchResults({ results, meta, skill, build, totalMs });

  if (verbose) {
    console.info(
      `=== BOTTI-ERÄAJO // ${report.summary.profiili} [${report.summary.taito} / ${report.summary.build}] (${report.count} siementä) ===`
    );
    if (results.length <= 20) {
      console.table(
        results.map((r) => ({
          siemen: r.seed,
          tulos: r.victory ? "VOITTO" : r.outcome === "gameover" ? "GAME OVER" : r.outcome.toUpperCase(),
          vaihe: r.stageLabel,
          aika: r.timeFormatted,
          taso: `LV ${r.level}`,
          tapot: r.kills,
          pomot: r.bossesDefeated,
          vahinko: `${r.damageTaken} (${r.hitsTaken} os.)`,
          krediitit: `+${r.creditsEarned} ¢`,
          evoluutiot: r.evolutions,
          aseet: r.weapons,
        }))
      );
    }
    console.table([report.summary]);
  }

  return report;
}

// Vaihekohtainen 20 s AFK-luotain (V1–V11, 0-meta & täysi-meta)
export function runAfkProbeSuite({
  seeds = 20,
  seedStart = 1,
  metas = ["none", "max"],
  stages = null,
  build = "adaptive",
  pilotSkill = "superhuman",
  afkMaxWatch = 45,
  cols = 50,
  rows = 34,
  onCellComplete = null,
} = {}) {
  const t0 = nowMs();
  const timeline = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  const stageNumbers = Array.isArray(stages) && stages.length > 0
    ? stages
    : timeline.map((_, i) => i + 1);
  const seedCount = Math.max(1, Math.min(200, Math.floor(seeds || 20)));
  const rowsOut = [];

  for (const meta of metas) {
    const metaLabel = describeMetaPreset(meta);
    for (const stageNum of stageNumbers) {
      const stObj = timeline[stageNum - 1];
      const stageId = stObj?.id || `stage_${stageNum}`;
      const stageType = stObj?.type || "normal";

      let reached = 0;
      let died = 0;
      let survived20s = 0;
      const survivalSecs = [];

      for (let i = 0; i < seedCount; i++) {
        const seed = seedStart + i;
        const secondHalf = i % 2 === 1;
        let offset = 2.0;
        let skillForRun = pilotSkill;
        let afkAt = stageNum;

        if (stageType === "boss") {
          offset = secondHalf ? 2.5 : 0.0;
        } else if (stageNum === 1) {
          if (!secondHalf) {
            skillForRun = "afk";
            afkAt = null;
            offset = 0.0;
          } else {
            offset = 18.0;
          }
        } else {
          offset = secondHalf ? 20.0 : 2.0;
        }

        const r = runHeadlessRun({
          seed,
          meta,
          skill: skillForRun,
          build,
          maxTime: 900,
          cols,
          rows,
          stopOnVictory: true,
          afkAtStage: afkAt,
          afkStageOffset: offset,
          afkMaxWatch,
          collectStageMetrics: false,
          verbose: false,
        });

        const af = r.afkResult;
        if (af && af.reached) {
          reached += 1;
          if (af.died) died += 1;
          const sec = Number.isFinite(af.survivalSec) ? af.survivalSec : afkMaxWatch;
          survivalSecs.push(sec);
          if (!af.died || sec > AFK_LIMIT_SEC) {
            survived20s += 1;
          }
        }
      }

      const minSec = survivalSecs.length > 0 ? Math.min(...survivalSecs) : null;
      const maxSec = survivalSecs.length > 0 ? Math.max(...survivalSecs) : null;
      const medianSec = calcMedian(survivalSecs);
      const avgSec = calcAvg(survivalSecs);
      const pass = reached > 0 && survived20s === 0 && maxSec !== null && maxSec <= AFK_LIMIT_SEC;

      const cell = {
        meta,
        metaLabel,
        stage: stageNum,
        stageId,
        stageType,
        tested: seedCount,
        reached,
        died,
        survived20s,
        survived20sPct: reached > 0 ? Math.round((survived20s / reached) * 100) : 0,
        minSec,
        medianSec,
        avgSec,
        maxSec,
        pass,
      };
      rowsOut.push(cell);
      if (typeof onCellComplete === "function") {
        onCellComplete(cell, rowsOut.length, metas.length * stageNumbers.length);
      }
    }
  }

  const passedCells = rowsOut.filter((c) => c.pass).length;
  const totalCells = rowsOut.length;
  let worstCell = null;
  for (const c of rowsOut) {
    if (!worstCell || (c.maxSec ?? -1) > (worstCell.maxSec ?? -1)) {
      worstCell = c;
    }
  }

  return {
    seeds: seedCount,
    seedStart,
    metas,
    build,
    rows: rowsOut,
    passedCells,
    totalCells,
    allPass: totalCells > 0 && passedCells === totalCells,
    worstCell,
    totalMs: Math.round(nowMs() - t0),
  };
}

export function runMetaBenchmark(
  runsPerPreset = 10,
  {
    skill = "human_optimal",
    build = "adaptive",
    presets = ["none", "mid", "max"],
    seedStart = 1,
    maxTime = 900,
    cols = 50,
    rows = 34,
  } = {}
) {
  const summaries = [];
  const batches = [];

  for (const preset of presets) {
    const batch = runHeadlessBatch({
      runs: runsPerPreset,
      seedStart,
      meta: preset,
      skill,
      build,
      maxTime,
      cols,
      rows,
      verbose: false,
    });
    summaries.push(batch.summary);
    batches.push(batch);
  }

  console.info(
    `=== TASAPAINOTUSVERTAILU // ${runsPerPreset} siementä / profiili [${normalizeSkill(skill)} / ${normalizeBuild(build)}] (localStorage koskematon) ===`
  );
  console.table(summaries);

  return { summaries, batches };
}

export function getRegressionScenarios(mode = "core") {
  const m = String(mode || "core").toLowerCase().trim();
  const quickSuite = [
    { id: "super_0meta_adaptive", meta: "none", skill: "superhuman", build: "adaptive" },
    { id: "opt_max_adaptive", meta: "max", skill: "human_optimal", build: "adaptive" },
    { id: "opt_max_pulse_orbit", meta: "max", skill: "human_optimal", build: "pulse_orbit" },
    { id: "opt_max_lightning_lance", meta: "max", skill: "human_optimal", build: "lightning_lance" },
    { id: "opt_max_shockwave_acid", meta: "max", skill: "human_optimal", build: "shockwave_acid" },
  ];

  if (m === "quick") {
    return quickSuite;
  }

  const core = [
    ...quickSuite,
    { id: "opt_0meta_adaptive", meta: "none", skill: "human_optimal", build: "adaptive" },
    { id: "opt_mid_adaptive", meta: "mid", skill: "human_optimal", build: "adaptive" },
    { id: "avg_max_adaptive", meta: "max", skill: "average", build: "adaptive" },
  ];

  if (m === "full") {
    return [
      ...core,
      { id: "super_max_adaptive", meta: "max", skill: "superhuman", build: "adaptive" },
      { id: "opt_low_adaptive", meta: "low", skill: "human_optimal", build: "adaptive" },
      { id: "avg_0meta_adaptive", meta: "none", skill: "average", build: "adaptive" },
      { id: "avg_mid_adaptive", meta: "mid", skill: "average", build: "adaptive" },
    ];
  }

  return core;
}

export function evaluateRegressionCriteria(scenarioResults = [], { afkProbe = null } = {}) {
  const byId = new Map(scenarioResults.map((s) => [s.id, s]));
  const checks = [];

  const super0 = byId.get("super_0meta_adaptive");
  if (super0) {
    const pct = Math.round(super0.winRate * 100);
    checks.push({
      kriteeri: "1. Teoreettinen 0-meta läpäistävyys (superhuman adaptive > 0%)",
      mitattu: `${pct}% (${super0.wins}/${super0.count})`,
      tila: super0.wins >= 1 ? "PASS" : "FAIL",
    });
  }

  const optMax = byId.get("opt_max_adaptive");
  if (optMax) {
    const pct = Math.round(optMax.winRate * 100);
    checks.push({
      kriteeri: "2. Täysi-meta ihmismäinen botti (adaptive) 50–85%",
      mitattu: `${pct}% (${optMax.wins}/${optMax.count})`,
      tila: optMax.winRate >= 0.5 && optMax.winRate <= 0.85 ? "PASS" : "FAIL",
    });
  }

  const buildIds = [
    "opt_max_pulse_orbit",
    "opt_max_lightning_lance",
    "opt_max_shockwave_acid",
  ];
  const buildRuns = buildIds.map((id) => byId.get(id)).filter(Boolean);
  if (buildRuns.length === 3) {
    const passing50 = buildRuns.filter((b) => b.winRate >= 0.5).length;
    const detail = buildRuns
      .map((b) => `${b.summary.build}:${Math.round(b.winRate * 100)}%`)
      .join(", ");
    checks.push({
      kriteeri: "3. ≥3 eri buildia läpäisee täydellä metalla (≥50% / build)",
      mitattu: `${passing50}/3 ≥50% (${detail})`,
      tila: passing50 >= 3 ? "PASS" : "FAIL",
    });
  }

  const avgMax = byId.get("avg_max_adaptive");
  if (avgMax) {
    const pct = Math.round(avgMax.winRate * 100);
    const notAutomatic = avgMax.winRate <= 0.8 || avgMax.avgDamage >= 10;
    checks.push({
      kriteeri: "4. Täysi meta ei tee loppupelistä automaattista (average)",
      mitattu: `${pct}% läpäisy, ka. vahinko ${avgMax.avgDamage.toFixed(1)}`,
      tila: notAutomatic ? "PASS" : "FAIL",
    });
  }

  if (afkProbe && afkProbe.totalCells > 0) {
    const w = afkProbe.worstCell;
    const worstText = w
      ? `pahin ${w.metaLabel} V${w.stage}: max ${w.maxSec !== null ? w.maxSec.toFixed(1) : "?"}s (${w.survived20s}/${w.reached} >20s)`
      : "-";
    checks.push({
      kriteeri: "5. 20 s AFK-sääntö missä tahansa vaiheessa (V1–V11, 0-meta & max)",
      mitattu: `${afkProbe.passedCells}/${afkProbe.totalCells} solua PASS (${worstText})`,
      tila: afkProbe.allPass ? "PASS" : "FAIL",
    });
  }

  if (optMax && optMax.bossMetrics) {
    let allBossPass = true;
    const parts = [];
    for (const bType of BOSS_TYPE_ORDER) {
      const m = optMax.bossMetrics[bType];
      if (!m || m.kills === 0) {
        allBossPass = false;
        parts.push(`max/${bType.replace("boss_", "")}:0kaat`);
        continue;
      }
      const ok =
        m.minTtk >= BOSS_TTK_MIN_SEC &&
        m.medianTtk >= BOSS_TTK_MEDIAN_MIN_SEC &&
        m.medianTtk <= BOSS_TTK_MEDIAN_MAX_SEC;
      if (!ok) allBossPass = false;
      parts.push(
        `max/${bType.replace("boss_", "").slice(0, 3)}:${m.minTtk.toFixed(1)}/${m.medianTtk.toFixed(1)}s`
      );
    }
    checks.push({
      kriteeri: `6. Pomojen kestävyys (min ≥${BOSS_TTK_MIN_SEC}s, med ${BOSS_TTK_MEDIAN_MIN_SEC}–${BOSS_TTK_MEDIAN_MAX_SEC}s; täysi-meta)`,
      mitattu: parts.join(" "),
      tila: allBossPass ? "PASS" : "FAIL",
    });
  }

  return checks;
}

// Synkroninen regressioajo (käytetään Node CLI:ssä scripts/regress.mjs)
export function runRegressionSuite({
  seeds = 100,
  seedStart = 1,
  mode = "core",
  scenarios = null,
  runAfkProbe = false,
  afkSeeds = 20,
  maxTime = 900,
  cols = 50,
  rows = 34,
  onScenarioComplete = null,
  onAfkCellComplete = null,
} = {}) {
  const t0 = nowMs();
  const list = Array.isArray(scenarios) && scenarios.length > 0
    ? scenarios
    : getRegressionScenarios(mode);
  const completed = [];

  for (const sc of list) {
    const batch = runHeadlessBatch({
      runs: seeds,
      seedStart,
      meta: sc.meta,
      skill: sc.skill,
      build: sc.build,
      maxTime,
      cols,
      rows,
      verbose: false,
    });
    const entry = { id: sc.id, ...batch };
    completed.push(entry);
    if (typeof onScenarioComplete === "function") {
      onScenarioComplete(entry, completed.length, list.length);
    }
  }

  let afkProbe = null;
  if (runAfkProbe) {
    afkProbe = runAfkProbeSuite({
      seeds: afkSeeds,
      seedStart,
      metas: ["none", "max"],
      build: "adaptive",
      cols,
      rows,
      onCellComplete: onAfkCellComplete,
    });
  }

  const totalMs = Math.round(nowMs() - t0);
  const checks = evaluateRegressionCriteria(completed, { afkProbe });
  return {
    seeds,
    seedStart,
    mode,
    scenarios: completed,
    summaries: completed.map((s) => s.summary),
    afkProbe,
    checks,
    totalMs,
  };
}

// Selainystävällinen paloissa (chunked) ajettava 100 siemenen regressiotesti — EI jäädytä välilehteä!
export async function runRegressionSuiteAsync({
  seeds = 100,
  seedStart = 1,
  mode = "core",
  scenarios = null,
  chunkSize = 4,
  maxTime = 900,
  cols = 50,
  rows = 34,
  onProgress = null,
} = {}) {
  const t0 = nowMs();
  const list = Array.isArray(scenarios) && scenarios.length > 0
    ? scenarios
    : getRegressionScenarios(mode);
  const seedCount = Math.max(1, Math.min(500, Math.floor(seeds || 100)));
  const stepChunk = Math.max(1, Math.min(20, Math.floor(chunkSize || 4)));
  const completed = [];

  const yieldToMain = () => new Promise((resolve) => setTimeout(resolve, 0));

  for (let sIdx = 0; sIdx < list.length; sIdx++) {
    const sc = list[sIdx];
    const scT0 = nowMs();
    const results = [];

    for (let i = 0; i < seedCount; i += stepChunk) {
      const end = Math.min(seedCount, i + stepChunk);
      for (let k = i; k < end; k++) {
        results.push(
          runHeadlessRun({
            seed: seedStart + k,
            meta: sc.meta,
            skill: sc.skill,
            build: sc.build,
            maxTime,
            cols,
            rows,
            stopOnVictory: true,
            verbose: false,
          })
        );
      }

      if (typeof onProgress === "function") {
        onProgress({
          scenarioIndex: sIdx + 1,
          scenarioTotal: list.length,
          scenarioId: sc.id,
          doneSeeds: end,
          totalSeeds: seedCount,
        });
      }

      await yieldToMain();
    }

    const scMs = Math.round(nowMs() - scT0);
    const batch = summarizeBatchResults({
      results,
      meta: sc.meta,
      skill: sc.skill,
      build: sc.build,
      totalMs: scMs,
    });
    completed.push({ id: sc.id, ...batch });
  }

  const totalMs = Math.round(nowMs() - t0);
  const checks = evaluateRegressionCriteria(completed);

  console.info(
    `=== REGRESSIOTESTI VALMIS (${seedCount} siementä × ${list.length} skenaariota, ${(totalMs / 1000).toFixed(1)} s) ===`
  );
  console.table(completed.map((s) => s.summary));
  if (checks.length > 0) {
    console.table(checks);
  }

  return {
    seeds: seedCount,
    seedStart,
    mode,
    scenarios: completed,
    summaries: completed.map((s) => s.summary),
    checks,
    totalMs,
  };
}