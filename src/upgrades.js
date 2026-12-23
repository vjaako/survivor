import {
  PLAYER_CONFIG,
  WEAPONS,
  PASSIVES,
  EVOLUTIONS,
  REFORGES,
  REFORGE_CONFIG,
  XP_CONFIG,
  LOADOUT_CONFIG,
  VERSE_SURGE_CONFIG,
  DEFAULT_SINGER_ID,
  resolveSinger,
  isWeaponAllowedForSinger,
  resolveBookMode,
  PALETTE,
  IS_FULL_EDITION,
} from "./config.js";

const ICON_FROM_CONFIG_IDS = new Set([
  "lightning",
  "lance",
  "acid",
  "kantele_string",
  "mire_well",
  "forge_anvil",
  "soul_tether",
]);

function isEditionAllowed(def) {
  return Boolean(def) && (!def.edition || def.edition !== "full" || IS_FULL_EDITION);
}

export class UpgradeManager {
  constructor() {
    this.metaModifiers = this.getDefaultMetaModifiers();
    this.reset();
  }

  isWeaponAvailable(weaponId) {
    const cfg = WEAPONS[weaponId];
    return isEditionAllowed(cfg) && isWeaponAllowedForSinger(weaponId, this.singerId);
  }

  getDefaultMetaModifiers() {
    return {
      maxHpBonus: 0,
      damageBonus: 0,
      fireRateBonus: 0,
      speedBonus: 0,
      pickupBonus: 0,
      areaBonus: 0,
      xpBonus: 0,
      xpMult: 1,
      surgeCooldownReduction: 0,
      surgeCooldownMult: 1,
      rerollsBonus: 0,
      sealMaxHpDelta: 0,
    };
  }

  reset(singerId = DEFAULT_SINGER_ID) {
    const singer = resolveSinger(singerId);
    this.singerId = singer.id;
    const startWeapon =
      WEAPONS[singer.startWeapon] && isEditionAllowed(WEAPONS[singer.startWeapon])
        ? singer.startWeapon
        : "pulse";

    this.level = 1;
    this.xp = 0;
    this.xpRemainder = 0;
    this.xpToNext = this.calcXpToNext(1);
    this.pendingLevelUps = 0;

    this.weaponLevels = {};
    for (const weaponId of Object.keys(WEAPONS)) {
      this.weaponLevels[weaponId] = weaponId === startWeapon ? 1 : 0;
    }

    this.passiveLevels = {};
    for (const passiveId of Object.keys(PASSIVES)) {
      this.passiveLevels[passiveId] = 0;
    }

    // baseWeaponId -> evoId (esim. { pulse: "overload" })
    this.evolutions = {};
    // baseWeaponId -> reforgeId (esim. { pulse: "overload_rail" })
    this.reforges = {};
    this.bonusDamageStacks = 0;
    this.rerollsLeft = 0;
    this.maxRerolls = 0;
  }

  setMetaModifiers(mods = null) {
    const def = this.getDefaultMetaModifiers();
    if (!mods || typeof mods !== "object") {
      this.metaModifiers = def;
      return;
    }
    const xpBonus = Math.max(0, Number(mods.xpBonus) || 0);
    const xpMult = Math.max(0.1, Number(mods.xpMult) || 1 + xpBonus);
    const surgeCdRed = Math.max(0, Math.min(0.5, Number(mods.surgeCooldownReduction) || 0));
    const surgeCdMult = Math.max(0.5, Number(mods.surgeCooldownMult) || 1 - surgeCdRed);
    const rerollsBonus = Math.max(0, Math.floor(Number(mods.rerollsBonus) || 0));
    const sealMaxHpDelta = Math.floor(
      Number(mods.sealModifiers?.maxHpDelta ?? mods.sealMaxHpDelta ?? 0) || 0
    );
    this.metaModifiers = {
      maxHpBonus: Math.max(0, Math.floor(Number(mods.maxHpBonus) || 0)),
      damageBonus: Math.max(0, Number(mods.damageBonus) || 0),
      fireRateBonus: Math.max(0, Number(mods.fireRateBonus) || 0),
      speedBonus: Math.max(0, Number(mods.speedBonus) || 0),
      pickupBonus: Math.max(0, Number(mods.pickupBonus) || 0),
      areaBonus: Math.max(0, Number(mods.areaBonus) || 0),
      xpBonus,
      xpMult,
      surgeCooldownReduction: surgeCdRed,
      surgeCooldownMult: surgeCdMult,
      rerollsBonus,
      sealMaxHpDelta,
    };
  }

  initRerolls() {
    this.maxRerolls = Math.max(0, Math.floor(Number(this.metaModifiers.rerollsBonus) || 0));
    this.rerollsLeft = this.maxRerolls;
  }

  rerollChoices(count = 3, excludeIds = []) {
    if (this.rerollsLeft <= 0) return null;
    this.rerollsLeft -= 1;
    const exclude = new Set(Array.isArray(excludeIds) ? excludeIds : []);
    const { ownedWeaponPool, newWeaponPool, passivePool } = this.buildPools();
    const allCards = this.shuffle([...ownedWeaponPool, ...newWeaponPool, ...passivePool]);
    const fresh = allCards.filter((c) => !exclude.has(c.id));
    const fallback = allCards.filter((c) => exclude.has(c.id));
    const selected = [];
    while (selected.length < count && fresh.length > 0) {
      selected.push(fresh.shift());
    }
    while (selected.length < count && fallback.length > 0) {
      selected.push(fallback.shift());
    }
    return this.appendFallbackCards(selected, count);
  }

  applyBookStarterKit(bookModeId, player, weaponManager) {
    const mode = resolveBookMode(bookModeId);
    const kit = mode?.starterKit;
    if (!kit) return false;

    const singer = resolveSinger(this.singerId);
    const startWpnId =
      WEAPONS[singer.startWeapon] && isEditionAllowed(WEAPONS[singer.startWeapon])
        ? singer.startWeapon
        : "pulse";

    this.level = Math.max(1, Math.floor(kit.startLevel || 1));
    this.xp = 0;
    this.xpRemainder = 0;
    this.xpToNext = this.calcXpToNext(this.level);

    if (kit.evolveStartWeapon && WEAPONS[startWpnId]) {
      const wCfg = WEAPONS[startWpnId];
      const evo = this.getEvolutionForWeapon(startWpnId);
      this.weaponLevels[startWpnId] = wCfg.maxLevel;
      if (evo && isEditionAllowed(evo)) {
        const pLv = Math.max(1, Math.floor(kit.startPassiveLevel || 1));
        const pMax = PASSIVES[evo.passiveId]?.maxLevel || 5;
        this.passiveLevels[evo.passiveId] = Math.min(
          pMax,
          Math.max(this.passiveLevels[evo.passiveId] || 0, pLv)
        );
        this.evolutions[startWpnId] = evo.id;
      }
    }

    const extras = Array.isArray(kit.extraWeapons) ? kit.extraWeapons : [];
    for (let i = 0; i < extras.length; i++) {
      const spec = extras[i];
      let targetId = spec.id;
      if (!this.isWeaponAvailable(targetId) || (this.weaponLevels[targetId] || 0) > 0) {
        targetId = spec.fallbackId;
      }
      if (!targetId || !this.isWeaponAvailable(targetId)) continue;
      if (!this.canAddNewWeapon() && (this.weaponLevels[targetId] || 0) === 0) continue;

      const wCfg = WEAPONS[targetId];
      const lv = Math.max(1, Math.min(wCfg.maxLevel, Math.floor(spec.level || 1)));
      this.weaponLevels[targetId] = Math.max(this.weaponLevels[targetId] || 0, lv);

      if (spec.evolve && lv >= wCfg.maxLevel) {
        const evo = this.getEvolutionForWeapon(targetId);
        if (evo && isEditionAllowed(evo)) {
          const pMax = PASSIVES[evo.passiveId]?.maxLevel || 5;
          const pLv = Math.max(1, Math.min(pMax, Math.floor(spec.passiveLevel || 1)));
          if (this.canAddNewPassive() || (this.passiveLevels[evo.passiveId] || 0) > 0) {
            this.passiveLevels[evo.passiveId] = Math.min(
              pMax,
              Math.max(this.passiveLevels[evo.passiveId] || 0, pLv)
            );
            this.evolutions[targetId] = evo.id;
          }
        }
      }
    }

    if (kit.extraPassives && typeof kit.extraPassives === "object") {
      for (const [pId, lv] of Object.entries(kit.extraPassives)) {
        const pCfg = PASSIVES[pId];
        if (!pCfg || !isEditionAllowed(pCfg)) continue;
        if ((this.passiveLevels[pId] || 0) === 0 && !this.canAddNewPassive()) continue;
        const clamped = Math.max(1, Math.min(pCfg.maxLevel || 5, Math.floor(lv || 1)));
        this.passiveLevels[pId] = Math.max(this.passiveLevels[pId] || 0, clamped);
      }
    }

    this.pendingLevelUps = Math.max(0, Math.floor(kit.draftChoices || 0));
    this.syncPlayerAndWeapons(player, weaponManager);
    player.hp = player.maxHp;
    return true;
  }

  calcXpToNext(level) {
    const lv = Math.max(1, Math.floor(level || 1));
    const midStart = XP_CONFIG.midStartLevel ?? 16;
    const linStart = XP_CONFIG.linearStartLevel ?? 31;

    const calcTier1 = (n) =>
      Math.floor(
        XP_CONFIG.baseXp +
          (n - 1) * XP_CONFIG.xpPerLevel * Math.pow(XP_CONFIG.xpScale, Math.max(0, n - 2))
      );

    if (lv < midStart) {
      return calcTier1(lv);
    }

    const anchorMid = calcTier1(midStart - 1);
    const midStep = XP_CONFIG.midStep ?? 215;
    const midGrowth = XP_CONFIG.midStepGrowth ?? 12;

    const calcTier2 = (n) => {
      const d = n - (midStart - 1);
      return Math.floor(anchorMid + d * midStep + ((d * (d - 1)) / 2) * midGrowth);
    };

    if (lv < linStart) {
      return calcTier2(lv);
    }

    const anchorLin = calcTier2(linStart - 1);
    const linStep = XP_CONFIG.linearStep ?? 385;
    return Math.floor(anchorLin + (lv - (linStart - 1)) * linStep);
  }

  addXp(amount, applyMultiplier = true) {
    if (amount <= 0) return false;

    const mult = applyMultiplier ? this.metaModifiers.xpMult || 1 : 1;
    const scaled = amount * mult + this.xpRemainder;
    const gained = Math.floor(scaled + 1e-9);
    this.xpRemainder = Math.max(0, scaled - gained);
    this.xp += gained;

    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.pendingLevelUps += 1;
      this.xpToNext = this.calcXpToNext(this.level);
    }

    return this.pendingLevelUps > 0;
  }

  consumeLevelUp() {
    if (this.pendingLevelUps > 0) {
      this.pendingLevelUps -= 1;
    }
  }

  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  getWeaponIcon(weaponCfg, stats) {
    if (ICON_FROM_CONFIG_IDS.has(weaponCfg.id)) {
      return weaponCfg.icon;
    }
    return stats.ch;
  }

  getEvolutionForWeapon(weaponId) {
    for (const evo of Object.values(EVOLUTIONS)) {
      if (evo.baseWeaponId === weaponId) return evo;
    }
    return null;
  }

  getEvolutionForPassive(passiveId) {
    for (const evo of Object.values(EVOLUTIONS)) {
      if (evo.passiveId === passiveId) return evo;
    }
    return null;
  }

  getReadyEvolutions() {
    const ready = [];
    for (const evo of Object.values(EVOLUTIONS)) {
      if (!isEditionAllowed(evo)) continue;
      if (this.evolutions[evo.baseWeaponId]) continue;
      const baseCfg = WEAPONS[evo.baseWeaponId];
      if (!this.isWeaponAvailable(evo.baseWeaponId)) continue;

      const wpnLv = this.weaponLevels[evo.baseWeaponId] || 0;
      const pasLv = this.passiveLevels[evo.passiveId] || 0;
      if (wpnLv >= baseCfg.maxLevel && pasLv >= 1) {
        ready.push(evo);
      }
    }
    return ready;
  }

  buildEvolutionCard(evo) {
    const baseCfg = WEAPONS[evo.baseWeaponId];
    const passiveCfg = PASSIVES[evo.passiveId];
    const pasLv = this.passiveLevels[evo.passiveId] || 1;
    const baseLabel = baseCfg ? `${baseCfg.name} Lv ${baseCfg.maxLevel}` : evo.baseWeaponId;
    const pasLabel = passiveCfg ? `${passiveCfg.name} ${passiveCfg.icon} Lv ${pasLv}` : evo.passiveId;

    return {
      id: `evolution:${evo.id}`,
      isEvolution: true,
      category: "★ EVOLUTION // BOSS CHEST",
      name: evo.name,
      icon: evo.icon,
      color: PALETTE.gold,
      badge: "EVOLUTION ★",
      pairText: `PAIR READY: ${baseLabel} + ${pasLabel}`,
      pairReady: true,
      desc: evo.desc,
    };
  }

  getReforgesForWeapon(baseWeaponId) {
    const evoId = this.evolutions[baseWeaponId];
    if (!evoId) return [];
    const list = [];
    for (const ref of Object.values(REFORGES)) {
      if (!isEditionAllowed(ref)) continue;
      if (ref.baseWeaponId === baseWeaponId && ref.evolutionId === evoId) {
        list.push(ref);
      }
    }
    list.sort((a, b) => (a.branch || "A").localeCompare(b.branch || "A"));
    return list;
  }

  getReforgeCandidates() {
    if (!IS_FULL_EDITION) return [];
    const candidates = [];
    for (const [baseWeaponId, evoId] of Object.entries(this.evolutions)) {
      if (!evoId || this.reforges[baseWeaponId]) continue;
      if (this.getReforgesForWeapon(baseWeaponId).length > 0) {
        candidates.push(baseWeaponId);
      }
    }
    return candidates;
  }

  isReforgeChestEligible(options = null) {
    if (!IS_FULL_EDITION || !options || typeof options !== "object") return false;
    if (options.allowReforge === true) return true;
    const minBook = REFORGE_CONFIG.minBook ?? 3;
    const minChest = REFORGE_CONFIG.minBossChestNumber ?? 7;
    const book = Number(options.book) || 1;
    const chestNumber = Number(options.chestNumber) || 0;
    const isEndless = Boolean(options.isEndless);
    return (
      book >= minBook ||
      chestNumber >= minChest ||
      (isEndless && REFORGE_CONFIG.allowInEndless !== false)
    );
  }

  buildReforgeCard(reforge) {
    const evo = EVOLUTIONS[reforge.evolutionId];
    const evoLabel = evo ? `${evo.name} ${evo.icon}` : reforge.evolutionId;
    const branchTag = reforge.branch === "B" ? "BRANCH B" : "BRANCH A";
    return {
      id: `reforge:${reforge.id}`,
      isEvolution: true,
      isReforge: true,
      reforgeBranch: reforge.branch || "A",
      baseWeaponId: reforge.baseWeaponId,
      category: `❖ SAMPO REFORGE // ${branchTag}`,
      name: reforge.name,
      icon: reforge.icon,
      color: reforge.color || PALETTE.goldBright,
      badge: "TIER 3 ❖",
      pairText: `REFORGE ${evoLabel} • ${reforge.ruleTag || "RULE SHIFT"}`,
      pairReady: true,
      desc: reforge.desc,
    };
  }

  getOwnedWeaponCount() {
    let count = 0;
    for (const weaponId of Object.keys(WEAPONS)) {
      if ((this.weaponLevels[weaponId] || 0) > 0 || Boolean(this.evolutions[weaponId])) {
        count += 1;
      }
    }
    return count;
  }

  getOwnedPassiveCount() {
    let count = 0;
    for (const passiveId of Object.keys(PASSIVES)) {
      if ((this.passiveLevels[passiveId] || 0) > 0) {
        count += 1;
      }
    }
    return count;
  }

  canAddNewWeapon() {
    return this.getOwnedWeaponCount() < (LOADOUT_CONFIG.maxWeapons ?? 6);
  }

  canAddNewPassive() {
    return this.getOwnedPassiveCount() < (LOADOUT_CONFIG.maxPassives ?? 6);
  }

  buildPools() {
    const ownedWeaponPool = [];
    const newWeaponPool = [];
    const passivePool = [];
    const allowNewWeapons = this.canAddNewWeapon();
    const allowNewPassives = this.canAddNewPassive();

    for (const weaponCfg of Object.values(WEAPONS)) {
      if (!this.isWeaponAvailable(weaponCfg.id)) continue;
      if (this.evolutions[weaponCfg.id]) continue;

      const currentLv = this.weaponLevels[weaponCfg.id] || 0;
      if (currentLv === 0 && !allowNewWeapons) continue;
      if (currentLv < weaponCfg.maxLevel) {
        const nextLv = currentLv + 1;
        const nextStats = weaponCfg.levels[nextLv - 1];
        const evo = this.getEvolutionForWeapon(weaponCfg.id);

        let pairText = "";
        let pairReady = false;
        if (evo) {
          const passive = PASSIVES[evo.passiveId];
          const pasLv = this.passiveLevels[evo.passiveId] || 0;
          if (passive) {
            if (pasLv >= 1) {
              const chestNote = nextLv >= weaponCfg.maxLevel ? " (▣)" : "";
              pairText = `PAIR: ${passive.name} ${passive.icon} (Lv ${pasLv} ✓) → ${evo.name} ${evo.icon}${chestNote}`;
              pairReady = true;
            } else {
              pairText = `PAIR: ${passive.name} ${passive.icon} → ${evo.name} ${evo.icon}`;
            }
          }
        }

        const card = {
          id: `weapon:${weaponCfg.id}`,
          isEvolution: false,
          category: currentLv === 0 ? "NEW WEAPON" : "WEAPON",
          name: weaponCfg.name,
          icon: this.getWeaponIcon(weaponCfg, nextStats),
          color: nextStats.color,
          badge: currentLv === 0 ? "NEW (Lv 1)" : `Lv ${currentLv} → Lv ${nextLv}`,
          pairText,
          pairReady,
          desc: nextStats.desc,
        };
        if (currentLv > 0) {
          ownedWeaponPool.push(card);
        } else {
          newWeaponPool.push(card);
        }
      }
    }

    for (const passive of Object.values(PASSIVES)) {
      if (!isEditionAllowed(passive)) continue;
      const currentLv = this.passiveLevels[passive.id] || 0;
      if (currentLv === 0 && !allowNewPassives) continue;
      if (currentLv < passive.maxLevel) {
        const nextLv = currentLv + 1;
        const evo = this.getEvolutionForPassive(passive.id);

        let pairText = "";
        let pairReady = false;
        if (evo && this.isWeaponAvailable(evo.baseWeaponId)) {
          const baseWpn = WEAPONS[evo.baseWeaponId];
          if (baseWpn) {
            const alreadyEvolved = Boolean(this.evolutions[baseWpn.id]);
            const wpnLv = this.weaponLevels[baseWpn.id] || 0;
            if (alreadyEvolved) {
              pairText = `EVOLVED: ${evo.name} ${evo.icon} ✓`;
              pairReady = true;
            } else if (wpnLv >= baseWpn.maxLevel) {
              pairText = `PAIR: ${baseWpn.name} ${baseWpn.icon} (Lv ${wpnLv} ✓) → ${evo.name} ${evo.icon} (▣)`;
              pairReady = true;
            } else if (wpnLv > 0) {
              pairText = `PAIR: ${baseWpn.name} ${baseWpn.icon} (Lv ${wpnLv}) → ${evo.name} ${evo.icon}`;
            } else {
              pairText = `PAIR: ${baseWpn.name} ${baseWpn.icon} → ${evo.name} ${evo.icon}`;
            }
          }
        }

        passivePool.push({
          id: `passive:${passive.id}`,
          isEvolution: false,
          category: "PASSIVE",
          name: passive.name,
          icon: passive.icon,
          color: passive.color,
          badge: currentLv === 0 ? "NEW (Lv 1)" : `Lv ${currentLv} → Lv ${nextLv}`,
          pairText,
          pairReady,
          desc: passive.desc,
        });
      }
    }

    return { ownedWeaponPool, newWeaponPool, passivePool };
  }

  appendFallbackCards(selected, count) {
    if (selected.length < count) {
      selected.push({
        id: "bonus:heal",
        isEvolution: false,
        category: "BONUS",
        name: "Quick Heal",
        icon: "+",
        color: PALETTE.healBright,
        badge: "+2 HP",
        pairText: "",
        pairReady: false,
        desc: "Restores 2 HP immediately.",
      });
    }
    if (selected.length < count) {
      selected.push({
        id: "bonus:overclock",
        isEvolution: false,
        category: "BONUS",
        name: "Overclock",
        icon: "★",
        color: PALETTE.gold,
        badge: "+10% DMG",
        pairText: "",
        pairReady: false,
        desc: "Permanent +10% bonus damage for the rest of this run.",
      });
    }
    return selected.slice(0, count);
  }

  // Tavallinen Level Up: ei koskaan evoluutioita (lukittu Pomoarkkuun)
  getChoices(count = 3) {
    const { ownedWeaponPool, newWeaponPool, passivePool } = this.buildPools();
    const weaponPool = this.shuffle([...ownedWeaponPool, ...newWeaponPool]);
    this.shuffle(passivePool);

    const selected = [];

    // Ensimmäisellä tasonnousulla (Lv 2) varmistetaan vähintään 1 asekortti
    if (this.level === 2 && weaponPool.length > 0) {
      selected.push(weaponPool.shift());
    }

    const combined = this.shuffle([...weaponPool, ...passivePool]);
    while (selected.length < count && combined.length > 0) {
      selected.push(combined.shift());
    }
    this.shuffle(selected);

    return this.appendFallbackCards(selected, count);
  }

  // Kultainen Pomoarkku: Book III (Arkut 7–9) & Endless tarjoavat 2-haaraisen Tier-3 Sampo Reforgen
  // evoluutioiden päälle; Book I–II säilyy 100 % ennallaan (valmiit evoluutiot kärkeen).
  getChestChoices(count = 3, options = null) {
    const selected = [];
    const readyEvos = this.shuffle(this.getReadyEvolutions());

    if (this.isReforgeChestEligible(options)) {
      const reforgeWeapons = this.shuffle(this.getReforgeCandidates());
      if (reforgeWeapons.length > 0) {
        const branches = this.getReforgesForWeapon(reforgeWeapons[0]);
        for (let i = 0; i < branches.length && selected.length < count; i++) {
          selected.push(this.buildReforgeCard(branches[i]));
        }
      }
    }

    while (selected.length < count && readyEvos.length > 0) {
      selected.push(this.buildEvolutionCard(readyEvos.shift()));
    }

    const { ownedWeaponPool, newWeaponPool, passivePool } = this.buildPools();
    this.shuffle(ownedWeaponPool);
    this.shuffle(newWeaponPool);
    this.shuffle(passivePool);

    while (selected.length < count && ownedWeaponPool.length > 0) {
      selected.push(ownedWeaponPool.shift());
    }
    const rest = this.shuffle([...newWeaponPool, ...passivePool]);
    while (selected.length < count && rest.length > 0) {
      selected.push(rest.shift());
    }

    return this.appendFallbackCards(selected, count);
  }

  applyChoice(choiceId, player, weaponManager, consumeLevelUp = true) {
    const [kind, key] = choiceId.split(":");

    if (kind === "reforge" && REFORGES[key]) {
      const ref = REFORGES[key];
      if (isEditionAllowed(ref) && this.evolutions[ref.baseWeaponId] === ref.evolutionId) {
        this.reforges[ref.baseWeaponId] = ref.id;
      }
    } else if (kind === "evolution" && EVOLUTIONS[key]) {
      const evo = EVOLUTIONS[key];
      this.evolutions[evo.baseWeaponId] = evo.id;
    } else if (kind === "weapon" && WEAPONS[key]) {
      const maxLv = WEAPONS[key].maxLevel;
      this.weaponLevels[key] = Math.min(maxLv, (this.weaponLevels[key] || 0) + 1);
    } else if (kind === "passive" && PASSIVES[key]) {
      const maxLv = PASSIVES[key].maxLevel;
      this.passiveLevels[key] = Math.min(maxLv, (this.passiveLevels[key] || 0) + 1);
    } else if (kind === "bonus") {
      if (key === "heal") {
        player.heal(2);
      } else if (key === "overclock") {
        this.bonusDamageStacks += 1;
      }
    }

    this.syncPlayerAndWeapons(player, weaponManager);
    if (consumeLevelUp) {
      this.consumeLevelUp();
    }
  }

  // Verse Shrine (▲): +1 taso satunnaiseen omistettuun passiiviin (tai +10% pysyvä kierrosvahinko)
  grantRandomOwnedPassiveLevel(player, weaponManager) {
    const candidates = [];
    for (const [passiveId, cfg] of Object.entries(PASSIVES)) {
      if (!isEditionAllowed(cfg)) continue;
      const curLv = this.passiveLevels[passiveId] || 0;
      if (curLv > 0 && curLv < (cfg.maxLevel || 5)) {
        candidates.push(passiveId);
      }
    }

    if (candidates.length > 0) {
      const chosenId = candidates[Math.floor(Math.random() * candidates.length)];
      const cfg = PASSIVES[chosenId];
      const nextLv = Math.min(cfg.maxLevel || 5, (this.passiveLevels[chosenId] || 0) + 1);
      this.passiveLevels[chosenId] = nextLv;
      this.syncPlayerAndWeapons(player, weaponManager);
      return {
        kind: "passive",
        passiveId: chosenId,
        name: cfg.name,
        icon: cfg.icon,
        level: nextLv,
        maxLevel: cfg.maxLevel || 5,
      };
    }

    this.bonusDamageStacks += 1;
    this.syncPlayerAndWeapons(player, weaponManager);
    return {
      kind: "bonus_damage",
      stacks: this.bonusDamageStacks,
      bonusPct: 10,
    };
  }

  syncPlayerAndWeapons(player, weaponManager) {
    const meta = this.metaModifiers || this.getDefaultMetaModifiers();
    const singer = resolveSinger(this.singerId);
    const sm = singer.modifiers || {};
    const swiftLv = this.passiveLevels.swiftness || 0;
    const durLv = this.passiveLevels.duration || 0;
    const sunderLv = this.passiveLevels.armor_break || 0;
    const critLv = this.passiveLevels.crit || 0;

    const speedMult = Math.max(
      0.5,
      1 +
        (meta.speedBonus || 0) +
        (sm.speedBonus || 0) +
        (this.passiveLevels.speed || 0) * PASSIVES.speed.stepValue +
        swiftLv * (PASSIVES.swiftness?.moveStepValue || 0)
    );
    const pickupMult = Math.max(
      0.5,
      1 +
        (meta.pickupBonus || 0) +
        (sm.pickupBonus || 0) +
        (this.passiveLevels.magnet || 0) * PASSIVES.magnet.stepValue
    );
    const rawHpBonus =
      (meta.maxHpBonus || 0) +
      (sm.maxHpDelta || 0) +
      (meta.sealMaxHpDelta || 0) +
      (this.passiveLevels.vitality || 0) * PASSIVES.vitality.stepValue;
    const maxHpBonus = Math.max(1 - PLAYER_CONFIG.maxHp, rawHpBonus);
    const damageMult = Math.max(
      0.5,
      1 +
        (meta.damageBonus || 0) +
        (sm.damageBonus || 0) +
        (this.passiveLevels.might || 0) * PASSIVES.might.stepValue +
        this.bonusDamageStacks * 0.1
    );
    const fireRateMult = Math.max(
      0.5,
      1 +
        (meta.fireRateBonus || 0) +
        (sm.fireRateBonus || 0) +
        (this.passiveLevels.haste || 0) * PASSIVES.haste.stepValue
    );
    const areaMult = Math.max(
      0.5,
      1 +
        (meta.areaBonus || 0) +
        (sm.areaBonus || 0) +
        (this.passiveLevels.area || 0) * PASSIVES.area.stepValue
    );
    const durationMult = 1 + durLv * (PASSIVES.duration?.stepValue || 0);
    const velocityMult = 1 + swiftLv * (PASSIVES.swiftness?.stepValue || 0);
    const armorBreakBonus = sunderLv * (PASSIVES.armor_break?.stepValue || 0);
    const critChance = critLv * (PASSIVES.crit?.stepValue || 0);
    const critMult = PASSIVES.crit?.critMult || 1.75;

    player.applyModifiers({
      speedMult,
      pickupMult,
      maxHpBonus,
      damageMult,
    });
    if (typeof player.setSurgeMaxCooldown === "function") {
      const baseCd = singer.surge?.cooldown || VERSE_SURGE_CONFIG.cooldown;
      const cdMult = Math.max(0.5, Number(meta.surgeCooldownMult) || 1);
      player.setSurgeMaxCooldown(Math.max(2.0, baseCd * cdMult));
    }

    weaponManager.syncWeaponLevels(this.weaponLevels);
    weaponManager.syncEvolutions(this.evolutions);
    if (typeof weaponManager.syncReforges === "function") {
      weaponManager.syncReforges(this.reforges);
    }
    weaponManager.setModifiers({
      damageMult,
      fireRateMult,
      areaMult,
      durationMult,
      velocityMult,
      armorBreakBonus,
      critChance,
      critMult,
    });
  }
}