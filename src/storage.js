import { STORAGE_CONFIG, SETTINGS_CONFIG, AUDIO_CONFIG, META_CONFIG } from "./config.js";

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

export class StorageManager {
  constructor() {
    this.storageKey = STORAGE_CONFIG.key;
    this.storageAvailable = true;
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
      },
      stats: {
        bestTime: 0,
        highestLevel: 1,
        bestKills: 0,
        totalKills: 0,
        totalRuns: 0,
        bossesDefeated: 0,
        totalTimePlayed: 0,
      },
      meta: {
        currency: 0,
        enabled: true,
        upgrades: {},
      },
      // Valmis laajennuspohja Vaiheelle 7 (saavutuskokoelma)
      compendium: {
        unlocked: {},
        counters: {},
      },
    };
  }

  sanitizeData(raw) {
    const def = this.getDefaultData();
    if (!raw || typeof raw !== "object") return def;

    const rawSettings = raw.settings && typeof raw.settings === "object" ? raw.settings : {};
    const rawStats = raw.stats && typeof raw.stats === "object" ? raw.stats : {};
    const rawMeta = raw.meta && typeof raw.meta === "object" ? raw.meta : {};
    const rawComp = raw.compendium && typeof raw.compendium === "object" ? raw.compendium : {};

    return {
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
      },
      stats: {
        bestTime: clampNumber(rawStats.bestTime, 0, 1e8, 0),
        highestLevel: Math.floor(clampNumber(rawStats.highestLevel, 1, 1e6, 1)),
        bestKills: Math.floor(clampNumber(rawStats.bestKills, 0, 1e9, 0)),
        totalKills: Math.floor(clampNumber(rawStats.totalKills, 0, 1e12, 0)),
        totalRuns: Math.floor(clampNumber(rawStats.totalRuns, 0, 1e9, 0)),
        bossesDefeated: Math.floor(clampNumber(rawStats.bossesDefeated, 0, 1e9, 0)),
        totalTimePlayed: clampNumber(rawStats.totalTimePlayed, 0, 1e10, 0),
      },
      meta: {
        currency: Math.floor(clampNumber(rawMeta.currency, 0, 1e12, 0)),
        enabled: typeof rawMeta.enabled === "boolean" ? rawMeta.enabled : true,
        upgrades: sanitizeMetaUpgrades(rawMeta.upgrades),
      },
      compendium: {
        ...def.compendium,
        ...rawComp,
        unlocked:
          rawComp.unlocked && typeof rawComp.unlocked === "object"
            ? { ...rawComp.unlocked }
            : {},
        counters:
          rawComp.counters && typeof rawComp.counters === "object"
            ? { ...rawComp.counters }
            : {},
      },
    };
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
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(this.data));
      this.storageAvailable = true;
      return true;
    } catch {
      this.storageAvailable = false;
      return false;
    }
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

  addCurrency(amount) {
    const gain = Math.max(0, Math.floor(Number(amount) || 0));
    if (gain <= 0) return this.data.meta.currency;
    this.data.meta.currency = Math.floor(
      clampNumber(this.data.meta.currency + gain, 0, 1e12, this.data.meta.currency)
    );
    this.save();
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
  } = {}) {
    const stats = this.data.stats;
    const safeRunTime = Math.max(0, Number(runTime) || 0);
    const safeRunLevel = Math.max(1, Math.floor(Number(runLevel) || 1));
    const safeRunKills = Math.max(0, Math.floor(Number(runKills) || 0));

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

    this.save();
    return {
      isNewBestTime,
      stats: this.getStats(),
    };
  }

  resetProgress() {
    const def = this.getDefaultData();
    this.data.stats = def.stats;
    this.data.meta = def.meta;
    this.data.compendium = def.compendium;
    this.save();
    return this.getStats();
  }
}