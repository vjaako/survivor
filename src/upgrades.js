import { WEAPONS, PASSIVES, XP_CONFIG, PALETTE } from "./config.js";

const ICON_FROM_CONFIG_IDS = new Set(["lightning", "lance", "acid"]);

export class UpgradeManager {
  constructor() {
    this.reset();
  }

  reset() {
    this.level = 1;
    this.xp = 0;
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

    this.bonusDamageStacks = 0;
  }

  calcXpToNext(level) {
    return Math.floor(
      XP_CONFIG.baseXp +
        (level - 1) * XP_CONFIG.xpPerLevel * Math.pow(XP_CONFIG.xpScale, Math.max(0, level - 2))
    );
  }

  addXp(amount) {
    if (amount <= 0) return false;
    this.xp += amount;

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

  buildPools() {
    const ownedWeaponPool = [];
    const newWeaponPool = [];
    const passivePool = [];

    for (const weaponCfg of Object.values(WEAPONS)) {
      const currentLv = this.weaponLevels[weaponCfg.id] || 0;
      if (currentLv < weaponCfg.maxLevel) {
        const nextLv = currentLv + 1;
        const nextStats = weaponCfg.levels[nextLv - 1];
        const card = {
          id: `weapon:${weaponCfg.id}`,
          category: currentLv === 0 ? "UUSI ASE" : "ASE",
          name: weaponCfg.name,
          icon: this.getWeaponIcon(weaponCfg, nextStats),
          color: nextStats.color,
          badge: currentLv === 0 ? "UUSI (Lv 1)" : `Lv ${currentLv} → Lv ${nextLv}`,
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
      if (currentLv < passive.maxLevel) {
        const nextLv = currentLv + 1;
        passivePool.push({
          id: `passive:${passive.id}`,
          category: "PASSIIVI",
          name: passive.name,
          icon: passive.icon,
          color: passive.color,
          badge: currentLv === 0 ? "UUSI (Lv 1)" : `Lv ${currentLv} → Lv ${nextLv}`,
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
        category: "BONUS",
        name: "Pikaparannus",
        icon: "+",
        color: PALETTE.healBright,
        badge: "+2 HP",
        desc: "Palauttaa heti 2 terveyspistettä.",
      });
    }
    if (selected.length < count) {
      selected.push({
        id: "bonus:overclock",
        category: "BONUS",
        name: "Ylikellotus",
        icon: "★",
        color: PALETTE.gold,
        badge: "+10% DMG",
        desc: "Pysyvä +10% lisävahinko tämän kierroksen loppuun.",
      });
    }
    return selected.slice(0, count);
  }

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

  // Pomoarkku suosii jo omistettujen aseiden vahvistamista ja uusia aseita
  getChestChoices(count = 3) {
    const { ownedWeaponPool, newWeaponPool, passivePool } = this.buildPools();
    this.shuffle(ownedWeaponPool);
    this.shuffle(newWeaponPool);
    this.shuffle(passivePool);

    const selected = [];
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

    if (kind === "weapon" && WEAPONS[key]) {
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
    const speedMult = 1 + (this.passiveLevels.speed || 0) * PASSIVES.speed.stepValue;
    const pickupMult = 1 + (this.passiveLevels.magnet || 0) * PASSIVES.magnet.stepValue;
    const maxHpBonus = (this.passiveLevels.vitality || 0) * PASSIVES.vitality.stepValue;
    const damageMult =
      1 +
      (this.passiveLevels.might || 0) * PASSIVES.might.stepValue +
      this.bonusDamageStacks * 0.1;
    const fireRateMult = 1 + (this.passiveLevels.haste || 0) * PASSIVES.haste.stepValue;
    const areaMult = 1 + (this.passiveLevels.area || 0) * PASSIVES.area.stepValue;

    player.applyModifiers({
      speedMult,
      pickupMult,
      maxHpBonus,
      damageMult,
    });

    weaponManager.syncWeaponLevels(this.weaponLevels);
    weaponManager.setModifiers({
      damageMult,
      fireRateMult,
      areaMult,
    });
  }
}