import { COMPENDIUM_CONFIG, PASSIVES, META_CONFIG } from "./config.js";

const FORMATION_SURVIVE_SEC = 15.0;
const BOSS_SPEEDKILL_SEC = 20.0;

export class CompendiumManager {
  constructor(storage) {
    this.storage = storage;
    this.sandbox = false;

    this.categories = Array.isArray(COMPENDIUM_CONFIG.categories)
      ? COMPENDIUM_CONFIG.categories
      : [];
    this.achievements = Array.isArray(COMPENDIUM_CONFIG.achievements)
      ? COMPENDIUM_CONFIG.achievements
      : [];

    this.byId = new Map();
    this.cosmetics = [COMPENDIUM_CONFIG.defaultCosmetic];
    this.cosmeticById = new Map();
    this.cosmeticById.set(
      COMPENDIUM_CONFIG.defaultCosmetic.id,
      COMPENDIUM_CONFIG.defaultCosmetic
    );

    for (const ach of this.achievements) {
      this.byId.set(ach.id, ach);
      if (ach.cosmetic && ach.cosmetic.id) {
        const entry = {
          ...ach.cosmetic,
          achievementId: ach.id,
          achievementName: ach.name,
        };
        this.cosmetics.push(entry);
        this.cosmeticById.set(entry.id, entry);
      }
    }

    this.resetRunState();
  }

  setSandbox(flag) {
    this.sandbox = Boolean(flag);
  }

  isSandbox() {
    return this.sandbox;
  }

  resetRunState({ isZeroMeta = false } = {}) {
    this.run = {
      isZeroMeta: Boolean(isZeroMeta),
      hitsTaken: 0,
      cleanStagesBroken: false,
      cleanStages: 0,
      lowHpSec: 0,
      lastSavedLowHpSec: 0,
      lastSavedRunSec: 0,
      noHealBroken: false,
      noHealStages: 0,
      highestStageIndex: 0,
      pendingFormations: [],
      formationsSurvived: 0,
      noHitKillStreak: 0,
      runSplitters: 0,
      runShards: 0,
      runOverdriveKills: 0,
      runUniqueFieldItems: new Set(),
      runMinimalistBosses: 0,
      runEndlessBosses: 0,
      activeBossTracks: new Map(), // bossId -> { spawnedAt, hitsDuringFight, type }
      touchedMetrics: new Set(),
      runMetricValues: new Map(), // kierroksen oma viimeisin edistyminen
    };
  }

  isUnlocked(id) {
    return Boolean(this.storage?.data?.compendium?.unlocked?.[id]);
  }

  getCounter(key) {
    return this.storage?.data?.compendium?.counters?.[key] || 0;
  }

  getSetLength(key) {
    const arr = this.storage?.data?.compendium?.sets?.[key];
    return Array.isArray(arr) ? arr.length : 0;
  }

  getMetricValue(metric) {
    if (metric === "unique_evolutions") {
      return this.getSetLength("unique_evolutions");
    }
    return this.getCounter(metric);
  }

  // Kirjaa kierroskohtaisen arvon sekä päivittää pysyvän maksimin (vain jos !sandbox)
  recordMax(metric, value) {
    const safe = Math.max(0, Number(value) || 0);
    if (safe <= 0) return false;

    const prevRun = this.run.runMetricValues.get(metric) || 0;
    if (safe > prevRun) {
      this.run.runMetricValues.set(metric, safe);
    }
    this.run.touchedMetrics.add(metric);

    if (this.sandbox) return false;
    const prev = this.getCounter(metric);
    if (safe > prev) {
      this.storage.setCompendiumMax(metric, safe);
      return true;
    }
    return false;
  }

  recordInc(metric, delta = 1) {
    const inc = Math.max(0, Number(delta) || 0);
    if (inc <= 0) return false;

    this.run.touchedMetrics.add(metric);
    if (this.sandbox) return false;
    this.storage.incrementCompendiumCounter(metric, inc);
    return true;
  }

  recordSetItem(setKey, item) {
    if (!item) return false;
    this.run.touchedMetrics.add(setKey);
    if (this.sandbox) return false;
    return this.storage.addCompendiumSetItem(setKey, item);
  }

  // Tarkistaa kaikki lukitut saavutukset ja myöntää palkinnot välittömästi (estetty sandboxissa)
  evaluateAll() {
    if (this.sandbox) return [];

    const newlyUnlocked = [];
    for (const ach of this.achievements) {
      if (this.isUnlocked(ach.id)) continue;

      const current = this.getMetricValue(ach.metric);
      if (current >= ach.target) {
        const didUnlock = this.storage.unlockCompendiumEntry(ach.id, Date.now());
        if (didUnlock) {
          if (ach.rewardCredits > 0) {
            this.storage.addCurrency(ach.rewardCredits);
          }
          newlyUnlocked.push({
            ...ach,
            unlockedAt: this.storage.data.compendium.unlocked[ach.id],
          });
        }
      }
    }

    return newlyUnlocked;
  }

  // --- PELITAPAHTUMAKOUKUT ---

  onRunStart({ isZeroMeta = false, sandbox = false } = {}) {
    this.setSandbox(sandbox);
    this.resetRunState({ isZeroMeta });
    return [];
  }

  onTick({ dt = 0, sim, tick } = {}) {
    if (this.sandbox || !sim || !tick) return [];

    let dirty = false;
    const r = this.run;
    const elapsed = sim.elapsedTime || 0;

    // 1. Pelaajan vahinkotapahtuma nollaa osumattomat putket ja merkitsee aktiivisen pomotaistelun
    if (tick.playerDamaged) {
      r.hitsTaken += 1;
      r.cleanStagesBroken = true;
      r.noHitKillStreak = 0;
      for (const track of r.activeBossTracks.values()) {
        track.hitsDuringFight += 1;
      }
    }

    // 2. Pomo spawnaa -> aloitetaan ajastin ja osumalaskuri (Salamasota & Täydellinen Kaksintaistelu)
    if (tick.bossSpawned && tick.bossSpawned.id) {
      r.activeBossTracks.set(tick.bossSpawned.id, {
        spawnedAt: elapsed,
        hitsDuringFight: 0,
        type: tick.bossSpawned.type || "",
      });
    }

    // 3. Vaiheen vaihtuminen (ilman osumaa / ilman parannusta)
    const stageIdx = sim.waves.stageIndex || 0;
    if (!sim.waves.endlessMode && stageIdx > r.highestStageIndex) {
      r.highestStageIndex = stageIdx;
      if (!r.cleanStagesBroken && stageIdx <= 3) {
        r.cleanStages = Math.max(r.cleanStages, stageIdx);
        if (this.recordMax("best_clean_stages", r.cleanStages)) dirty = true;
      }
      if (!r.noHealBroken && stageIdx <= 8) {
        r.noHealStages = Math.max(r.noHealStages, stageIdx);
        if (this.recordMax("best_no_heal_stages", r.noHealStages)) dirty = true;
      }
    }

    // 4. Muodostelmista selviytyminen (15 s kuluttua muodostelman alkamisesta)
    if (Array.isArray(tick.waveEvents) && tick.waveEvents.length > 0) {
      for (const ev of tick.waveEvents) {
        if (ev.kind === "formation") {
          r.pendingFormations.push({ timer: FORMATION_SURVIVE_SEC });
        }
      }
    }
    if (r.pendingFormations.length > 0 && sim.player.hp > 0) {
      for (let i = r.pendingFormations.length - 1; i >= 0; i--) {
        r.pendingFormations[i].timer -= dt;
        if (r.pendingFormations[i].timer <= 0) {
          r.pendingFormations.splice(i, 1);
          r.formationsSurvived += 1;
          if (this.recordMax("best_run_formations", r.formationsSurvived)) dirty = true;
        }
      }
    }

    // 5. Veitsenterällä: tasan 1 HP:lla selviytyminen (kirjataan kokonaissekunneittain)
    if (sim.player.hp === 1) {
      r.lowHpSec += dt;
      const wholeLow = Math.floor(r.lowHpSec);
      if (wholeLow > r.lastSavedLowHpSec) {
        r.lastSavedLowHpSec = wholeLow;
        if (this.recordMax("best_low_hp_sec", wholeLow)) dirty = true;
      }
    }

    // 6. Kymmenen Minuutin Raja (kirjataan kokonaissekunneittain)
    const wholeSec = Math.floor(elapsed);
    if (wholeSec > r.lastSavedRunSec) {
      r.lastSavedRunSec = wholeSec;
      if (this.recordMax("best_run_time", wholeSec)) dirty = true;
    }

    // 7. Tasoennätys
    if (sim.upgrades.level > this.getCounter("best_run_level")) {
      if (this.recordMax("best_run_level", sim.upgrades.level)) dirty = true;
    }

    // 8. Kaatuneet viholliset & pomot
    const killed = Array.isArray(tick.killedEnemies) ? tick.killedEnemies : [];
    if (killed.length > 0) {
      let tankDelta = 0;
      let shooterDelta = 0;
      let chargerDelta = 0;
      const activeWeaponCount = sim.weapons.getActiveWeapons().length;

      for (const dead of killed) {
        if (!tick.playerDamaged) {
          r.noHitKillStreak += 1;
        }
        if (sim.overdriveTimer > 0) {
          r.runOverdriveKills += 1;
        }

        if (dead.type === "tank") tankDelta += 1;
        else if (dead.type === "shooter") shooterDelta += 1;
        else if (dead.type === "charger") chargerDelta += 1;
        else if (dead.type === "splitter") r.runSplitters += 1;
        else if (dead.type === "shard") r.runShards += 1;

        if (dead.isBoss) {
          if (dead.type === "boss_warden") {
            if (this.recordMax("defeated_boss_warden", 1)) dirty = true;
            if (r.isZeroMeta && this.recordMax("zero_meta_boss_warden", 1)) dirty = true;
          } else if (dead.type === "boss_vortex") {
            if (this.recordMax("defeated_boss_vortex", 1)) dirty = true;
            if (r.isZeroMeta && this.recordMax("zero_meta_boss_vortex", 1)) dirty = true;
          } else if (dead.type === "boss_colossus") {
            if (this.recordMax("defeated_boss_colossus", 1)) dirty = true;
          }

          if (activeWeaponCount <= 2) {
            r.runMinimalistBosses += 1;
            if (this.recordMax("best_minimalist_bosses", r.runMinimalistBosses)) dirty = true;
          }

          if (sim.waves.endlessMode) {
            r.runEndlessBosses += 1;
            if (this.recordMax("best_endless_bosses", r.runEndlessBosses)) dirty = true;
          }

          const track = r.activeBossTracks.get(dead.id);
          if (track) {
            const aliveTime = elapsed - track.spawnedAt;
            if (aliveTime <= BOSS_SPEEDKILL_SEC) {
              if (this.recordMax("speedkill_boss", 1)) dirty = true;
            }
            if (track.hitsDuringFight === 0) {
              if (this.recordMax("no_hit_boss_kill", 1)) dirty = true;
            }
            r.activeBossTracks.delete(dead.id);
          }
        }
      }

      if (tankDelta > 0 && this.recordInc("kills_tank", tankDelta)) dirty = true;
      if (shooterDelta > 0 && this.recordInc("kills_shooter", shooterDelta)) dirty = true;
      if (chargerDelta > 0 && this.recordInc("kills_charger", chargerDelta)) dirty = true;

      if (this.recordMax("best_no_hit_streak", r.noHitKillStreak)) dirty = true;
      if (this.recordMax("best_run_kills", sim.weapons.kills)) dirty = true;
      if (r.runOverdriveKills > 0 && this.recordMax("best_overdrive_kills", r.runOverdriveKills)) {
        dirty = true;
      }

      const shatterScore = Math.min(10, r.runSplitters) + Math.min(25, r.runShards);
      if (shatterScore > 0 && this.recordMax("best_run_shatter_score", shatterScore)) {
        dirty = true;
      }
    }

    // 9. Kenttäesineet, EMP, Magneettipulssi & Ylikellotuksen ketjutus
    const empEvents = Array.isArray(tick.empEvents) ? tick.empEvents : [];
    for (const emp of empEvents) {
      if (this.recordMax("best_emp_kills", emp.killedCount || 0)) dirty = true;
      if (this.recordMax("best_emp_proj", emp.clearedProj || 0)) dirty = true;
    }

    const magnetPulls = Array.isArray(tick.magnetPulls) ? tick.magnetPulls : [];
    for (const pull of magnetPulls) {
      if (this.recordMax("best_magnet_pull", pull.pulledCount || 0)) dirty = true;
    }

    if (tick.overdriveStacked) {
      if (this.recordMax("overdrive_stacked", 1)) dirty = true;
    }

    const fieldItems = Array.isArray(tick.fieldItemsActivated) ? tick.fieldItemsActivated : [];
    if (fieldItems.length > 0) {
      let specialCount = 0;
      for (const itemId of fieldItems) {
        r.runUniqueFieldItems.add(itemId);
        if (itemId === "heal") {
          r.noHealBroken = true;
        } else if (
          itemId === "magnet_pulse" ||
          itemId === "emp_bomb" ||
          itemId === "overdrive"
        ) {
          specialCount += 1;
        }
      }
      if (specialCount > 0 && this.recordInc("total_special_field_items", specialCount)) {
        dirty = true;
      }
      if (this.recordMax("best_unique_field_run", r.runUniqueFieldItems.size)) {
        dirty = true;
      }
    }

    return dirty ? this.evaluateAll() : [];
  }

  onUpgradeApplied({ choiceId = "", upgrades, weapons } = {}) {
    if (this.sandbox || !upgrades) return [];

    let dirty = false;
    const [kind, key] = String(choiceId).split(":");

    if (choiceId === "bonus:heal") {
      this.run.noHealBroken = true;
    }

    if (kind === "evolution" && key) {
      if (this.recordSetItem("unique_evolutions", key)) dirty = true;
    }

    const runEvos = Object.keys(upgrades.evolutions || {}).length;
    if (runEvos > 0 && this.recordMax("best_run_evolutions", runEvos)) {
      dirty = true;
    }

    const activeWeapons = weapons
      ? weapons.getActiveWeapons().length
      : Object.values(upgrades.weaponLevels || {}).filter((lv) => lv > 0).length;
    if (this.recordMax("best_simultaneous_weapons", activeWeapons)) {
      dirty = true;
    }

    let maxedPassives = 0;
    for (const [pId, cfg] of Object.entries(PASSIVES)) {
      if ((upgrades.passiveLevels?.[pId] || 0) >= (cfg.maxLevel || 5)) {
        maxedPassives += 1;
      }
    }
    if (maxedPassives > 0 && this.recordMax("best_maxed_passives_run", maxedPassives)) {
      dirty = true;
    }

    return dirty ? this.evaluateAll() : [];
  }

  onVictory({ sim, runRevivesUsed = 0 } = {}) {
    if (this.sandbox || !sim) return [];

    let dirty = false;
    const noRevive = runRevivesUsed === 0;

    if (noRevive && this.recordMax("no_revive_victory", 1)) {
      dirty = true;
    }
    if (noRevive && this.run.isZeroMeta && this.recordMax("zero_meta_victory", 1)) {
      dirty = true;
    }
    if (noRevive && this.run.hitsTaken <= 3 && this.recordMax("flawless_victory", 1)) {
      dirty = true;
    }

    return dirty ? this.evaluateAll() : [];
  }

  onMetaChanged({ meta, refunded = false } = {}) {
    if (this.sandbox || !meta) return [];

    let dirty = false;
    if (refunded && this.recordMax("meta_refund_used", 1)) {
      dirty = true;
    }

    const totalLevels = meta.getTotalUpgradeLevels();
    if (totalLevels > 0 && this.recordMax("best_meta_levels", totalLevels)) {
      dirty = true;
    }

    let maxedCount = 0;
    for (const cfg of Object.values(META_CONFIG.upgrades || {})) {
      if (meta.getUpgradeLevel(cfg.id) >= cfg.maxLevel) {
        maxedCount += 1;
      }
    }
    if (maxedCount > 0 && this.recordMax("best_maxed_meta_upgrades", maxedCount)) {
      dirty = true;
    }

    return dirty ? this.evaluateAll() : [];
  }

  // --- KOSMETIIKKA (AVATTAVAT PELAAJAMERKIT) ---

  getCosmeticCatalog() {
    return this.cosmetics.map((c) => {
      const unlocked = c.id === "default" || this.isUnlocked(c.achievementId);
      return {
        ...c,
        unlocked,
      };
    });
  }

  getUnlockedCosmetics() {
    return this.getCosmeticCatalog().filter((c) => c.unlocked);
  }

  getEquippedCosmetic() {
    const equippedId = this.storage.getCompendium().equippedCosmetic || "default";
    const item = this.cosmeticById.get(equippedId);
    if (!item) return COMPENDIUM_CONFIG.defaultCosmetic;
    if (item.id !== "default" && !this.isUnlocked(item.achievementId)) {
      return COMPENDIUM_CONFIG.defaultCosmetic;
    }
    return item;
  }

  equipCosmetic(cosmeticId) {
    const item = this.cosmeticById.get(cosmeticId);
    if (!item) {
      return { ok: false, reason: "unknown", cosmetic: this.getEquippedCosmetic() };
    }
    if (item.id !== "default" && !this.isUnlocked(item.achievementId)) {
      return { ok: false, reason: "locked", cosmetic: this.getEquippedCosmetic() };
    }
    this.storage.setEquippedCosmetic(item.id);
    return { ok: true, cosmetic: item };
  }

  // --- KOKOELMAN TILASTOT & KOUKKUMEKANIIKAT ---

  getSummary() {
    let unlockedCount = 0;
    let totalCreditsEarned = 0;
    let totalCreditsPossible = 0;

    for (const ach of this.achievements) {
      totalCreditsPossible += ach.rewardCredits || 0;
      if (this.isUnlocked(ach.id)) {
        unlockedCount += 1;
        totalCreditsEarned += ach.rewardCredits || 0;
      }
    }

    const totalCount = this.achievements.length;
    const pct = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

    return {
      unlockedCount,
      totalCount,
      pct,
      totalCreditsEarned,
      totalCreditsPossible,
    };
  }

  getCategoryStats() {
    return this.categories.map((cat) => {
      const items = this.achievements.filter((a) => a.category === cat.id);
      const unlocked = items.filter((a) => this.isUnlocked(a.id)).length;
      const total = items.length;
      const pct = total > 0 ? Math.round((unlocked / total) * 100) : 0;
      return {
        ...cat,
        unlocked,
        total,
        pct,
      };
    });
  }

  formatProgressText(ach, current) {
    const clamped = Math.min(ach.target, Math.floor(current));
    if (ach.unit === "s" && ach.target >= 120) {
      const fmt = (sec) => {
        const m = String(Math.floor(sec / 60)).padStart(2, "0");
        const s = String(Math.floor(sec % 60)).padStart(2, "0");
        return `${m}:${s}`;
      };
      return `${fmt(clamped)}/${fmt(ach.target)}`;
    }
    return ach.unit ? `${clamped}/${ach.target} ${ach.unit}` : `${clamped}/${ach.target}`;
  }

  getAchievements(categoryId = "all") {
    const list =
      categoryId === "all"
        ? this.achievements
        : this.achievements.filter((a) => a.category === categoryId);

    return list.map((ach) => {
      const unlocked = this.isUnlocked(ach.id);
      const rawCurrent = this.getMetricValue(ach.metric);
      const current = unlocked ? ach.target : Math.min(ach.target, rawCurrent);
      const ratio = ach.target > 0 ? Math.max(0, Math.min(1, current / ach.target)) : 0;
      const hiddenSecret = Boolean(ach.secret && !unlocked);

      return {
        ...ach,
        unlocked,
        hiddenSecret,
        displayName: hiddenSecret ? "??? (SALAINEN)" : ach.name,
        displayIcon: hiddenSecret ? "?" : ach.icon,
        displayDesc: hiddenSecret ? `Vihje: ${ach.hint}` : ach.desc,
        current: Math.floor(current),
        ratio,
        progressText: this.formatProgressText(ach, current),
      };
    });
  }

  // Palauttaa 2–3 lähimpänä valmistumista olevaa lukittua saavutusta (Game Over & Voitto -koukku)
  getNearCompletion(limit = 3) {
    const candidates = [];

    for (const ach of this.achievements) {
      if (this.isUnlocked(ach.id)) continue;
      if (ach.target <= 1) continue;

      const current = Math.min(ach.target, this.getMetricValue(ach.metric));
      if (current <= 0 || current >= ach.target) continue;

      const ratio = current / ach.target;
      const touchedThisRun = this.run.touchedMetrics.has(ach.metric);
      const score = ratio + (touchedThisRun ? 0.14 : 0) - (ach.secret ? 0.05 : 0);

      candidates.push({
        ...ach,
        hiddenSecret: Boolean(ach.secret),
        displayName: ach.secret ? "??? (SALAINEN)" : ach.name,
        displayIcon: ach.secret ? "?" : ach.icon,
        displayDesc: ach.secret ? ach.hint : ach.desc,
        current: Math.floor(current),
        ratio,
        pct: Math.round(ratio * 100),
        progressText: this.formatProgressText(ach, current),
        touchedThisRun,
        score,
      });
    }

    candidates.sort((a, b) => b.score - a.score || b.ratio - a.ratio);
    return candidates.slice(0, Math.max(0, limit));
  }

  // Debug-apuri yksittäisen saavutuksen avaamiseen testauksessa
  forceUnlock(id) {
    const ach = this.byId.get(id);
    if (!ach) return { ok: false, reason: "unknown" };
    if (this.isUnlocked(id)) return { ok: false, reason: "already_unlocked", achievement: ach };
    this.storage.unlockCompendiumEntry(id, Date.now());
    if (ach.rewardCredits > 0) {
      this.storage.addCurrency(ach.rewardCredits);
    }
    return { ok: true, achievement: ach };
  }
}