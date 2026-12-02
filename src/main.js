import {
  GRID_CONFIG,
  INPUT_CONFIG,
  PLAYER_CONFIG,
  CHEST_CONFIG,
  SETTINGS_CONFIG,
  ENEMY_TYPES,
  WAVE_CONFIG,
  WEAPONS,
  EVOLUTIONS,
  FIELD_ITEMS,
  META_CONFIG,
  PALETTE,
} from "./config.js";
import { StorageManager } from "./storage.js";
import { MetaManager } from "./meta.js";
import { CompendiumManager } from "./compendium.js";
import { GridBuffer } from "./grid.js";
import { ParticleManager } from "./particles.js";
import { AudioManager } from "./audio.js";
import { GameSimulation, FIXED_DT } from "./sim.js";
import {
  SurvivorBot,
  BUILD_PROFILES,
  buildMetaModifiers,
  calculateCreditsForRun,
  summarizeWeapons,
  runHeadlessRun,
  runHeadlessBatch,
  runMetaBenchmark,
  runRegressionSuiteAsync,
} from "./bot.js";

const canvas = document.getElementById("screen");
const hudWrapEl = document.getElementById("hud-wrap");
const hudHpEl = document.getElementById("hud-hp");
const hudLvEl = document.getElementById("hud-lv");
const hudTimeEl = document.getElementById("hud-time");
const hudKillsEl = document.getElementById("hud-kills");
const hudMuteBtn = document.getElementById("hud-mute");
const thumbPauseBtn = document.getElementById("thumb-pause");
const hudWeaponsEl = document.getElementById("hud-weapons");
const xpBarFillEl = document.getElementById("xp-bar-fill");

const statusBarWrapEl = document.getElementById("status-bar-wrap");
const statusBarFillEl = document.getElementById("status-bar-fill");
const statusBarLabelEl = document.getElementById("status-bar-label");

const stageBarWrapEl = document.getElementById("stage-bar-wrap");
const stageBarFillEl = document.getElementById("stage-bar-fill");
const stageBarLabelEl = document.getElementById("stage-bar-label");

const achBarWrapEl = document.getElementById("ach-bar-wrap");
const achBarFillEl = document.getElementById("ach-bar-fill");
const achBarLabelEl = document.getElementById("ach-bar-label");

const bossBarWrapEl = document.getElementById("boss-bar-wrap");
const bossBarFillEl = document.getElementById("boss-bar-fill");
const bossBarLabelEl = document.getElementById("boss-bar-label");

// Aloitusvalikko
const startMenuEl = document.getElementById("start-menu");
const menuLogoGlyphEl = document.getElementById("menu-logo-glyph");
const menuCreditsEl = document.getElementById("menu-credits");
const menuMetaLevelsEl = document.getElementById("menu-meta-levels");
const menuBestTimeEl = document.getElementById("menu-best-time");
const menuHighestLevelEl = document.getElementById("menu-highest-level");
const menuBestKillsEl = document.getElementById("menu-best-kills");
const menuTotalKillsEl = document.getElementById("menu-total-kills");
const menuTotalRunsEl = document.getElementById("menu-total-runs");
const menuBossesEl = document.getElementById("menu-bosses");
const startBtn = document.getElementById("start-btn");
const menuCompendiumBtn = document.getElementById("menu-compendium-btn");
const menuMetaBtn = document.getElementById("menu-meta-btn");
const menuSettingsBtn = document.getElementById("menu-settings-btn");

// TUI-Saavutuskokoelma (#compendium-modal)
const compendiumModalEl = document.getElementById("compendium-modal");
const compHeaderTagEl = document.getElementById("comp-header-tag");
const compSummaryCountEl = document.getElementById("comp-summary-count");
const compSummaryCreditsEl = document.getElementById("comp-summary-credits");
const compSummaryFillEl = document.getElementById("comp-summary-fill");
const compCosmeticActiveEl = document.getElementById("comp-cosmetic-active");
const compCosmeticRowEl = document.getElementById("comp-cosmetic-row");
const compTabsEl = document.getElementById("comp-tabs");
const compListEl = document.getElementById("comp-list");
const compFeedbackEl = document.getElementById("comp-feedback");
const compBackBtn = document.getElementById("comp-back-btn");

// TUI-Metakauppa
const metaModalEl = document.getElementById("meta-modal");
const metaBalanceTagEl = document.getElementById("meta-balance-tag");
const metaToggleBtn = document.getElementById("meta-toggle-btn");
const metaSummaryLineEl = document.getElementById("meta-summary-line");
const metaListEl = document.getElementById("meta-list");
const metaFeedbackEl = document.getElementById("meta-feedback");
const metaRefundAskBtn = document.getElementById("meta-refund-ask-btn");
const metaRefundConfirmEl = document.getElementById("meta-refund-confirm");
const metaRefundWarnEl = document.getElementById("meta-refund-warn");
const metaRefundYesBtn = document.getElementById("meta-refund-yes-btn");
const metaRefundNoBtn = document.getElementById("meta-refund-no-btn");
const metaBackBtn = document.getElementById("meta-back-btn");

// Pause-valikko
const pauseMenuEl = document.getElementById("pause-menu");
const pauseTimeTagEl = document.getElementById("pause-time-tag");
const pauseSummaryEl = document.getElementById("pause-summary");
const pauseResumeBtn = document.getElementById("pause-resume-btn");
const pauseSettingsBtn = document.getElementById("pause-settings-btn");
const pauseRestartBtn = document.getElementById("pause-restart-btn");
const pauseMenuBtn = document.getElementById("pause-menu-btn");

// Asetukset-ikkuna
const settingsModalEl = document.getElementById("settings-modal");
const setZoomGroupEl = document.getElementById("set-zoom-group");
const setJoyGroupEl = document.getElementById("set-joy-group");
const setDprGroupEl = document.getElementById("set-dpr-group");
const setPerfBtn = document.getElementById("set-perf-btn");
const perfOverlayEl = document.getElementById("perf-overlay");
const setMuteBtn = document.getElementById("set-mute-btn");
const setVolDownBtn = document.getElementById("set-vol-down");
const setVolUpBtn = document.getElementById("set-vol-up");
const setVolBarEl = document.getElementById("set-vol-bar");
const setResetAskBtn = document.getElementById("set-reset-ask-btn");
const setResetConfirmEl = document.getElementById("set-reset-confirm");
const setResetYesBtn = document.getElementById("set-reset-yes-btn");
const setResetNoBtn = document.getElementById("set-reset-no-btn");
const setFeedbackEl = document.getElementById("set-feedback");
const settingsBackBtn = document.getElementById("settings-back-btn");

// Level Up & Pomoarkku
const levelUpEl = document.getElementById("level-up");
const luWindowEl = document.getElementById("lu-window");
const luHeadingEl = document.getElementById("lu-heading");
const luLevelTagEl = document.getElementById("lu-level-tag");
const luSubtitleEl = document.getElementById("lu-subtitle");
const luCardsEl = document.getElementById("lu-cards");

// Voitto / Loputon tila
const victoryModalEl = document.getElementById("victory-modal");
const vicSubtitleEl = document.getElementById("vic-subtitle");
const vicRecordTagEl = document.getElementById("vic-record-tag");
const vicCreditsTagEl = document.getElementById("vic-credits-tag");
const vicTimeEl = document.getElementById("vic-time");
const vicLevelEl = document.getElementById("vic-level");
const vicKillsEl = document.getElementById("vic-kills");
const vicBossesEl = document.getElementById("vic-bosses");
const vicNearWrapEl = document.getElementById("vic-near-wrap");
const vicNearListEl = document.getElementById("vic-near-list");
const vicEndlessBtn = document.getElementById("vic-endless-btn");
const vicRestartBtn = document.getElementById("vic-restart-btn");
const vicMenuBtn = document.getElementById("vic-menu-btn");

// Game Over
const gameOverEl = document.getElementById("game-over");
const goRecordTagEl = document.getElementById("go-record-tag");
const goCreditsTagEl = document.getElementById("go-credits-tag");
const goTimeEl = document.getElementById("go-time");
const goKillsEl = document.getElementById("go-kills");
const goLevelEl = document.getElementById("go-level");
const goNearWrapEl = document.getElementById("go-near-wrap");
const goNearListEl = document.getElementById("go-near-list");
const goFeedbackEl = document.getElementById("go-feedback");
const reviveBtn = document.getElementById("revive-btn");
const restartBtn = document.getElementById("restart-btn");
const goMenuBtn = document.getElementById("go-menu-btn");

const storage = new StorageManager();
const meta = new MetaManager(storage);
const compendium = new CompendiumManager(storage);
const initialSettings = storage.getSettings();

const grid = new GridBuffer(canvas, initialSettings.zoomCols, GRID_CONFIG.aspectRatio);
const particles = new ParticleManager();
const audio = new AudioManager();
const sim = new GameSimulation({ particles, audio });
const { player, enemies, waves, weapons, pickups, upgrades } = sim;

const keys = new Set();
let pointerActive = false;
let pointerStart = null;
let pointerCurrent = null;
let activeJoystickRadiusPx = INPUT_CONFIG.joystickRadiusPx;
let activeJoystickDeadzonePx = INPUT_CONFIG.joystickDeadzonePx;

// Pelitila: "menu" | "compendium" | "meta" | "playing" | "paused" | "settings" | "levelup" | "victory" | "gameover"
let gameState = "menu";
let settingsReturnState = "menu";
let upgradeModalMode = "levelup"; // "levelup" | "chest"
let selectedCompCategory = "all";

let currentChoices = [];
let levelUpOpenedAt = 0;
let lastWeaponHudKey = "";
let perfOverlayEnabled = false;
const hudCache = {
  hp: "",
  lv: "",
  time: "",
  timeEndless: null,
  timeBot: null,
  kills: "",
  xpWidth: "",
  statusVisible: null,
  statusWidth: "",
  statusAccent: "",
  statusLabel: "",
  stageVisible: null,
  stageWidth: "",
  stageAccent: "",
  stageLabel: "",
  achVisible: null,
  achWidth: "",
  achLabel: "",
  bossVisible: null,
  bossWarning: null,
  bossWidth: "",
  bossLabel: "",
  thumbPauseVisible: null,
};
const perf = {
  windowStart: performance.now(),
  frames: 0,
  sumFrameMs: 0,
  maxFrameMs: 0,
  sumSimMs: 0,
  sumDrawMs: 0,
  fps: 60,
  avgFrameMs: 16.7,
  peakFrameMs: 16.7,
  avgSimMs: 0,
  avgDrawMs: 0,
  lastText: "",
  lastLevel: "",
};
const LEVEL_UP_INPUT_DELAY_MS = 280;

// Kiinteäaskelinen aikakerroin & sandbox-suojattu live-botti
let timeScale = 1;
let simAccumulator = 0;
let sandboxRun = false;
let liveBotActive = false;
let liveBotMetaOverride = null;
let liveBotMetaLabel = null;
let liveBot = new SurvivorBot({ skill: "human_optimal", build: "adaptive" });
let activeRegressionPromise = null;

// Kenttäesineiden, vaiheilmoitusten ja saavutusten aktiiviset HUD-tilat
let fieldNotice = null; // { text, color, timer, maxTimer, itemId }
let stageNotice = null; // { text, color, timer, maxTimer }
let achNotice = null;   // { text, timer, maxTimer }
const achNoticeQueue = [];

// Aloitusvalikon, kokoelman ja metakaupan taustaruudukon rauhallinen kameran liuku
let menuCamX = 0;
let menuCamY = 0;

// Kierroksen delta-tallennuksen seuranta (estää tuplalaskennan Revivessä ja Voitto -> Loputon tilassa)
let runActive = false;
let runAwardedCredits = 0;
let runReportedCredits = 0;
let runLastResumeReason = null; // null | "revive" | "endless"
let lastModalCreditsGain = 0;
let runRevivesUsed = 0;
let runSavedTime = 0;
let runSavedKills = 0;
let runSavedBosses = 0;

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(total / 60)).padStart(2, "0");
  const secs = String(total % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function formatGameOverCreditsBanner(earned, currency) {
  const sym = META_CONFIG.currencySymbol || "¢";
  if (sandboxRun) {
    return `TESTIAJO (SANDBOX) // +${earned} ${sym} (EI TALLENNETTU)`;
  }
  if (runLastResumeReason === "revive") {
    return `${sym} +${earned} KREDIITTIÄ REVIVEN JÄLKEEN • SALDO: ${currency} ${sym}`;
  }
  if (runLastResumeReason === "endless") {
    return `${sym} +${earned} KREDIITTIÄ LOPUTTOMASSA • SALDO: ${currency} ${sym}`;
  }
  return `${sym} +${earned} KREDIITTIÄ ANSAITTU • SALDO: ${currency} ${sym}`;
}

function resolveJoystickOption(radiusPx) {
  return (
    SETTINGS_CONFIG.joystickOptions.find((o) => o.radiusPx === radiusPx) ||
    SETTINGS_CONFIG.joystickOptions[1] || {
      radiusPx: INPUT_CONFIG.joystickRadiusPx,
      deadzonePx: INPUT_CONFIG.joystickDeadzonePx,
    }
  );
}

function applyPlayerCosmetic() {
  const equipped = compendium.getEquippedCosmetic();
  player.setCosmetic(equipped);
  if (menuLogoGlyphEl) {
    menuLogoGlyphEl.textContent = equipped.glyph || "@";
    menuLogoGlyphEl.style.color = equipped.color || PALETTE.weaponIce;
  }
}

function updatePerfOverlayVisibility() {
  if (!perfOverlayEl) return;
  perfOverlayEl.classList.toggle("hidden", !perfOverlayEnabled);
  if (!perfOverlayEnabled) {
    perf.lastText = "";
  }
}

function applySettings(settings) {
  grid.setTargetCols(settings.zoomCols);
  grid.setMaxDpr(settings.maxDpr ?? 2);
  perfOverlayEnabled = Boolean(settings.showPerf);
  updatePerfOverlayVisibility();

  const joyOpt = resolveJoystickOption(settings.joystickRadiusPx);
  activeJoystickRadiusPx = joyOpt.radiusPx;
  activeJoystickDeadzonePx = joyOpt.deadzonePx;

  audio.applySettings({
    muted: settings.muted,
    volume: settings.volume,
  });

  updateMuteUi();
  updateSettingsUi();
}

function applyMetaToCurrentRun() {
  const activeMods = liveBotMetaOverride || meta.getModifiers();
  upgrades.setMetaModifiers(activeMods);
  upgrades.syncPlayerAndWeapons(player, weapons);
}

function setTimeScaleValue(scale = 1) {
  const num = Number(scale);
  if (!Number.isFinite(num)) return timeScale;
  timeScale = Math.max(0.25, Math.min(20, Math.round(num * 100) / 100));
  sim.setAudio(liveBotActive && timeScale >= 4 ? null : audio);
  updateHud();
  return timeScale;
}

function stopLiveBot({ resetSpeed = true, restoreMeta = true } = {}) {
  const wasActive = liveBotActive;
  liveBotActive = false;
  if (resetSpeed) {
    timeScale = 1;
  }
  sim.setAudio(audio);
  if (restoreMeta && liveBotMetaOverride) {
    liveBotMetaOverride = null;
    liveBotMetaLabel = null;
    applyMetaToCurrentRun();
  }
  updateHud();
  return wasActive;
}

function logLiveBotSummary(outcome) {
  const stageInfo = waves.getStageSummary();
  const totalStages = Math.max(1, stageInfo.total);
  const wpnSummary = summarizeWeapons(sim);
  const mods = liveBotMetaOverride || meta.getModifiers();
  const estCredits = calculateCreditsForRun(
    {
      runTime: sim.elapsedTime,
      runKills: weapons.kills,
      runBosses: sim.runBossesDefeated,
      victory: sim.runVictoryEarned,
    },
    mods
  );
  console.info(`=== LIVE-BOTTI VALMIS (${outcome.toUpperCase()}) ===`);
  console.table([
    {
      profiili: liveBotMetaLabel || "nykyinen-meta",
      taito: liveBot.skill,
      build: liveBot.build,
      tulos: outcome === "victory" ? "VOITTO" : "GAME OVER",
      vaihe:
        outcome === "victory"
          ? `${totalStages}/${totalStages} (VOITTO)`
          : `${stageInfo.index + 1}/${totalStages} (${stageInfo.id})`,
      aika: formatTime(sim.elapsedTime),
      taso: `LV ${upgrades.level}`,
      tapot: weapons.kills,
      pomot: sim.runBossesDefeated,
      vahinko: `${sim.damageTaken} (${sim.hitsTaken} os.)`,
      krediitit: `+${estCredits} ¢`,
      evoluutiot: wpnSummary.evolutionsText,
      aseet: wpnSummary.weaponsText,
    },
  ]);
}

function enqueueAchievementToast(ach) {
  if (!ach) return;
  const sym = META_CONFIG.currencySymbol || "¢";
  const rewardPart = ach.rewardCredits > 0 ? ` (+${ach.rewardCredits} ${sym})` : "";
  const cosmPart = ach.cosmetic ? ` • MERKKI ${ach.cosmetic.glyph}` : "";
  achNoticeQueue.push({
    text: `★ SAAVUTUS // ${ach.name}${rewardPart}${cosmPart}`,
    duration: 3.3,
  });
  pumpAchievementQueue();
}

function pumpAchievementQueue() {
  if (achNotice || achNoticeQueue.length === 0) return;
  const next = achNoticeQueue.shift();
  achNotice = {
    text: next.text,
    timer: next.duration,
    maxTimer: next.duration,
  };
  if (!liveBotActive || timeScale < 4) {
    audio.playAchievement();
  }
  updateAchHud();
}

function handleCompendiumUnlocks(unlockedList, { playInModal = false } = {}) {
  if (sandboxRun || !Array.isArray(unlockedList) || unlockedList.length === 0) {
    return [];
  }

  for (const ach of unlockedList) {
    enqueueAchievementToast(ach);
  }
  if (playInModal && (!liveBotActive || timeScale < 4)) {
    audio.playAchievement();
  }

  updateMenuStatsUi();
  if (gameState === "compendium") {
    renderCompendiumModal();
  }
  if (gameState === "meta") {
    renderMetaShop();
  }
  return unlockedList;
}

function renderNearCompletion(wrapEl, listEl) {
  if (!wrapEl || !listEl) return;
  if (sandboxRun) {
    wrapEl.classList.remove("visible");
    listEl.innerHTML = "";
    return;
  }

  const near = compendium.getNearCompletion(3);
  if (near.length === 0) {
    wrapEl.classList.remove("visible");
    listEl.innerHTML = "";
    return;
  }

  listEl.innerHTML = "";
  for (const item of near) {
    const row = document.createElement("div");
    row.className = "near-ach-row";
    const widthPct = Math.max(4, Math.min(100, Math.round(item.ratio * 100)));
    row.innerHTML = `
      <div class="near-ach-head">
        <span class="near-ach-name">${item.displayIcon} ${item.displayName}</span>
        <span class="near-ach-val">${item.progressText} (${item.pct}%)</span>
      </div>
      <div class="near-ach-track">
        <div class="near-ach-fill" style="width:${widthPct}%"></div>
      </div>
    `;
    listEl.appendChild(row);
  }
  wrapEl.classList.add("visible");
}

function updateMuteUi() {
  const muted = audio.isMuted();
  hudMuteBtn.textContent = muted ? "[×]" : "[♪]";
  hudMuteBtn.classList.toggle("muted", muted);
}

function updateThumbPauseUi() {
  const showPause = gameState === "playing" || gameState === "paused";
  if (hudCache.thumbPauseVisible === showPause) return;
  hudCache.thumbPauseVisible = showPause;
  thumbPauseBtn.classList.toggle("hidden", !showPause);
}

function updateMenuStatsUi() {
  const stats = storage.getStats();
  const sym = META_CONFIG.currencySymbol || "¢";
  const currency = meta.getCurrency();
  const levels = meta.getTotalUpgradeLevels();
  const maxLevels = meta.getMaxTotalLevels();
  const enabled = meta.isEnabled();
  const compSum = compendium.getSummary();

  menuCreditsEl.textContent = `${sym} ${META_CONFIG.currencyShort || "KRED."} ${currency}`;
  menuMetaLevelsEl.textContent = enabled
    ? `META ${levels}/${maxLevels}`
    : `META POIS (${levels}/${maxLevels})`;
  menuMetaLevelsEl.classList.toggle("off", !enabled);

  menuCompendiumBtn.textContent = `▸ [C] KOKOELMA (${compSum.unlockedCount}/${compSum.totalCount} • ${compSum.pct}%)`;
  menuMetaBtn.textContent = enabled
    ? `▸ [U] METAKAUPPA (${sym} ${currency})`
    : `▸ [U] METAKAUPPA (${sym} ${currency} • POIS)`;

  menuBestTimeEl.textContent = formatTime(stats.bestTime);
  menuHighestLevelEl.textContent = `LV ${stats.highestLevel}`;
  menuBestKillsEl.textContent = String(stats.bestKills);
  menuTotalKillsEl.textContent = String(stats.totalKills);
  menuTotalRunsEl.textContent = String(stats.totalRuns);
  menuBossesEl.textContent = String(stats.bossesDefeated);
  applyPlayerCosmetic();
}

function renderVolumeBar(volume, muted) {
  const steps = 10;
  const filled = Math.round(Math.max(0, Math.min(1, volume)) * steps);
  const bar = "█".repeat(filled) + "░".repeat(steps - filled);
  const pct = Math.round(Math.max(0, Math.min(1, volume)) * 100);
  return muted ? `${bar} ${pct}% (MYK)` : `${bar} ${pct}%`;
}

function buildSettingsOptionButtons() {
  setZoomGroupEl.innerHTML = "";
  for (const opt of SETTINGS_CONFIG.zoomOptions) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg-btn";
    btn.dataset.cols = String(opt.cols);
    btn.innerHTML = `<span class="seg-main">${opt.label}</span><span class="seg-sub">${opt.detail}</span>`;
    btn.addEventListener("click", () => {
      audio.unlock();
      const next = storage.updateSettings({ zoomCols: opt.cols });
      applySettings(next);
      audio.playUiClick();
    });
    setZoomGroupEl.appendChild(btn);
  }

  setJoyGroupEl.innerHTML = "";
  for (const opt of SETTINGS_CONFIG.joystickOptions) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg-btn";
    btn.dataset.radius = String(opt.radiusPx);
    btn.innerHTML = `<span class="seg-main">${opt.label}</span><span class="seg-sub">${opt.detail}</span>`;
    btn.addEventListener("click", () => {
      audio.unlock();
      const next = storage.updateSettings({ joystickRadiusPx: opt.radiusPx });
      applySettings(next);
      audio.playUiClick();
    });
    setJoyGroupEl.appendChild(btn);
  }

  if (setDprGroupEl) {
    setDprGroupEl.innerHTML = "";
    for (const opt of SETTINGS_CONFIG.dprOptions || []) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "seg-btn";
      btn.dataset.dpr = String(opt.maxDpr);
      btn.innerHTML = `<span class="seg-main">${opt.label}</span><span class="seg-sub">${opt.detail}</span>`;
      btn.addEventListener("click", () => {
        audio.unlock();
        const next = storage.updateSettings({ maxDpr: opt.maxDpr });
        applySettings(next);
        audio.playUiClick();
      });
      setDprGroupEl.appendChild(btn);
    }
  }
}

function updateSettingsUi() {
  const s = storage.getSettings();

  for (const btn of setZoomGroupEl.querySelectorAll(".seg-btn")) {
    btn.classList.toggle("active", Number(btn.dataset.cols) === s.zoomCols);
  }
  for (const btn of setJoyGroupEl.querySelectorAll(".seg-btn")) {
    btn.classList.toggle("active", Number(btn.dataset.radius) === s.joystickRadiusPx);
  }
  if (setDprGroupEl) {
    for (const btn of setDprGroupEl.querySelectorAll(".seg-btn")) {
      btn.classList.toggle("active", Math.abs(Number(btn.dataset.dpr) - (s.maxDpr ?? 2)) < 0.01);
    }
  }
  if (setPerfBtn) {
    setPerfBtn.textContent = s.showPerf ? "▸ FPS-MITTARI: PÄÄLLÄ" : "▸ FPS-MITTARI: POIS";
    setPerfBtn.classList.toggle("primary", Boolean(s.showPerf));
  }

  setMuteBtn.textContent = s.muted ? "▸ [×] ÄÄNET: MYKISTETTY" : "▸ [♪] ÄÄNET: PÄÄLLÄ";
  setMuteBtn.classList.toggle("primary", !s.muted);
  setVolBarEl.textContent = renderVolumeBar(s.volume, s.muted);
  setVolBarEl.classList.toggle("muted", s.muted);
}

function hideResetConfirmation() {
  setResetConfirmEl.classList.remove("visible");
  setResetAskBtn.style.display = "";
}

function hideMetaRefundConfirmation() {
  metaRefundConfirmEl.classList.remove("visible");
  metaRefundAskBtn.style.display = "";
}

function setMetaFeedback(message, isError = false) {
  metaFeedbackEl.textContent = message || "";
  metaFeedbackEl.classList.toggle("error", Boolean(isError));
}

function toggleMetaEnabledUi() {
  audio.unlock();
  hideMetaRefundConfirmation();
  const nextEnabled = meta.toggleEnabled();
  applyMetaToCurrentRun();
  updateMenuStatsUi();
  renderMetaShop();
  audio.playUiClick();
  setMetaFeedback(
    nextEnabled
      ? "✓ Meta-bonukset PÄÄLLÄ — ostetut päivitykset vaikuttavat kierroksella."
      : "✓ 0-meta-haaste aktivoitu — bonukset POIS käytöstä (ostetut tasot säilyvät tallessa).",
    false
  );
}

// --- KOKOELMA-IKKUNA (#compendium-modal) ---
function renderCompendiumModal() {
  const sym = META_CONFIG.currencySymbol || "¢";
  const summary = compendium.getSummary();
  const catStats = compendium.getCategoryStats();
  const equipped = compendium.getEquippedCosmetic();

  compHeaderTagEl.textContent = `${summary.unlockedCount}/${summary.totalCount} (${summary.pct}%)`;
  compSummaryCountEl.textContent = `AVATTU: ${summary.unlockedCount}/${summary.totalCount} • ${summary.pct}%`;
  compSummaryCreditsEl.textContent = `${sym} ${summary.totalCreditsEarned} / ${summary.totalCreditsPossible}`;
  compSummaryFillEl.style.width = `${summary.pct}%`;

  // Kosmeettiset pelaajamerkit
  compCosmeticActiveEl.textContent = `${equipped.glyph} ${equipped.name}`;
  compCosmeticActiveEl.style.color = equipped.color || PALETTE.player;
  compCosmeticRowEl.innerHTML = "";
  for (const item of compendium.getCosmeticCatalog()) {
    const btn = document.createElement("button");
    btn.type = "button";
    const isActive = item.id === equipped.id;
    btn.className = `cosmetic-chip${isActive ? " active" : ""}${item.unlocked ? "" : " locked"}`;
    btn.style.setProperty("--accent", item.color || PALETTE.player);
    btn.title = item.unlocked
      ? `${item.name} — klikkaa varustaaksesi`
      : `Lukittu: avaa saavutus "${item.achievementName}"`;
    btn.textContent = item.unlocked ? `${item.glyph}` : "·";

    btn.addEventListener("click", () => {
      audio.unlock();
      if (!item.unlocked) {
        audio.playUiError();
        compFeedbackEl.textContent = `▲ Lukittu merkki — avaa saavutus: ${item.achievementName}`;
        return;
      }
      const res = compendium.equipCosmetic(item.id);
      if (res.ok) {
        applyPlayerCosmetic();
        audio.playUiClick();
        compFeedbackEl.textContent = `✓ Pelaajamerkki vaihdettu: ${item.glyph} ${item.name}`;
        renderCompendiumModal();
      }
    });
    compCosmeticRowEl.appendChild(btn);
  }

  // Kategoria-suodattimet täyttöprosentteineen
  compTabsEl.innerHTML = "";
  const tabs = [
    { id: "all", shortName: "KAIKKI", pct: summary.pct },
    ...catStats.map((c) => ({ id: c.id, shortName: c.shortName, pct: c.pct })),
  ];
  for (const t of tabs) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.role = "tab";
    btn.className = `comp-tab${selectedCompCategory === t.id ? " active" : ""}`;
    btn.innerHTML = `<span>${t.shortName}</span><span class="comp-tab-pct">${t.pct}%</span>`;
    btn.addEventListener("click", () => {
      audio.unlock();
      selectedCompCategory = t.id;
      audio.playUiClick();
      renderCompendiumModal();
    });
    compTabsEl.appendChild(btn);
  }

  // Saavutuskortit
  const horizonLabels = { short: "LYHYT", medium: "KESKI", long: "MESTARUUS" };
  const items = compendium.getAchievements(selectedCompCategory);
  compListEl.innerHTML = "";

  for (const ach of items) {
    const card = document.createElement("div");
    const cls = ach.unlocked ? "unlocked" : ach.hiddenSecret ? "secret" : "";
    card.className = `ach-card ${cls}`.trim();

    const rewardBadge = ach.unlocked
      ? `✓ +${ach.rewardCredits} ${sym}`
      : `+${ach.rewardCredits} ${sym}`;
    const barPct = Math.round(ach.ratio * 100);
    const cosmTag = ach.cosmetic
      ? `<span class="ach-cosmetic-tag">MERKKI: ${ach.unlocked ? `${ach.cosmetic.glyph} ${ach.cosmetic.name}` : "?"}</span>`
      : "";
    const metaTag = `${horizonLabels[ach.horizon] || "TAVOITE"} • KETJU: ${(ach.chain || "-").toUpperCase()}`;

    card.innerHTML = `
      <span class="ach-icon" aria-hidden="true">${ach.displayIcon}</span>
      <div class="ach-body">
        <div class="ach-top">
          <span class="ach-name">${ach.displayName}</span>
          <span class="ach-reward">${rewardBadge}</span>
        </div>
        <div class="ach-desc">${ach.displayDesc}</div>
        <div class="ach-prog-row">
          <div class="ach-prog-track">
            <div class="ach-prog-fill" style="width:${barPct}%"></div>
          </div>
          <span>${ach.unlocked ? "VALMIS" : ach.progressText}</span>
        </div>
        <div class="ach-tags">
          <span>${metaTag}</span>
          ${cosmTag}
        </div>
      </div>
    `;
    compListEl.appendChild(card);
  }
}

function openCompendiumModal() {
  clearInputs();
  hideAllModals();
  compFeedbackEl.textContent = "";
  renderCompendiumModal();
  compendiumModalEl.classList.add("visible");
  gameState = "compendium";
  updateThumbPauseUi();
}

function closeCompendiumModal() {
  if (gameState !== "compendium") return;
  compendiumModalEl.classList.remove("visible");
  compFeedbackEl.textContent = "";
  updateMenuStatsUi();
  startMenuEl.classList.add("visible");
  gameState = "menu";
  updateThumbPauseUi();
  audio.playUiClick();
}

// --- METAKAUPPA ---
function renderMetaShop() {
  const sym = META_CONFIG.currencySymbol || "¢";
  const currency = meta.getCurrency();
  const invested = meta.getTotalInvested();
  const levels = meta.getTotalUpgradeLevels();
  const maxLevels = meta.getMaxTotalLevels();
  const enabled = meta.isEnabled();
  const items = meta.getShopItems();

  metaBalanceTagEl.textContent = `${sym} ${currency}`;
  metaToggleBtn.textContent = enabled
    ? "▸ [T] META-BONUKSET: PÄÄLLÄ"
    : "▸ [T] META-BONUKSET: POIS (0-META-HAASTE)";
  metaToggleBtn.classList.toggle("meta-toggle-on", enabled);
  metaToggleBtn.classList.toggle("meta-toggle-off", !enabled);

  metaSummaryLineEl.textContent = enabled
    ? `▸ Sijoitettu: ${sym} ${invested} • Tasot: ${levels}/${maxLevels} • Palautus 100% ilmainen`
    : `▸ META POIS KÄYTÖSTÄ (0-meta) • Sijoitettu: ${sym} ${invested} (${levels}/${maxLevels})`;

  metaListEl.classList.toggle("meta-disabled", !enabled);
  metaListEl.innerHTML = "";

  for (const item of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    const stateCls = item.isMax ? "maxed" : item.canAfford ? "affordable" : "locked";
    btn.className = `meta-card ${stateCls}`;
    btn.style.setProperty("--accent", item.color);

    const pips = "█".repeat(item.level) + "░".repeat(item.maxLevel - item.level);
    const costLabel = item.isMax ? "MAX" : `${item.cost} ${sym}`;
    const deltaHtml = item.nextDeltaText
      ? ` <span class="meta-delta">(${item.nextDeltaText})</span>`
      : "";
    const effectHtml = item.isMax
      ? `MAX: ${item.currentText}`
      : `${item.currentText} → ${item.nextText}${deltaHtml}`;

    btn.innerHTML = `
      <span class="meta-icon" aria-hidden="true">${item.icon}</span>
      <span class="meta-body">
        <span class="meta-top">
          <span class="meta-name">${item.name}</span>
          <span class="meta-cost">${costLabel}</span>
        </span>
        <span class="meta-mid">
          <span class="meta-pips">${pips} ${item.level}/${item.maxLevel}</span>
          <span class="meta-effect">${effectHtml}</span>
        </span>
        <span class="meta-desc">${item.desc}</span>
      </span>
    `;

    btn.addEventListener("click", () => {
      audio.unlock();
      hideMetaRefundConfirmation();
      const res = meta.buyUpgrade(item.id);
      if (res.ok) {
        audio.playMetaBuy();
        const unlocked = handleCompendiumUnlocks(
          compendium.onMetaChanged({ meta, refunded: false }),
          { playInModal: true }
        );
        const achNote =
          unlocked.length > 0
            ? ` • ★ ${unlocked.map((a) => `${a.name} (+${a.rewardCredits} ${sym})`).join(", ")}`
            : "";
        const offNote = meta.isEnabled() ? "" : " (meta nyt POIS — paina [T])";
        setMetaFeedback(`✓ ${res.name} → Lv ${res.level} (-${res.cost} ${sym})${offNote}${achNote}`, false);
        updateMenuStatsUi();
        renderMetaShop();
      } else if (res.reason === "maxed") {
        audio.playUiError();
        setMetaFeedback(`▲ ${item.name} on jo maksimitasolla (${item.maxLevel}/${item.maxLevel}).`, true);
      } else {
        const missing = Math.max(1, (res.cost || 0) - (res.currency || 0));
        audio.playUiError();
        setMetaFeedback(`▲ Krediitit eivät riitä (${item.name}: tarvitaan ${missing} ${sym} lisää).`, true);
      }
    });

    metaListEl.appendChild(btn);
  }

  metaRefundAskBtn.textContent = `▸ [X] PALAUTA KAIKKI (100% ILMAINEN • +${invested} ${sym})`;
  metaRefundAskBtn.classList.toggle("disabled", invested <= 0 && levels <= 0);
}

function openMetaModal() {
  clearInputs();
  hideAllModals();
  hideMetaRefundConfirmation();
  setMetaFeedback("");
  renderMetaShop();
  metaModalEl.classList.add("visible");
  gameState = "meta";
  updateThumbPauseUi();
}

function closeMetaModal() {
  if (gameState !== "meta") return;
  metaModalEl.classList.remove("visible");
  hideMetaRefundConfirmation();
  setMetaFeedback("");
  updateMenuStatsUi();
  startMenuEl.classList.add("visible");
  gameState = "menu";
  updateThumbPauseUi();
  audio.playUiClick();
}

function askMetaRefund() {
  const invested = meta.getTotalInvested();
  const levels = meta.getTotalUpgradeLevels();
  const sym = META_CONFIG.currencySymbol || "¢";

  if (invested <= 0 && levels <= 0) {
    audio.playUiError();
    setMetaFeedback("▲ Ei palautettavia metapäivityksiä.", true);
    return;
  }

  setMetaFeedback("");
  metaRefundWarnEl.textContent = `▲ Palautetaanko kaikki ${levels} metapäivitystä ja hyvitetään +${invested} ${sym} (100% ilmainen)?`;
  metaRefundAskBtn.style.display = "none";
  metaRefundConfirmEl.classList.add("visible");
  audio.playUiClick();
}

function showFieldNotice(text, color, duration = 2.2, itemId = null) {
  fieldNotice = {
    text,
    color: color || PALETTE.weaponIce,
    timer: duration,
    maxTimer: duration,
    itemId,
  };
}

function showStageNotice(text, color = PALETTE.weaponIce, duration = 3.2) {
  stageNotice = {
    text,
    color,
    timer: duration,
    maxTimer: duration,
  };
}

function consumeWaveEvents(events) {
  if (!Array.isArray(events) || events.length === 0) return;
  for (const ev of events) {
    const label = ev.subtitle ? `${ev.title} • ${ev.subtitle}` : ev.title;
    showStageNotice(label, ev.color || PALETTE.weaponIce, ev.duration || 3.2);
  }
}

function updateWeaponHud() {
  const active = weapons.getActiveWeapons();
  const key = active.map((w) => `${w.id}:${w.level}:${w.evolved ? 1 : 0}`).join("|");
  if (key === lastWeaponHudKey) return;
  lastWeaponHudKey = key;

  hudWeaponsEl.innerHTML = active
    .map((w) => {
      const cls = w.evolved ? "hud-wpn evolved" : "hud-wpn";
      const title = w.evolved ? `${w.name} (EVOLUUTIO)` : `${w.name} Lv ${w.level}`;
      return `<span class="${cls}" style="--accent:${w.color}" title="${title}">${w.icon}${w.level}</span>`;
    })
    .join("");
}

function quantizeWidth(ratio) {
  const clamped = Math.max(0, Math.min(1, ratio));
  return `${(Math.round(clamped * 200) * 0.5).toFixed(1)}%`;
}

function updateStatusHud() {
  const hasOverdrive = sim.overdriveTimer > 0;
  const hasNotice = Boolean(fieldNotice && fieldNotice.timer > 0);
  const visible = hasOverdrive || hasNotice;

  if (hudCache.statusVisible !== visible) {
    hudCache.statusVisible = visible;
    statusBarWrapEl.classList.toggle("visible", visible);
  }
  if (!visible) return;

  let widthStr;
  let accent;
  let label;

  if (hasOverdrive) {
    const ratio = sim.overdriveTimer / Math.max(0.1, sim.overdriveMaxDuration);
    widthStr = quantizeWidth(ratio);
    if (hasNotice && fieldNotice.itemId !== "overdrive") {
      accent = fieldNotice.color;
      label = `» ${sim.overdriveTimer.toFixed(1)}s  │  ${fieldNotice.text}`;
    } else {
      accent = sim.overdriveTimer <= 2.0 ? PALETTE.weaponSpark : PALETTE.weaponIce;
      label = `» YLIKELLOTUS ${sim.overdriveTimer.toFixed(1)}s • +35% NOPEUS & TULI`;
    }
  } else {
    const noticeRatio = fieldNotice.timer / Math.max(0.1, fieldNotice.maxTimer);
    widthStr = quantizeWidth(noticeRatio);
    accent = fieldNotice.color;
    label = fieldNotice.text;
  }

  if (hudCache.statusAccent !== accent) {
    hudCache.statusAccent = accent;
    statusBarWrapEl.style.setProperty("--status-accent", accent);
  }
  if (hudCache.statusWidth !== widthStr) {
    hudCache.statusWidth = widthStr;
    statusBarFillEl.style.width = widthStr;
  }
  if (hudCache.statusLabel !== label) {
    hudCache.statusLabel = label;
    statusBarLabelEl.textContent = label;
  }
}

function updateStageHud() {
  const visible = Boolean(stageNotice && stageNotice.timer > 0);
  if (hudCache.stageVisible !== visible) {
    hudCache.stageVisible = visible;
    stageBarWrapEl.classList.toggle("visible", visible);
  }
  if (!visible) return;

  const widthStr = quantizeWidth(stageNotice.timer / Math.max(0.1, stageNotice.maxTimer));
  if (hudCache.stageAccent !== stageNotice.color) {
    hudCache.stageAccent = stageNotice.color;
    stageBarWrapEl.style.setProperty("--stage-accent", stageNotice.color);
  }
  if (hudCache.stageWidth !== widthStr) {
    hudCache.stageWidth = widthStr;
    stageBarFillEl.style.width = widthStr;
  }
  if (hudCache.stageLabel !== stageNotice.text) {
    hudCache.stageLabel = stageNotice.text;
    stageBarLabelEl.textContent = stageNotice.text;
  }
}

function updateAchHud() {
  const visible = Boolean(achNotice && achNotice.timer > 0);
  if (hudCache.achVisible !== visible) {
    hudCache.achVisible = visible;
    achBarWrapEl.classList.toggle("visible", visible);
  }
  if (!visible) return;

  const widthStr = quantizeWidth(achNotice.timer / Math.max(0.1, achNotice.maxTimer));
  if (hudCache.achWidth !== widthStr) {
    hudCache.achWidth = widthStr;
    achBarFillEl.style.width = widthStr;
  }
  if (hudCache.achLabel !== achNotice.text) {
    hudCache.achLabel = achNotice.text;
    achBarLabelEl.textContent = achNotice.text;
  }
}

function updateBossHud() {
  const banner = waves.getBannerState(enemies);
  const visible = Boolean(banner);
  if (hudCache.bossVisible !== visible) {
    hudCache.bossVisible = visible;
    bossBarWrapEl.classList.toggle("visible", visible);
    if (!visible) {
      hudCache.bossWarning = false;
      bossBarWrapEl.classList.remove("warning");
    }
  }
  if (!visible) return;

  const isWarning = banner.mode === "warning";
  if (hudCache.bossWarning !== isWarning) {
    hudCache.bossWarning = isWarning;
    bossBarWrapEl.classList.toggle("warning", isWarning);
  }

  const widthStr = isWarning ? "100%" : quantizeWidth(banner.hp / Math.max(1, banner.maxHp));
  const label = isWarning
    ? `▲ VAROITUS // ${banner.bossName} SAAPUU [${banner.timeLeft.toFixed(1)}s] ▲`
    : `[POMO] ${banner.bossName}  HP ${banner.hp}/${banner.maxHp}`;

  if (hudCache.bossWidth !== widthStr) {
    hudCache.bossWidth = widthStr;
    bossBarFillEl.style.width = widthStr;
  }
  if (hudCache.bossLabel !== label) {
    hudCache.bossLabel = label;
    bossBarLabelEl.textContent = label;
  }
}

function updateHud() {
  const hpText = `HP ${player.hp}/${player.maxHp}`;
  if (hudCache.hp !== hpText) {
    hudCache.hp = hpText;
    hudHpEl.textContent = hpText;
  }

  const lvText = `LV ${upgrades.level}`;
  if (hudCache.lv !== lvText) {
    hudCache.lv = lvText;
    hudLvEl.textContent = lvText;
  }

  const baseTime = waves.endlessMode
    ? `∞ ${formatTime(sim.elapsedTime)}`
    : formatTime(sim.elapsedTime);
  const speedTag = liveBotActive
    ? ` [BOT ${timeScale}x]`
    : timeScale !== 1
      ? ` [${timeScale}x]`
      : "";
  const timeText = `${baseTime}${speedTag}`;
  if (hudCache.time !== timeText) {
    hudCache.time = timeText;
    hudTimeEl.textContent = timeText;
  }

  const isEndless = Boolean(waves.endlessMode);
  if (hudCache.timeEndless !== isEndless) {
    hudCache.timeEndless = isEndless;
    hudTimeEl.classList.toggle("endless", isEndless);
  }

  const isBotTime = !isEndless && (liveBotActive || timeScale !== 1);
  if (hudCache.timeBot !== isBotTime) {
    hudCache.timeBot = isBotTime;
    hudTimeEl.classList.toggle("bot", isBotTime);
  }

  const killsText = `KO ${weapons.kills}`;
  if (hudCache.kills !== killsText) {
    hudCache.kills = killsText;
    hudKillsEl.textContent = killsText;
  }

  const xpWidth = quantizeWidth(upgrades.xp / Math.max(1, upgrades.xpToNext));
  if (hudCache.xpWidth !== xpWidth) {
    hudCache.xpWidth = xpWidth;
    xpBarFillEl.style.width = xpWidth;
  }

  updateWeaponHud();
  updateStatusHud();
  updateStageHud();
  updateAchHud();
  updateBossHud();
  updateThumbPauseUi();
}

function updateGameOverReviveUi() {
  const sym = META_CONFIG.currencySymbol || "¢";
  if (sandboxRun) {
    reviveBtn.textContent = "▸ [V] REVIVE POIS TESTIAJOSSA (SANDBOX)";
    reviveBtn.classList.add("disabled");
    return;
  }

  const info = meta.getReviveInfo(runRevivesUsed, player.maxHp);

  if (info.remaining <= 0) {
    reviveBtn.textContent = `▸ [V] REVIVE KÄYTETTY (0/${info.maxPerRun} JÄLJELLÄ)`;
    reviveBtn.classList.add("disabled");
    return;
  }

  if (!info.canAfford) {
    const missing = Math.max(1, info.cost - info.currency);
    reviveBtn.textContent = `▸ [V] REVIVE (+${info.hpRestore} HP • ${info.cost} ${sym} — PUUTTUU ${missing} ${sym})`;
    reviveBtn.classList.add("disabled");
    return;
  }

  reviveBtn.textContent = `▸ [V] REVIVE (+${info.hpRestore} HP • ${info.cost} ${sym} • ${info.remaining}/${info.maxPerRun})`;
  reviveBtn.classList.remove("disabled");
}

function clearInputs() {
  keys.clear();
  pointerActive = false;
  pointerStart = null;
  pointerCurrent = null;
}

function hideAllModals() {
  startMenuEl.classList.remove("visible");
  compendiumModalEl.classList.remove("visible");
  metaModalEl.classList.remove("visible");
  pauseMenuEl.classList.remove("visible");
  settingsModalEl.classList.remove("visible");
  levelUpEl.classList.remove("visible");
  luWindowEl.classList.remove("gold");
  victoryModalEl.classList.remove("visible");
  gameOverEl.classList.remove("visible");
}

function commitRunProgress() {
  if (!runActive || sandboxRun) {
    const mods = liveBotMetaOverride || meta.getModifiers();
    const simulatedTotal = calculateCreditsForRun(
      {
        runTime: sim.elapsedTime,
        runKills: weapons.kills,
        runBosses: sim.runBossesDefeated,
        victory: sim.runVictoryEarned,
      },
      mods
    );
    return {
      isNewBestTime: false,
      stats: storage.getStats(),
      creditsDelta: 0,
      runCreditsTotal: sandboxRun ? simulatedTotal : runAwardedCredits,
      currency: meta.getCurrency(),
    };
  }

  const deltaTime = Math.max(0, sim.elapsedTime - runSavedTime);
  const deltaKills = Math.max(0, weapons.kills - runSavedKills);
  const deltaBosses = Math.max(0, sim.runBossesDefeated - runSavedBosses);

  runSavedTime = sim.elapsedTime;
  runSavedKills = weapons.kills;
  runSavedBosses = sim.runBossesDefeated;

  const result = storage.recordRunProgress({
    deltaTime,
    deltaKills,
    deltaBosses,
    runTime: sim.elapsedTime,
    runLevel: upgrades.level,
    runKills: weapons.kills,
  });

  const creditCalc = meta.calculateRunCredits({
    runTime: sim.elapsedTime,
    runKills: weapons.kills,
    runBosses: sim.runBossesDefeated,
    victory: sim.runVictoryEarned,
  });
  const creditsDelta = Math.max(0, creditCalc.total - runAwardedCredits);
  if (creditsDelta > 0) {
    storage.addCurrency(creditsDelta);
    runAwardedCredits += creditsDelta;
  }

  updateMenuStatsUi();
  return {
    ...result,
    creditsDelta,
    runCreditsTotal: runAwardedCredits,
    currency: meta.getCurrency(),
  };
}

function resetWorldState(metaModsOverride = null) {
  upgradeModalMode = "levelup";
  currentChoices = [];
  lastWeaponHudKey = "";
  fieldNotice = null;
  stageNotice = null;
  achNotice = null;
  achNoticeQueue.length = 0;
  simAccumulator = 0;

  runAwardedCredits = 0;
  runReportedCredits = 0;
  runLastResumeReason = null;
  lastModalCreditsGain = 0;
  runRevivesUsed = 0;
  runSavedTime = 0;
  runSavedKills = 0;
  runSavedBosses = 0;

  const activeMods = metaModsOverride || meta.getModifiers();
  sim.reset(activeMods);
  applyPlayerCosmetic();
}

function startNewRun(opts = null) {
  const options =
    opts && typeof opts === "object" && !(opts instanceof Event) ? opts : {};
  const isSandbox = Boolean(options.sandbox);

  audio.unlock();
  if (runActive && !sandboxRun) {
    commitRunProgress();
  }

  if (!options.keepBot) {
    stopLiveBot({ resetSpeed: true, restoreMeta: false });
    liveBotMetaOverride = null;
    liveBotMetaLabel = null;
  }

  sandboxRun = isSandbox;
  clearInputs();
  resetWorldState(options.metaModifiers || liveBotMetaOverride || null);

  const isZeroMeta = liveBotMetaOverride
    ? (liveBotMetaOverride._totalLevels || 0) === 0
    : !meta.isEnabled() || meta.getTotalUpgradeLevels() === 0;
  compendium.onRunStart({ isZeroMeta, sandbox: sandboxRun });

  runActive = true;
  if (!sandboxRun) {
    storage.recordRunStart();
    updateMenuStatsUi();
  }

  hideAllModals();
  hudWrapEl.classList.remove("hidden");
  gameState = "playing";
  updateThumbPauseUi();
  if (!liveBotActive || timeScale < 4) {
    audio.playUiClick();
  }
  updateHud();
}

function openMainMenu() {
  if (runActive && !sandboxRun) {
    commitRunProgress();
  }
  runActive = false;
  sandboxRun = false;
  compendium.setSandbox(false);
  stopLiveBot({ resetSpeed: true, restoreMeta: true });

  clearInputs();
  resetWorldState(null);
  hideAllModals();
  hudWrapEl.classList.add("hidden");
  statusBarWrapEl.classList.remove("visible");
  stageBarWrapEl.classList.remove("visible");
  achBarWrapEl.classList.remove("visible");
  bossBarWrapEl.classList.remove("visible", "warning");

  updateMenuStatsUi();
  startMenuEl.classList.add("visible");
  gameState = "menu";
  updateThumbPauseUi();
}

function buildPauseSummaryText() {
  const info = waves.getStageSummary();
  const stageTag = info.endlessMode
    ? `∞ Aalto`
    : `Vaihe ${info.index + 1}/${Math.max(1, info.total)}`;
  const botTag = liveBotActive ? ` • BOT ${timeScale}x` : "";
  return `▸ ${stageTag} • Taso ${upgrades.level} • KO ${weapons.kills} • HP ${player.hp}/${player.maxHp}${botTag}`;
}

function openPauseMenu() {
  if (gameState !== "playing") return;
  clearInputs();
  hideAllModals();

  pauseTimeTagEl.textContent = waves.endlessMode
    ? `∞ ${formatTime(sim.elapsedTime)}`
    : formatTime(sim.elapsedTime);
  pauseSummaryEl.textContent = buildPauseSummaryText();
  pauseMenuEl.classList.add("visible");
  gameState = "paused";
  updateThumbPauseUi();
}

function resumeFromPause() {
  if (gameState !== "paused") return;
  clearInputs();
  pauseMenuEl.classList.remove("visible");
  gameState = "playing";
  updateThumbPauseUi();
  audio.playUiClick();
}

function openSettingsModal(returnState) {
  settingsReturnState = returnState;
  clearInputs();
  hideAllModals();
  hideResetConfirmation();
  setFeedbackEl.textContent = "";
  updateSettingsUi();

  settingsModalEl.classList.add("visible");
  gameState = "settings";
  updateThumbPauseUi();
}

function closeSettingsModal() {
  if (gameState !== "settings") return;
  settingsModalEl.classList.remove("visible");
  hideResetConfirmation();
  setFeedbackEl.textContent = "";

  if (settingsReturnState === "paused") {
    pauseTimeTagEl.textContent = waves.endlessMode
      ? `∞ ${formatTime(sim.elapsedTime)}`
      : formatTime(sim.elapsedTime);
    pauseSummaryEl.textContent = buildPauseSummaryText();
    pauseMenuEl.classList.add("visible");
    gameState = "paused";
  } else {
    updateMenuStatsUi();
    startMenuEl.classList.add("visible");
    gameState = "menu";
  }
  updateThumbPauseUi();
  audio.playUiClick();
}

function toggleMuteAndSave() {
  audio.unlock();
  const nextMuted = !audio.isMuted();
  const next = storage.updateSettings({ muted: nextMuted });
  applySettings(next);
  if (!nextMuted) {
    audio.playUiClick();
  }
}

function adjustVolume(delta) {
  audio.unlock();
  const current = storage.getSettings();
  const raw = Math.round((current.volume + delta) * 10) / 10;
  const clamped = Math.max(0, Math.min(1, raw));
  const nextMuted = clamped === 0 ? true : false;
  const next = storage.updateSettings({ volume: clamped, muted: nextMuted });
  applySettings(next);
  if (!nextMuted) {
    audio.playUiClick();
  }
}

function openUpgradeModal(mode = "levelup", chestInfo = null) {
  gameState = "levelup";
  upgradeModalMode = mode;
  clearInputs();
  updateThumbPauseUi();
  levelUpOpenedAt = performance.now();

  const isChest = mode === "chest";
  luWindowEl.classList.toggle("gold", isChest);

  if (isChest) {
    const healed =
      typeof chestInfo?.healed === "number"
        ? chestInfo.healed
        : player.heal(CHEST_CONFIG.healAmount);
    audio.playChestOpen();
    particles.spawnPickupEffect(player.x, player.y, "chest");

    currentChoices = upgrades.getChestChoices(3);
    const hasEvolution = currentChoices.some((c) => c.isEvolution);
    luHeadingEl.textContent = hasEvolution
      ? "▣ POMOARKKU // EVOLUUTIO VALMIS"
      : "▣ POMOARKKU // PALKINTO";
    luLevelTagEl.textContent = healed > 0 ? `+${healed} HP` : hasEvolution ? "EVOLUUTIO" : "AARRE";
    const healNote = healed > 0 ? ` (+${healed} HP palautettu)` : "";
    luSubtitleEl.textContent = hasEvolution
      ? `▸ ${chestInfo?.bossName || "Pomo"} kaadettu${healNote} — ase-evoluutio avautui [1-3]`
      : `▸ ${chestInfo?.bossName || "Pomo"} kaadettu${healNote} — valitse palkintopäivitys [1-3]`;
  } else {
    audio.playLevelUp();
    particles.spawnPickupEffect(player.x, player.y, "levelup");

    currentChoices = upgrades.getChoices(3);
    luHeadingEl.textContent = "LEVEL UP // PÄIVITYS";
    luLevelTagEl.textContent = `LV ${upgrades.level}`;
    luSubtitleEl.textContent = `▸ Taso ${upgrades.level} saavutettu — valitse 1 päivitys [1-3]`;
  }

  luCardsEl.innerHTML = "";

  currentChoices.forEach((choice, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = choice.isEvolution ? "lu-card evolution" : "lu-card";
    btn.style.setProperty("--accent", choice.color);

    const pairHtml = choice.pairText
      ? `<span class="lu-pair${choice.pairReady ? " ready" : ""}">${choice.pairText}</span>`
      : "";

    btn.innerHTML = `
      <span class="lu-icon" aria-hidden="true">${choice.icon}</span>
      <span class="lu-body">
        <span class="lu-top">
          <span class="lu-name"><span class="lu-key">[${idx + 1}]</span>${choice.name}</span>
          <span class="lu-badge">${choice.badge}</span>
        </span>
        <span class="lu-meta">${choice.category}</span>
        <span class="lu-desc">${choice.desc}</span>
        ${pairHtml}
      </span>
    `;
    btn.addEventListener("click", () => {
      audio.unlock();
      selectUpgrade(idx);
    });
    luCardsEl.appendChild(btn);
  });

  levelUpEl.classList.add("visible");
  updateHud();
}

function selectUpgrade(index) {
  if (gameState !== "levelup") return;
  if (performance.now() - levelUpOpenedAt < LEVEL_UP_INPUT_DELAY_MS) return;

  const choice = currentChoices[index];
  if (!choice) return;

  const consumeLevelUp = upgradeModalMode === "levelup";
  upgrades.applyChoice(choice.id, player, weapons, consumeLevelUp);

  handleCompendiumUnlocks(
    compendium.onUpgradeApplied({ choiceId: choice.id, upgrades, weapons })
  );

  if (choice.id.startsWith("evolution:")) {
    audio.playEvolution();
    particles.spawnPickupEffect(player.x, player.y, "evolution");
  } else if (choice.id === "bonus:heal") {
    audio.playHeal();
    particles.spawnPickupEffect(player.x, player.y, "heal");
  }
  updateHud();

  if (upgrades.pendingLevelUps > 0) {
    openUpgradeModal("levelup");
  } else {
    levelUpEl.classList.remove("visible");
    luWindowEl.classList.remove("gold");
    currentChoices = [];
    gameState = "playing";
    updateThumbPauseUi();
  }
}

function triggerVictoryModal(bossName = "YDINKOLOSSI") {
  if (gameState === "victory") return;
  if (liveBotActive) {
    logLiveBotSummary("victory");
    stopLiveBot({ resetSpeed: true, restoreMeta: false });
  }

  gameState = "victory";
  sim.runVictoryEarned = true;
  clearInputs();
  hideAllModals();
  updateThumbPauseUi();

  const vicUnlocked = handleCompendiumUnlocks(
    compendium.onVictory({ sim, runRevivesUsed })
  );
  const { isNewBestTime, runCreditsTotal } = commitRunProgress();
  const currency = meta.getCurrency();
  const newlyEarned = Math.max(0, runCreditsTotal - runReportedCredits);
  runReportedCredits = runCreditsTotal;
  lastModalCreditsGain = newlyEarned;
  const sym = META_CONFIG.currencySymbol || "¢";
  audio.playVictory();
  particles.spawnPickupEffect(player.x, player.y, "evolution");

  const achPart =
    vicUnlocked.length > 0
      ? ` • ★ AVATTU: ${vicUnlocked.map((a) => a.name).join(", ")}`
      : "";
  vicSubtitleEl.textContent = `▸ ${bossName} kaadettu ja aikajana läpäisty!${achPart}`;
  vicRecordTagEl.classList.toggle("visible", isNewBestTime);
  vicCreditsTagEl.textContent = sandboxRun
    ? `TESTIAJO (SANDBOX) // +${newlyEarned} ${sym} (EI TALLENNETTU)`
    : `${sym} +${newlyEarned} KREDIITTIÄ (SIS. VOITTOBONUS) • SALDO: ${currency} ${sym}`;
  vicTimeEl.textContent = formatTime(sim.elapsedTime);
  vicLevelEl.textContent = `LV ${upgrades.level}`;
  vicKillsEl.textContent = String(weapons.kills);
  vicBossesEl.textContent = String(sim.runBossesDefeated);
  renderNearCompletion(vicNearWrapEl, vicNearListEl);

  victoryModalEl.classList.add("visible");
  updateHud();
}

function continueEndlessMode() {
  if (gameState !== "victory") return;
  audio.unlock();
  clearInputs();
  victoryModalEl.classList.remove("visible");

  runLastResumeReason = "endless";
  waves.enterEndlessMode(audio);
  consumeWaveEvents(waves.drainEvents());

  gameState = "playing";
  updateThumbPauseUi();
  audio.playUiClick();
  updateHud();
}

function triggerGameOver() {
  if (gameState === "gameover") return;
  if (liveBotActive) {
    logLiveBotSummary("gameover");
    stopLiveBot({ resetSpeed: true, restoreMeta: false });
  }

  gameState = "gameover";
  clearInputs();
  updateThumbPauseUi();

  const { isNewBestTime, runCreditsTotal, currency } = commitRunProgress();
  const newlyEarned = Math.max(0, runCreditsTotal - runReportedCredits);
  runReportedCredits = runCreditsTotal;
  lastModalCreditsGain = newlyEarned;
  audio.playGameOver();

  levelUpEl.classList.remove("visible");
  luWindowEl.classList.remove("gold");
  victoryModalEl.classList.remove("visible");
  goRecordTagEl.classList.toggle("visible", isNewBestTime);
  goCreditsTagEl.textContent = formatGameOverCreditsBanner(newlyEarned, currency);
  goTimeEl.textContent = formatTime(sim.elapsedTime);
  goKillsEl.textContent = String(weapons.kills);
  goLevelEl.textContent = String(upgrades.level);
  renderNearCompletion(goNearWrapEl, goNearListEl);
  goFeedbackEl.textContent = "";
  updateGameOverReviveUi();
  gameOverEl.classList.add("visible");
  updateHud();
}

function revivePlayer() {
  if (gameState !== "gameover") return;
  audio.unlock();

  if (sandboxRun) {
    audio.playUiError();
    goFeedbackEl.textContent = "▲ Revive ei ole käytössä botin sandbox-testiajossa.";
    return;
  }

  const sym = META_CONFIG.currencySymbol || "¢";
  const info = meta.getReviveInfo(runRevivesUsed, player.maxHp);

  if (info.remaining <= 0) {
    audio.playUiError();
    goFeedbackEl.textContent = `▲ Kierroksen kaikki ${info.maxPerRun} Revivea on jo käytetty.`;
    updateGameOverReviveUi();
    return;
  }

  if (!info.canAfford) {
    const missing = Math.max(1, info.cost - info.currency);
    audio.playUiError();
    goFeedbackEl.textContent = `▲ Tarvitset ${missing} ${sym} lisää Reviveen (hinta ${info.cost} ${sym}, saldo ${info.currency} ${sym}).`;
    updateGameOverReviveUi();
    return;
  }

  const paid = meta.spendForRevive(runRevivesUsed);
  if (!paid.ok) {
    audio.playUiError();
    goFeedbackEl.textContent = `▲ Revive-maksu epäonnistui (saldo ${paid.currency} ${sym}).`;
    updateGameOverReviveUi();
    return;
  }

  runRevivesUsed += 1;
  runLastResumeReason = "revive";
  player.hp = Math.min(player.maxHp, info.hpRestore);
  player.invulnTimer = PLAYER_CONFIG.reviveInvulnDuration;
  enemies.pushEnemiesAway(
    player.x,
    player.y,
    PLAYER_CONFIG.revivePushRadius,
    PLAYER_CONFIG.revivePushDistance
  );

  audio.playHeal();
  particles.spawnPickupEffect(player.x, player.y, "heal");
  showFieldNotice(
    `+ REVIVE // +${player.hp} HP (-${paid.cost} ${sym})`,
    PALETTE.healBright,
    2.2,
    "heal"
  );

  clearInputs();
  goFeedbackEl.textContent = "";
  gameOverEl.classList.remove("visible");
  gameState = "playing";
  updateMenuStatsUi();
  updateThumbPauseUi();
  updateHud();
}

// ---------- TAPAHTUMANKÄSITTELIJÄT ----------
window.addEventListener("resize", () => grid.resize());
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", () => grid.resize());
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden && gameState === "playing") {
    openPauseMenu();
  }
});

hudMuteBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
hudMuteBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleMuteAndSave();
});

thumbPauseBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
thumbPauseBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  audio.unlock();
  if (gameState === "playing") {
    openPauseMenu();
    audio.playUiClick();
  } else if (gameState === "paused") {
    resumeFromPause();
  }
});

startBtn.addEventListener("click", () => startNewRun());
menuCompendiumBtn.addEventListener("click", () => {
  audio.unlock();
  openCompendiumModal();
  audio.playUiClick();
});
compBackBtn.addEventListener("click", () => {
  audio.unlock();
  closeCompendiumModal();
});
menuMetaBtn.addEventListener("click", () => {
  audio.unlock();
  openMetaModal();
  audio.playUiClick();
});
menuSettingsBtn.addEventListener("click", () => {
  audio.unlock();
  openSettingsModal("menu");
  audio.playUiClick();
});

metaToggleBtn.addEventListener("click", toggleMetaEnabledUi);

metaRefundAskBtn.addEventListener("click", () => {
  audio.unlock();
  askMetaRefund();
});
metaRefundNoBtn.addEventListener("click", () => {
  audio.unlock();
  hideMetaRefundConfirmation();
  audio.playUiClick();
});
metaRefundYesBtn.addEventListener("click", () => {
  audio.unlock();
  const sym = META_CONFIG.currencySymbol || "¢";
  const res = meta.refundAll();
  hideMetaRefundConfirmation();
  if (res.ok) {
    audio.playMetaRefund();
    applyMetaToCurrentRun();
    const unlocked = handleCompendiumUnlocks(
      compendium.onMetaChanged({ meta, refunded: true }),
      { playInModal: true }
    );
    const achNote =
      unlocked.length > 0
        ? ` • ★ ${unlocked.map((a) => `${a.name} (+${a.rewardCredits} ${sym})`).join(", ")}`
        : "";
    setMetaFeedback(`✓ Kaikki metapäivitykset palautettu (+${res.refunded} ${sym}, 100% ilmainen).${achNote}`, false);
    updateMenuStatsUi();
    renderMetaShop();
  } else {
    audio.playUiError();
    setMetaFeedback("▲ Ei palautettavia metapäivityksiä.", true);
  }
});
metaBackBtn.addEventListener("click", () => {
  audio.unlock();
  closeMetaModal();
});

pauseResumeBtn.addEventListener("click", () => {
  audio.unlock();
  resumeFromPause();
});
pauseSettingsBtn.addEventListener("click", () => {
  audio.unlock();
  openSettingsModal("paused");
  audio.playUiClick();
});
pauseRestartBtn.addEventListener("click", () => startNewRun());
pauseMenuBtn.addEventListener("click", () => {
  audio.unlock();
  audio.playUiClick();
  openMainMenu();
});

setMuteBtn.addEventListener("click", toggleMuteAndSave);
if (setPerfBtn) {
  setPerfBtn.addEventListener("click", () => {
    audio.unlock();
    const cur = storage.getSettings();
    const next = storage.updateSettings({ showPerf: !cur.showPerf });
    applySettings(next);
    audio.playUiClick();
  });
}
setVolDownBtn.addEventListener("click", () => adjustVolume(-SETTINGS_CONFIG.volumeStep));
setVolUpBtn.addEventListener("click", () => adjustVolume(SETTINGS_CONFIG.volumeStep));

setResetAskBtn.addEventListener("click", () => {
  audio.unlock();
  setFeedbackEl.textContent = "";
  setResetAskBtn.style.display = "none";
  setResetConfirmEl.classList.add("visible");
  audio.playUiClick();
});

setResetNoBtn.addEventListener("click", () => {
  audio.unlock();
  hideResetConfirmation();
  audio.playUiClick();
});

setResetYesBtn.addEventListener("click", () => {
  audio.unlock();
  storage.resetProgress();
  applyMetaToCurrentRun();
  applyPlayerCosmetic();
  runSavedTime = sim.elapsedTime;
  runSavedKills = weapons.kills;
  runSavedBosses = sim.runBossesDefeated;
  runAwardedCredits = meta.calculateRunCredits({
    runTime: sim.elapsedTime,
    runKills: weapons.kills,
    runBosses: sim.runBossesDefeated,
    victory: sim.runVictoryEarned,
  }).total;
  runReportedCredits = runAwardedCredits;
  lastModalCreditsGain = 0;
  updateMenuStatsUi();
  hideResetConfirmation();
  setFeedbackEl.textContent = "✓ Tilastot, krediitit, metapäivitykset ja kokoelma nollattu.";
  audio.playUiClick();
});

settingsBackBtn.addEventListener("click", () => {
  audio.unlock();
  closeSettingsModal();
});

vicEndlessBtn.addEventListener("click", continueEndlessMode);
vicRestartBtn.addEventListener("click", () => startNewRun());
vicMenuBtn.addEventListener("click", () => {
  audio.unlock();
  audio.playUiClick();
  openMainMenu();
});

reviveBtn.addEventListener("click", revivePlayer);
restartBtn.addEventListener("click", () => startNewRun());
goMenuBtn.addEventListener("click", () => {
  audio.unlock();
  audio.playUiClick();
  openMainMenu();
});

window.addEventListener("keydown", (e) => {
  audio.unlock();
  const k = e.key.toLowerCase();

  if (k === "m") {
    toggleMuteAndSave();
    return;
  }

  if (gameState === "menu") {
    if (k === "enter" || k === " ") {
      e.preventDefault();
      startNewRun();
    } else if (k === "c") {
      e.preventDefault();
      openCompendiumModal();
      audio.playUiClick();
    } else if (k === "u") {
      e.preventDefault();
      openMetaModal();
      audio.playUiClick();
    } else if (k === "s") {
      e.preventDefault();
      openSettingsModal("menu");
      audio.playUiClick();
    }
    return;
  }

  if (gameState === "compendium") {
    if (k === "escape" || k === "q" || k === "c") {
      e.preventDefault();
      closeCompendiumModal();
    }
    return;
  }

  if (gameState === "meta") {
    if (k === "escape" || k === "q") {
      e.preventDefault();
      closeMetaModal();
    } else if (k === "t") {
      e.preventDefault();
      toggleMetaEnabledUi();
    } else if (k === "x") {
      e.preventDefault();
      askMetaRefund();
    }
    return;
  }

  if (gameState === "settings") {
    if (k === "escape") {
      e.preventDefault();
      closeSettingsModal();
    }
    return;
  }

  if (gameState === "paused") {
    if (k === "escape" || k === "p") {
      e.preventDefault();
      resumeFromPause();
    } else if (k === "s") {
      e.preventDefault();
      openSettingsModal("paused");
      audio.playUiClick();
    } else if (k === "r") {
      e.preventDefault();
      startNewRun();
    } else if (k === "q") {
      e.preventDefault();
      audio.playUiClick();
      openMainMenu();
    }
    return;
  }

  if (gameState === "levelup") {
    if (k === "1" || k === "2" || k === "3") {
      e.preventDefault();
      selectUpgrade(Number(k) - 1);
    }
    return;
  }

  if (gameState === "victory") {
    if (k === "e" || k === "enter" || k === " ") {
      e.preventDefault();
      continueEndlessMode();
      return;
    }
    if (k === "r") {
      e.preventDefault();
      startNewRun();
      return;
    }
    if (k === "q" || k === "escape") {
      e.preventDefault();
      audio.playUiClick();
      openMainMenu();
    }
    return;
  }

  if (gameState === "gameover") {
    if (k === "v") {
      e.preventDefault();
      revivePlayer();
      return;
    }
    if (k === "r" || k === "enter" || k === " ") {
      e.preventDefault();
      startNewRun();
      return;
    }
    if (k === "q" || k === "escape") {
      e.preventDefault();
      audio.playUiClick();
      openMainMenu();
    }
    return;
  }

  if (k === "escape" || k === "p") {
    e.preventDefault();
    openPauseMenu();
    audio.playUiClick();
    return;
  }

  keys.add(k);
});

window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener("pointerdown", (e) => {
  audio.unlock();
  if (gameState !== "playing") return;
  e.preventDefault();
  pointerActive = true;
  pointerStart = { x: e.clientX, y: e.clientY };
  pointerCurrent = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener("pointermove", (e) => {
  if (!pointerActive || gameState !== "playing") return;
  e.preventDefault();
  pointerCurrent = { x: e.clientX, y: e.clientY };

  if (INPUT_CONFIG.joystickFollow && pointerStart) {
    const dx = pointerCurrent.x - pointerStart.x;
    const dy = pointerCurrent.y - pointerStart.y;
    const dist = Math.hypot(dx, dy);
    const maxR = Math.max(8, activeJoystickRadiusPx);
    if (dist > maxR) {
      pointerStart.x = pointerCurrent.x - (dx / dist) * maxR;
      pointerStart.y = pointerCurrent.y - (dy / dist) * maxR;
    }
  }
});

function clearPointer() {
  pointerActive = false;
  pointerStart = null;
  pointerCurrent = null;
}

window.addEventListener("pointerup", clearPointer);
window.addEventListener("pointercancel", clearPointer);

function getMoveVector() {
  let x = 0;
  let y = 0;
  if (keys.has("w") || keys.has("arrowup")) y -= 1;
  if (keys.has("s") || keys.has("arrowdown")) y += 1;
  if (keys.has("a") || keys.has("arrowleft")) x -= 1;
  if (keys.has("d") || keys.has("arrowright")) x += 1;

  if (x === 0 && y === 0 && pointerActive && pointerStart && pointerCurrent) {
    const dx = pointerCurrent.x - pointerStart.x;
    const dy = pointerCurrent.y - pointerStart.y;
    const dragDist = Math.hypot(dx, dy);

    if (dragDist >= activeJoystickDeadzonePx) {
      x = dx;
      y = dy;
    }
  }
  return { x, y };
}

function refreshMetaUiEverywhere() {
  applyMetaToCurrentRun();
  updateMenuStatsUi();
  if (gameState === "meta") {
    renderMetaShop();
  }
  if (gameState === "compendium") {
    renderCompendiumModal();
  }
  if (gameState === "gameover") {
    goCreditsTagEl.textContent = formatGameOverCreditsBanner(
      lastModalCreditsGain,
      meta.getCurrency()
    );
    updateGameOverReviveUi();
  }
  updateHud();
}

// ---------- TASAPAINOTUSBOTIN KONSOLIRAJAPINTA (window.survivorBot) ----------
window.survivorBot = {
  builds: Object.keys(BUILD_PROFILES),

  help() {
    const buildList = Object.keys(BUILD_PROFILES).join(" | ");
    console.info(
      [
        "=== SURVIVOR BOT // TASAPAINOTUS- & REGRESSIOTYÖKALU (v0.7) ===",
        "Kaikki bottiajot ovat sandbox-eristettyjä eivätkä koskaan sotke localStoragea tai Compendiumia.",
        `Taidot: "human_optimal" (200–250 ms ihmismäinen) | "average"`,
        `Buildit: ${buildList}`,
        "",
        "Selainystävällinen paloissa (chunked) ajettava regressiotesti (ei jäädytä välilehteä):",
        "  await survivorBot.regress(100)                     // täysi 100 siemenen × 8 skenaarion regressio",
        '  await survivorBot.regress(10, { mode: "quick" })   // nopea 10 siemenen tarkistus 4 buildilla',
        "",
        "Nopeat headless-simulaatiot (deterministinen dt=1/60s + Mulberry32 PRNG):",
        '  survivorBot.benchmark(10, { build: "adaptive" })   // 10 siementä / profiili: 0-meta, keski, täysi',
        '  survivorBot.runBatch({ runs: 10, meta: "none", build: "pulse_orbit" })',
        '  survivorBot.run({ seed: 1, meta: "none", skill: "human_optimal", build: "lightning_lance" })',
        "",
        "Ruudulla seurattava live-botti + aikakerroin:",
        '  survivorBot.startLive({ timeScale: 4, meta: "none", build: "shockwave_acid" })',
        "  survivorBot.setTimeScale(10)                       // vaihda nopeus lennossa (1, 4, 10)",
        "  survivorBot.stopLive()                             // pysäytä botti ja palauta 1x + oikea meta",
        "  survivorBot.status()                               // tarkista live-botin tila",
      ].join("\n")
    );
  },

  run(options = {}) {
    return runHeadlessRun({
      skill: "human_optimal",
      build: "adaptive",
      cols: grid.cols || 50,
      rows: grid.rows || 34,
      ...options,
    });
  },

  runBatch(options = {}) {
    return runHeadlessBatch({
      skill: "human_optimal",
      build: "adaptive",
      cols: grid.cols || 50,
      rows: grid.rows || 34,
      ...options,
    });
  },

  benchmark(runsPerPreset = 10, options = {}) {
    return runMetaBenchmark(runsPerPreset, {
      skill: "human_optimal",
      build: "adaptive",
      cols: grid.cols || 50,
      rows: grid.rows || 34,
      ...options,
    });
  },

  regress(seedsOrOptions = 100, extraOptions = {}) {
    if (activeRegressionPromise) {
      console.warn("Regressiotesti on jo käynnissä — odotetaan meneillään olevan ajon valmistumista.");
      return activeRegressionPromise;
    }

    const opts =
      seedsOrOptions && typeof seedsOrOptions === "object"
        ? { ...seedsOrOptions }
        : { seeds: seedsOrOptions, ...extraOptions };

    const seedCount = Math.max(1, Math.min(500, Math.floor(Number(opts.seeds) || 100)));
    let lastLoggedKey = "";

    console.info(
      `Käynnistetään selainystävällinen chunked regressiotesti (${seedCount} siementä, mode="${opts.mode || "core"}")...`
    );

    activeRegressionPromise = runRegressionSuiteAsync({
      cols: grid.cols || 50,
      rows: grid.rows || 34,
      chunkSize: 4,
      ...opts,
      seeds: seedCount,
      onProgress: (info) => {
        if (typeof opts.onProgress === "function") {
          opts.onProgress(info);
        }
        const milestone = info.doneSeeds === info.totalSeeds || info.doneSeeds % 20 === 0;
        const logKey = `${info.scenarioIndex}:${info.doneSeeds}`;
        if (milestone && logKey !== lastLoggedKey) {
          lastLoggedKey = logKey;
          console.info(
            `[Regressio ${info.scenarioIndex}/${info.scenarioTotal}] ${info.scenarioId}: ${info.doneSeeds}/${info.totalSeeds} siementä`
          );
        }
      },
    }).finally(() => {
      activeRegressionPromise = null;
    });

    return activeRegressionPromise;
  },

  startLive({
    timeScale: scale = 4,
    meta: metaPreset = "none",
    skill = "human_optimal",
    build = "adaptive",
    sandbox = true,
  } = {}) {
    liveBot = new SurvivorBot({ skill, build });
    liveBotActive = true;

    let mods = null;
    if (metaPreset === "current") {
      mods = meta.getModifiers();
      liveBotMetaOverride = null;
      liveBotMetaLabel = "nykyinen-meta";
    } else {
      mods = buildMetaModifiers(metaPreset);
      liveBotMetaOverride = mods;
      liveBotMetaLabel = mods._label;
    }

    startNewRun({
      sandbox: Boolean(sandbox),
      metaModifiers: mods,
      keepBot: true,
    });
    setTimeScaleValue(scale);

    console.info(
      `Live-botti käynnistetty: ${liveBotMetaLabel}, taito=${liveBot.skill}, build=${liveBot.build}, nopeus=${timeScale}x, sandbox=${sandboxRun}. Pysäytä komennolla survivorBot.stopLive().`
    );
    return this.status();
  },

  stopLive() {
    const was = stopLiveBot({ resetSpeed: true, restoreMeta: true });
    console.info(
      was
        ? "Live-botti pysäytetty (nopeus 1x, pelaajan oikeat metapäivitykset palautettu)."
        : "Live-botti ei ollut käynnissä."
    );
    return this.status();
  },

  setTimeScale(scale = 1) {
    const next = setTimeScaleValue(scale);
    console.info(`Aikakerroin asetettu: ${next}x (kiinteä dt = 1/60 s).`);
    return next;
  },

  status() {
    return {
      liveBotActive,
      regressionRunning: Boolean(activeRegressionPromise),
      sandboxRun,
      compendiumSandbox: compendium.isSandbox(),
      timeScale,
      skill: liveBot.skill,
      build: liveBot.build,
      metaLabel: liveBotMetaLabel || "nykyinen-meta",
      gameState,
      elapsedTime: formatTime(sim.elapsedTime),
      level: upgrades.level,
      kills: weapons.kills,
      bossesDefeated: sim.runBossesDefeated,
    };
  },
};

// Kevyt selainkonsolin pikatestityökalu (ei vaikuta normaaliin pelaamiseen)
window.survivorDebug = {
  // --- Suorituskyky & profilointi (Vaihe 8) ---
  perfOverlay(enabled) {
    const cur = storage.getSettings();
    const target = enabled === undefined ? !cur.showPerf : Boolean(enabled);
    const next = storage.updateSettings({ showPerf: target });
    applySettings(next);
    console.info(`FPS-mittari: ${target ? "PÄÄLLÄ" : "POIS"}.`);
    return target;
  },
  perfStats() {
    const g = grid.getStats();
    const info = {
      fps: Math.round(perf.fps * 10) / 10,
      avgFrameMs: Math.round(perf.avgFrameMs * 100) / 100,
      peakFrameMs: Math.round(perf.peakFrameMs * 100) / 100,
      avgSimMs: Math.round(perf.avgSimMs * 100) / 100,
      avgDrawMs: Math.round(perf.avgDrawMs * 100) / 100,
      enemies: enemies.list.length,
      enemyProjectiles: enemies.projectiles.length,
      pickups: pickups.list.length,
      particles: particles.list.length,
      grid: g,
    };
    console.info("Perf:", info);
    return info;
  },
  setRenderMode(mode = "atlas") {
    const next = grid.setRenderMode(mode);
    console.info(`GridBuffer renderMode: "${next}" ("atlas" | "batched").`);
    return next;
  },
  setMaxDpr(maxDpr = 2) {
    const next = storage.updateSettings({ maxDpr });
    applySettings(next);
    console.info(`Max DPR asetettu: ${next.maxDpr} (käytössä ${grid.dpr}).`);
    return next.maxDpr;
  },
  async pwaStatus() {
    const supported = "serviceWorker" in navigator;
    const reg = supported ? await navigator.serviceWorker.getRegistration() : null;
    const cacheKeys = "caches" in window ? await caches.keys() : [];
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    const info = {
      version: "v0.8",
      standalone,
      swSupported: supported,
      swActive: Boolean(reg?.active),
      swState: reg?.active?.state || reg?.installing?.state || "none",
      caches: cacheKeys,
    };
    console.info("PWA:", info);
    return info;
  },
  async clearPwaCache() {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    console.info("PWA-välimuisti ja Service Worker tyhjennetty. Päivitä sivu (F5).");
  },

  // --- Compendium (Vaihe 7) ---
  compendiumInfo() {
    const info = {
      summary: compendium.getSummary(),
      categories: compendium.getCategoryStats().map((c) => ({
        id: c.id,
        name: c.name,
        progress: `${c.unlocked}/${c.total} (${c.pct}%)`,
      })),
      equippedCosmetic: compendium.getEquippedCosmetic(),
      nearCompletion: compendium.getNearCompletion(3).map((n) => ({
        id: n.id,
        name: n.displayName,
        progress: `${n.progressText} (${n.pct}%)`,
      })),
      counters: storage.getCompendium().counters,
      sandbox: compendium.isSandbox(),
    };
    console.info("Compendium:", info);
    return info;
  },
  unlockAchievement(id = "surv_brink") {
    audio.unlock();
    const res = compendium.forceUnlock(id);
    if (!res.ok) {
      console.warn(
        `Saavutuksen avaus epäonnistui (${res.reason}):`,
        id,
        "Esimerkkejä:",
        compendium.achievements.slice(0, 6).map((a) => a.id)
      );
      return res;
    }
    enqueueAchievementToast(res.achievement);
    refreshMetaUiEverywhere();
    console.info(`Saavutus avattu: ${res.achievement.name} (+${res.achievement.rewardCredits} ¢).`);
    return res;
  },
  unlockAllAchievements() {
    audio.unlock();
    let count = 0;
    for (const ach of compendium.achievements) {
      const res = compendium.forceUnlock(ach.id);
      if (res.ok) count += 1;
    }
    if (count > 0) audio.playAchievement();
    refreshMetaUiEverywhere();
    console.info(`Avattu ${count} uutta saavutusta (yhteensä ${compendium.getSummary().unlockedCount}/${compendium.getSummary().totalCount}).`);
    return compendium.getSummary();
  },
  resetCompendium() {
    storage.resetCompendium();
    applyPlayerCosmetic();
    refreshMetaUiEverywhere();
    console.info("Saavutuskokoelma ja kosmeettiset merkit nollattu.");
  },
  testAchToast() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") {
      startNewRun();
    }
    audio.unlock();
    enqueueAchievementToast(compendium.achievements[1]);
    updateHud();
    console.info("Live-saavutusilmoitus + ääni testattu HUDissa.");
  },

  // --- Botti & aikakerroin ---
  setTimeScale(scale = 1) {
    return window.survivorBot.setTimeScale(scale);
  },
  botStart(options = {}) {
    return window.survivorBot.startLive(options);
  },
  botStop() {
    return window.survivorBot.stopLive();
  },
  botRun(options = {}) {
    return window.survivorBot.run(options);
  },
  botBatch(options = {}) {
    return window.survivorBot.runBatch(options);
  },
  botBenchmark(runs = 10, options = {}) {
    return window.survivorBot.benchmark(runs, options);
  },
  botRegress(seeds = 100, options = {}) {
    return window.survivorBot.regress(seeds, options);
  },

  // --- Metaprogressio & valuutta ---
  toggleMeta() {
    const enabled = meta.toggleEnabled();
    refreshMetaUiEverywhere();
    console.info(`Meta-bonukset nyt: ${enabled ? "PÄÄLLÄ" : "POIS (0-meta-haaste)"}.`);
    return enabled;
  },
  addCredits(amount = 200) {
    const next = meta.addCurrency(amount);
    refreshMetaUiEverywhere();
    console.info(`Lisätty +${Math.max(0, Math.floor(amount))} ¢. Uusi saldo: ${next} ¢.`);
    return next;
  },
  setCredits(amount = 500) {
    const updated = storage.setMetaState({ currency: Math.max(0, Math.floor(amount)) });
    refreshMetaUiEverywhere();
    console.info(`Krediittisaldo asetettu: ${updated.currency} ¢.`);
    return updated.currency;
  },
  metaInfo() {
    const state = storage.getMeta();
    const info = {
      enabled: state.enabled,
      currency: state.currency,
      invested: meta.getTotalInvested(),
      levels: `${meta.getTotalUpgradeLevels()}/${meta.getMaxTotalLevels()}`,
      upgrades: state.upgrades,
      modifiers: meta.getModifiers(),
      runAwardedCredits,
      runReportedCredits,
      runRevivesUsed,
      sandboxRun,
    };
    console.info("Metaprogressio:", info);
    return info;
  },
  setMeta(id = "might", level = 5) {
    if (!META_CONFIG.upgrades[id]) {
      console.warn("Tuntematon metapäivitys:", id, "Kelvolliset:", Object.keys(META_CONFIG.upgrades));
      return null;
    }
    const updated = meta.setUpgradeLevel(id, level);
    handleCompendiumUnlocks(compendium.onMetaChanged({ meta, refunded: false }));
    refreshMetaUiEverywhere();
    console.info(`Metapäivitys "${id}" asetettu tasolle ${updated.upgrades[id] || 0}.`);
    return updated;
  },
  maxMeta() {
    const updated = meta.maxAll();
    handleCompendiumUnlocks(compendium.onMetaChanged({ meta, refunded: false }));
    refreshMetaUiEverywhere();
    console.info(
      `Kaikki 8 metapäivitystä maksimitasolla (${meta.getTotalUpgradeLevels()}/${meta.getMaxTotalLevels()}).`,
      meta.getModifiers()
    );
    return updated;
  },
  refundMeta() {
    const res = meta.refundAll();
    if (res.ok) {
      handleCompendiumUnlocks(compendium.onMetaChanged({ meta, refunded: true }));
    }
    refreshMetaUiEverywhere();
    console.info(`Palautettu +${res.refunded} ¢. Saldo nyt: ${res.currency} ¢.`);
    return res;
  },
  resetMeta(keepCurrency = false) {
    const updated = meta.resetAll(Boolean(keepCurrency));
    refreshMetaUiEverywhere();
    console.info(`Metat nollattu (saldo: ${updated.currency} ¢).`);
    return updated;
  },
  killPlayer() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    player.hp = 0;
    triggerGameOver();
    console.info("Game Over laukaistu (testi).");
  },

  // --- Vaiheet, muodostelmat & Voitto ---
  listStages() {
    const rows = waves.getTimeline().map((s, idx) => ({
      index: idx,
      id: s.id,
      type: s.type,
      duration: `${s.duration}s`,
      title: s.title,
    }));
    console.table(rows);
    return rows;
  },
  stageInfo() {
    const info = waves.getStageSummary();
    console.info("Nykyinen vaihe:", info);
    return info;
  },
  jumpStage(index = 0) {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    if (gameState === "victory" || gameState === "gameover") {
      hideAllModals();
      gameState = "playing";
    }
    audio.unlock();
    const info = waves.jumpToStage(index, enemies, audio);
    consumeWaveEvents(waves.drainEvents());
    updateHud();
    console.info(`Siirrytty vaiheeseen [${info.index}]: ${info.title} (${info.type}).`);
    return info;
  },
  spawnFormation(id = "ring") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    if (!WAVE_CONFIG.formations[id]) {
      console.warn("Tuntematon muodostelma:", id, "Kelvolliset:", Object.keys(WAVE_CONFIG.formations));
      return 0;
    }
    audio.unlock();
    const stage = waves.getCurrentStage();
    const hpScale = stage?.hpScale || 1.0;
    const count = waves.spawnFormation(
      id,
      enemies,
      grid.cols,
      grid.rows,
      player.x,
      player.y,
      hpScale,
      null,
      null,
      audio
    );
    consumeWaveEvents(waves.drainEvents());
    updateHud();
    console.info(`Spawnattu muodostelma "${id}" (${count} vihollista).`);
    return count;
  },
  triggerVictory() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    audio.unlock();
    waves.completedTimeline = true;
    triggerVictoryModal("YDINKOLOSSI");
    console.info("Voitto-ikkuna avattu (testi).");
  },
  startEndless() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    audio.unlock();
    hideAllModals();
    runLastResumeReason = "endless";
    waves.enterEndlessMode(audio);
    consumeWaveEvents(waves.drainEvents());
    gameState = "playing";
    updateHud();
    console.info("Loputon tila (∞) käynnistetty.");
  },

  // --- Evoluutiot, viholliset & kenttäesineet ---
  prepEvolution(weaponId = "pulse") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const wpn = WEAPONS[weaponId];
    const evo = upgrades.getEvolutionForWeapon(weaponId);
    if (!wpn || !evo) {
      console.warn("Tuntematon ase:", weaponId, "Kelvolliset:", Object.keys(WEAPONS));
      return;
    }
    delete upgrades.evolutions[weaponId];
    upgrades.weaponLevels[weaponId] = wpn.maxLevel;
    upgrades.passiveLevels[evo.passiveId] = Math.max(1, upgrades.passiveLevels[evo.passiveId] || 0);
    upgrades.syncPlayerAndWeapons(player, weapons);
    pickups.spawnChest(player.x + 3.2, player.y, "TESTIPOMO");
    updateHud();
    console.info(`Valmis! ${wpn.name} Lv 5 + ${evo.passiveId} Lv 1. Kävele kultaisen ▣-arkun päälle.`);
  },
  spawnChest() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    pickups.spawnChest(player.x + 3.2, player.y, "TESTIPOMO");
  },
  spawnEnemy(typeId = "charger", count = 1) {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const base = ENEMY_TYPES[typeId];
    if (!base || base.isBoss) {
      const valid = Object.values(ENEMY_TYPES)
        .filter((t) => !t.isBoss)
        .map((t) => t.id);
      console.warn("Tuntematon tavallinen vihollinen:", typeId, "Kelvolliset:", valid);
      return;
    }
    const n = Math.max(1, Math.min(25, Math.floor(count || 1)));
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2 + 0.3;
      const dist = 8.5 + (i % 3) * 1.4;
      enemies.spawnNearPlayer(player.x, player.y, typeId, dist, 1, angle);
    }
    console.info(`Spawnattu ${n} × ${base.name} (${base.id}).`);
  },
  spawnBoss(bossId = "boss_warden") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const base = ENEMY_TYPES[bossId];
    if (!base || !base.isBoss) {
      const valid = Object.values(ENEMY_TYPES)
        .filter((t) => t.isBoss)
        .map((t) => t.id);
      console.warn("Tuntematon pomo:", bossId, "Kelvolliset:", valid);
      return;
    }
    const boss = enemies.spawnNearPlayer(player.x, player.y, bossId, 11.5, 1, -Math.PI / 2);
    updateHud();
    console.info(`Spawnattu pomo: ${boss.name} (${boss.type}, HP ${boss.maxHp}).`);
  },
  clearEnemies() {
    waves.clearActiveBossTracking();
    enemies.list = [];
    enemies.projectiles = [];
    enemies.hazardRings = [];
    updateHud();
    console.info("Kenttä tyhjennetty vihollisista, ammuksista ja vaararenkaista.");
  },
  evolveNow(evoId = "overload") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const evo = EVOLUTIONS[evoId];
    if (!evo) {
      console.warn("Tuntematon evoluutio:", evoId, "Kelvolliset:", Object.keys(EVOLUTIONS));
      return;
    }
    upgrades.weaponLevels[evo.baseWeaponId] = WEAPONS[evo.baseWeaponId].maxLevel;
    upgrades.passiveLevels[evo.passiveId] = Math.max(1, upgrades.passiveLevels[evo.passiveId] || 0);
    upgrades.evolutions[evo.baseWeaponId] = evo.id;
    upgrades.syncPlayerAndWeapons(player, weapons);
    handleCompendiumUnlocks(
      compendium.onUpgradeApplied({ choiceId: `evolution:${evo.id}`, upgrades, weapons })
    );
    audio.playEvolution();
    particles.spawnPickupEffect(player.x, player.y, "evolution");
    updateHud();
  },
  allEvolutions() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    for (const evo of Object.values(EVOLUTIONS)) {
      upgrades.weaponLevels[evo.baseWeaponId] = WEAPONS[evo.baseWeaponId].maxLevel;
      upgrades.passiveLevels[evo.passiveId] = Math.max(1, upgrades.passiveLevels[evo.passiveId] || 0);
      upgrades.evolutions[evo.baseWeaponId] = evo.id;
      handleCompendiumUnlocks(
        compendium.onUpgradeApplied({ choiceId: `evolution:${evo.id}`, upgrades, weapons })
      );
    }
    upgrades.syncPlayerAndWeapons(player, weapons);
    audio.playEvolution();
    particles.spawnPickupEffect(player.x, player.y, "evolution");
    updateHud();
  },
  addXp(amount = 30) {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    upgrades.addXp(amount);
    if (upgrades.pendingLevelUps > 0 && gameState === "playing") {
      openUpgradeModal("levelup");
    }
    updateHud();
  },
  spawnFieldItem(itemId = "emp_bomb", dist = 4.0) {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    if (!FIELD_ITEMS[itemId]) {
      console.warn("Tuntematon kenttäesine:", itemId, "Kelvolliset:", Object.keys(FIELD_ITEMS));
      return;
    }
    pickups.spawnFieldItem(player.x + dist, player.y, itemId);
    console.info(`Spawnattu kenttäesine: ${FIELD_ITEMS[itemId].name} (${FIELD_ITEMS[itemId].icon})`);
  },
  spawnAllFieldItems() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const ids = Object.keys(FIELD_ITEMS);
    ids.forEach((id, idx) => {
      const a = (idx / ids.length) * Math.PI * 2;
      pickups.spawnFieldItem(player.x + Math.cos(a) * 5.0, player.y + Math.sin(a) * 5.0, id);
    });
    console.info("Spawnattu kaikki 4 kenttäesinettä pelaajan ympärille:", ids);
  },
  triggerFieldItem(itemId = "overdrive") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    if (!FIELD_ITEMS[itemId]) {
      console.warn("Tuntematon kenttäesine:", itemId, "Kelvolliset:", Object.keys(FIELD_ITEMS));
      return;
    }
    audio.unlock();
    const act = sim.activateFieldItem(itemId, player.x, player.y, 0, grid.cols, grid.rows);
    if (act.notice) {
      showFieldNotice(act.notice.text, act.notice.color, act.notice.duration, act.notice.itemId);
    }
    handleCompendiumUnlocks(
      compendium.onTick({
        dt: 0,
        sim,
        tick: {
          playerDamaged: false,
          waveEvents: [],
          killedEnemies: act.killedEnemies || [],
          empEvents: act.empEvent ? [act.empEvent] : [],
          magnetPulls: act.pulledCount > 0 ? [{ pulledCount: act.pulledCount }] : [],
          fieldItemsActivated: [itemId],
          overdriveStacked: Boolean(act.overdriveStacked),
          bossSpawned: null,
        },
      })
    );
    if (act.bossKilled) commitRunProgress();
    if (act.victoryBossName) triggerVictoryModal(act.victoryBossName);
    updateHud();
  },
  spawnXpBurst(count = 25) {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 10 + Math.random() * 24;
      pickups.spawnXp(player.x + Math.cos(a) * d, player.y + Math.sin(a) * d, (i % 3) + 1);
    }
    console.info(`Ripoteltu ${count} XP-kristallia kentälle. Testaa nyt Magneettipulssi (◉)!`);
  },
};

// Alustus
buildSettingsOptionButtons();
applySettings(initialSettings);
applyMetaToCurrentRun();
applyPlayerCosmetic();
updateMenuStatsUi();
updateHud();

let lastTime = performance.now();

function handleLiveBotUpgrades(chestOpened) {
  if (chestOpened) {
    const choices = upgrades.getChestChoices(3);
    const idx = liveBot.chooseUpgrade(choices, upgrades, player, "chest");
    if (choices[idx]) {
      upgrades.applyChoice(choices[idx].id, player, weapons, false);
      if (choices[idx].id.startsWith("evolution:")) {
        particles.spawnPickupEffect(player.x, player.y, "evolution");
      }
    }
  }

  while (upgrades.pendingLevelUps > 0) {
    const choices = upgrades.getChoices(3);
    const idx = liveBot.chooseUpgrade(choices, upgrades, player, "levelup");
    if (!choices[idx]) break;
    upgrades.applyChoice(choices[idx].id, player, weapons, true);
  }
}

function recordPerfFrame(now, rawFrameMs, simMs, drawMs) {
  perf.frames += 1;
  perf.sumFrameMs += rawFrameMs;
  if (rawFrameMs > perf.maxFrameMs) perf.maxFrameMs = rawFrameMs;
  perf.sumSimMs += simMs;
  perf.sumDrawMs += drawMs;

  const elapsed = now - perf.windowStart;
  if (elapsed < 250) return;

  const n = Math.max(1, perf.frames);
  perf.fps = (perf.frames * 1000) / Math.max(1, elapsed);
  perf.avgFrameMs = perf.sumFrameMs / n;
  perf.peakFrameMs = perf.maxFrameMs;
  perf.avgSimMs = perf.sumSimMs / n;
  perf.avgDrawMs = perf.sumDrawMs / n;

  perf.windowStart = now;
  perf.frames = 0;
  perf.sumFrameMs = 0;
  perf.maxFrameMs = 0;
  perf.sumSimMs = 0;
  perf.sumDrawMs = 0;

  if (!perfOverlayEnabled || !perfOverlayEl) return;

  const g = grid.lastStats;
  const modeTag = g.renderMode === "atlas" ? `ATL:${g.atlasGlyphs}` : "BATCH";
  const line1 = `${Math.round(perf.fps)} FPS │ ${perf.avgFrameMs.toFixed(1)}ms (pk ${perf.peakFrameMs.toFixed(1)}) │ S:${perf.avgSimMs.toFixed(1)} D:${perf.avgDrawMs.toFixed(1)}`;
  const line2 = `E:${enemies.list.length} P:${enemies.projectiles.length} XP:${pickups.list.length} PT:${particles.list.length} │ C:${g.drawnCells} ${modeTag} dpr:${g.dpr.toFixed(1)}`;
  const text = `${line1}\n${line2}`;
  if (perf.lastText !== text) {
    perf.lastText = text;
    perfOverlayEl.textContent = text;
  }

  const level = perf.fps < 40 ? "crit" : perf.fps < 54 ? "warn" : "";
  if (perf.lastLevel !== level) {
    perf.lastLevel = level;
    perfOverlayEl.classList.toggle("warn", level === "warn");
    perfOverlayEl.classList.toggle("crit", level === "crit");
  }
}

function loop(now) {
  const rawFrameMs = Math.max(0, now - lastTime);
  const frameDt = Math.min(0.05, rawFrameMs / 1000);
  lastTime = now;

  let simMs = 0;
  if (gameState === "playing") {
    const simT0 = performance.now();

    // Ilmoituspalkit kuluvat reaaliajassa, jotta ne pysyvät luettavina myös 4x/10x-nopeudella
    if (fieldNotice) {
      fieldNotice.timer -= frameDt;
      if (fieldNotice.timer <= 0) fieldNotice = null;
    }
    if (stageNotice) {
      stageNotice.timer -= frameDt;
      if (stageNotice.timer <= 0) stageNotice = null;
    }
    if (achNotice) {
      achNotice.timer -= frameDt;
      if (achNotice.timer <= 0) {
        achNotice = null;
        pumpAchievementQueue();
      }
    }

    const maxSubsteps = Math.max(4, Math.ceil(timeScale * 4));
    simAccumulator = Math.min(
      simAccumulator + frameDt * timeScale,
      FIXED_DT * maxSubsteps
    );

    let substeps = 0;
    while (
      simAccumulator >= FIXED_DT &&
      substeps < maxSubsteps &&
      gameState === "playing"
    ) {
      simAccumulator -= FIXED_DT;
      substeps += 1;

      const move = liveBotActive
        ? liveBot.getMoveVector(sim, FIXED_DT, grid.cols, grid.rows)
        : getMoveVector();

      const tick = sim.step(FIXED_DT, move.x, move.y, grid.cols, grid.rows);

      if (!sandboxRun) {
        handleCompendiumUnlocks(
          compendium.onTick({ dt: FIXED_DT, sim, tick })
        );
      }

      if (tick.waveEvents.length > 0) {
        consumeWaveEvents(tick.waveEvents);
      }
      if (tick.fieldNotices.length > 0) {
        const last = tick.fieldNotices[tick.fieldNotices.length - 1];
        showFieldNotice(last.text, last.color, last.duration, last.itemId);
      }
      if (tick.bossKilled) {
        commitRunProgress();
      }
      if (tick.victoryBossName) {
        triggerVictoryModal(tick.victoryBossName);
        break;
      }

      if (tick.chestOpened || tick.levelUpReady) {
        if (liveBotActive) {
          handleLiveBotUpgrades(tick.chestOpened);
        } else if (tick.chestOpened) {
          openUpgradeModal("chest", tick.chestOpened);
          break;
        } else {
          openUpgradeModal("levelup");
          break;
        }
      }

      if (tick.gameOver) {
        triggerGameOver();
        break;
      }
    }

    simMs = performance.now() - simT0;
    updateHud();
  } else {
    simAccumulator = 0;
  }

  const drawT0 = performance.now();
  const showingMenuBackdrop =
    gameState === "menu" ||
    gameState === "compendium" ||
    gameState === "meta" ||
    (gameState === "settings" && settingsReturnState === "menu");

  if (showingMenuBackdrop) {
    menuCamX += frameDt * 1.3;
    menuCamY += frameDt * 0.55;
    grid.clear();
    grid.drawTerrain(menuCamX, menuCamY);
    grid.render();
  } else {
    const camX = player.x;
    const camY = player.y;

    grid.clear();
    grid.drawTerrain(camX, camY);
    pickups.draw(grid, camX, camY);
    particles.draw(grid, camX, camY);
    enemies.draw(grid, camX, camY);
    weapons.draw(grid, camX, camY, player.x, player.y);
    player.draw(grid, camX, camY);
    grid.render();
  }
  const drawMs = performance.now() - drawT0;

  recordPerfFrame(now, rawFrameMs, simMs, drawMs);

  function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (location.protocol !== "https:" && location.protocol !== "http:") return;

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js", { scope: "./" })
      .then((reg) => {
        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              console.info("SURVIVOR PWA: Uusi versio ladattu taustalla — aktivoituu seuraavalla käynnistyksellä.");
            }
          });
        });
      })
      .catch((err) => {
        console.warn("Service Worker -rekisteröinti epäonnistui:", err);
      });
  });
}

registerServiceWorker();
requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
