import { COMPENDIUM_CONFIG, PASSIVES, META_CONFIG } from "./config.js";

const FORMATION_SURVIVE_SEC = 15.0;
const BOSS_SPEEDKILL_SEC = 35.0;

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

  isClaimed(id) {
    return Boolean(this.storage?.data?.compendium?.claimed?.[id]);
  }

  isUnclaimed(id) {
    return this.isUnlocked(id) && !this.isClaimed(id);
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

  // Tarkistaa lukitut saavutukset; palkinnot lunastetaan manuaalisesti Compendium-valikosta
  evaluateAll() {
    if (this.sandbox) return [];

    const newlyUnlocked = [];
    for (const ach of this.achievements) {
      if (this.isUnlocked(ach.id)) continue;

      const current = this.getMetricValue(ach.metric);
      if (current >= ach.target) {
        const didUnlock = this.storage.unlockCompendiumEntry(ach.id, Date.now());
        if (didUnlock) {
          newlyUnlocked.push({
            ...ach,
            unlockedAt: this.storage.data.compendium.unlocked[ach.id],
          });
        }
      }
    }

    return newlyUnlocked;
  }

  claimAchievement(id) {
    const ach = this.byId.get(id);
    if (!ach) return { ok: false, reason: "unknown" };
    if (!this.isUnlocked(id)) return { ok: false, reason: "locked", achievement: ach };
    if (this.isClaimed(id)) return { ok: false, reason: "already_claimed", achievement: ach };

    const didClaim = this.storage.claimCompendiumEntry(id, Date.now());
    if (!didClaim) return { ok: false, reason: "failed", achievement: ach };

    const rewardCredits = Math.max(0, Math.floor(ach.rewardCredits || 0));
    const currency =
      rewardCredits > 0
        ? this.storage.addCurrency(rewardCredits)
        : this.storage.getMeta().currency;

    return {
      ok: true,
      achievement: ach,
      rewardCredits,
      currency,
      cosmetic: ach.cosmetic || null,
    };
  }

  // --- PELITAPAHTUMAKOUKUT ---

  onRunStart({ isZeroMeta = false, sandbox = false } = {}) {
    this.setSandbox(sandbox);
    this.resetRunState({ isZeroMeta });
    return [];
  }

  exportRunState() {
    const r = this.run;
    return {
      isZeroMeta: Boolean(r.isZeroMeta),
      hitsTaken: r.hitsTaken || 0,
      cleanStagesBroken: Boolean(r.cleanStagesBroken),
      cleanStages: r.cleanStages || 0,
      lowHpSec: r.lowHpSec || 0,
      lastSavedLowHpSec: r.lastSavedLowHpSec || 0,
      lastSavedRunSec: r.lastSavedRunSec || 0,
      noHealBroken: Boolean(r.noHealBroken),
      noHealStages: r.noHealStages || 0,
      highestStageIndex: r.highestStageIndex || 0,
      pendingFormations: Array.isArray(r.pendingFormations)
        ? r.pendingFormations.map((f) => ({ timer: f.timer }))
        : [],
      formationsSurvived: r.formationsSurvived || 0,
      noHitKillStreak: r.noHitKillStreak || 0,
      runSplitters: r.runSplitters || 0,
      runShards: r.runShards || 0,
      runOverdriveKills: r.runOverdriveKills || 0,
      runUniqueFieldItems: Array.from(r.runUniqueFieldItems || []),
      runMinimalistBosses: r.runMinimalistBosses || 0,
      runEndlessBosses: r.runEndlessBosses || 0,
      activeBossTracks: Array.from((r.activeBossTracks || new Map()).entries()),
      touchedMetrics: Array.from(r.touchedMetrics || []),
      runMetricValues: Array.from((r.runMetricValues || new Map()).entries()),
    };
  }

  importRunState(saved) {
    this.resetRunState({ isZeroMeta: Boolean(saved?.isZeroMeta) });
    if (!saved || typeof saved !== "object") return;
    const r = this.run;
    r.hitsTaken = Math.max(0, Math.floor(Number(saved.hitsTaken) || 0));
    r.cleanStagesBroken = Boolean(saved.cleanStagesBroken);
    r.cleanStages = Math.max(0, Math.floor(Number(saved.cleanStages) || 0));
    r.lowHpSec = Math.max(0, Number(saved.lowHpSec) || 0);
    r.lastSavedLowHpSec = Math.max(0, Math.floor(Number(saved.lastSavedLowHpSec) || 0));
    r.lastSavedRunSec = Math.max(0, Math.floor(Number(saved.lastSavedRunSec) || 0));
    r.noHealBroken = Boolean(saved.noHealBroken);
    r.noHealStages = Math.max(0, Math.floor(Number(saved.noHealStages) || 0));
    r.highestStageIndex = Math.max(0, Math.floor(Number(saved.highestStageIndex) || 0));
    r.pendingFormations = Array.isArray(saved.pendingFormations)
      ? saved.pendingFormations.map((f) => ({ timer: Math.max(0, Number(f.timer) || 0) }))
      : [];
    r.formationsSurvived = Math.max(0, Math.floor(Number(saved.formationsSurvived) || 0));
    r.noHitKillStreak = Math.max(0, Math.floor(Number(saved.noHitKillStreak) || 0));
    r.runSplitters = Math.max(0, Math.floor(Number(saved.runSplitters) || 0));
    r.runShards = Math.max(0, Math.floor(Number(saved.runShards) || 0));
    r.runOverdriveKills = Math.max(0, Math.floor(Number(saved.runOverdriveKills) || 0));
    r.runUniqueFieldItems = new Set(
      Array.isArray(saved.runUniqueFieldItems) ? saved.runUniqueFieldItems : []
    );
    r.runMinimalistBosses = Math.max(0, Math.floor(Number(saved.runMinimalistBosses) || 0));
    r.runEndlessBosses = Math.max(0, Math.floor(Number(saved.runEndlessBosses) || 0));
    r.activeBossTracks = new Map(
      Array.isArray(saved.activeBossTracks) ? saved.activeBossTracks : []
    );
    r.touchedMetrics = new Set(
      Array.isArray(saved.touchedMetrics) ? saved.touchedMetrics : []
    );
    r.runMetricValues = new Map(
      Array.isArray(saved.runMetricValues) ? saved.runMetricValues : []
    );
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
      const unlocked = c.id === "default" || this.isClaimed(c.achievementId);
      const readyToClaim = c.id !== "default" && this.isUnclaimed(c.achievementId);
      return {
        ...c,
        unlocked,
        readyToClaim,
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
    if (item.id !== "default" && !this.isClaimed(item.achievementId)) {
      return COMPENDIUM_CONFIG.defaultCosmetic;
    }
    return item;
  }

  equipCosmetic(cosmeticId) {
    const item = this.cosmeticById.get(cosmeticId);
    if (!item) {
      return { ok: false, reason: "unknown", cosmetic: this.getEquippedCosmetic() };
    }
    if (item.id !== "default" && !this.isClaimed(item.achievementId)) {
      return {
        ok: false,
        reason: this.isUnclaimed(item.achievementId) ? "unclaimed" : "locked",
        cosmetic: this.getEquippedCosmetic(),
      };
    }
    this.storage.setEquippedCosmetic(item.id);
    return { ok: true, cosmetic: item };
  }

  // --- KOKOELMAN TILASTOT & KOUKKUMEKANIIKAT ---

  getSummary() {
    let unlockedCount = 0;
    let claimedCount = 0;
    let unclaimedCount = 0;
    let unclaimedCredits = 0;
    let totalCreditsEarned = 0;
    let totalCreditsPossible = 0;

    for (const ach of this.achievements) {
      const reward = ach.rewardCredits || 0;
      totalCreditsPossible += reward;
      if (this.isUnlocked(ach.id)) {
        unlockedCount += 1;
        if (this.isClaimed(ach.id)) {
          claimedCount += 1;
          totalCreditsEarned += reward;
        } else {
          unclaimedCount += 1;
          unclaimedCredits += reward;
        }
      }
    }

    const totalCount = this.achievements.length;
    const pct = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

    return {
      unlockedCount,
      claimedCount,
      unclaimedCount,
      unclaimedCredits,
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
      const unclaimed = items.filter((a) => this.isUnclaimed(a.id)).length;
      const total = items.length;
      const pct = total > 0 ? Math.round((unlocked / total) * 100) : 0;
      return {
        ...cat,
        unlocked,
        unclaimed,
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
      const claimed = unlocked && this.isClaimed(ach.id);
      const unclaimed = unlocked && !claimed;
      const rawCurrent = this.getMetricValue(ach.metric);
      const current = unlocked ? ach.target : Math.min(ach.target, rawCurrent);
      const ratio = ach.target > 0 ? Math.max(0, Math.min(1, current / ach.target)) : 0;
      const hiddenSecret = Boolean(ach.secret && !unlocked);

      return {
        ...ach,
        unlocked,
        claimed,
        unclaimed,
        hiddenSecret,
        displayName: hiddenSecret ? "??? (SECRET)" : ach.name,
        displayIcon: hiddenSecret ? "?" : ach.icon,
        displayDesc: hiddenSecret ? `Hint: ${ach.hint}` : ach.desc,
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
        displayName: ach.secret ? "??? (SECRET)" : ach.name,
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

  // Debug-apuri yksittäisen saavutuksen avaamiseen testauksessa (jää lunastettavaksi Compendiumiin)
  forceUnlock(id) {
    const ach = this.byId.get(id);
    if (!ach) return { ok: false, reason: "unknown" };
    if (this.isUnlocked(id)) return { ok: false, reason: "already_unlocked", achievement: ach };
    this.storage.unlockCompendiumEntry(id, Date.now());
    return { ok: true, achievement: ach };
  }
}