import {
  STORAGE_CONFIG,
  SETTINGS_CONFIG,
  AUDIO_CONFIG,
  META_CONFIG,
  WAVE_CONFIG,
  EVOLUTIONS,
  WEAPONS,
  FIELD_ITEMS,
} from "./config.js";

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function snapToOptions(options, prop, value, fallback) {
  if (!Array.isArray(options) || options.length === 0) return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;

  let best = options[0][prop];
  let bestDiff = Math.abs(num - best);
  for (const opt of options) {
    const diff = Math.abs(num - opt[prop]);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = opt[prop];
    }
  }
  return best;
}

function sanitizeMetaUpgrades(rawUpgrades) {
  const clean = {};
  if (!rawUpgrades || typeof rawUpgrades !== "object") return clean;

  const catalog = META_CONFIG.upgrades || {};
  for (const [id, cfg] of Object.entries(catalog)) {
    const rawLv = rawUpgrades[id];
    const lv = Math.floor(clampNumber(rawLv, 0, cfg.maxLevel || 5, 0));
    if (lv > 0) {
      clean[id] = lv;
    }
  }
  return clean;
}

function estimateStageIndexFromTime(bestTime) {
  const timeline = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  if (timeline.length === 0 || bestTime <= 0) return -1;
  let acc = 0;
  for (let i = 0; i < timeline.length; i++) {
    acc += timeline[i].duration || 45;
    if (bestTime < acc) return i;
  }
  return timeline.length - 1;
}

function sanitizeCompendium(rawComp) {
  const unlocked = {};
  const claimed = {};
  const counters = {};
  const sets = {};

  if (rawComp && typeof rawComp === "object") {
    if (rawComp.unlocked && typeof rawComp.unlocked === "object") {
      for (const [id, val] of Object.entries(rawComp.unlocked)) {
        if (!id) continue;
        if (typeof val === "number" && Number.isFinite(val) && val > 0) {
          unlocked[id] = Math.floor(val);
        } else if (val === true) {
          unlocked[id] = 1;
        }
      }
    }

    // v1.0 -> v1.1 migraatio: vanhat jo maksetut saavutukset merkitään suoraan lunastetuiksi
    if (rawComp.claimed === undefined) {
      for (const [id, ts] of Object.entries(unlocked)) {
        claimed[id] = ts;
      }
    } else if (rawComp.claimed && typeof rawComp.claimed === "object") {
      for (const [id, val] of Object.entries(rawComp.claimed)) {
        if (!id || !unlocked[id]) continue;
        if (typeof val === "number" && Number.isFinite(val) && val > 0) {
          claimed[id] = Math.floor(val);
        } else if (val === true) {
          claimed[id] = unlocked[id];
        }
      }
    }

    if (rawComp.counters && typeof rawComp.counters === "object") {
      for (const [key, val] of Object.entries(rawComp.counters)) {
        if (!key) continue;
        const num = Number(val);
        if (Number.isFinite(num) && num >= 0) {
          counters[key] = Math.min(1e12, num);
        }
      }
    }

    if (rawComp.sets && typeof rawComp.sets === "object") {
      for (const [key, arr] of Object.entries(rawComp.sets)) {
        if (!key || !Array.isArray(arr)) continue;
        const uniq = [];
        const seen = new Set();
        for (const item of arr) {
          const str = String(item || "").trim();
          if (str && !seen.has(str)) {
            seen.add(str);
            uniq.push(str);
          }
        }
        if (uniq.length > 0) {
          sets[key] = uniq;
        }
      }
    }
  }

  const equippedCosmetic =
    rawComp && typeof rawComp.equippedCosmetic === "string" && rawComp.equippedCosmetic.trim()
      ? rawComp.equippedCosmetic.trim()
      : "default";

  return {
    unlocked,
    claimed,
    counters,
    sets,
    equippedCosmetic,
  };
}

function backfillSongbookSets(compendium, stats) {
  if (!compendium || typeof compendium !== "object") return compendium;
  const sets = compendium.sets || (compendium.sets = {});
  const counters = compendium.counters || {};
  const st = stats || {};

  const add = (key, item) => {
    if (!key || !item) return;
    if (!Array.isArray(sets[key])) sets[key] = [];
    if (!sets[key].includes(item)) sets[key].push(item);
  };

  // Avatut evoluutiot avaavat suoraan vastaavan perusaseen ja passiivin
  if (Array.isArray(sets.unique_evolutions)) {
    for (const evoId of sets.unique_evolutions) {
      const evo = EVOLUTIONS[evoId];
      if (!evo) continue;
      if (evo.baseWeaponId) add("seen_weapons", evo.baseWeaponId);
      if (evo.passiveId) add("seen_passives", evo.passiveId);
    }
  }

  // Aiemmat kierrokset ja vaiheet -> perusviholliset ja aloitusase
  const hasAnyHistory =
    (st.totalRuns || 0) > 0 || (st.totalKills || 0) > 0 || (st.bestTime || 0) >= 1;
  if (hasAnyHistory) {
    add("seen_weapons", "pulse");
    add("seen_foes", "swarmer");
  }
  if ((st.bestStageIndex ?? -1) >= 1 || (st.bestTime || 0) >= 45) {
    add("seen_foes", "runner");
  }
  if ((counters.kills_tank || 0) > 0 || (st.bestStageIndex ?? -1) >= 2 || (st.bestTime || 0) >= 90) {
    add("seen_foes", "tank");
  }
  if ((counters.kills_shooter || 0) > 0 || (st.bestStageIndex ?? -1) >= 4) {
    add("seen_foes", "shooter");
  }
  if ((counters.kills_charger || 0) > 0 || (st.bestStageIndex ?? -1) >= 5) {
    add("seen_foes", "charger");
  }
  if ((counters.best_run_shatter_score || 0) > 0 || (st.bestStageIndex ?? -1) >= 8) {
    add("seen_foes", "splitter");
    add("seen_foes", "shard");
  }

  // Pomot ja Ward-Pillar
  if (
    (counters.defeated_boss_warden || 0) >= 1 ||
    (st.bestStageIndex ?? -1) >= 3 ||
    (st.bossesDefeated || 0) >= 1
  ) {
    add("seen_foes", "shield_pylon");
    add("seen_bosses", "boss_warden");
  }
  if ((counters.defeated_boss_vortex || 0) >= 1 || (st.bestStageIndex ?? -1) >= 7) {
    add("seen_bosses", "boss_vortex");
  }
  if (
    (counters.defeated_boss_colossus || 0) >= 1 ||
    (st.bestStageIndex ?? -1) >= 10 ||
    Boolean(st.bestTimelineCleared)
  ) {
    add("seen_bosses", "boss_colossus");
  }

  // Täysi 6 aseen arsenaali yhdessä rundissa -> kaikki 6 Book I asetta
  if ((counters.best_simultaneous_weapons || 0) >= Object.keys(WEAPONS).length) {
    for (const wId of Object.keys(WEAPONS)) add("seen_weapons", wId);
  }

  // Kenttäesineet
  if ((counters.best_magnet_pull || 0) > 0) add("seen_relics", "magnet_pulse");
  if ((counters.best_emp_kills || 0) > 0 || (counters.best_emp_proj || 0) > 0) {
    add("seen_relics", "emp_bomb");
  }
  if ((counters.best_overdrive_kills || 0) > 0 || (counters.overdrive_stacked || 0) > 0) {
    add("seen_relics", "overdrive");
  }
  if ((counters.best_unique_field_run || 0) >= Object.keys(FIELD_ITEMS).length) {
    for (const fId of Object.keys(FIELD_ITEMS)) add("seen_relics", fId);
  }

  return compendium;
}

const SAVE_CODE_PREFIX = "STU1:";

function fnv1aHex(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function encodeUtf8Base64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function decodeUtf8Base64(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export class StorageManager {
  constructor() {
    this.storageKey = STORAGE_CONFIG.key;
    this.runStorageKey = STORAGE_CONFIG.runKey || "survivor_unicode_run_v1";
    this.storageAvailable = true;
    this.dirty = false;
    this.data = this.load();
  }

  getDefaultData() {
    return {
      schemaVersion: STORAGE_CONFIG.schemaVersion,
      settings: {
        zoomCols: SETTINGS_CONFIG.defaultZoomCols,
        joystickRadiusPx: SETTINGS_CONFIG.defaultJoystickRadiusPx,
        muted: Boolean(AUDIO_CONFIG.defaultMuted),
        volume: SETTINGS_CONFIG.defaultVolume,
        musicMuted: Boolean(AUDIO_CONFIG.defaultMuted),
        musicVolume: SETTINGS_CONFIG.defaultMusicVolume ?? 0.7,
        maxDpr: SETTINGS_CONFIG.defaultMaxDpr ?? 2,
        showPerf: Boolean(SETTINGS_CONFIG.defaultShowPerf),
        vfxQuality: SETTINGS_CONFIG.defaultVfxQuality || "high",
        postFx: SETTINGS_CONFIG.defaultPostFx !== false,
        scanlines: Boolean(SETTINGS_CONFIG.defaultScanlines),
        doubleTapSurge: Boolean(SETTINGS_CONFIG.defaultDoubleTapSurge),
      },
      stats: {
        bestTime: 0,
        highestLevel: 1,
        bestKills: 0,
        totalKills: 0,
        totalRuns: 0,
        bossesDefeated: 0,
        totalTimePlayed: 0,
        bestStageIndex: -1,
        bestTimelineCleared: false,
      },
      meta: {
        currency: 0,
        enabled: true,
        upgrades: {},
      },
      compendium: {
        unlocked: {},
        claimed: {},
        counters: {},
        sets: {},
        equippedCosmetic: "default",
      },
    };
  }

  sanitizeData(raw) {
    const def = this.getDefaultData();
    if (!raw || typeof raw !== "object") return def;

    const rawSettings = raw.settings && typeof raw.settings === "object" ? raw.settings : {};
    const rawStats = raw.stats && typeof raw.stats === "object" ? raw.stats : {};
    const rawMeta = raw.meta && typeof raw.meta === "object" ? raw.meta : {};

    const out = {
      schemaVersion: STORAGE_CONFIG.schemaVersion,
      settings: {
        zoomCols: snapToOptions(
          SETTINGS_CONFIG.zoomOptions,
          "cols",
          rawSettings.zoomCols,
          def.settings.zoomCols
        ),
        joystickRadiusPx: snapToOptions(
          SETTINGS_CONFIG.joystickOptions,
          "radiusPx",
          rawSettings.joystickRadiusPx,
          def.settings.joystickRadiusPx
        ),
        muted:
          typeof rawSettings.muted === "boolean"
            ? rawSettings.muted
            : def.settings.muted,
        volume:
          Math.round(clampNumber(rawSettings.volume, 0, 1, def.settings.volume) * 100) /
          100,
        musicMuted:
          typeof rawSettings.musicMuted === "boolean"
            ? rawSettings.musicMuted
            : typeof rawSettings.muted === "boolean"
              ? rawSettings.muted
              : def.settings.musicMuted,
        musicVolume:
          Math.round(
            clampNumber(rawSettings.musicVolume, 0, 1, def.settings.musicVolume) * 100
          ) / 100,
        maxDpr: snapToOptions(
          SETTINGS_CONFIG.dprOptions,
          "maxDpr",
          rawSettings.maxDpr,
          def.settings.maxDpr
        ),
        showPerf:
          typeof rawSettings.showPerf === "boolean"
            ? rawSettings.showPerf
            : def.settings.showPerf,
        vfxQuality: (SETTINGS_CONFIG.vfxOptions || []).some(
          (o) => o.id === rawSettings.vfxQuality
        )
          ? rawSettings.vfxQuality
          : def.settings.vfxQuality,
        postFx:
          typeof rawSettings.postFx === "boolean"
            ? rawSettings.postFx
            : def.settings.postFx,
        scanlines:
          typeof rawSettings.scanlines === "boolean"
            ? rawSettings.scanlines
            : def.settings.scanlines,
        doubleTapSurge:
          typeof rawSettings.doubleTapSurge === "boolean"
            ? rawSettings.doubleTapSurge
            : def.settings.doubleTapSurge,
      },
      stats: (() => {
        const bestTime = clampNumber(rawStats.bestTime, 0, 1e8, 0);
        const rawStageIdx = rawStats.bestStageIndex;
        const bestStageIndex =
          rawStageIdx === undefined
            ? estimateStageIndexFromTime(bestTime)
            : Math.floor(clampNumber(rawStageIdx, -1, 1e4, -1));
        const compCounters = raw.compendium?.counters || {};
        const inferredClear = Boolean(
          compCounters.defeated_boss_colossus >= 1 ||
            compCounters.no_revive_victory >= 1 ||
            compCounters.zero_meta_victory >= 1
        );
        const bestTimelineCleared =
          typeof rawStats.bestTimelineCleared === "boolean"
            ? rawStats.bestTimelineCleared
            : inferredClear;
        return {
          bestTime,
          highestLevel: Math.floor(clampNumber(rawStats.highestLevel, 1, 1e6, 1)),
          bestKills: Math.floor(clampNumber(rawStats.bestKills, 0, 1e9, 0)),
          totalKills: Math.floor(clampNumber(rawStats.totalKills, 0, 1e12, 0)),
          totalRuns: Math.floor(clampNumber(rawStats.totalRuns, 0, 1e9, 0)),
          bossesDefeated: Math.floor(clampNumber(rawStats.bossesDefeated, 0, 1e9, 0)),
          totalTimePlayed: clampNumber(rawStats.totalTimePlayed, 0, 1e10, 0),
          bestStageIndex,
          bestTimelineCleared,
        };
      })(),
      meta: {
        currency: Math.floor(clampNumber(rawMeta.currency, 0, 1e12, 0)),
        enabled: typeof rawMeta.enabled === "boolean" ? rawMeta.enabled : true,
        upgrades: sanitizeMetaUpgrades(rawMeta.upgrades),
      },
      compendium: sanitizeCompendium(raw.compendium),
    };
    backfillSongbookSets(out.compendium, out.stats);
    return out;
  }

  load() {
    try {
      const rawText = window.localStorage.getItem(this.storageKey);
      this.storageAvailable = true;
      if (!rawText) return this.getDefaultData();
      const parsed = JSON.parse(rawText);
      return this.sanitizeData(parsed);
    } catch {
      this.storageAvailable = false;
      return this.getDefaultData();
    }
  }

  save() {
    this.dirty = false;
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(this.data));
      this.storageAvailable = true;
      return true;
    } catch {
      this.storageAvailable = false;
      return false;
    }
  }

  flush() {
    if (!this.dirty) return false;
    return this.save();
  }

  getSettings() {
    return { ...this.data.settings };
  }

  updateSettings(partial = {}) {
    const merged = {
      ...this.data.settings,
      ...partial,
    };
    this.data.settings = this.sanitizeData({
      ...this.data,
      settings: merged,
    }).settings;
    this.save();
    return this.getSettings();
  }

  getStats() {
    return { ...this.data.stats };
  }

  getMeta() {
    return {
      currency: this.data.meta.currency,
      enabled: Boolean(this.data.meta.enabled),
      upgrades: { ...this.data.meta.upgrades },
    };
  }

  setMetaEnabled(enabled) {
    this.data.meta.enabled = Boolean(enabled);
    this.save();
    return this.getMeta();
  }

  addCurrency(amount, deferSave = false) {
    const gain = Math.max(0, Math.floor(Number(amount) || 0));
    if (gain <= 0) return this.data.meta.currency;
    this.data.meta.currency = Math.floor(
      clampNumber(this.data.meta.currency + gain, 0, 1e12, this.data.meta.currency)
    );
    if (deferSave) this.dirty = true;
    else this.save();
    return this.data.meta.currency;
  }

  spendCurrency(amount) {
    const cost = Math.max(0, Math.floor(Number(amount) || 0));
    if (cost <= 0) {
      return { ok: true, currency: this.data.meta.currency };
    }
    if (this.data.meta.currency < cost) {
      return { ok: false, currency: this.data.meta.currency };
    }
    this.data.meta.currency -= cost;
    this.save();
    return { ok: true, currency: this.data.meta.currency };
  }

  setMetaState({ currency, enabled, upgrades } = {}) {
    const nextCurrency =
      currency !== undefined
        ? Math.floor(clampNumber(currency, 0, 1e12, this.data.meta.currency))
        : this.data.meta.currency;
    const nextEnabled =
      enabled !== undefined ? Boolean(enabled) : Boolean(this.data.meta.enabled);
    const nextUpgrades =
      upgrades !== undefined
        ? sanitizeMetaUpgrades(upgrades)
        : this.data.meta.upgrades;

    this.data.meta = {
      currency: nextCurrency,
      enabled: nextEnabled,
      upgrades: nextUpgrades,
    };
    this.save();
    return this.getMeta();
  }

  // --- Vaihe 7: Achievement Collection Compendium ---
  getCompendium() {
    const comp = this.data.compendium || this.getDefaultData().compendium;
    const setsCopy = {};
    for (const [k, arr] of Object.entries(comp.sets || {})) {
      setsCopy[k] = [...arr];
    }
    return {
      unlocked: { ...(comp.unlocked || {}) },
      claimed: { ...(comp.claimed || {}) },
      counters: { ...(comp.counters || {}) },
      sets: setsCopy,
      equippedCosmetic: comp.equippedCosmetic || "default",
    };
  }

  unlockCompendiumEntry(id, timestamp = Date.now(), deferSave = false) {
    if (!id) return false;
    const comp = this.data.compendium;
    if (comp.unlocked[id]) return false;
    comp.unlocked[id] = Math.max(1, Math.floor(Number(timestamp) || Date.now()));
    if (deferSave) this.dirty = true;
    else this.save();
    return true;
  }

  claimCompendiumEntry(id, timestamp = Date.now()) {
    if (!id) return false;
    const comp = this.data.compendium;
    if (!comp.unlocked[id]) return false;
    if (!comp.claimed) comp.claimed = {};
    if (comp.claimed[id]) return false;
    comp.claimed[id] = Math.max(1, Math.floor(Number(timestamp) || Date.now()));
    this.save();
    return true;
  }

  setCompendiumCounter(key, value) {
    if (!key) return 0;
    const next = clampNumber(value, 0, 1e12, 0);
    if (this.data.compendium.counters[key] === next) return next;
    this.data.compendium.counters[key] = next;
    this.save();
    return next;
  }

  incrementCompendiumCounter(key, delta = 1) {
    if (!key) return 0;
    const inc = Number(delta);
    if (!Number.isFinite(inc) || inc <= 0) {
      return this.data.compendium.counters[key] || 0;
    }
    const prev = this.data.compendium.counters[key] || 0;
    const next = clampNumber(prev + inc, 0, 1e12, prev);
    this.data.compendium.counters[key] = next;
    this.dirty = true;
    return next;
  }

  setCompendiumMax(key, value) {
    if (!key) return 0;
    const candidate = clampNumber(value, 0, 1e12, 0);
    const prev = this.data.compendium.counters[key] || 0;
    if (candidate <= prev) return prev;
    this.data.compendium.counters[key] = candidate;
    this.dirty = true;
    return candidate;
  }

  addCompendiumSetItem(key, item, deferSave = false) {
    if (!key) return false;
    const str = String(item || "").trim();
    if (!str) return false;
    const sets = this.data.compendium.sets;
    if (!Array.isArray(sets[key])) {
      sets[key] = [];
    }
    if (sets[key].includes(str)) return false;
    sets[key].push(str);
    if (deferSave) this.dirty = true;
    else this.save();
    return true;
  }

  setEquippedCosmetic(cosmeticId) {
    const next = String(cosmeticId || "default").trim() || "default";
    this.data.compendium.equippedCosmetic = next;
    this.save();
    return next;
  }

  resetCompendium() {
    this.data.compendium = this.getDefaultData().compendium;
    this.save();
    return this.getCompendium();
  }

  recordRunStart() {
    this.data.stats.totalRuns += 1;
    this.save();
    return this.getStats();
  }

  recordRunProgress({
    deltaTime = 0,
    deltaKills = 0,
    deltaBosses = 0,
    runTime = 0,
    runLevel = 1,
    runKills = 0,
    runStageIndex = -1,
    runClearedTimeline = false,
    deferSave = false,
  } = {}) {
    const stats = this.data.stats;
    const safeRunTime = Math.max(0, Number(runTime) || 0);
    const safeRunLevel = Math.max(1, Math.floor(Number(runLevel) || 1));
    const safeRunKills = Math.max(0, Math.floor(Number(runKills) || 0));
    const safeStageIdx = Math.floor(clampNumber(runStageIndex, -1, 1e4, -1));

    const isNewBestTime = safeRunTime > stats.bestTime && safeRunTime >= 1;

    stats.totalTimePlayed += Math.max(0, Number(deltaTime) || 0);
    stats.totalKills += Math.max(0, Math.floor(Number(deltaKills) || 0));
    stats.bossesDefeated += Math.max(0, Math.floor(Number(deltaBosses) || 0));

    if (safeRunTime > stats.bestTime) {
      stats.bestTime = safeRunTime;
    }
    if (safeRunLevel > stats.highestLevel) {
      stats.highestLevel = safeRunLevel;
    }
    if (safeRunKills > stats.bestKills) {
      stats.bestKills = safeRunKills;
    }
    if (safeStageIdx > (stats.bestStageIndex ?? -1)) {
      stats.bestStageIndex = safeStageIdx;
    }
    if (runClearedTimeline) {
      stats.bestTimelineCleared = true;
    }

    if (deferSave) this.dirty = true;
    else this.save();
    return {
      isNewBestTime,
      stats: this.getStats(),
    };
  }

  saveActiveRun(snapshot) {
    if (!snapshot || typeof snapshot !== "object") return false;
    try {
      const payload = {
        schemaVersion: STORAGE_CONFIG.runSchemaVersion || 1,
        savedAt: Date.now(),
        ...snapshot,
      };
      window.localStorage.setItem(this.runStorageKey, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  loadSavedRun() {
    try {
      const rawText = window.localStorage.getItem(this.runStorageKey);
      if (!rawText) return null;
      const parsed = JSON.parse(rawText);
      if (
        !parsed ||
        typeof parsed !== "object" ||
        parsed.schemaVersion !== (STORAGE_CONFIG.runSchemaVersion || 1) ||
        !parsed.sim
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  hasSavedRun() {
    return Boolean(this.loadSavedRun());
  }

  clearSavedRun() {
    try {
      window.localStorage.removeItem(this.runStorageKey);
      return true;
    } catch {
      return false;
    }
  }

  exportSaveCode() {
    this.flush();
    const clean = this.sanitizeData(this.data);
    const json = JSON.stringify(clean);
    const hash = fnv1aHex(json);
    const b64 = encodeUtf8Base64(json);
    return `${SAVE_CODE_PREFIX}${hash}:${b64}`;
  }

  validateSaveCode(rawCode) {
    const compact = String(rawCode || "").replace(/\s+/g, "");
    if (!compact) {
      return { ok: false, error: "Paste a backup code first." };
    }
    if (!compact.startsWith(SAVE_CODE_PREFIX)) {
      return { ok: false, error: "Invalid format (expected STU1:... backup code)." };
    }

    const rest = compact.slice(SAVE_CODE_PREFIX.length);
    const sep = rest.indexOf(":");
    if (sep !== 8 || sep >= rest.length - 1) {
      return { ok: false, error: "Malformed backup code header." };
    }

    const expectedHash = rest.slice(0, 8).toLowerCase();
    const b64 = rest.slice(9);
    if (!/^[0-9a-f]{8}$/.test(expectedHash)) {
      return { ok: false, error: "Invalid backup checksum format." };
    }

    let json;
    try {
      json = decodeUtf8Base64(b64);
    } catch {
      return { ok: false, error: "Backup code could not be decoded (truncated or corrupted)." };
    }

    if (fnv1aHex(json) !== expectedHash) {
      return { ok: false, error: "Checksum mismatch — code is incomplete or modified." };
    }

    let parsed;
    try {
      parsed = JSON.parse(json);
    } catch {
      return { ok: false, error: "Backup payload is not valid JSON." };
    }

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      (!parsed.stats && !parsed.meta && !parsed.compendium && !parsed.settings)
    ) {
      return { ok: false, error: "Backup payload does not contain valid save data." };
    }

    const sanitized = this.sanitizeData(parsed);
    const unlockedCount = Object.keys(sanitized.compendium.unlocked || {}).length;
    const metaLevels = Object.values(sanitized.meta.upgrades || {}).reduce(
      (sum, lv) => sum + (Number(lv) || 0),
      0
    );

    return {
      ok: true,
      data: sanitized,
      summary: {
        currency: sanitized.meta.currency,
        metaLevels,
        totalRuns: sanitized.stats.totalRuns,
        bestTime: sanitized.stats.bestTime,
        unlockedCount,
      },
    };
  }

  importSaveCode(rawCode) {
    const check = this.validateSaveCode(rawCode);
    if (!check.ok) return check;

    this.data = check.data;
    this.clearSavedRun();
    this.save();
    return {
      ok: true,
      data: this.data,
      summary: check.summary,
    };
  }

  resetProgress() {
    const def = this.getDefaultData();
    this.data.stats = def.stats;
    this.data.meta = def.meta;
    this.data.compendium = def.compendium;
    this.clearSavedRun();
    this.save();
    return this.getStats();
  }
}