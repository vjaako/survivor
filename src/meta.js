import { META_CONFIG, PLAYER_CONFIG } from "./config.js";

export class MetaManager {
  constructor(storage) {
    this.storage = storage;
  }

  getCurrency() {
    return this.storage.getMeta().currency;
  }

  isEnabled() {
    return Boolean(this.storage.getMeta().enabled);
  }

  setEnabled(flag) {
    const updated = this.storage.setMetaEnabled(Boolean(flag));
    return updated.enabled;
  }

  toggleEnabled() {
    return this.setEnabled(!this.isEnabled());
  }

  getUpgradeConfig(id) {
    return META_CONFIG.upgrades?.[id] || null;
  }

  getUpgradeLevel(id) {
    const cfg = this.getUpgradeConfig(id);
    if (!cfg) return 0;
    const raw = this.storage.getMeta().upgrades[id] || 0;
    return Math.max(0, Math.min(cfg.maxLevel, Math.floor(raw)));
  }

  // Laskee kumulatiivisen hyödyn joko laskevan hyödyn steps-taulukosta tai stepValue-varaoletuksesta
  getUpgradeTotalValue(cfg, level) {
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

  getUpgradeStepValue(cfg, levelIndex) {
    if (!cfg) return 0;
    if (Array.isArray(cfg.steps) && cfg.steps.length > 0) {
      const idx = Math.max(0, Math.min(cfg.steps.length - 1, levelIndex));
      return Number(cfg.steps[idx]) || 0;
    }
    return Number(cfg.stepValue) || 0;
  }

  getUpgradeCost(id, currentLevel = this.getUpgradeLevel(id)) {
    const cfg = this.getUpgradeConfig(id);
    if (!cfg || currentLevel >= cfg.maxLevel) return null;
    const costs = cfg.costs || [];
    if (costs.length === 0) return 0;
    const idx = Math.max(0, Math.min(costs.length - 1, currentLevel));
    return Math.max(0, Math.floor(costs[idx]));
  }

  getTotalInvested() {
    const meta = this.storage.getMeta();
    let total = 0;

    for (const cfg of Object.values(META_CONFIG.upgrades || {})) {
      const lv = Math.max(0, Math.min(cfg.maxLevel, Math.floor(meta.upgrades[cfg.id] || 0)));
      const costs = cfg.costs || [];
      for (let i = 0; i < lv; i++) {
        const idx = Math.min(costs.length - 1, i);
        total += Math.max(0, Math.floor(costs[idx] || 0));
      }
    }
    return total;
  }

  getTotalUpgradeLevels() {
    const meta = this.storage.getMeta();
    let total = 0;
    for (const cfg of Object.values(META_CONFIG.upgrades || {})) {
      total += Math.max(0, Math.min(cfg.maxLevel, Math.floor(meta.upgrades[cfg.id] || 0)));
    }
    return total;
  }

  getMaxTotalLevels() {
    let total = 0;
    for (const cfg of Object.values(META_CONFIG.upgrades || {})) {
      total += Math.max(0, Math.floor(cfg.maxLevel || 0));
    }
    return total;
  }

  canBuy(id) {
    const cfg = this.getUpgradeConfig(id);
    if (!cfg) return false;
    const lv = this.getUpgradeLevel(id);
    if (lv >= cfg.maxLevel) return false;
    const cost = this.getUpgradeCost(id, lv);
    return cost !== null && this.getCurrency() >= cost;
  }

  buyUpgrade(id) {
    const cfg = this.getUpgradeConfig(id);
    if (!cfg) {
      return { ok: false, reason: "unknown", currency: this.getCurrency() };
    }

    const meta = this.storage.getMeta();
    const lv = Math.max(0, Math.min(cfg.maxLevel, Math.floor(meta.upgrades[id] || 0)));
    if (lv >= cfg.maxLevel) {
      return { ok: false, reason: "maxed", id, level: lv, currency: meta.currency };
    }

    const cost = this.getUpgradeCost(id, lv);
    if (cost === null || meta.currency < cost) {
      return {
        ok: false,
        reason: "insufficient",
        id,
        level: lv,
        cost,
        currency: meta.currency,
      };
    }

    const nextUpgrades = { ...meta.upgrades, [id]: lv + 1 };
    const updated = this.storage.setMetaState({
      currency: meta.currency - cost,
      upgrades: nextUpgrades,
    });

    return {
      ok: true,
      id,
      name: cfg.name,
      level: lv + 1,
      cost,
      currency: updated.currency,
    };
  }

  // 100% ilmainen palauttava nollaus — palauttaa kaikki sijoitetut krediitit takaisin saldoon
  refundAll() {
    const meta = this.storage.getMeta();
    const refunded = this.getTotalInvested();
    const levels = this.getTotalUpgradeLevels();

    if (refunded <= 0 && levels <= 0) {
      return { ok: false, refunded: 0, currency: meta.currency };
    }

    const updated = this.storage.setMetaState({
      currency: meta.currency + refunded,
      upgrades: {},
    });

    return {
      ok: true,
      refunded,
      currency: updated.currency,
    };
  }

  // Datavetoinen kerroinkooste: kun meta.enabled === false, kaikki kertoimet ovat 0/1x (puhdas 0-meta-haaste)
  getModifiers({ ignoreDisabled = false } = {}) {
    const meta = this.storage.getMeta();
    const enabled = Boolean(meta.enabled);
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

    if (enabled || ignoreDisabled) {
      for (const cfg of Object.values(META_CONFIG.upgrades || {})) {
        const lv = Math.max(0, Math.min(cfg.maxLevel, Math.floor(meta.upgrades[cfg.id] || 0)));
        if (lv <= 0 || !cfg.effect) continue;
        if (cfg.effect in totals) {
          totals[cfg.effect] += this.getUpgradeTotalValue(cfg, lv);
        }
      }
    }

    return {
      enabled,
      ...totals,
      damageMult: 1 + totals.damageBonus,
      fireRateMult: 1 + totals.fireRateBonus,
      speedMult: 1 + totals.speedBonus,
      pickupMult: 1 + totals.pickupBonus,
      areaMult: 1 + totals.areaBonus,
      xpMult: 1 + totals.xpBonus,
      currencyMult: 1 + totals.currencyBonus,
    };
  }

  // Deterministinen kokonaiskrediittilaskenta kierrokselta
  calculateRunCredits({
    runTime = 0,
    runKills = 0,
    runBosses = 0,
    victory = false,
  } = {}) {
    const rewards = META_CONFIG.rewards || {};
    const safeTime = Math.max(0, Number(runTime) || 0);
    const safeKills = Math.max(0, Math.floor(Number(runKills) || 0));
    const safeBosses = Math.max(0, Math.floor(Number(runBosses) || 0));

    const raw =
      (safeTime / 60) * (rewards.perMinute || 0) +
      safeKills * (rewards.perKill || 0) +
      safeBosses * (rewards.perBoss || 0) +
      (victory ? rewards.victoryBonus || 0 : 0);

    const mult = this.getModifiers().currencyMult;
    const total = Math.floor(raw * mult + 1e-9);

    return {
      total,
      base: Math.floor(raw + 1e-9),
      mult,
    };
  }

  getReviveCost(revivesUsed = 0) {
    const cfg = META_CONFIG.revive || {};
    const used = Math.max(0, Math.floor(Number(revivesUsed) || 0));
    return Math.max(0, Math.floor((cfg.baseCost || 40) + used * (cfg.costStep || 0)));
  }

  getReviveHp(maxHp = PLAYER_CONFIG.maxHp) {
    const cfg = META_CONFIG.revive || {};
    const safeMax = Math.max(1, Math.floor(Number(maxHp) || PLAYER_CONFIG.maxHp));
    const minByPct = Math.ceil(safeMax * (cfg.minHpPercent || 0.5));
    return Math.min(safeMax, Math.max(PLAYER_CONFIG.reviveHp, minByPct));
  }

  getReviveInfo(revivesUsed = 0, maxHp = PLAYER_CONFIG.maxHp) {
    const cfg = META_CONFIG.revive || {};
    const used = Math.max(0, Math.floor(Number(revivesUsed) || 0));
    const maxPerRun = Math.max(0, Math.floor(cfg.maxPerRun ?? 3));
    const remaining = Math.max(0, maxPerRun - used);
    const cost = this.getReviveCost(used);
    const currency = this.getCurrency();
    const canAfford = currency >= cost;
    const canRevive = remaining > 0 && canAfford;

    return {
      cost,
      revivesUsed: used,
      maxPerRun,
      remaining,
      currency,
      canAfford,
      canRevive,
      hpRestore: this.getReviveHp(maxHp),
    };
  }

  spendForRevive(revivesUsed = 0) {
    const info = this.getReviveInfo(revivesUsed);
    if (info.remaining <= 0) {
      return { ok: false, reason: "limit", cost: info.cost, currency: info.currency };
    }
    if (!info.canAfford) {
      return { ok: false, reason: "insufficient", cost: info.cost, currency: info.currency };
    }

    const res = this.storage.spendCurrency(info.cost);
    if (!res.ok) {
      return { ok: false, reason: "insufficient", cost: info.cost, currency: res.currency };
    }

    return {
      ok: true,
      cost: info.cost,
      currency: res.currency,
    };
  }

  formatRawValue(cfg, val) {
    if (cfg.format === "flat") {
      return `+${Math.round(val)} ${cfg.unit || ""}`.trim();
    }
    const pct = Math.round(val * 100);
    return `+${pct}% ${cfg.unit || ""}`.trim();
  }

  formatEffectValue(cfg, level) {
    const val = this.getUpgradeTotalValue(cfg, level);
    return this.formatRawValue(cfg, val);
  }

  getShopItems() {
    const currency = this.getCurrency();
    const enabled = this.isEnabled();
    const items = [];

    for (const cfg of Object.values(META_CONFIG.upgrades || {})) {
      const level = this.getUpgradeLevel(cfg.id);
      const isMax = level >= cfg.maxLevel;
      const cost = this.getUpgradeCost(cfg.id, level);
      const canAfford = !isMax && cost !== null && currency >= cost;
      const nextStepVal = isMax ? 0 : this.getUpgradeStepValue(cfg, level);

      items.push({
        id: cfg.id,
        name: cfg.name,
        icon: cfg.icon,
        color: cfg.color,
        level,
        maxLevel: cfg.maxLevel,
        isMax,
        cost,
        canAfford,
        enabled,
        currentText: level > 0 ? this.formatEffectValue(cfg, level) : `0 ${cfg.unit || ""}`.trim(),
        nextText: isMax ? "MAX" : this.formatEffectValue(cfg, level + 1),
        nextDeltaText: isMax ? "" : this.formatRawValue(cfg, nextStepVal),
        desc: cfg.desc,
      });
    }

    return items;
  }

  addCurrency(amount) {
    return this.storage.addCurrency(amount);
  }

  setUpgradeLevel(id, level) {
    const cfg = this.getUpgradeConfig(id);
    if (!cfg) return null;
    const clamped = Math.max(0, Math.min(cfg.maxLevel, Math.floor(Number(level) || 0)));
    const meta = this.storage.getMeta();
    const nextUpgrades = { ...meta.upgrades };
    if (clamped > 0) {
      nextUpgrades[id] = clamped;
    } else {
      delete nextUpgrades[id];
    }
    return this.storage.setMetaState({
      currency: meta.currency,
      upgrades: nextUpgrades,
    });
  }

  maxAll() {
    const meta = this.storage.getMeta();
    const maxed = {};
    for (const cfg of Object.values(META_CONFIG.upgrades || {})) {
      maxed[cfg.id] = cfg.maxLevel;
    }
    return this.storage.setMetaState({
      currency: meta.currency,
      upgrades: maxed,
    });
  }

  resetAll(keepCurrency = false) {
    const meta = this.storage.getMeta();
    return this.storage.setMetaState({
      currency: keepCurrency ? meta.currency : 0,
      enabled: true,
      upgrades: {},
    });
  }
}