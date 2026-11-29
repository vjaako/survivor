import { WEAPONS, PASSIVES, XP_CONFIG, PALETTE } from "./config.js";

export class UpgradeManager {
  constructor() {
    this.reset();
  }

  reset() {
    this.level = 1;
    this.xp = 0;
    this.xpToNext = this.calcXpToNext(1);
    this.pendingLevelUps = 0;

    this.weaponLevels = {
      pulse: 1,
      orbit: 0,
      lightning: 0,
      shockwave: 0,
    };

    this.passiveLevels = {
      magnet: 0,
      speed: 0,
      might: 0,
      vitality: 0,
    };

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

  getChoices(count = 3) {
    const weaponPool = [];
    const passivePool = [];

    // Kaikki 4 asetta (uusi Lv 1 tai päivitys Lv 2–5)
    for (const weaponCfg of Object.values(WEAPONS)) {
      const currentLv = this.weaponLevels[weaponCfg.id] || 0;
      if (currentLv < weaponCfg.maxLevel) {
        const nextLv = currentLv + 1;
        const nextStats = weaponCfg.levels[nextLv - 1];
        weaponPool.push({
          id: `weapon:${weaponCfg.id}`,
          category: currentLv === 0 ? "UUSI ASE" : "ASE",
          name: weaponCfg.name,
          icon: weaponCfg.id === "lightning" ? weaponCfg.icon : nextStats.ch,
          color: nextStats.color,
          badge: currentLv === 0 ? "UUSI (Lv 1)" : `Lv ${currentLv} → Lv ${nextLv}`,
          desc: nextStats.desc,
        });
      }
    }

    // 4 peruspassiivia (Lv 0 -> Lv 5)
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

    this.shuffle(weaponPool);
    this.shuffle(passivePool);

    let selected = [];

    // Ensimmäisellä tasonnousulla (Lv 2) varmistetaan vähintään 1 asekortti
    if (this.level === 2 && weaponPool.length > 0) {
      selected.push(weaponPool.shift());
    }

    const combined = this.shuffle([...weaponPool, ...passivePool]);
    while (selected.length < count && combined.length > 0) {
      selected.push(combined.shift());
    }
    this.shuffle(selected);

    // Varakortit, jos lähes kaikki päivitykset ovat jo maksimitasolla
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

  applyChoice(choiceId, player, weaponManager) {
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
    this.consumeLevelUp();
  }

  syncPlayerAndWeapons(player, weaponManager) {
    const speedMult = 1 + this.passiveLevels.speed * PASSIVES.speed.stepValue;
    const pickupMult = 1 + this.passiveLevels.magnet * PASSIVES.magnet.stepValue;
    const maxHpBonus = this.passiveLevels.vitality * PASSIVES.vitality.stepValue;
    const damageMult =
      1 +
      this.passiveLevels.might * PASSIVES.might.stepValue +
      this.bonusDamageStacks * 0.1;

    player.applyModifiers({
      speedMult,
      pickupMult,
      maxHpBonus,
      damageMult,
    });

    weaponManager.syncWeaponLevels(this.weaponLevels);
    weaponManager.setDamageMultiplier(damageMult);
  }
}