import {
  PLAYER_CONFIG,
  WEAPONS,
  PASSIVES,
  EVOLUTIONS,
  WAVE_CONFIG,
  META_CONFIG,
  IS_FULL_EDITION,
  DEFAULT_SINGER_ID,
  getAvailableSingers,
  resolveSinger,
  DEFAULT_BOOK_MODE,
  resolveBookMode,
  RUNIC_SEALS,
  resolveRunicSeals,
} from "./config.js";
import { GameSimulation, FIXED_DT } from "./sim.js";
import { createRng } from "./rng.js";

const BOSS_TYPE_ORDER = IS_FULL_EDITION
  ? [
      "boss_warden",
      "boss_vortex",
      "boss_colossus",
      "boss_elk",
      "boss_weaver",
      "boss_forge_a",
      "boss_forge_b",
      "boss_swan",
      "boss_pike",
      "boss_sampo",
    ]
  : ["boss_warden", "boss_vortex", "boss_colossus"];
const AFK_LIMIT_SEC = 20.0;
const BOSS_TTK_MIN_SEC = 10.0;
const BOSS_TTK_MEDIAN_MIN_SEC = 15.0;
const BOSS_TTK_MEDIAN_MAX_SEC = 95.0;

const ACT_STAGE_RANGES = [
  [1, 4],
  [5, 8],
  [9, 11],
  [12, 15],
  [16, 19],
  [20, 22],
  [23, 26],
  [27, 30],
  [31, 33],
];

export const SKILL_PROFILES = ["afk", "charge", "kite", "average", "ref_human", "human_optimal", "superhuman"];

// Kalibroitu referenssi-ihmispelaaja (v1.9c-8d, ref_B_120ms): juuri selviää lukitusta Book I:stä 0-metalla (~43–48%)
export const REF_HUMAN_TUNING = {
  reactionMin: 0.10,
  reactionMax: 0.14,
  perceptionDelay: 0.11,
  steerJitterRad: 0.02,
  dirNoise: 0.6,
  dodgeScale: 1.15,
  hardMult: 1.0,
  projMargin: 2.25,
  tMaxProj: 0.84,
  crowdAheadWeight: 16.0,
  crowdFarWeight: 17.5,
  upgradeNoise: 0.0,
  use32Dirs: true,
  surgeReactionDelay: 0.04,
  surgeMinProjs: 2,
  surgeCloseCount: 4,
};

export function getDefaultMaxTime(startIdx = 0, endIdx = null, isSlice = false) {
  const tl = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  const lo = Math.max(0, Math.floor(startIdx || 0));
  const hi =
    endIdx !== null && endIdx !== undefined
      ? Math.min(tl.length - 1, Math.max(lo, Math.floor(endIdx)))
      : tl.length - 1;
  let sum = 0;
  for (let i = lo; i <= hi; i++) {
    sum += tl[i]?.duration || (tl[i]?.type === "boss" ? 75 : 45);
  }
  if (isSlice) {
    return Math.max(120, Math.ceil(sum * 1.55) + 60);
  }
  return Math.max(900, Math.ceil(sum * 1.45) + 150);
}

export function normalizeBookMode(book) {
  const k = String(book || DEFAULT_BOOK_MODE).toLowerCase().trim();
  if (k === "1" || k === "b1" || k === "book1" || k === "book_1") return "book_1";
  if (k === "2" || k === "b2" || k === "book2" || k === "book_2") return "book_2";
  if (k === "3" || k === "b3" || k === "book3" || k === "book_3") return "book_3";
  if (k === "all" || k === "full") return "full";
  return resolveBookMode(k).id;
}

export function resolveActRange(actNumber) {
  const tl = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  const maxStage = Math.max(1, tl.length);
  const act = Math.max(1, Math.min(ACT_STAGE_RANGES.length, Math.floor(Number(actNumber) || 1)));
  const [rawStart, rawEnd] = ACT_STAGE_RANGES[act - 1];
  const startStage = Math.min(maxStage, rawStart);
  const endStage = Math.max(startStage, Math.min(maxStage, rawEnd));
  return { act, startStage, endStage };
}

export function estimateLevelAtStageStart(stageNum) {
  const s = Math.max(1, Math.floor(Number(stageNum) || 1));
  if (s <= 1) return 1;
  if (s <= 11) return Math.round(1 + (s - 1) * 1.9);
  return Math.round(20 + (s - 11) * 1.3);
}

function countBossesBeforeIndex(timeline, stageIdx) {
  let count = 0;
  const lim = Math.min(timeline.length, Math.max(0, stageIdx));
  for (let i = 0; i < lim; i++) {
    if (timeline[i]?.type === "boss") count += 1;
  }
  return count;
}

function drainPendingLevelUps(sim, bot) {
  let safety = 0;
  while (sim.upgrades.pendingLevelUps > 0 && safety < 64) {
    safety += 1;
    const choices = sim.getUpgradeChoices("levelup", 3);
    const idx = bot.chooseUpgrade(choices, sim.upgrades, sim.player, "levelup");
    if (!choices[idx]) {
      sim.upgrades.pendingLevelUps = 0;
      break;
    }
    sim.applyUpgradeChoice(choices[idx].id, true);
  }
}

function advanceSimToLevel(sim, bot, targetLevel) {
  let guard = 0;
  while (sim.upgrades.level < targetLevel && guard < 200) {
    guard += 1;
    const xpMult = Math.max(0.5, sim.upgrades.metaModifiers?.xpMult || 1);
    const need = Math.max(1, Math.ceil((sim.upgrades.xpToNext - sim.upgrades.xp) / xpMult));
    sim.upgrades.addXp(need);
    drainPendingLevelUps(sim, bot);
  }
}

function openVirtualBossChest(sim, bot, bookNum) {
  sim.chestsOpened += 1;
  const choices = sim.getUpgradeChoices("chest", 3, {
    book: bookNum,
    chestNumber: sim.chestsOpened,
    isEndless: false,
  });
  const idx = bot.chooseUpgrade(choices, sim.upgrades, sim.player, "chest");
  if (choices[idx]) {
    sim.applyUpgradeChoice(choices[idx].id, false);
  }
}

function prepareStageSlice(sim, bot, timeline, {
  startIdx,
  endIdx,
  bookStartIdx,
  sliceLevel = null,
  sliceChests = null,
}) {
  const needsBuildUp =
    startIdx > bookStartIdx ||
    sliceLevel !== null ||
    sliceChests !== null;

  if (needsBuildUp) {
    if (sliceLevel === null && sliceChests === null) {
      let bossesSoFar = 0;
      for (let stIdx = 0; stIdx < startIdx; stIdx++) {
        const targetLv = estimateLevelAtStageStart(stIdx + 2);
        advanceSimToLevel(sim, bot, targetLv);
        if (timeline[stIdx]?.type === "boss") {
          bossesSoFar += 1;
          if (sim.chestsOpened < bossesSoFar) {
            const bookNum =
              Number(timeline[stIdx]?.book) || (stIdx >= 22 ? 3 : stIdx >= 11 ? 2 : 1);
            openVirtualBossChest(sim, bot, bookNum);
          }
        }
      }
    } else {
      const targetLv =
        sliceLevel !== null
          ? Math.max(1, Math.floor(Number(sliceLevel) || 1))
          : estimateLevelAtStageStart(startIdx + 1);
      const targetChests =
        sliceChests !== null
          ? Math.max(0, Math.floor(Number(sliceChests) || 0))
          : countBossesBeforeIndex(timeline, startIdx);

      const chestMilestones = [];
      for (let c = 1; c <= targetChests; c++) {
        const lvAt = Math.min(targetLv, Math.max(6, Math.round((targetLv * c) / (targetChests + 0.35))));
        chestMilestones.push({ chestNum: c, lvAt, bookNum: c >= 7 ? 3 : c >= 4 ? 2 : 1 });
      }
      for (let m = 0; m < chestMilestones.length; m++) {
        const ms = chestMilestones[m];
        advanceSimToLevel(sim, bot, ms.lvAt);
        if (sim.chestsOpened < ms.chestNum) {
          openVirtualBossChest(sim, bot, ms.bookNum);
        }
      }
      advanceSimToLevel(sim, bot, targetLv);
      while (sim.chestsOpened < targetChests) {
        const nextNum = sim.chestsOpened + 1;
        openVirtualBossChest(sim, bot, nextNum >= 7 ? 3 : nextNum >= 4 ? 2 : 1);
      }
    }

    sim.upgrades.xp = 0;
    sim.upgrades.xpRemainder = 0;
    sim.player.hp = sim.player.maxHp;
    sim.player.surgeCooldown = 0;
  }

  sim.withRng(() => {
    if (startIdx !== bookStartIdx) {
      sim.waves.jumpToStage(startIdx, sim.enemies, null);
    }
    sim.waves.startStageIndex = startIdx;
    sim.waves.endStageIndex = endIdx;
  });
}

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

export function normalizeSkill(skill) {
  const k = String(skill || "human_optimal").toLowerCase().trim();
  if (k === "average") return "average";
  if (k === "ref_human" || k === "refhuman" || k === "ref") return "ref_human";
  if (k === "afk" || k === "afkbot") return "afk";
  if (k === "charge" || k === "chargebot" || k === "rush") return "charge";
  if (k === "kite" || k === "kitebot" || k === "kiter") return "kite";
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
export function buildMetaModifiers(preset = "none", seals = []) {
  const catalog = Object.values(META_CONFIG.upgrades || {}).filter(
    (cfg) => !cfg.edition || cfg.edition !== "full" || IS_FULL_EDITION
  );
  const levels = {};

  if (typeof preset === "number" && Number.isFinite(preset)) {
    const lv = Math.max(0, Math.floor(preset));
    for (const cfg of catalog) {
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
    for (const cfg of catalog) {
      levels[cfg.id] = Math.min(cfg.maxLevel, uniformLv);
    }
  } else if (preset && typeof preset === "object") {
    for (const cfg of catalog) {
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
    surgeCooldownReduction: 0,
    rerollsBonus: 0,
  };

  let totalLevels = 0;
  let maxTotalLevels = 0;

  for (const cfg of catalog) {
    const lv = levels[cfg.id] || 0;
    totalLevels += lv;
    maxTotalLevels += cfg.maxLevel || 0;
    if (lv > 0 && cfg.effect && cfg.effect in totals) {
      totals[cfg.effect] += getMetaUpgradeTotal(cfg, lv);
    }
  }

  const activeSeals = resolveRunicSeals(seals);
  const sealModifiers = {
    seals: activeSeals,
    count: activeSeals.length,
    enemySpeedMult: 1,
    spawnRateMult: 1,
    enemyHpMult: 1,
    bossHpMult: 1,
    maxHpDelta: 0,
    noHealDrops: false,
    extraElites: 0,
    currencyBonus: 0,
  };
  for (let i = 0; i < activeSeals.length; i++) {
    const def = RUNIC_SEALS[activeSeals[i]];
    if (!def) continue;
    const ef = def.effects || {};
    if (ef.enemySpeedMult) sealModifiers.enemySpeedMult *= ef.enemySpeedMult;
    if (ef.spawnRateMult) sealModifiers.spawnRateMult *= ef.spawnRateMult;
    if (ef.enemyHpMult) sealModifiers.enemyHpMult *= ef.enemyHpMult;
    if (ef.bossHpMult) sealModifiers.bossHpMult *= ef.bossHpMult;
    if (ef.maxHpDelta) sealModifiers.maxHpDelta += ef.maxHpDelta;
    if (ef.noHealDrops) sealModifiers.noHealDrops = true;
    if (ef.extraElites) sealModifiers.extraElites += ef.extraElites;
    if (def.currencyBonus) sealModifiers.currencyBonus += def.currencyBonus;
  }

  return {
    ...totals,
    damageMult: 1 + totals.damageBonus,
    fireRateMult: 1 + totals.fireRateBonus,
    speedMult: 1 + totals.speedBonus,
    pickupMult: 1 + totals.pickupBonus,
    areaMult: 1 + totals.areaBonus,
    xpMult: 1 + totals.xpBonus,
    surgeCooldownMult: Math.max(0.5, 1 - totals.surgeCooldownReduction),
    currencyMult: (1 + totals.currencyBonus) * (1 + sealModifiers.currencyBonus),
    seals: activeSeals,
    sealCurrencyBonus: sealModifiers.currencyBonus,
    sealModifiers,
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
  forge_anvil: 31,
  lance: 29,
  kantele_string: 28,
  shockwave: 27,
  mire_well: 27,
  soul_tether: 27,
  acid: 25,
};

const PASSIVE_PRIORITY = {
  might: 28,
  haste: 26,
  speed: 24,
  crit: 24,
  vitality: 22,
  armor_break: 22,
  duration: 21,
  swiftness: 21,
  magnet: 20,
  area: 19,
};

export class SurvivorBot {
  constructor({ skill = "human_optimal", build = "adaptive", rng = null, tuning = null } = {}) {
    this.skill = normalizeSkill(skill);
    this.build = normalizeBuild(build);
    this.profile = BUILD_PROFILES[this.build];
    this.refTuning = this.skill === "ref_human" ? { ...REF_HUMAN_TUNING, ...(tuning || {}) } : null;

    if (this.skill === "average") {
      this.reactionRange = [0.28, 0.36];
      this.perceptionDelay = 0.3;
      this.steerJitterRad = 0.32;
    } else if (this.skill === "ref_human") {
      this.reactionRange = [this.refTuning.reactionMin, this.refTuning.reactionMax];
      this.perceptionDelay = this.refTuning.perceptionDelay;
      this.steerJitterRad = this.refTuning.steerJitterRad;
    } else if (this.skill === "charge") {
      this.reactionRange = [0.08, 0.12];
      this.perceptionDelay = 0;
      this.steerJitterRad = 0;
    } else if (this.skill === "kite") {
      this.reactionRange = [0.18, 0.24];
      this.perceptionDelay = 0.18;
      this.steerJitterRad = 0.04;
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
    this.kiteAngle = 0;
    this.decisionTimer = 0;
    this.cachedMoveX = 0;
    this.cachedMoveY = 0;
    this.surgeThreatTime = 0;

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
    let nearestPylon = null;
    let nearestPylonDist = Infinity;
    let pylonEdgeDir = null;
    let nearestHexCantor = null;
    let nearestHexDist = Infinity;
    let hexCantorEdgeDir = null;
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
        } else if (
          e.type === "shield_pylon" ||
          e.type === "jawbone_pillar" ||
          e.type === "sampo_pillar"
        ) {
          const len = Math.max(0.001, Math.hypot(dx, dy));
          pylonEdgeDir = { x: dx / len, y: dy / len };
        } else if (e.type === "hex_cantor") {
          const len = Math.max(0.001, Math.hypot(dx, dy));
          hexCantorEdgeDir = { x: dx / len, y: dy / len };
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
      if (
        (e.type === "shield_pylon" ||
          e.type === "jawbone_pillar" ||
          e.type === "sampo_pillar") &&
        dist < nearestPylonDist
      ) {
        nearestPylonDist = dist;
        nearestPylon = e;
      }
      if (e.type === "hex_cantor" && dist < nearestHexDist) {
        nearestHexDist = dist;
        nearestHexCantor = e;
      }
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
            e.aiState === "slam_windup" ||
            e.aiState === "sweep_windup" ||
            e.aiState === "loom_windup" ||
            e.aiState === "net_windup" ||
            e.aiState === "shuttle_windup" ||
            e.aiState === "fan_windup"));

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
            const len = e.isBoss
              ? e.bossArchetype === "pike"
                ? 24.0
                : e.bossArchetype === "elk"
                  ? 17.5
                  : 13.5
              : 8.5;
            telegraphs.push({
              kind: "line",
              x1: e.x,
              y1: e.y,
              x2: e.x + e.chargeDirX * len,
              y2: e.y + e.chargeDirY * len,
              width: (e.hitRadius || 0.55) + (e.isBoss ? 2.15 : 1.45),
              weight: e.isBoss ? 275 : 165,
            });
          } else if (e.aiState === "pulse_windup") {
            const arms = e.cfg?.crossArms || 6;
            for (let arm = 0; arm < arms; arm++) {
              const a = e.crossAngle + (arm * Math.PI * 2) / arms;
              telegraphs.push({
                kind: "line",
                x1: e.x,
                y1: e.y,
                x2: e.x + Math.cos(a) * 16,
                y2: e.y + Math.sin(a) * 16,
                width: 1.85,
                weight: 185,
              });
            }
          } else if (e.aiState === "loom_windup") {
            const arms = e.activeLoomArms || e.cfg?.loomArms || 4;
            const beamLen = e.cfg?.loomLength || 22;
            const spinLead = (e.loomSpinDir || 1) * 0.22;
            for (let arm = 0; arm < arms; arm++) {
              const a0 = e.loomAngle + (arm * Math.PI * 2) / arms;
              telegraphs.push({
                kind: "line",
                x1: e.x,
                y1: e.y,
                x2: e.x + Math.cos(a0) * beamLen,
                y2: e.y + Math.sin(a0) * beamLen,
                width: 2.15,
                weight: 225,
              });
              const a1 = a0 + spinLead;
              telegraphs.push({
                kind: "line",
                x1: e.x,
                y1: e.y,
                x2: e.x + Math.cos(a1) * beamLen,
                y2: e.y + Math.sin(a1) * beamLen,
                width: 2.1,
                weight: 165,
              });
            }
          } else if (e.aiState === "net_windup") {
            for (let side = -1; side <= 1; side += 2) {
              telegraphs.push({
                kind: "cone",
                x: e.x,
                y: e.y,
                angle: e.netAngle + side * 0.56,
                halfSpread: 0.36,
                range: 16,
                weight: 140,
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
          } else if (e.aiState === "shuttle_windup" || e.aiState === "fan_windup") {
            const baseA = e.aiState === "shuttle_windup" ? e.shuttleAngle : e.fanAngle;
            const spread = e.cfg?.shuttleSpread || e.cfg?.fanSpread || 0.2;
            telegraphs.push({
              kind: "cone",
              x: e.x,
              y: e.y,
              angle: baseA,
              halfSpread: spread * 2.2 + 0.12,
              range: 15,
              weight: 140,
            });
          } else if (e.aiState === "sweep_windup") {
            const gap = e.cfg?.sweepGapHalfAngle || 0.32;
            for (let side = -1; side <= 1; side += 2) {
              telegraphs.push({
                kind: "cone",
                x: e.x,
                y: e.y,
                angle: e.sweepAngle + side * (gap + 0.42),
                halfSpread: 0.4,
                range: 15,
                weight: 135,
              });
            }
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

    // Frost Weaverin aktiiviset pyörivät loimilangat (nykyhetki + 0.36s pyörimisennakko)
    for (let i = 0; i < sim.enemies.list.length; i++) {
      const b = sim.enemies.list[i];
      if (!b.isBoss || b.bossArchetype !== "weaver" || b.aiState !== "loom_sweep") continue;
      const arms = b.activeLoomArms || b.cfg?.loomArms || 4;
      const len = b.cfg?.loomLength || 22.0;
      const spinSpd = (b.cfg?.loomSpinSpeed || 0.62) * (b.shieldActive ? 0.85 : 1.0);
      const lead = (b.loomSpinDir || 1) * spinSpd * 0.36;
      for (let arm = 0; arm < arms; arm++) {
        const a0 = b.loomAngle + (arm * Math.PI * 2) / arms;
        telegraphs.push({
          kind: "line",
          x1: b.x,
          y1: b.y,
          x2: b.x + Math.cos(a0) * len,
          y2: b.y + Math.sin(a0) * len,
          width: 2.35,
          weight: 340,
        });
        const a1 = a0 + lead;
        telegraphs.push({
          kind: "line",
          x1: b.x,
          y1: b.y,
          x2: b.x + Math.cos(a1) * len,
          y2: b.y + Math.sin(a1) * len,
          width: 2.45,
          weight: 300,
        });
      }
    }

    // Forge Twinsin sula lanka (varoitusviiva + pyörivä aktiivilanka ennakolla)
    for (let i = 0; i < sim.enemies.list.length; i++) {
      const a = sim.enemies.list[i];
      if (!a.isBoss || a.bossArchetype !== "forge_twin" || !a.isPrimaryTwin || !a.partnerId) continue;
      if (a.aiState !== "tether_windup" && a.aiState !== "tether_active") continue;
      const b = sim.enemies.findBossById(a.partnerId);
      if (!b) continue;
      const isAct = a.aiState === "tether_active";
      telegraphs.push({
        kind: "line",
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        width: isAct ? 2.4 : 1.95,
        weight: isAct ? 350 : 220,
      });
      if (isAct) {
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const halfLen = Math.hypot(b.x - a.x, b.y - a.y) * 0.5;
        const baseA = Math.atan2(b.y - a.y, b.x - a.x);
        const leadA = baseA + (a.tetherSpinDir || 1) * (a.cfg?.tetherSpinSpeed || 0.76) * 0.32;
        telegraphs.push({
          kind: "line",
          x1: mx - Math.cos(leadA) * halfLen,
          y1: my - Math.sin(leadA) * halfLen,
          x2: mx + Math.cos(leadA) * halfLen,
          y2: my + Math.sin(leadA) * halfLen,
          width: 2.35,
          weight: 280,
        });
      }
    }

    // Broken Sampo Grain-pilarien polttavat langat
    const sPillarSegs = sim.enemies.getActiveSampoPillarSegments
      ? sim.enemies.getActiveSampoPillarSegments()
      : [];
    for (let i = 0; i < sPillarSegs.length; i++) {
      const s = sPillarSegs[i];
      telegraphs.push({
        kind: "line",
        x1: s.x1,
        y1: s.y1,
        x2: s.x2,
        y2: s.y2,
        width: 2.1,
        weight: 300,
      });
    }

    // Book III: Tether-Pair (○─○) leikkaavat langat
    const pairSegs = sim.enemies.getActivePairTetherSegments
      ? sim.enemies.getActivePairTetherSegments()
      : [];
    for (let i = 0; i < pairSegs.length; i++) {
      const s = pairSegs[i];
      telegraphs.push({
        kind: "line",
        x1: s.x1,
        y1: s.y1,
        x2: s.x2,
        y2: s.y2,
        width: (s.hitRadius || 0.78) + 1.0,
        weight: 225,
      });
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

    const hazardZones = [];
    const eZones = sim.enemies.hazardZones || [];
    for (let i = 0; i < eZones.length; i++) {
      const z = eZones[i];
      const intersects =
        Math.abs(z.x - px) <= halfW + z.radius + 1 &&
        Math.abs(z.y - py) <= halfH + z.radius + 1;
      if (!intersects) continue;
      let zSeen = this.zoneSeenAt.get(z);
      if (zSeen === undefined) {
        zSeen = now;
        this.zoneSeenAt.set(z, zSeen);
      }
      if (now - zSeen >= delay * 0.85) {
        hazardZones.push(z);
      }
    }

    // Book III: Burrower !-nousupisteet & Black Swan piilotettu nousupiste
    for (let i = 0; i < sim.enemies.list.length; i++) {
      const e = sim.enemies.list[i];
      if (e.type === "burrower" && e.aiState === "emerge_windup") {
        if (isOnScreen(e.x, e.y, px, py, cols, rows)) {
          hazardZones.push({ x: e.x, y: e.y, radius: 2.35, timer: e.stateTimer || 0.4 });
        }
      } else if (
        e.bossArchetype === "swan" &&
        e.aiState === "emerge_windup" &&
        !e.emergeRevealed
      ) {
        if (isOnScreen(e.emergeX, e.emergeY, px, py, cols, rows)) {
          hazardZones.push({ x: e.emergeX, y: e.emergeY, radius: 4.0, timer: e.stateTimer || 0.35 });
        }
      }
    }

    // Book III: Shatter-Hulk kuolemanjälkeiset viiveräjähdykset (1.2 s, 2 DMG)
    const shatterBombs = [];
    const rawBombs = sim.enemies.shatterBombs || [];
    for (let i = 0; i < rawBombs.length; i++) {
      const b = rawBombs[i];
      const r = b.radius || 5.0;
      const intersects =
        Math.abs(b.x - px) <= halfW + r + 1 &&
        Math.abs(b.y - py) <= halfH + r + 1;
      if (!intersects) continue;
      let bSeen = this.zoneSeenAt.get(b);
      if (bSeen === undefined) {
        bSeen = now;
        this.zoneSeenAt.set(b, bSeen);
      }
      if (now - bSeen >= delay * 0.75) {
        shatterBombs.push(b);
      }
    }

    const activeCur = sim.enemies.getActiveSwanCurrent
      ? sim.enemies.getActiveSwanCurrent()
      : null;
    const curVx = activeCur ? Math.cos(activeCur.angle) * (activeCur.speed || 0) : 0;
    const curVy = activeCur ? Math.sin(activeCur.angle) * (activeCur.speed || 0) : 0;
    const curProjVx = activeCur ? Math.cos(activeCur.angle) * (activeCur.projPush || 0) : 0;
    const curProjVy = activeCur ? Math.sin(activeCur.angle) * (activeCur.projPush || 0) : 0;

    // Frost Weaver Breaker Pads (ruudulla näkyvät + reunaindikaattori ◈)
    let nearestBreakerPad = null;
    let nearestPadDist = Infinity;
    let padEdgeDir = null;
    const bPads = sim.enemies.breakerPads || [];
    for (let i = 0; i < bPads.length; i++) {
      const pad = bPads[i];
      const dx = pad.x - px;
      const dy = pad.y - py;
      if (isOnScreen(pad.x, pad.y, px, py, cols, rows)) {
        const d = Math.hypot(dx, dy);
        if (d < nearestPadDist) {
          nearestPadDist = d;
          nearestBreakerPad = pad;
        }
      } else {
        const len = Math.max(0.001, Math.hypot(dx, dy));
        if (!padEdgeDir) padEdgeDir = { x: dx / len, y: dy / len };
      }
    }

    // Iron Elk Crag-Pillars (ruudulla näkyvät)
    const visiblePillars = [];
    const ePillars = sim.enemies.elkPillars || [];
    for (let i = 0; i < ePillars.length; i++) {
      const pil = ePillars[i];
      if (pil.state !== "active") continue;
      if (isOnScreen(pil.x, pil.y, px, py, cols, rows)) {
        visiblePillars.push(pil);
      }
    }

    // Book III: Broken Sampo Final Verse -laatat (♪), vaarasektorit, Black Swan -särkkä & Pike-suoaltaat
    let nearestSampoTile = null;
    let nearestTileDist = Infinity;
    let sampoTileEdgeDir = null;
    const sTiles = sim.enemies.sampoTiles || [];
    for (let i = 0; i < sTiles.length; i++) {
      const tile = sTiles[i];
      const dx = tile.x - px;
      const dy = tile.y - py;
      if (isOnScreen(tile.x, tile.y, px, py, cols, rows)) {
        const d = Math.hypot(dx, dy);
        if (d < nearestTileDist) {
          nearestTileDist = d;
          nearestSampoTile = tile;
        }
      } else {
        const len = Math.max(0.001, Math.hypot(dx, dy));
        if (!sampoTileEdgeDir) sampoTileEdgeDir = { x: dx / len, y: dy / len };
      }
    }

    const sampoSectors = [];
    const rawSectors = sim.enemies.sampoSectors || [];
    for (let i = 0; i < rawSectors.length; i++) {
      const sec = rawSectors[i];
      const owner = sim.enemies.findBossById(sec.ownerBossId);
      if (!owner || owner.aiState === "stunned") continue;
      sampoSectors.push({
        x: owner.x,
        y: owner.y,
        angle: sec.angle,
        sectorCount: sec.sectorCount,
        halfWidth: sec.halfWidth,
        radius: sec.radius,
        spinSpeed: sec.spinSpeed,
        spinDir: sec.spinDir,
        active: sec.state === "active",
      });
    }

    let nearestSwanShoal = null;
    let nearestShoalDist = Infinity;
    let shoalEdgeDir = null;
    const shoals = sim.enemies.swanShoals || [];
    for (let i = 0; i < shoals.length; i++) {
      const sh = shoals[i];
      if (sh.revealed) continue;
      const dx = sh.x - px;
      const dy = sh.y - py;
      if (isOnScreen(sh.x, sh.y, px, py, cols, rows)) {
        const d = Math.hypot(dx, dy);
        if (d < nearestShoalDist) {
          nearestShoalDist = d;
          nearestSwanShoal = sh;
        }
      } else {
        const len = Math.max(0.001, Math.hypot(dx, dy));
        if (!shoalEdgeDir) shoalEdgeDir = { x: dx / len, y: dy / len };
      }
    }

    const pikePools = sim.enemies.pikePools || [];

    // Book II maastohaasteet (näkyvät)
    const visibleHazards = [];
    const hList = sim.hazards?.list || [];
    for (let i = 0; i < hList.length; i++) {
      const h = hList[i];
      if (h.state === "telegraph") continue;
      const ext = h.radius > 0 ? h.radius + 1 : Math.max(h.halfLen || 0, h.halfWidth || 0) + 1;
      if (Math.abs(h.x - px) <= halfW + ext && Math.abs(h.y - py) <= halfH + ext) {
        visibleHazards.push(h);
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
      hazardZones,
      shatterBombs,
      curVx,
      curVy,
      curProjVx,
      curProjVy,
      visibleHazards,
      visiblePillars,
      nearestBreakerPad,
      padEdgeDir,
      nearestSampoTile,
      sampoTileEdgeDir,
      sampoSectors,
      nearestSwanShoal,
      shoalEdgeDir,
      pikePools,
      telegraphs,
      visibleBoss,
      bossEdgeDir,
      nearestPylon,
      pylonEdgeDir,
      nearestHexCantor,
      hexCantorEdgeDir,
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
    const isRefHuman = this.skill === "ref_human";
    const isSuperhuman = this.skill === "superhuman";
    const rt = this.refTuning;
    const dodgeScale = isAverage ? 0.44 : isRefHuman ? rt.dodgeScale : isSuperhuman ? 1.35 : 1.0;

    const tHalf = 0.11;
    const tShort = 0.22;
    const tMid = 0.45;
    const tLong = 0.85;

    const curVx = ctx.curVx || 0;
    const curVy = ctx.curVy || 0;
    const vxP = dirX * ctx.speed + curVx;
    const vyP = dirY * ctx.speed + curVy;

    const p0x = ctx.px + vxP * tHalf;
    const p0y = ctx.py + vyP * tHalf;
    const p1x = ctx.px + vxP * tShort;
    const p1y = ctx.py + vyP * tShort;
    const p2x = ctx.px + vxP * tMid;
    const p2y = ctx.py + vyP * tMid;
    const p3x = ctx.px + vxP * tLong;
    const p3y = ctx.py + vyP * tLong;

    let score = 0;

    let crowdAhead = 0;
    let crowdFar = 0;
    const hardMult = isAverage ? 0.68 : isRefHuman ? rt.hardMult : 1.0;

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
      if (!isAverage && (!isRefHuman || rt.crowdFarWeight > 0)) {
        const d3 = Math.hypot(p3x - (e.x + vx * tLong * 0.55), p3y - (e.y + vy * tLong * 0.55));
        if (d3 < safeR + 1.8) {
          crowdFar += e.isBoss ? 3.8 : e.size >= 2 ? 1.8 : 1.0;
        }
      }
    }

    score -= crowdAhead * (isAverage ? 7 : isRefHuman ? rt.crowdAheadWeight : 16);
    if (!isAverage) {
      score -= crowdFar * (isRefHuman ? rt.crowdFarWeight : isSuperhuman ? 20 : 15);
    }

    const projMargin = isAverage ? 1.6 : isRefHuman ? rt.projMargin : isSuperhuman ? 2.35 : 2.15;
    const curProjVx = ctx.curProjVx || 0;
    const curProjVy = ctx.curProjVy || 0;

    for (let i = 0; i < ctx.nearProjs.length; i++) {
      const p = ctx.nearProjs[i];
      const rx = p.x - ctx.px;
      const ry = p.y - ctx.py;
      const rvx = p.vx + curProjVx - vxP;
      const rvy = p.vy + curProjVy - vyP;
      const rvSq = rvx * rvx + rvy * rvy;
      let tClose = 0;
      if (rvSq > 1e-4) {
        const tMaxProj = isSuperhuman ? 0.95 : isRefHuman ? (rt.tMaxProj ?? 0.82) : 0.68;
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

    // Book II–III maavaaravyöhykkeiden väistö (Hex-Brand, Burrower !, Swan emerge)
    for (let i = 0; i < ctx.hazardZones.length; i++) {
      const z = ctx.hazardZones[i];
      const safeR = (z.radius || 2.5) + 0.85;
      const urgency = z.timer <= 0.55 ? 1.75 : z.timer <= 0.9 ? 1.15 : 0.72;
      const d1 = Math.hypot(p1x - z.x, p1y - z.y);
      const d2 = Math.hypot(p2x - z.x, p2y - z.y);
      if (d1 < safeR) {
        score -= (safeR - d1) * 130 * urgency * dodgeScale;
      }
      if (d2 < safeR) {
        score -= (safeR - d2) * 95 * urgency * dodgeScale;
      }
    }

    // Book III: Shatter-Hulk viiveräjähdysten väistö (kova paino, estää XP:n haun pommin sisältä)
    let inShatterDanger = false;
    for (let i = 0; i < ctx.shatterBombs.length; i++) {
      const b = ctx.shatterBombs[i];
      const safeR = (b.radius || 5.0) + 1.1;
      const urgency = b.timer <= 0.45 ? 1.85 : b.timer <= 0.85 ? 1.3 : 0.95;
      const d0 = Math.hypot(ctx.px - b.x, ctx.py - b.y);
      const d1 = Math.hypot(p1x - b.x, p1y - b.y);
      const d2 = Math.hypot(p2x - b.x, p2y - b.y);
      if (d0 < safeR + 0.8) inShatterDanger = true;
      if (d1 < safeR) {
        score -= (safeR - d1) * 215 * urgency * dodgeScale;
      }
      if (d2 < safeR) {
        score -= (safeR - d2) * 165 * urgency * dodgeScale;
      }
      if (d0 < safeR && d2 > d0) {
        score += (d2 - d0) * 140 * urgency * dodgeScale;
      }
    }

    // Book III: Broken Sampo pyörivät vaarasektorit & Abyssal Pike suoaltaat
    for (let i = 0; i < ctx.sampoSectors.length; i++) {
      const sec = ctx.sampoSectors[i];
      const leadAngle = sec.angle + (sec.active ? (sec.spinDir || 1) * (sec.spinSpeed || 0.52) * 0.25 : 0);
      const pts = [
        [p1x, p1y, sec.angle, sec.active ? 320 : 145],
        [p2x, p2y, leadAngle, sec.active ? 220 : 120],
      ];
      for (let pi = 0; pi < pts.length; pi++) {
        const [qx, qy, refA, pen] = pts[pi];
        const dist = Math.hypot(qx - sec.x, qy - sec.y);
        if (dist > sec.radius + 0.8 || dist < 1.8) continue;
        const qAng = Math.atan2(qy - sec.y, qx - sec.x);
        for (let k = 0; k < sec.sectorCount; k++) {
          const armA = refA + (k * Math.PI * 2) / sec.sectorCount;
          const diff = Math.abs(normalizeAngleDiff(qAng, armA));
          if (diff <= sec.halfWidth + 0.16) {
            score -= (1 - diff / (sec.halfWidth + 0.2)) * pen * dodgeScale;
          }
        }
      }
    }

    for (let i = 0; i < ctx.pikePools.length; i++) {
      const pool = ctx.pikePools[i];
      const d2 = Math.hypot(p2x - pool.x, p2y - pool.y);
      if (d2 < (pool.radius || 3.2)) {
        score -= 12;
      }
    }

    // Book II maastohaasteet (Resonance-purkaus, Verse Wall -este, Bog-hidastus)
    for (let i = 0; i < ctx.visibleHazards.length; i++) {
      const h = ctx.visibleHazards[i];
      if (h.type === "resonance_circle") {
        if (h.charge >= 0.76) {
          const safeR = (h.radius || 3.2) + 0.5;
          const d2 = Math.hypot(p2x - h.x, p2y - h.y);
          if (d2 > safeR) score += 16;
        }
      } else if (h.type === "verse_wall") {
        if (sim.hazards?.isPointInOrientedBox(p1x, p1y, h, 0.55)) {
          score -= 52;
        }
      } else if (h.type === "bog") {
        const d2 = Math.hypot(p2x - h.x, p2y - h.y);
        if (d2 < (h.radius || 3.6)) {
          score -= 10;
        }
      }
    }

    // Iron Elk Crag-Pillars: vältä törmäämästä suoraan kiveen, paitsi syöksyn aikana houkuttele Elk kivelle
    const elkCharging =
      ctx.visibleBoss &&
      ctx.visibleBoss.bossArchetype === "elk" &&
      (ctx.visibleBoss.aiState === "charge_windup" || ctx.visibleBoss.aiState === "charging");
    for (let i = 0; i < ctx.visiblePillars.length; i++) {
      const pil = ctx.visiblePillars[i];
      const d1 = Math.hypot(p1x - pil.x, p1y - pil.y);
      if (d1 < (pil.radius || 1.05) + 0.55) {
        score -= 48;
      }
      if (elkCharging && !isAverage && ctx.visibleBoss.aiState === "charge_windup") {
        const b = ctx.visibleBoss;
        const vbx = pil.x - b.x;
        const vby = pil.y - b.y;
        const vbLen = Math.max(0.001, Math.hypot(vbx, vby));
        const baitX = pil.x + (vbx / vbLen) * 2.8;
        const baitY = pil.y + (vby / vbLen) * 2.8;
        const curBaitD = Math.hypot(ctx.px - baitX, ctx.py - baitY);
        const nextBaitD = Math.hypot(p2x - baitX, p2y - baitY);
        if (curBaitD < 9.0 && nextBaitD < curBaitD) {
          score += (curBaitD - nextBaitD) * 20;
        }
      }
    }

    if (ctx.nearestSampoTile) {
      const tile = ctx.nearestSampoTile;
      const curD = Math.hypot(ctx.px - tile.x, ctx.py - tile.y);
      const nextD = Math.hypot(p2x - tile.x, p2y - tile.y);
      const tileR = (tile.radius || 2.65) * 0.85;
      if (curD <= tileR && nextD <= tileR) {
        score += 105;
      } else if (nextD < curD) {
        score += (curD - nextD) * 68;
      }
    } else if (ctx.sampoTileEdgeDir) {
      score += (dirX * ctx.sampoTileEdgeDir.x + dirY * ctx.sampoTileEdgeDir.y) * 54;
    } else if (ctx.nearestSwanShoal) {
      const sh = ctx.nearestSwanShoal;
      const curD = Math.hypot(ctx.px - sh.x, ctx.py - sh.y);
      const nextD = Math.hypot(p2x - sh.x, p2y - sh.y);
      const shR = (sh.radius || 2.2) * 0.82;
      if (curD <= shR && nextD <= shR) {
        score += 44;
      } else if (nextD < curD) {
        score += (curD - nextD) * 32;
      }
    } else if (ctx.shoalEdgeDir) {
      score += (dirX * ctx.shoalEdgeDir.x + dirY * ctx.shoalEdgeDir.y) * 28;
    } else if (ctx.nearestBreakerPad) {
      const pad = ctx.nearestBreakerPad;
      const curD = Math.hypot(ctx.px - pad.x, ctx.py - pad.y);
      const nextD = Math.hypot(p2x - pad.x, p2y - pad.y);
      const padR = (pad.radius || 1.85) * 0.82;
      if (curD <= padR && nextD <= padR) {
        score += 46;
      } else if (nextD < curD) {
        score += (curD - nextD) * 34;
      }
    } else if (ctx.padEdgeDir) {
      score += (dirX * ctx.padEdgeDir.x + dirY * ctx.padEdgeDir.y) * 30;
    } else if (ctx.nearestPylon) {
      const py = ctx.nearestPylon;
      const curD = Math.hypot(ctx.px - py.x, ctx.py - py.y);
      const nextD = Math.hypot(p2x - py.x, p2y - py.y);
      if (curD > 7.5 && nextD < curD) {
        score += (curD - nextD) * 24;
      } else if (curD < 3.6 && nextD > curD) {
        score += (nextD - curD) * 12;
      }
    } else if (ctx.pylonEdgeDir) {
      score += (dirX * ctx.pylonEdgeDir.x + dirY * ctx.pylonEdgeDir.y) * 22;
    } else if (ctx.nearestHexCantor) {
      const hc = ctx.nearestHexCantor;
      const curD = Math.hypot(ctx.px - hc.x, ctx.py - hc.y);
      const nextD = Math.hypot(p2x - hc.x, p2y - hc.y);
      if (curD > 6.5 && nextD < curD) {
        score += (curD - nextD) * 26;
      } else if (curD < 3.4 && nextD > curD) {
        score += (nextD - curD) * 12;
      }
    } else if (ctx.hexCantorEdgeDir) {
      score += (dirX * ctx.hexCantorEdgeDir.x + dirY * ctx.hexCantorEdgeDir.y) * 24;
    } else if (ctx.visibleBoss) {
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
      } else if (p.itemId === "sinking_anchor") {
        priority =
          ctx.visibleBoss || ctx.visibleEnemyCount >= 10 || ctx.visibleProjectileCount >= 4
            ? 28
            : 14;
      } else if (p.itemId === "sampo_shard") {
        priority = 24;
      } else if (p.itemId === "echo_mirror") {
        priority = ctx.visibleBoss || ctx.visibleEnemyCount >= 6 ? 24 : 15;
      } else if (p.itemId === "verse_shrine") {
        priority = ctx.visibleEnemyCount < 14 && ctx.hpRatio >= 0.45 ? 18 : 6;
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
      } else if (ind.itemId === "sinking_anchor" && (ctx.visibleBoss || ctx.visibleEnemyCount >= 10)) {
        score += dot * 10;
      } else if (ind.itemId === "sampo_shard" || ind.itemId === "echo_mirror") {
        score += dot * 9;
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
      const dangerThrottle = inShatterDanger
        ? 0.08
        : !isAverage && (ctx.nearestEnemyDist < 4.2 || crowdAhead >= 2.0 || crowdFar >= 4.0)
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

  // ChargeBot: juoksee aggressiivisesti suoraan lähintä uhkaa kohti väistämättä ammuksia tai vaaroja
  getChargeMoveVector(sim, dt = FIXED_DT, cols = 50, rows = 34) {
    this.decisionTimer -= dt;
    if (this.decisionTimer > 0) {
      return { x: this.cachedMoveX, y: this.cachedMoveY };
    }
    this.decisionTimer = 0.1;

    const px = sim.player.x;
    const py = sim.player.y;
    let nearestVis = null;
    let nearestVisDistSq = Infinity;
    let nearestAny = null;
    let nearestAnyDistSq = Infinity;
    let activeBoss = null;

    const eList = sim.enemies.list;
    for (let i = 0; i < eList.length; i++) {
      const e = eList[i];
      if (e.isSubmerged) continue;
      const dx = e.x - px;
      const dy = e.y - py;
      const dSq = dx * dx + dy * dy;
      if (e.isBoss && !activeBoss) activeBoss = e;
      if (dSq < nearestAnyDistSq) {
        nearestAnyDistSq = dSq;
        nearestAny = e;
      }
      if (isOnScreen(e.x, e.y, px, py, cols, rows) && dSq < nearestVisDistSq) {
        nearestVisDistSq = dSq;
        nearestVis = e;
      }
    }

    let target = nearestVis || nearestAny || activeBoss;
    if (target && Math.hypot(target.x - px, target.y - py) <= 0.25 && activeBoss && activeBoss !== target) {
      target = activeBoss;
    }

    let dirX = this.lastDirX || 1;
    let dirY = this.lastDirY || 0;

    if (target) {
      const dx = target.x - px;
      const dy = target.y - py;
      const len = Math.hypot(dx, dy);
      if (len > 0.25) {
        dirX = dx / len;
        dirY = dy / len;
      }
    } else {
      for (let i = 0; i < sim.pickups.list.length; i++) {
        const p = sim.pickups.list[i];
        if (p.type === "chest") {
          const dx = p.x - px;
          const dy = p.y - py;
          const len = Math.hypot(dx, dy);
          if (len > 0.25) {
            dirX = dx / len;
            dirY = dy / len;
          }
          break;
        }
      }
    }

    this.lastDirX = dirX;
    this.lastDirY = dirY;
    this.cachedMoveX = dirX;
    this.cachedMoveY = dirY;
    return { x: dirX, y: dirY };
  }

  // KiteBot: ihmismäisesti jatkuvasti ulospäin kittaava botti (pakenee lauman painopisteestä laajassa kaaressa)
  evaluateKiteDirection(sim, dirX, dirY, ctx, repX, repY, hasRep, headX, headY) {
    if (dirX === 0 && dirY === 0) return -600;

    const tHalf = 0.12;
    const tShort = 0.24;
    const tMid = 0.5;
    const tLong = 0.9;

    const vxP = dirX * ctx.speed + (ctx.curVx || 0);
    const vyP = dirY * ctx.speed + (ctx.curVy || 0);
    const p0x = ctx.px + vxP * tHalf;
    const p0y = ctx.py + vyP * tHalf;
    const p1x = ctx.px + vxP * tShort;
    const p1y = ctx.py + vyP * tShort;
    const p2x = ctx.px + vxP * tMid;
    const p2y = ctx.py + vyP * tMid;
    const p3x = ctx.px + vxP * tLong;
    const p3y = ctx.py + vyP * tLong;

    let score = 0;
    let crowdAhead = 0;
    let crowdFar = 0;

    for (let i = 0; i < ctx.nearEnemies.length; i++) {
      const { e } = ctx.nearEnemies[i];
      const extraR = Math.max(0, (e.hitRadius || 0.55) - 0.55);
      const isFast = e.type === "runner" || e.type === "shard" || e.aiState === "charging";
      const safeR =
        PLAYER_CONFIG.contactRadius +
        extraR +
        (e.isBoss ? 2.7 : isFast ? 1.5 : 1.05);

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
        score -= (210 + pen * 230) * pen * (e.isBoss ? 1.65 : 1.0);
      } else if (dMin < safeR + 2.8) {
        const soft = (safeR + 2.8 - dMin) / 2.8;
        score -= soft * soft * (e.isBoss ? 40 : 16);
      }

      const d2 = Math.hypot(p2x - (e.x + vx * tMid * 0.6), p2y - (e.y + vy * tMid * 0.6));
      if (d2 < safeR + 1.0) crowdAhead += e.isBoss ? 3.5 : e.size >= 2 ? 1.7 : 1.0;
      const d3 = Math.hypot(p3x - (e.x + vx * tLong * 0.55), p3y - (e.y + vy * tLong * 0.55));
      if (d3 < safeR + 2.0) crowdFar += e.isBoss ? 4.0 : e.size >= 2 ? 2.0 : 1.15;
    }

    score -= crowdAhead * 22 + crowdFar * 18;

    const projMargin = 2.1;
    const curProjVx = ctx.curProjVx || 0;
    const curProjVy = ctx.curProjVy || 0;
    for (let i = 0; i < ctx.nearProjs.length; i++) {
      const p = ctx.nearProjs[i];
      const rx = p.x - ctx.px;
      const ry = p.y - ctx.py;
      const rvx = p.vx + curProjVx - vxP;
      const rvy = p.vy + curProjVy - vyP;
      const rvSq = rvx * rvx + rvy * rvy;
      const tClose = rvSq > 1e-4 ? Math.max(0, Math.min(0.68, -(rx * rvx + ry * rvy) / rvSq)) : 0;
      const minDist = Math.hypot(rx + rvx * tClose, ry + rvy * tClose);
      if (minDist < projMargin) {
        const depth = projMargin - minDist;
        score -= depth * depth * 82 * (1 / (tClose + 0.14));
      }
    }

    for (let i = 0; i < ctx.rings.length; i++) {
      const r = ctx.rings[i];
      const dNow = Math.hypot(ctx.px - r.x, ctx.py - r.y);
      const d1 = Math.hypot(p1x - r.x, p1y - r.y);
      const d2 = Math.hypot(p2x - r.x, p2y - r.y);
      const r1 = r.radius + r.speed * tShort;
      const r2 = r.radius + r.speed * tMid;
      const safeGap = Math.max(0.1, r.gapHalfAngle - 0.08);
      const err1 = Math.abs(normalizeAngleDiff(Math.atan2(p1y - r.y, p1x - r.x), r.gapAngle));
      const err2 = Math.abs(normalizeAngleDiff(Math.atan2(p2y - r.y, p2x - r.x), r.gapAngle));
      if (dNow > r.maxRadius - 0.8 && d2 > r.maxRadius + 1.2) {
        score += 46;
        continue;
      }
      const hitBand = (r.thickness || 1.05) + 1.15;
      if (Math.abs(d1 - r1) <= hitBand && err1 > safeGap) score -= 440;
      if (Math.abs(d2 - r2) <= hitBand + 0.5 && err2 > safeGap) score -= 240;
      if (r.radius < dNow + 1.5 && dNow <= r.maxRadius + 1.5) {
        const curErr = Math.abs(normalizeAngleDiff(Math.atan2(ctx.py - r.y, ctx.px - r.x), r.gapAngle));
        score += (curErr - err2) * 260;
      }
    }

    for (let i = 0; i < ctx.telegraphs.length; i++) {
      const t = ctx.telegraphs[i];
      if (t.kind === "line") {
        const d1 = pointToSegmentDist(p1x, p1y, t.x1, t.y1, t.x2, t.y2);
        const d2 = pointToSegmentDist(p2x, p2y, t.x1, t.y1, t.x2, t.y2);
        if (d1 < t.width) score -= (t.width - d1) * t.weight;
        if (d2 < t.width) score -= (t.width - d2) * t.weight * 0.55;
      } else if (t.kind === "cone") {
        const dist = Math.hypot(p2x - t.x, p2y - t.y);
        if (dist <= t.range) {
          const diff = Math.abs(normalizeAngleDiff(Math.atan2(p2y - t.y, p2x - t.x), t.angle));
          if (diff < t.halfSpread) score -= (1 - diff / t.halfSpread) * t.weight;
        }
      }
    }

    for (let i = 0; i < ctx.hazardZones.length; i++) {
      const z = ctx.hazardZones[i];
      const safeR = (z.radius || 2.5) + 0.85;
      const d1 = Math.hypot(p1x - z.x, p1y - z.y);
      const d2 = Math.hypot(p2x - z.x, p2y - z.y);
      if (d1 < safeR) score -= (safeR - d1) * 140;
      if (d2 < safeR) score -= (safeR - d2) * 95;
    }

    for (let i = 0; i < ctx.shatterBombs.length; i++) {
      const b = ctx.shatterBombs[i];
      const safeR = (b.radius || 5.0) + 1.1;
      const d1 = Math.hypot(p1x - b.x, p1y - b.y);
      const d2 = Math.hypot(p2x - b.x, p2y - b.y);
      if (d1 < safeR) score -= (safeR - d1) * 215;
      if (d2 < safeR) score -= (safeR - d2) * 165;
    }

    for (let i = 0; i < ctx.sampoSectors.length; i++) {
      const sec = ctx.sampoSectors[i];
      const dist = Math.hypot(p1x - sec.x, p1y - sec.y);
      if (dist <= sec.radius + 0.8 && dist >= 1.8) {
        const qAng = Math.atan2(p1y - sec.y, p1x - sec.x);
        for (let k = 0; k < sec.sectorCount; k++) {
          const armA = sec.angle + (k * Math.PI * 2) / sec.sectorCount;
          const diff = Math.abs(normalizeAngleDiff(qAng, armA));
          if (diff <= sec.halfWidth + 0.16) score -= (sec.active ? 320 : 140);
        }
      }
    }

    for (let i = 0; i < ctx.visibleHazards.length; i++) {
      const h = ctx.visibleHazards[i];
      if (h.type === "verse_wall" && sim.hazards?.isPointInOrientedBox(p1x, p1y, h, 0.55)) {
        score -= 56;
      } else if (h.type === "bog" && Math.hypot(p2x - h.x, p2y - h.y) < (h.radius || 3.6)) {
        score -= 18;
      }
    }

    // Ulospäin kittaamisen ydin: pakenee massakeskipisteestä ja pitää yllä laajaa kaarta
    if (hasRep) {
      score += (dirX * repX + dirY * repY) * 52;
    }
    score += (dirX * headX + dirY * headY) * 18;
    score += (dirX * this.lastDirX + dirY * this.lastDirY) * 14;

    // Pomoarkku ja pakolliset pomolaatat vain jos reitti on riittävän avoin
    if (ctx.visibleChest) {
      const curD = Math.hypot(ctx.px - ctx.visibleChest.x, ctx.py - ctx.visibleChest.y);
      const nextD = Math.hypot(p2x - ctx.visibleChest.x, p2y - ctx.visibleChest.y);
      score += (curD - nextD) * 28;
    } else if (ctx.chestEdgeDir) {
      score += (dirX * ctx.chestEdgeDir.x + dirY * ctx.chestEdgeDir.y) * 22;
    }

    if (ctx.nearestSampoTile) {
      const tile = ctx.nearestSampoTile;
      const curD = Math.hypot(ctx.px - tile.x, ctx.py - tile.y);
      const nextD = Math.hypot(p2x - tile.x, p2y - tile.y);
      score += (curD - nextD) * 56;
    } else if (ctx.nearestSwanShoal) {
      const sh = ctx.nearestSwanShoal;
      const curD = Math.hypot(ctx.px - sh.x, ctx.py - sh.y);
      const nextD = Math.hypot(p2x - sh.x, p2y - sh.y);
      score += (curD - nextD) * 24;
    } else if (ctx.nearestBreakerPad) {
      const pad = ctx.nearestBreakerPad;
      const curD = Math.hypot(ctx.px - pad.x, ctx.py - pad.y);
      const nextD = Math.hypot(p2x - pad.x, p2y - pad.y);
      score += (curD - nextD) * 24;
    }

    // Poimii vain pakoreitin varrelta osuvat XP-kristallit (ei käänny taakse hakemaan)
    if (ctx.nearXp.length > 0 && crowdAhead < 1.5) {
      let xpPull = 0;
      const limit = Math.min(18, ctx.nearXp.length);
      for (let i = 0; i < limit; i++) {
        const { p, dist } = ctx.nearXp[i];
        if (dist > 9.0) continue;
        const nextD = Math.hypot(p2x - p.x, p2y - p.y);
        if (nextD < dist) {
          xpPull += (dist - nextD) * (Math.min(6, p.value || 1) / (dist + 2.5));
        }
      }
      score += Math.min(10, xpPull * 4.5);
    }

    return score;
  }

  getKiteMoveVector(sim, dt = FIXED_DT, cols = 50, rows = 34) {
    this.kiteAngle += 0.16 * dt;
    this.decisionTimer -= dt;
    const ctx = this.buildSpatialContext(sim, cols, rows);

    if (this.decisionTimer > 0) {
      return { x: this.cachedMoveX, y: this.cachedMoveY };
    }
    this.decisionTimer = this.nextReactionInterval();

    let repSumX = 0;
    let repSumY = 0;
    for (let i = 0; i < ctx.nearEnemies.length; i++) {
      const { e, dist } = ctx.nearEnemies[i];
      const w = (e.isBoss ? 2.4 : e.size >= 2 ? 1.5 : 1.0) / (dist + 1.5);
      const dx = ctx.px - e.x;
      const dy = ctx.py - e.y;
      const len = Math.max(0.001, Math.hypot(dx, dy));
      repSumX += (dx / len) * w;
      repSumY += (dy / len) * w;
    }
    const repLen = Math.hypot(repSumX, repSumY);
    const hasRep = repLen > 0.05;
    const repX = hasRep ? repSumX / repLen : 0;
    const repY = hasRep ? repSumY / repLen : 0;
    const headX = Math.cos(this.kiteAngle);
    const headY = Math.sin(this.kiteAngle);

    let bestScore = -Infinity;
    let bestX = headX;
    let bestY = headY;
    for (let i = 0; i < BASE_CANDIDATES.length; i++) {
      const c = BASE_CANDIDATES[i];
      const s =
        this.evaluateKiteDirection(sim, c.x, c.y, ctx, repX, repY, hasRep, headX, headY) +
        (this.rand() - 0.5) * 1.6;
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

  getMoveVector(sim, dt = FIXED_DT, cols = 50, rows = 34) {
    if (this.skill === "afk") {
      return { x: 0, y: 0 };
    }
    if (this.skill === "charge") {
      return this.getChargeMoveVector(sim, dt, cols, rows);
    }
    if (this.skill === "kite") {
      return this.getKiteMoveVector(sim, dt, cols, rows);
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
    const candidates =
      isSuperhuman || (this.skill === "ref_human" && this.refTuning?.use32Dirs)
        ? SUPERHUMAN_CANDIDATES
        : BASE_CANDIDATES;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      let s = this.evaluateDirection(sim, c.x, c.y, ctx);
      if (this.skill === "average") {
        s += (this.rand() - 0.5) * 26;
      } else if (this.skill === "ref_human") {
        s += (this.rand() - 0.5) * this.refTuning.dirNoise;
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

  // Ihmismäinen Verse Surge -laukaisu: lukee vain ruudulla näkyvät lähimmät uhat (0-GC)
  shouldTriggerSurge(sim, cols = 50, rows = 34, dt = FIXED_DT) {
    if (this.skill === "afk" || !sim.player.canTriggerSurge()) {
      this.surgeThreatTime = 0;
      return false;
    }

    const px = sim.player.x;
    const py = sim.player.y;
    const singer = typeof sim.getSinger === "function" ? sim.getSinger() : resolveSinger(DEFAULT_SINGER_ID);
    const cfg = singer.surge || {};

    if (this.skill === "charge") {
      const r = Math.max(4.5, cfg.radius || 7.5);
      const rSq = r * r;
      const eList = sim.enemies.list;
      for (let i = 0; i < eList.length; i++) {
        const e = eList[i];
        if (e.isSubmerged) continue;
        const dx = e.x - px;
        const dy = e.y - py;
        if (dx * dx + dy * dy <= rSq) return true;
      }
      return false;
    }

    if (this.skill === "ref_human") {
      const rt = this.refTuning;
      const projCheckR = Math.min(4.0, (cfg.projectileClearRadius || 8.0) * 0.5);
      const projCheckRSq = projCheckR * projCheckR;
      let hasThreat = false;

      let incomingProjs = 0;
      const eProjs = sim.enemies.projectiles;
      for (let i = 0; i < eProjs.length; i++) {
        const p = eProjs[i];
        if (!isOnScreen(p.x, p.y, px, py, cols, rows)) continue;
        const dx = px - p.x;
        const dy = py - p.y;
        const dSq = dx * dx + dy * dy;
        if (dSq <= projCheckRSq && p.vx * dx + p.vy * dy > 0) {
          incomingProjs += 1;
          if (dSq <= 4.0 || incomingProjs >= rt.surgeMinProjs) {
            hasThreat = true;
            break;
          }
        }
      }

      if (!hasThreat) {
        const rings = sim.enemies.hazardRings;
        for (let i = 0; i < rings.length; i++) {
          const r = rings[i];
          const dist = Math.hypot(px - r.x, py - r.y);
          if (Math.abs(dist - r.radius) <= 2.2) {
            const ang = Math.atan2(py - r.y, px - r.x);
            if (Math.abs(normalizeAngleDiff(ang, r.gapAngle)) > r.gapHalfAngle * 0.85) {
              hasThreat = true;
              break;
            }
          }
        }
      }

      if (!hasThreat) {
        const eZones = sim.enemies.hazardZones || [];
        for (let i = 0; i < eZones.length; i++) {
          const z = eZones[i];
          if (z.timer > 0.32) continue;
          const zr = (z.radius || 2.5) + 0.25;
          const dx = px - z.x;
          const dy = py - z.y;
          if (dx * dx + dy * dy <= zr * zr) {
            hasThreat = true;
            break;
          }
        }
      }

      if (!hasThreat) {
        const lBeams = sim.enemies.getActiveLoomBeams ? sim.enemies.getActiveLoomBeams() : [];
        for (let i = 0; i < lBeams.length; i++) {
          const s = lBeams[i];
          if (pointToSegmentDist(px, py, s.x1, s.y1, s.x2, s.y2) <= 1.9) {
            hasThreat = true;
            break;
          }
        }
      }
      if (!hasThreat) {
        const tSegs = sim.enemies.getActiveTetherSegments ? sim.enemies.getActiveTetherSegments() : [];
        for (let i = 0; i < tSegs.length; i++) {
          const s = tSegs[i];
          if (pointToSegmentDist(px, py, s.x1, s.y1, s.x2, s.y2) <= 1.9) {
            hasThreat = true;
            break;
          }
        }
      }
      if (!hasThreat) {
        const spSegs = sim.enemies.getActiveSampoPillarSegments
          ? sim.enemies.getActiveSampoPillarSegments()
          : [];
        for (let i = 0; i < spSegs.length; i++) {
          const s = spSegs[i];
          if (pointToSegmentDist(px, py, s.x1, s.y1, s.x2, s.y2) <= 1.9) {
            hasThreat = true;
            break;
          }
        }
      }
      if (!hasThreat && sim.enemies.checkSampoSectorContact && sim.enemies.checkSampoSectorContact(px, py) > 0) {
        hasThreat = true;
      }

      if (!hasThreat) {
        const lowHp = sim.player.hp <= Math.max(2, Math.floor(sim.player.maxHp * 0.4));
        const closeR = Math.min(4.8, (cfg.radius || 7.5) * 0.65);
        const closeRSq = closeR * closeR;
        let closeEnemies = 0;
        const eList = sim.enemies.list;
        for (let i = 0; i < eList.length; i++) {
          const e = eList[i];
          const dx = e.x - px;
          const dy = e.y - py;
          const dSq = dx * dx + dy * dy;
          if (e.type === "mirror_shell" && e.aiState === "shielded" && dSq <= 32) {
            hasThreat = true;
            break;
          }
          if (dSq <= 4.4 && lowHp) {
            hasThreat = true;
            break;
          }
          if (dSq <= closeRSq) {
            closeEnemies += e.isBoss ? 2 : 1;
            if (closeEnemies >= (lowHp ? 3 : rt.surgeCloseCount)) {
              hasThreat = true;
              break;
            }
          }
        }
      }

      if (hasThreat) {
        if ((rt.surgeReactionDelay || 0) <= 0) {
          this.surgeThreatTime = 0;
          return true;
        }
        this.surgeThreatTime += dt;
        if (this.surgeThreatTime >= rt.surgeReactionDelay) {
          this.surgeThreatTime = 0;
          return true;
        }
      } else {
        this.surgeThreatTime = 0;
      }
      return false;
    }
    const projCheckR = Math.min(4.4, (cfg.projectileClearRadius || 8.0) * 0.55);
    const projCheckRSq = projCheckR * projCheckR;

    // 1. Lähestyvä vihollisammus lähietäisyydellä
    let incomingProjs = 0;
    const eProjs = sim.enemies.projectiles;
    for (let i = 0; i < eProjs.length; i++) {
      const p = eProjs[i];
      if (!isOnScreen(p.x, p.y, px, py, cols, rows)) continue;
      const dx = px - p.x;
      const dy = py - p.y;
      const dSq = dx * dx + dy * dy;
      if (dSq <= projCheckRSq) {
        const approaching = p.vx * dx + p.vy * dy > 0;
        if (approaching) {
          incomingProjs += 1;
          if (dSq <= 6.25 || incomingProjs >= 2) return true;
        }
      }
    }

    // 2. Pomon vaararengas lähellä (erityisesti Ilmarin Anvil Slam / Ainon Dash)
    const rings = sim.enemies.hazardRings;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const dist = Math.hypot(px - r.x, py - r.y);
      if (Math.abs(dist - r.radius) <= 2.3) {
        const ang = Math.atan2(py - r.y, px - r.x);
        if (Math.abs(normalizeAngleDiff(ang, r.gapAngle)) > r.gapHalfAngle * 0.85) {
          return true;
        }
      }
    }

    // 2b. Akuutti Hex-Cantor -polttokehä juuri räjähtämässä alla
    const eZones = sim.enemies.hazardZones || [];
    for (let i = 0; i < eZones.length; i++) {
      const z = eZones[i];
      if (z.timer > 0.35) continue;
      const zr = (z.radius || 2.5) + 0.3;
      const dx = px - z.x;
      const dy = py - z.y;
      if (dx * dx + dy * dy <= zr * zr) return true;
    }

    // 2c. Pyörivä Loom Beam tai sula lanka aivan iholla
    const lBeams = sim.enemies.getActiveLoomBeams ? sim.enemies.getActiveLoomBeams() : [];
    for (let i = 0; i < lBeams.length; i++) {
      const s = lBeams[i];
      if (pointToSegmentDist(px, py, s.x1, s.y1, s.x2, s.y2) <= 1.95) return true;
    }
    const tSegs = sim.enemies.getActiveTetherSegments ? sim.enemies.getActiveTetherSegments() : [];
    for (let i = 0; i < tSegs.length; i++) {
      const s = tSegs[i];
      if (pointToSegmentDist(px, py, s.x1, s.y1, s.x2, s.y2) <= 1.95) return true;
    }
    const spSegs = sim.enemies.getActiveSampoPillarSegments
      ? sim.enemies.getActiveSampoPillarSegments()
      : [];
    for (let i = 0; i < spSegs.length; i++) {
      const s = spSegs[i];
      if (pointToSegmentDist(px, py, s.x1, s.y1, s.x2, s.y2) <= 1.95) return true;
    }
    if (sim.enemies.checkSampoSectorContact && sim.enemies.checkSampoSectorContact(px, py) > 0) {
      return true;
    }

    // 3. Lähisaarto, suojattu Mirror-Shell lähietäisyydellä tai matala HP
    const lowHp = sim.player.hp <= Math.max(2, Math.floor(sim.player.maxHp * 0.4));
    const closeR = Math.min(5.2, (cfg.radius || 7.5) * 0.72);
    const closeRSq = closeR * closeR;
    let closeEnemies = 0;
    const eList = sim.enemies.list;
    for (let i = 0; i < eList.length; i++) {
      const e = eList[i];
      const dx = e.x - px;
      const dy = e.y - py;
      const dSq = dx * dx + dy * dy;
      if (e.type === "mirror_shell" && e.aiState === "shielded" && dSq <= 36) {
        return true;
      }
      if (dSq <= 5.2 && lowHp) return true;
      if (dSq <= closeRSq) {
        closeEnemies += e.isBoss ? 2 : 1;
        if (closeEnemies >= (lowHp ? 2 : 4)) return true;
      }
    }

    return false;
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

      if (kind === "reforge") {
        score = 12000;
      } else if (kind === "evolution") {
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
      } else if (this.skill === "ref_human" && kind !== "evolution" && kind !== "reforge") {
        score += (this.rand() - 0.5) * this.refTuning.upgradeNoise;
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
  const reforges = [];
  const weapons = [];

  for (const w of active) {
    if (w.reforged) {
      reforges.push(`${w.icon} ${w.name}`);
      evolutions.push(`${w.icon} ${w.name}`);
      weapons.push(`${w.icon}❖`);
    } else if (w.evolved) {
      evolutions.push(`${w.icon} ${w.name}`);
      weapons.push(`${w.icon}★`);
    } else {
      weapons.push(`${w.icon}${w.level}`);
    }
  }

  return {
    evolutionsCount: evolutions.length,
    evolutionsText: evolutions.length > 0 ? evolutions.join(", ") : "-",
    reforgesCount: reforges.length,
    reforgesText: reforges.length > 0 ? reforges.join(", ") : "-",
    weaponsText: weapons.join(" "),
  };
}

function snapshotBuild(sim) {
  const wpn = summarizeWeapons(sim);
  const weaponLevels = {};
  let ownedWeapons = 0;
  let totalWeaponLevels = 0;
  for (const [k, v] of Object.entries(sim.upgrades.weaponLevels || {})) {
    if (v > 0 || sim.upgrades.evolutions[k]) {
      weaponLevels[k] = v;
      ownedWeapons += 1;
      totalWeaponLevels += v;
    }
  }
  const passiveLevels = {};
  let ownedPassives = 0;
  let totalPassiveLevels = 0;
  for (const [k, v] of Object.entries(sim.upgrades.passiveLevels || {})) {
    if (v > 0) {
      passiveLevels[k] = v;
      ownedPassives += 1;
      totalPassiveLevels += v;
    }
  }
  return {
    level: sim.upgrades.level,
    hp: Math.max(0, sim.player.hp),
    maxHp: Math.max(1, sim.player.maxHp),
    chestsOpened: sim.chestsOpened,
    evolutionsCount: wpn.evolutionsCount,
    evolutions: Object.values(sim.upgrades.evolutions || {}).filter(Boolean),
    reforgesCount: wpn.reforgesCount,
    ownedWeapons,
    totalWeaponLevels,
    weaponLevels,
    ownedPassives,
    totalPassiveLevels,
    passiveLevels,
    stageIndex: sim.waves.stageIndex,
    elapsedTime: sim.elapsedTime,
    damageTaken: sim.damageTaken,
    surgesUsed: sim.runSurgesUsed || 0,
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

export function formatStageMetricsTable(stageMetrics = [], { onlyReached = false } = {}) {
  const list = onlyReached ? stageMetrics.filter((s) => s.reached > 0) : stageMetrics;
  return list.map((s) => ({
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
  singer = DEFAULT_SINGER_ID,
  bookMode = null,
  startStage = null,
  endStage = null,
  sliceLevel = null,
  sliceChests = null,
  seals = [],
  useSurge = null,
  botTuning = null,
  maxTime = null,
  cols = 50,
  rows = 34,
  stopOnVictory = true,
  afkAtStage = null,
  afkStageOffset = 0,
  afkMaxWatch = null,
  collectStageMetrics = true,
  verbose = true,
} = {}) {
  const t0 = nowMs();
  const normSkill = normalizeSkill(skill);
  const normBuild = normalizeBuild(build);
  const singerCfg = resolveSinger(singer);
  const bookCfg = resolveBookMode(normalizeBookMode(bookMode || DEFAULT_BOOK_MODE));
  const metaMods = buildMetaModifiers(meta, seals);

  const timeline = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  const totalStagesInit = Math.max(1, timeline.length);
  const bookStartIdx = Math.max(0, Math.min(totalStagesInit - 1, bookCfg.startStageIndex || 0));
  const bookEndIdx = Math.max(
    bookStartIdx,
    Math.min(totalStagesInit - 1, bookCfg.endStageIndex ?? totalStagesInit - 1)
  );

  const hasCustomSlice =
    (startStage !== null && startStage !== undefined) ||
    (endStage !== null && endStage !== undefined) ||
    sliceLevel !== null ||
    sliceChests !== null;
  const sliceStartIdx = hasCustomSlice
    ? Math.max(0, Math.min(totalStagesInit - 1, Math.floor(Number(startStage ?? bookStartIdx + 1)) - 1))
    : null;
  const sliceEndIdx = hasCustomSlice
    ? Math.max(
        sliceStartIdx,
        Math.min(totalStagesInit - 1, Math.floor(Number(endStage ?? bookEndIdx + 1)) - 1)
      )
    : null;
  const effStartIdx = sliceStartIdx !== null ? sliceStartIdx : bookStartIdx;
  const effEndIdx = sliceEndIdx !== null ? sliceEndIdx : bookEndIdx;
  const effMaxTime = maxTime ?? getDefaultMaxTime(effStartIdx, effEndIdx, hasCustomSlice);

  const simRng = seed !== null && seed !== undefined ? createRng(seed) : null;
  const botRng = simRng ? simRng.fork("bot") : null;

  const effUseSurge =
    useSurge === null || useSurge === undefined ? normSkill === "ref_human" : Boolean(useSurge);
  const sim = new GameSimulation({ particles: null, audio: null });
  const bot = new SurvivorBot({ skill: normSkill, build: normBuild, rng: botRng, tuning: botTuning });

  const resetOpts = simRng
    ? { seed, rng: simRng, singerId: singerCfg.id, bookMode: bookCfg.id, seals: metaMods.seals }
    : { singerId: singerCfg.id, bookMode: bookCfg.id, seals: metaMods.seals };
  sim.reset(metaMods, resetOpts);

  // Käsittele mahdolliset Single Book Starter Kit -draftit ennen 1. taisteluaskelta
  drainPendingLevelUps(sim, bot);

  if (hasCustomSlice) {
    prepareStageSlice(sim, bot, timeline, {
      startIdx: sliceStartIdx,
      endIdx: sliceEndIdx,
      bookStartIdx,
      sliceLevel,
      sliceChests,
    });
  }

  const startLevel = sim.upgrades.level;
  const startChests = sim.chestsOpened;
  let killedHpSum = 0;
  let minHpSeen = sim.player.hp;
  let book1Exit = null;
  let book1EnteredAt = null;
  let book2Exit = null;
  let book2EnteredAt = null;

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
  const effAfkMaxWatch =
    afkMaxWatch !== null && afkMaxWatch !== undefined
      ? Math.max(1, Number(afkMaxWatch) || 45)
      : targetAfkStage !== null
        ? 45
        : null;
  let afkActive = normSkill === "afk";
  let afkElapsed = 0;
  let afkBossActiveElapsed = 0;
  let afkResult = null;

  let outcome = "timeout";
  let ticks = 0;
  const maxTicks = Math.ceil(Math.max(10, effMaxTime) / FIXED_DT);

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
    const triggerSurge =
      effUseSurge && !afkActive
        ? bot.shouldTriggerSurge(sim, cols, rows, FIXED_DT)
        : false;

    const dmgBefore = sim.damageTaken;
    const stageIdxBefore = Math.min(totalStagesInit - 1, Math.max(0, sim.waves.stageIndex || 0));
    const tick = sim.step(FIXED_DT, move.x, move.y, cols, rows, triggerSurge);
    ticks += 1;

    if (sim.player.hp < minHpSeen) {
      minHpSeen = sim.player.hp;
    }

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

    // Pomojen TTK- ja osumaseuranta + DPS-laskennan HP-summa (0 vaikutusta sim.rng:hen)
    const spawnedBossList = Array.isArray(tick.bossSpawned)
      ? tick.bossSpawned
      : tick.bossSpawned && tick.bossSpawned.id
        ? [tick.bossSpawned]
        : [];
    for (let bi = 0; bi < spawnedBossList.length; bi++) {
      const sb = spawnedBossList[bi];
      if (!sb || !sb.id || activeBossTracks.has(sb.id)) continue;
      activeBossTracks.set(sb.id, {
        type: sb.type || "",
        name: sb.name || "",
        spawnedAt: sim.elapsedTime,
      });
    }
    if (sim.waves.bossState === "active") {
      for (let ei = 0; ei < sim.enemies.list.length; ei++) {
        const eb = sim.enemies.list[ei];
        if (eb.isBoss && !activeBossTracks.has(eb.id)) {
          activeBossTracks.set(eb.id, {
            type: eb.type || "",
            name: eb.name || "",
            spawnedAt: sim.elapsedTime,
          });
        }
      }
    }
    if (Array.isArray(tick.killedEnemies) && tick.killedEnemies.length > 0) {
      for (const dead of tick.killedEnemies) {
        killedHpSum += Math.max(0, dead.maxHp || 0);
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

    if (bookCfg.id === "full" && (!hasCustomSlice || (effStartIdx === 0 && effEndIdx >= 11))) {
      if (!book1Exit && sim.waves.stageIndex >= 11) {
        book1Exit = snapshotBuild(sim);
        book1EnteredAt = sim.elapsedTime;
      } else if (
        book1Exit &&
        sim.waves.stageIndex === 11 &&
        sim.chestsOpened > book1Exit.chestsOpened &&
        sim.elapsedTime - book1EnteredAt <= 12
      ) {
        book1Exit = snapshotBuild(sim);
      }
    }

    if (
      (bookCfg.id === "full" || bookCfg.id === "book_2") &&
      (!hasCustomSlice || effEndIdx >= 22)
    ) {
      if (!book2Exit && sim.waves.stageIndex >= 22) {
        book2Exit = snapshotBuild(sim);
        book2EnteredAt = sim.elapsedTime;
      } else if (
        book2Exit &&
        sim.waves.stageIndex === 22 &&
        sim.chestsOpened > book2Exit.chestsOpened &&
        sim.elapsedTime - book2EnteredAt <= 12
      ) {
        book2Exit = snapshotBuild(sim);
      }
    }

    if (tick.gameOver) {
      outcome = "gameover";
      if (afkActive) {
        afkResult = {
          stage: targetAfkStage || effStartIdx + 1,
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

    // Vaiheslicen valmistuminen (normaalivaiheen päättyminen tai viimeisen pomon kaato)
    if (sliceEndIdx !== null) {
      const clearedSlice =
        sim.waves.stageIndex > sliceEndIdx ||
        Boolean(sim.waves.completedTimeline) ||
        (Boolean(tick.bossKilled) && stageIdxBefore === sliceEndIdx);
      if (clearedSlice) {
        outcome = "victory";
        break;
      }
    }

    if (
      afkActive &&
      effAfkMaxWatch !== null &&
      (targetAfkStage !== null || normSkill === "afk") &&
      afkElapsed >= effAfkMaxWatch
    ) {
      outcome = "afk_survived";
      afkResult = {
        stage: targetAfkStage || effStartIdx + 1,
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

  let aliveDmgSum = 0;
  for (let i = 0; i < sim.enemies.list.length; i++) {
    const e = sim.enemies.list[i];
    aliveDmgSum += Math.max(0, (e.maxHp || 0) - Math.max(0, e.hp || 0));
  }
  const totalDamageDealt = Math.round(killedHpSum + aliveDmgSum);
  const dps = sim.elapsedTime > 0 ? totalDamageDealt / sim.elapsedTime : 0;

  const stageInfo = sim.waves.getStageSummary();
  const totalStages = Math.max(1, (stageInfo.endStageIndex ?? stageInfo.total - 1) + 1);
  const stageNum =
    outcome === "victory"
      ? effEndIdx + 1
      : Math.min(effEndIdx + 1, Math.max(effStartIdx + 1, stageInfo.index + 1));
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

  const sliceRangeTag =
    effStartIdx === effEndIdx ? `V${effStartIdx + 1}` : `V${effStartIdx + 1}-V${effEndIdx + 1}`;
  const stageLabel = hasCustomSlice
    ? outcome === "victory"
      ? `${sliceRangeTag} (VOITTO)`
      : `V${stageNum}/${effEndIdx + 1} (${stageInfo.id || stageInfo.title})`
    : outcome === "victory"
      ? `${totalStages}/${totalStages} (VOITTO)`
      : `${stageNum}/${totalStages} (${stageInfo.id || stageInfo.title})`;

  const report = {
    seed: seed ?? null,
    singer: singerCfg.id,
    singerName: singerCfg.name,
    bookMode: bookCfg.id,
    startStage: effStartIdx + 1,
    endStage: effEndIdx + 1,
    isSlice: hasCustomSlice,
    startLevel,
    startChests,
    seals: [...metaMods.seals],
    surgesUsed: sim.runSurgesUsed || 0,
    metaLabel: metaMods._label,
    skill: normSkill,
    build: normBuild,
    outcome,
    victory: outcome === "victory",
    book1Cleared: bookCfg.id === "book_1" ? outcome === "victory" : outcome === "victory" || stageNum > 11,
    book2Cleared:
      IS_FULL_EDITION &&
      (bookCfg.id === "book_2"
        ? outcome === "victory"
        : bookCfg.id !== "book_1" && (outcome === "victory" || stageNum > 22)),
    book3Cleared: IS_FULL_EDITION && (bookCfg.id === "full" || bookCfg.id === "book_3") && outcome === "victory",
    stageReached: stageNum,
    stageId: stageInfo.id || `stage_${stageNum}`,
    totalStages: hasCustomSlice ? effEndIdx + 1 : totalStages,
    stageLabel,
    elapsedTime: sim.elapsedTime,
    timeFormatted: formatTime(sim.elapsedTime),
    level: sim.upgrades.level,
    kills: sim.weapons.kills,
    bossesDefeated: sim.runBossesDefeated,
    damageTaken: sim.damageTaken,
    hitsTaken: sim.hitsTaken,
    endHp: Math.max(0, sim.player.hp),
    maxHp: Math.max(1, sim.player.maxHp),
    minHp: Math.max(0, minHpSeen),
    totalDamageDealt,
    dps,
    creditsEarned,
    chestsOpened: sim.chestsOpened,
    evolutionsCount: wpnSummary.evolutionsCount,
    evolutions: wpnSummary.evolutionsText,
    reforgesCount: wpnSummary.reforgesCount,
    reforges: wpnSummary.reforgesText,
    weapons: wpnSummary.weaponsText,
    fieldItems: { ...sim.fieldItemsCollected },
    book1Exit: book1Exit || (bookCfg.id === "book_1" && outcome === "victory" ? snapshotBuild(sim) : null),
    book2Exit: book2Exit || (bookCfg.id === "book_2" && outcome === "victory" ? snapshotBuild(sim) : null),
    finalBuild: snapshotBuild(sim),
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
        dps: Math.round(report.dps),
        hp: `${report.endHp}/${report.maxHp} (min ${report.minHp})`,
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

export function summarizeBatchResults({
  results,
  meta,
  skill,
  build,
  singer = DEFAULT_SINGER_ID,
  totalMs = 0,
}) {
  const count = Math.max(1, results.length);
  const wins = results.filter((r) => r.victory).length;
  const winRate = wins / count;
  const book1Wins = results.filter((r) => r.book1Cleared).length;
  const book1WinRate = book1Wins / count;
  const avg = (fn) => results.reduce((acc, r) => acc + fn(r), 0) / count;
  const deathsByStage = buildDeathsByStage(results);
  const deathsText = formatDeathsByStage(deathsByStage);
  const stageMetrics = aggregateStageMetrics(results);
  const bossMetrics = aggregateBossMetrics(results);
  const first = results[0] || {};
  const singerCfg = resolveSinger(first.singer || singer);

  const times = results.map((r) => r.elapsedTime || 0);
  const damages = results.map((r) => r.damageTaken || 0);
  const dpsList = results.map((r) => r.dps || 0);

  const avgTime = avg((r) => r.elapsedTime || 0);
  const medTime = calcMedian(times) ?? 0;
  const maxTimeSec = times.length > 0 ? Math.max(...times) : 0;
  const avgStage = avg((r) => r.stageReached || 1);
  const avgCredits = avg((r) => r.creditsEarned || 0);
  const avgDamage = avg((r) => r.damageTaken || 0);
  const medDamage = calcMedian(damages) ?? 0;
  const maxDamage = damages.length > 0 ? Math.max(...damages) : 0;
  const avgHits = avg((r) => r.hitsTaken || 0);
  const avgDps = avg((r) => r.dps || 0);
  const medDps = calcMedian(dpsList) ?? 0;
  const avgEndHp = avg((r) => r.endHp ?? 0);
  const avgMaxHp = avg((r) => r.maxHp ?? 5);
  const avgMinHp = avg((r) => r.minHp ?? 0);
  const avgSurges = avg((r) => r.surgesUsed || 0);
  const avgReforges = avg((r) => r.reforgesCount || 0);
  const survived20sCount = results.filter(
    (r) => r.victory || (r.elapsedTime || 0) > AFK_LIMIT_SEC
  ).length;

  const summary = {
    profiili: first.metaLabel || describeMetaPreset(meta),
    taito: normalizeSkill(skill),
    build: normalizeBuild(build),
    siemenet: count,
    "läpäisy%": `${Math.round(winRate * 100)}% (${wins}/${count})`,
    kaVaihe: `${avgStage.toFixed(1)}/${first.totalStages || 11}`,
    kaAika: formatTime(avgTime),
    kaDPS: Math.round(avgDps),
    kaHP: `${avgEndHp.toFixed(1)}/${avgMaxHp.toFixed(0)}`,
    kaTaso: Number(avg((r) => r.level || 1).toFixed(1)),
    kaTapot: Math.round(avg((r) => r.kills || 0)),
    kaPomot: Number(avg((r) => r.bossesDefeated || 0).toFixed(2)),
    kaVahinko: Number(avgDamage.toFixed(1)),
    kaKrediitit: `${Math.round(avgCredits)} ¢`,
    kaEvoluutiot: Number(avg((r) => r.evolutionsCount || 0).toFixed(2)),
    kuolemat: deathsText,
    suoritusMs: `${totalMs} ms`,
  };

  return {
    singer: singerCfg.id,
    singerName: singerCfg.name,
    bookMode: first.bookMode || DEFAULT_BOOK_MODE,
    startStage: first.startStage || 1,
    endStage: first.endStage || first.totalStages || 11,
    isSlice: Boolean(first.isSlice),
    startLevel: first.startLevel || 1,
    summary,
    deathsByStage,
    deathsText,
    stageMetrics,
    bossMetrics,
    winRate,
    wins,
    book1WinRate,
    book1Wins,
    count,
    avgStage,
    avgTime,
    medTime,
    maxTimeSec,
    avgCredits,
    avgDamage,
    medDamage,
    maxDamage,
    avgHits,
    avgDps,
    medDps,
    avgEndHp,
    avgMaxHp,
    avgMinHp,
    avgSurges,
    avgReforges,
    survived20sCount,
    results,
    totalMs,
  };
}

export function formatComparisonTable(scenarios = []) {
  return scenarios.map((sc) => {
    const label =
      sc.label ||
      sc.id ||
      `${sc.summary?.taito}/${sc.summary?.profiili}/${sc.singerName || sc.singer}`;
    const rangeTag = sc.isSlice
      ? sc.startStage === sc.endStage
        ? `V${sc.startStage}`
        : `V${sc.startStage}-${sc.endStage}`
      : `V1-${sc.endStage}`;
    const durText =
      sc.totalMs >= 1000 ? `${(sc.totalMs / 1000).toFixed(2)} s` : `${sc.totalMs} ms`;
    return {
      skenaario: label,
      alue: rangeTag,
      "voitto%": `${Math.round(sc.winRate * 100)}% (${sc.wins}/${sc.count})`,
      kaVaihe: `V${sc.avgStage.toFixed(1)}/${sc.endStage}`,
      kaAika: `${formatTime(sc.avgTime)} (${sc.avgTime.toFixed(1)}s)`,
      kaDPS: `${Math.round(sc.avgDps)} (med ${Math.round(sc.medDps)})`,
      loppuHP: `${sc.avgEndHp.toFixed(1)}/${sc.avgMaxHp.toFixed(0)} (min ${sc.avgMinHp.toFixed(1)})`,
      vahinko: `${sc.avgDamage.toFixed(1)} (med ${Math.round(sc.medDamage)}, max ${sc.maxDamage})`,
      kuolemat: sc.deathsText,
      kesto: durText,
    };
  });
}

export function evaluateBoundaryMetrics(scenarios = []) {
  const bySkill = new Map();
  for (const sc of scenarios) {
    const sk = sc.summary?.taito || sc.skill;
    if (sk && !bySkill.has(sk)) bySkill.set(sk, sc);
  }
  const checks = [];
  const afk = bySkill.get("afk");
  const charge = bySkill.get("charge");
  const kite = bySkill.get("kite");
  const avgBot = bySkill.get("average");
  const opt = bySkill.get("human_optimal");
  const sup = bySkill.get("superhuman");

  if (afk) {
    const isWarmupOnly = afk.isSlice && afk.endStage <= 3;
    const isMidLateSlice = afk.startStage >= 4;
    const afkPass = isMidLateSlice
      ? afk.winRate === 0 && afk.maxTimeSec <= AFK_LIMIT_SEC + 0.05
      : isWarmupOnly
        ? afk.avgDamage > 0 || afk.winRate < 1
        : afk.winRate === 0 && afk.avgStage <= 4.5;
    const label = isMidLateSlice
      ? "B1. AFKBot (V4+ anti-AFK: 0% voitto, max ≤ 20.0 s)"
      : isWarmupOnly
        ? "B1. AFKBot (alkuvaihe V1–V3, ei kuolemattomuutta)"
        : "B1. AFKBot (koko juoksu: 0% voitto, kaatuu ≤ V4)";
    checks.push({
      mittari: label,
      mitattu: `voitto ${Math.round(afk.winRate * 100)}% | kaVaihe V${afk.avgStage.toFixed(1)} | ka ${afk.avgTime.toFixed(1)}s | max ${afk.maxTimeSec.toFixed(1)}s`,
      tila: afkPass ? "PASS" : "WARN",
    });
  }

  if (charge) {
    const refWin = opt ? opt.winRate : sup ? sup.winRate : null;
    const punished =
      charge.avgDamage >= 2.0 &&
      (refWin === null ? charge.winRate < 0.9 : charge.winRate <= refWin - 0.1 || charge.winRate < 0.5);
    checks.push({
      mittari: "B2. ChargeBot (sokea sisäänjuoksu rankaisee)",
      mitattu: `voitto ${Math.round(charge.winRate * 100)}% | ka ${charge.avgTime.toFixed(1)}s | vahinko ${charge.avgDamage.toFixed(1)} | DPS ${Math.round(charge.avgDps)}`,
      tila: punished ? "PASS" : "WARN",
    });
  }

  if (kite) {
    const kiteNotTrivial = kite.winRate < 1.0 || kite.avgDamage >= 3.0;
    checks.push({
      mittari: "B4. KiteBot (pelkkä ulospäin kittaaminen ei tee pelistä triviaalia)",
      mitattu: `voitto ${Math.round(kite.winRate * 100)}% | kaVaihe V${kite.avgStage.toFixed(1)} | vahinko ${kite.avgDamage.toFixed(1)} | DPS ${Math.round(kite.avgDps)}`,
      tila: kiteNotTrivial ? "PASS" : "WARN",
    });
  }

  if (opt && (afk || charge || kite || avgBot || sup)) {
    const parts = [];
    if (afk) parts.push(`afk:${Math.round(afk.winRate * 100)}%`);
    if (charge) parts.push(`charge:${Math.round(charge.winRate * 100)}%`);
    if (kite) parts.push(`kite:${Math.round(kite.winRate * 100)}%`);
    if (avgBot) parts.push(`avg:${Math.round(avgBot.winRate * 100)}%`);
    parts.push(`opt:${Math.round(opt.winRate * 100)}%`);
    if (sup) parts.push(`sup:${Math.round(sup.winRate * 100)}%`);
    const gradOk =
      (!afk || opt.winRate >= afk.winRate) &&
      (!charge || opt.winRate >= charge.winRate) &&
      (!sup || sup.winRate + 0.05 >= opt.winRate);
    checks.push({
      mittari: "B3. Taitokäyrän järjestys (afk/charge ≤ opt ≤ superhuman)",
      mitattu: parts.join(" | "),
      tila: gradOk ? "PASS" : "WARN",
    });
  }

  return checks;
}

export function buildAfkProbeCellTasks({
  seeds = 20,
  seedStart = 1,
  meta = "none",
  stageNum = 4,
  build = "adaptive",
  singer = DEFAULT_SINGER_ID,
  useSurge = false,
  pilotSkill = "superhuman",
  afkMaxWatch = 45,
  cols = 50,
  rows = 34,
} = {}) {
  const singerCfg = resolveSinger(singer);
  const timeline = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  const stObj = timeline[stageNum - 1];
  const stageId = stObj?.id || `stage_${stageNum}`;
  const stageType = stObj?.type || "normal";
  const seedCount = Math.max(1, Math.min(200, Math.floor(seeds || 20)));
  const tasks = [];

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

    tasks.push({
      seed,
      meta,
      skill: skillForRun,
      build,
      singer: singerCfg.id,
      useSurge,
      maxTime: getDefaultMaxTime(),
      cols,
      rows,
      stopOnVictory: true,
      afkAtStage: afkAt,
      afkStageOffset: offset,
      afkMaxWatch,
      collectStageMetrics: false,
      verbose: false,
    });
  }

  return { singerCfg, stageId, stageType, seedCount, tasks };
}

export function summarizeAfkProbeCell(results = [], {
  meta = "none",
  stageNum = 4,
  singer = DEFAULT_SINGER_ID,
  afkMaxWatch = 45,
} = {}) {
  const singerCfg = resolveSinger(singer);
  const timeline = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  const stObj = timeline[stageNum - 1];
  const stageId = stObj?.id || `stage_${stageNum}`;
  const stageType = stObj?.type || "normal";
  const metaLabel = describeMetaPreset(meta);

  let reached = 0;
  let died = 0;
  let survived20s = 0;
  const survivalSecs = [];

  for (const r of results) {
    const af = r?.afkResult;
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

  return {
    singer: singerCfg.id,
    singerName: singerCfg.name,
    meta,
    metaLabel,
    stage: stageNum,
    stageId,
    stageType,
    tested: results.length,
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
}

export function runHeadlessBatch({
  runs = 10,
  seedStart = 1,
  seeds = null,
  meta = "none",
  skill = "human_optimal",
  build = "adaptive",
  singer = DEFAULT_SINGER_ID,
  bookMode = null,
  startStage = null,
  endStage = null,
  sliceLevel = null,
  sliceChests = null,
  seals = [],
  useSurge = null,
  botTuning = null,
  maxTime = null,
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
        singer,
        bookMode,
        startStage,
        endStage,
        sliceLevel,
        sliceChests,
        seals,
        useSurge,
        botTuning,
        maxTime,
        cols,
        rows,
        stopOnVictory: true,
        verbose: false,
      })
    );
  }

  const totalMs = Math.round(nowMs() - t0);
  const report = summarizeBatchResults({ results, meta, skill, build, singer, totalMs });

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
  singer = DEFAULT_SINGER_ID,
  useSurge = false,
  pilotSkill = "superhuman",
  afkMaxWatch = 45,
  cols = 50,
  rows = 34,
  onCellComplete = null,
} = {}) {
  const t0 = nowMs();
  const singerCfg = resolveSinger(singer);
  const timeline = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  const stageNumbers = Array.isArray(stages) && stages.length > 0
    ? stages
    : timeline
        .map((st, i) => ({ st, n: i + 1 }))
        .filter((x) => x.n >= 4 && !x.st?.isBookOpener)
        .map((x) => x.n);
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
          singer: singerCfg.id,
          useSurge,
          maxTime: getDefaultMaxTime(),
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
        singer: singerCfg.id,
        singerName: singerCfg.name,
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
    maxTime = null,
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

  const refRun = scenarioResults[0];
  const isFullArc = IS_FULL_EDITION && (!refRun || (refRun.endStage || 33) >= 22);
  const optMaxTarget = isFullArc ? 0.6 : 0.7;
  const buildTarget = isFullArc ? 0.35 : 0.45;

  const super0 = byId.get("super_0meta_adaptive");
  const opt0 = byId.get("opt_0meta_adaptive");
  if (super0) {
    const sPct = Math.round(super0.winRate * 100);
    const oPart = opt0
      ? `, human ${Math.round(opt0.winRate * 100)}% (ka V${opt0.avgStage.toFixed(1)})`
      : "";
    const pass0 = super0.winRate >= 0.15 && (!opt0 || opt0.avgStage >= 5.0);
    checks.push({
      kriteeri: "1. 0-meta läpäistävyys (superhuman ≥ 15%, human kaVaihe ≥ 5.0)",
      mitattu: `super ${sPct}% (${super0.wins}/${super0.count})${oPart}`,
      tila: pass0 ? "PASS" : "FAIL",
    });
  }

  const optMax = byId.get("opt_max_adaptive");
  if (optMax) {
    const pct = Math.round(optMax.winRate * 100);
    const targetPct = Math.round(optMaxTarget * 100);
    const b1Part = isFullArc ? `, B1 ${Math.round(optMax.book1WinRate * 100)}%` : "";
    checks.push({
      kriteeri: `2. Täysi-meta ihmismäinen botti (adaptive ≥ ${targetPct}%)`,
      mitattu: `${pct}% (${optMax.wins}/${optMax.count}${b1Part})`,
      tila: optMax.winRate >= optMaxTarget ? "PASS" : "FAIL",
    });
  }

  const buildIds = [
    "opt_max_pulse_orbit",
    "opt_max_lightning_lance",
    "opt_max_shockwave_acid",
  ];
  const buildRuns = buildIds.map((id) => byId.get(id)).filter(Boolean);
  if (buildRuns.length === 3) {
    const targetPct = Math.round(buildTarget * 100);
    const passingBuilds = buildRuns.filter((b) => b.winRate >= buildTarget).length;
    const detail = buildRuns
      .map((b) => `${b.summary.build}:${Math.round(b.winRate * 100)}%`)
      .join(", ");
    checks.push({
      kriteeri: `3. ≥3 eri buildia läpäisee täydellä metalla (≥${targetPct}% / build)`,
      mitattu: `${passingBuilds}/3 ≥${targetPct}% (${detail})`,
      tila: passingBuilds >= 3 ? "PASS" : "FAIL",
    });
  }

  const avgMax = byId.get("avg_max_adaptive");
  if (avgMax) {
    const pct = Math.round(avgMax.winRate * 100);
    const notAutomatic = avgMax.winRate < 1.0 || avgMax.avgDamage >= 4;
    checks.push({
      kriteeri: "4. Loppupeli vaatii väistelyä (average max: vahinko ≥ 4 tai < 100%)",
      mitattu: `${pct}% läpäisy, ka. vahinko ${avgMax.avgDamage.toFixed(1)}`,
      tila: notAutomatic ? "PASS" : "FAIL",
    });
  }

  if (afkProbe && afkProbe.totalCells > 0) {
    const w = afkProbe.worstCell;
    const worstText = w
      ? `pahin ${w.metaLabel} V${w.stage}: max ${w.maxSec !== null ? w.maxSec.toFixed(1) : "?"}s (${w.survived20s}/${w.reached} >20s)`
      : "-";
    const totalStages = Math.max(11, (WAVE_CONFIG.timeline || []).length);
    checks.push({
      kriteeri: `5. 20 s AFK-luotain taisteluvaiheissa (V4–V${totalStages} pl. kirja-avaukset, 0-meta & max)`,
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
  singer = DEFAULT_SINGER_ID,
  useSurge = false,
  scenarios = null,
  runAfkProbe = false,
  afkSeeds = 20,
  maxTime = null,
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
      singer: sc.singer || singer,
      useSurge: sc.useSurge ?? useSurge,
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
      singer,
      useSurge,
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
  maxTime = null,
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

// Laulajakohtainen balanssi- ja OP/kuolemattomuusmatriisi (v1.6c)
export function formatSingerMatrixTable(entries = []) {
  return entries.map((e) => {
    const afkMax = e.afkProbe
      ? e.afkProbe.rows.reduce((m, r) => Math.max(m, r.maxSec ?? 0), 0)
      : null;
    const afkText = e.afkProbe
      ? `${e.afkProbe.passedCells}/${e.afkProbe.totalCells} (max ${afkMax.toFixed(1)}s)`
      : "-";
    const b1Part0 = IS_FULL_EDITION ? ` B1:${Math.round(e.opt0.book1WinRate * 100)}%` : "";
    const b1PartMax = IS_FULL_EDITION ? ` B1:${Math.round(e.avgMax.book1WinRate * 100)}%` : "";
    return {
      laulaja: `${e.singer.icon} ${e.singer.name}`,
      aloitusase: e.singer.startWeapon,
      "0-meta opt": `${Math.round(e.opt0.winRate * 100)}%${b1Part0} (V${e.opt0.avgStage.toFixed(1)}, dmg ${e.opt0.avgDamage.toFixed(1)})`,
      "0-meta surge": Number(e.opt0.avgSurges.toFixed(1)),
      "max avg": `${Math.round(e.avgMax.winRate * 100)}%${b1PartMax} (V${e.avgMax.avgStage.toFixed(1)}, dmg ${e.avgMax.avgDamage.toFixed(1)})`,
      "max surge": Number(e.avgMax.avgSurges.toFixed(1)),
      "pomo AFK": afkText,
      kuolemat0m: e.opt0.deathsText,
    };
  });
}

export function runSingerRegressionSuite({
  seeds = 10,
  seedStart = 1,
  singers = null,
  useSurge = true,
  runAfkProbe = true,
  afkSeeds = 5,
  afkStages = [4, 8],
  maxTime = null,
  cols = 50,
  rows = 34,
  onStepComplete = null,
} = {}) {
  const t0 = nowMs();
  const list =
    Array.isArray(singers) && singers.length > 0
      ? singers.map((id) => resolveSinger(id))
      : getAvailableSingers();

  const entries = [];
  const totalSteps = list.length * (runAfkProbe ? 3 : 2);
  let stepIdx = 0;

  for (const s of list) {
    const opt0 = runHeadlessBatch({
      runs: seeds,
      seedStart,
      meta: "none",
      skill: "human_optimal",
      build: "adaptive",
      singer: s.id,
      useSurge,
      maxTime,
      cols,
      rows,
      verbose: false,
    });
    stepIdx += 1;
    if (typeof onStepComplete === "function") {
      onStepComplete({ stepIdx, totalSteps, singer: s, kind: "0-meta opt", batch: opt0 });
    }

    const avgMax = runHeadlessBatch({
      runs: seeds,
      seedStart,
      meta: "max",
      skill: "average",
      build: "adaptive",
      singer: s.id,
      useSurge,
      maxTime,
      cols,
      rows,
      verbose: false,
    });
    stepIdx += 1;
    if (typeof onStepComplete === "function") {
      onStepComplete({ stepIdx, totalSteps, singer: s, kind: "max avg", batch: avgMax });
    }

    let afkProbe = null;
    if (runAfkProbe) {
      afkProbe = runAfkProbeSuite({
        seeds: afkSeeds,
        seedStart,
        metas: ["max"],
        stages: afkStages,
        build: "adaptive",
        singer: s.id,
        useSurge: false,
        pilotSkill: "human_optimal",
        cols,
        rows,
      });
      stepIdx += 1;
      if (typeof onStepComplete === "function") {
        onStepComplete({ stepIdx, totalSteps, singer: s, kind: "pomo AFK", afkProbe });
      }
    }

    entries.push({ singer: s, opt0, avgMax, afkProbe });
  }

  // Kriteeritarkistus kaikille Laulajille
  const checks = [];
  const baseline = entries.find((e) => e.singer.id === DEFAULT_SINGER_ID) || entries[0];
  const baseWin = baseline ? baseline.opt0.winRate : 0.25;

  const playableFails = IS_FULL_EDITION
    ? entries.filter((e) => e.opt0.avgStage < 10.5 || e.opt0.book1WinRate < 0.3)
    : entries.filter((e) => e.opt0.avgStage < 7.5 || e.opt0.winRate < 0.15);
  checks.push({
    kriteeri: IS_FULL_EDITION
      ? "S1. Kaikki Laulajat pelattavia (0-meta opt: kaVaihe ≥ 10.5, Book I ≥ 30%)"
      : "S1. Kaikki Laulajat pelattavia (0-meta human_optimal: kaVaihe ≥ 7.5, läpäisy ≥ 15%)",
    mitattu: entries
      .map((e) =>
        IS_FULL_EDITION
          ? `${e.singer.shortName}:B1 ${Math.round(e.opt0.book1WinRate * 100)}%/B2 ${Math.round(e.opt0.winRate * 100)}%/V${e.opt0.avgStage.toFixed(1)}`
          : `${e.singer.shortName}:${Math.round(e.opt0.winRate * 100)}%/V${e.opt0.avgStage.toFixed(1)}`
      )
      .join(" "),
    tila: playableFails.length === 0 ? "PASS" : "FAIL",
  });

  const opFails = entries.filter(
    (e) =>
      e.singer.id !== DEFAULT_SINGER_ID &&
      (e.opt0.winRate - baseWin > 0.45 || (e.opt0.winRate >= 0.95 && e.opt0.avgDamage < 6.0))
  );
  checks.push({
    kriteeri: "S2. Ei OP-Laulajaa (0-meta opt: ero Väinöön ≤ +45 %-yks. eikä <6 dmg auto-win)",
    mitattu: entries
      .map((e) => {
        const diff = Math.round((e.opt0.winRate - baseWin) * 100);
        const sign = diff >= 0 ? "+" : "";
        return `${e.singer.shortName}:${sign}${diff}% (dmg ${e.opt0.avgDamage.toFixed(1)})`;
      })
      .join(" "),
    tila: opFails.length === 0 ? "PASS" : "FAIL",
  });

  const immortalFails = entries.filter((e) => e.avgMax.winRate >= 1.0 && e.avgMax.avgDamage < 4.0);
  checks.push({
    kriteeri: "S3. Ei kuolematonta Laulajaa (täysi-meta average + Surge: dmg ≥ 4.0 tai < 100%)",
    mitattu: entries
      .map((e) => `${e.singer.shortName}:${Math.round(e.avgMax.winRate * 100)}%/dmg ${e.avgMax.avgDamage.toFixed(1)}`)
      .join(" "),
    tila: immortalFails.length === 0 ? "PASS" : "FAIL",
  });

  if (runAfkProbe) {
    const afkFails = entries.filter((e) => e.afkProbe && !e.afkProbe.allPass);
    checks.push({
      kriteeri: "S4. Ei AFK-kuolemattomuutta pomoissa (täysi-meta V4 & V8: maxS ≤ 20.0s)",
      mitattu: entries
        .map((e) => {
          const maxS = e.afkProbe
            ? e.afkProbe.rows.reduce((m, r) => Math.max(m, r.maxSec ?? 0), 0)
            : 0;
          return `${e.singer.shortName}:${e.afkProbe?.passedCells || 0}/${e.afkProbe?.totalCells || 0}(${maxS.toFixed(1)}s)`;
        })
        .join(" "),
      tila: afkFails.length === 0 ? "PASS" : "FAIL",
    });
  }

  return {
    seeds,
    seedStart,
    useSurge,
    entries,
    checks,
    totalMs: Math.round(nowMs() - t0),
  };
}