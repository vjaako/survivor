import { WEAPONS, PASSIVES, EVOLUTIONS, XP_CONFIG, LOADOUT_CONFIG, PALETTE } from "./config.js";

const ICON_FROM_CONFIG_IDS = new Set(["lightning", "lance", "acid"]);

export class UpgradeManager {
  constructor() {
    this.metaModifiers = this.getDefaultMetaModifiers();
    this.reset();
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
    };
  }

  reset() {
    this.level = 1;
    this.xp = 0;
    this.xpRemainder = 0;
    this.xpToNext = this.calcXpToNext(1);
    this.pendingLevelUps = 0;

    this.weaponLevels = {};
    for (const weaponId of Object.keys(WEAPONS)) {
      this.weaponLevels[weaponId] = weaponId === "pulse" ? 1 : 0;
    }

    this.passiveLevels = {};
    for (const passiveId of Object.keys(PASSIVES)) {
      this.passiveLevels[passiveId] = 0;
    }

    // baseWeaponId -> evoId (esim. { pulse: "overload" })
    this.evolutions = {};
    this.bonusDamageStacks = 0;
  }

  setMetaModifiers(mods = null) {
    const def = this.getDefaultMetaModifiers();
    if (!mods || typeof mods !== "object") {
      this.metaModifiers = def;
      return;
    }
    const xpBonus = Math.max(0, Number(mods.xpBonus) || 0);
    const xpMult = Math.max(0.1, Number(mods.xpMult) || 1 + xpBonus);
    this.metaModifiers = {
      maxHpBonus: Math.max(0, Math.floor(Number(mods.maxHpBonus) || 0)),
      damageBonus: Math.max(0, Number(mods.damageBonus) || 0),
      fireRateBonus: Math.max(0, Number(mods.fireRateBonus) || 0),
      speedBonus: Math.max(0, Number(mods.speedBonus) || 0),
      pickupBonus: Math.max(0, Number(mods.pickupBonus) || 0),
      areaBonus: Math.max(0, Number(mods.areaBonus) || 0),
      xpBonus,
      xpMult,
    };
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
      if (this.evolutions[evo.baseWeaponId]) continue;
      const baseCfg = WEAPONS[evo.baseWeaponId];
      if (!baseCfg) continue;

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
      const currentLv = this.passiveLevels[passive.id] || 0;
      if (currentLv === 0 && !allowNewPassives) continue;
      if (currentLv < passive.maxLevel) {
        const nextLv = currentLv + 1;
        const evo = this.getEvolutionForPassive(passive.id);

        let pairText = "";
        let pairReady = false;
        if (evo) {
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

  // Kultainen Pomoarkku: valmiit evoluutiot nousevat AINA taatusti kärkivalinnoiksi
  getChestChoices(count = 3) {
    const selected = [];
    const readyEvos = this.shuffle(this.getReadyEvolutions());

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

    if (kind === "evolution" && EVOLUTIONS[key]) {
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

  syncPlayerAndWeapons(player, weaponManager) {
    const meta = this.metaModifiers || this.getDefaultMetaModifiers();

    const speedMult =
      1 +
      (meta.speedBonus || 0) +
      (this.passiveLevels.speed || 0) * PASSIVES.speed.stepValue;
    const pickupMult =
      1 +
      (meta.pickupBonus || 0) +
      (this.passiveLevels.magnet || 0) * PASSIVES.magnet.stepValue;
    const maxHpBonus =
      (meta.maxHpBonus || 0) +
      (this.passiveLevels.vitality || 0) * PASSIVES.vitality.stepValue;
    const damageMult =
      1 +
      (meta.damageBonus || 0) +
      (this.passiveLevels.might || 0) * PASSIVES.might.stepValue +
      this.bonusDamageStacks * 0.1;
    const fireRateMult =
      1 +
      (meta.fireRateBonus || 0) +
      (this.passiveLevels.haste || 0) * PASSIVES.haste.stepValue;
    const areaMult =
      1 +
      (meta.areaBonus || 0) +
      (this.passiveLevels.area || 0) * PASSIVES.area.stepValue;

    player.applyModifiers({
      speedMult,
      pickupMult,
      maxHpBonus,
      damageMult,
    });

    weaponManager.syncWeaponLevels(this.weaponLevels);
    weaponManager.syncEvolutions(this.evolutions);
    weaponManager.setModifiers({
      damageMult,
      fireRateMult,
      areaMult,
    });
  }
}