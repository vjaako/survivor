import {
  GRID_CONFIG,
  INPUT_CONFIG,
  PLAYER_CONFIG,
  VERSE_SURGE_CONFIG,
  CHEST_CONFIG,
  SETTINGS_CONFIG,
  ENEMY_TYPES,
  WAVE_CONFIG,
  WEAPONS,
  PASSIVES,
  EVOLUTIONS,
  FIELD_ITEMS,
  META_CONFIG,
  BOOK_LORE,
  IS_FULL_EDITION,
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
const hudHeartsEl = document.getElementById("hud-hearts");
const hudLvEl = document.getElementById("hud-lv");
const hudTimeEl = document.getElementById("hud-time");
const hudTimeBestEl = document.getElementById("hud-time-best");
const hudKillsEl = document.getElementById("hud-kills");
const hudMuteBtn = document.getElementById("hud-mute");
const thumbPauseBtn = document.getElementById("thumb-pause");
const thumbSurgeBtn = document.getElementById("thumb-surge");
const thumbSurgeFillEl = document.getElementById("thumb-surge-fill");
const thumbSurgeLabelEl = document.getElementById("thumb-surge-label");
const hudWeaponsEl = document.getElementById("hud-weapons");
const xpBarFillEl = document.getElementById("xp-bar-fill");
const progressBarWrapEl = document.getElementById("progress-bar-wrap");
const progressBarFillEl = document.getElementById("progress-bar-fill");
const progressBossPipsEl = document.getElementById("progress-boss-pips");
const progressBestMarkerEl = document.getElementById("progress-best-marker");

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
const menuVersionTagEl = document.getElementById("menu-version-tag");
const menuLogoGlyphEl = document.getElementById("menu-logo-glyph");

// Piilotettu Bottistudio (#bot-modal)
const botModalEl = document.getElementById("bot-modal");
const botBuildGroupEl = document.getElementById("bot-build-group");
const botSkillGroupEl = document.getElementById("bot-skill-group");
const botMetaGroupEl = document.getElementById("bot-meta-group");
const botSpeedGroupEl = document.getElementById("bot-speed-group");
const botHideBadgeBtn = document.getElementById("bot-hide-badge-btn");
const botLaunchBtn = document.getElementById("bot-launch-btn");
const botBackBtn = document.getElementById("bot-back-btn");
const menuCreditsEl = document.getElementById("menu-credits");
const menuMetaLevelsEl = document.getElementById("menu-meta-levels");
const menuBestTimeEl = document.getElementById("menu-best-time");
const menuHighestLevelEl = document.getElementById("menu-highest-level");
const menuBestKillsEl = document.getElementById("menu-best-kills");
const menuTotalKillsEl = document.getElementById("menu-total-kills");
const menuTotalRunsEl = document.getElementById("menu-total-runs");
const menuBossesEl = document.getElementById("menu-bosses");
const resumeBtn = document.getElementById("resume-btn");
const menuFeedbackEl = document.getElementById("menu-feedback");
const startBtn = document.getElementById("start-btn");
const menuCompendiumBtn = document.getElementById("menu-compendium-btn");
const menuMetaBtn = document.getElementById("menu-meta-btn");
const menuSettingsBtn = document.getElementById("menu-settings-btn");
const menuCampaignBoxEl = document.getElementById("menu-campaign-box");

// TUI-Saavutuskokoelma & The Songbook (#compendium-modal)
const compendiumModalEl = document.getElementById("compendium-modal");
const compHeadingEl = document.getElementById("comp-heading");
const compHeaderTagEl = document.getElementById("comp-header-tag");
const compModeDeedsBtn = document.getElementById("comp-mode-deeds");
const compModeSongbookBtn = document.getElementById("comp-mode-songbook");
const compSummaryCountEl = document.getElementById("comp-summary-count");
const compSummaryCreditsEl = document.getElementById("comp-summary-credits");
const compSummaryFillEl = document.getElementById("comp-summary-fill");
const compCosmeticBoxEl = document.getElementById("comp-cosmetic-box");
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
const pauseCampaignBoxEl = document.getElementById("pause-campaign-box");
const pauseFeedbackEl = document.getElementById("pause-feedback");
const pauseResumeBtn = document.getElementById("pause-resume-btn");
const pauseSettingsBtn = document.getElementById("pause-settings-btn");
const pauseRestartBtn = document.getElementById("pause-restart-btn");
const pauseMenuBtn = document.getElementById("pause-menu-btn");
const pauseAbandonBtn = document.getElementById("pause-abandon-btn");

// Asetukset-ikkuna
const settingsModalEl = document.getElementById("settings-modal");
const setZoomGroupEl = document.getElementById("set-zoom-group");
const setJoyGroupEl = document.getElementById("set-joy-group");
const setDoubleTapBtn = document.getElementById("set-doubletap-btn");
const setDprGroupEl = document.getElementById("set-dpr-group");
const setPerfBtn = document.getElementById("set-perf-btn");
const setVfxGroupEl = document.getElementById("set-vfx-group");
const setPostfxBtn = document.getElementById("set-postfx-btn");
const setScanlinesBtn = document.getElementById("set-scanlines-btn");
const fxVignetteEl = document.getElementById("fx-vignette");
const fxScanlinesEl = document.getElementById("fx-scanlines");
const perfOverlayEl = document.getElementById("perf-overlay");
const setMuteBtn = document.getElementById("set-mute-btn");
const setVolDownBtn = document.getElementById("set-vol-down");
const setVolUpBtn = document.getElementById("set-vol-up");
const setVolBarEl = document.getElementById("set-vol-bar");
const setMusicMuteBtn = document.getElementById("set-music-mute-btn");
const setMusicVolDownBtn = document.getElementById("set-music-vol-down");
const setMusicVolUpBtn = document.getElementById("set-music-vol-up");
const setMusicVolBarEl = document.getElementById("set-music-vol-bar");
const setResetAskBtn = document.getElementById("set-reset-ask-btn");
const setResetConfirmEl = document.getElementById("set-reset-confirm");
const setResetYesBtn = document.getElementById("set-reset-yes-btn");
const setResetNoBtn = document.getElementById("set-reset-no-btn");
const setFeedbackEl = document.getElementById("set-feedback");
const setExportBtn = document.getElementById("set-export-btn");
const setImportBtn = document.getElementById("set-import-btn");
const setSaveCodeEl = document.getElementById("set-save-code");
const setImportConfirmEl = document.getElementById("set-import-confirm");
const setImportWarnEl = document.getElementById("set-import-warn");
const setImportYesBtn = document.getElementById("set-import-yes-btn");
const setImportNoBtn = document.getElementById("set-import-no-btn");
const setBackupFeedbackEl = document.getElementById("set-backup-feedback");
const settingsBackBtn = document.getElementById("settings-back-btn");

// Level Up & Pomoarkku
const levelUpEl = document.getElementById("level-up");
const luWindowEl = document.getElementById("lu-window");
const luHeadingEl = document.getElementById("lu-heading");
const luLevelTagEl = document.getElementById("lu-level-tag");
const luSubtitleEl = document.getElementById("lu-subtitle");
const luVerseEl = document.getElementById("lu-verse");
const luCardsEl = document.getElementById("lu-cards");

// Voitto / Loputon tila
const victoryModalEl = document.getElementById("victory-modal");
const vicWindowEl = document.getElementById("vic-window");
const vicHeadingEl = document.getElementById("vic-heading");
const vicSubtitleEl = document.getElementById("vic-subtitle");
const vicVerseEl = document.getElementById("vic-verse");
const vicRecordTagEl = document.getElementById("vic-record-tag");
const vicCreditsTagEl = document.getElementById("vic-credits-tag");
const vicUnclaimedBannerEl = document.getElementById("vic-unclaimed-banner");
const vicCampaignBoxEl = document.getElementById("vic-campaign-box");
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
const goWindowEl = document.getElementById("go-window");
const goRecordTagEl = document.getElementById("go-record-tag");
const goCreditsTagEl = document.getElementById("go-credits-tag");
const goUnclaimedBannerEl = document.getElementById("go-unclaimed-banner");
const goCampaignBoxEl = document.getElementById("go-campaign-box");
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
let doubleTapSurgeEnabled = Boolean(SETTINGS_CONFIG.defaultDoubleTapSurge);
let surgeQueued = false;
let lastTapTime = 0;
let lastTapX = 0;
let lastTapY = 0;
let tapCandidate = null;

// Pelitila: "menu" | "compendium" | "meta" | "playing" | "paused" | "settings" | "levelup" | "victory" | "gameover"
let gameState = "menu";
let settingsReturnState = "menu";
let upgradeModalMode = "levelup"; // "levelup" | "chest"
let selectedCompMode = "deeds"; // "deeds" | "songbook"
let selectedCompCategory = "survival";
let selectedSongbookCategory = "foes";

let currentChoices = [];
let currentChestInfo = null;
let lastVictoryBossName = ENEMY_TYPES.boss_colossus.name;
let lastWeaponHudKey = "";
let perfOverlayEnabled = false;
const hudCache = {
  hp: "",
  lv: "",
  lvBeaten: null,
  time: "",
  timeBest: "",
  timeBestBeaten: null,
  timeEndless: null,
  timeBot: null,
  kills: "",
  xpWidth: "",
  progWidth: "",
  progEndless: null,
  progBeaten: null,
  progBestLeft: "",
  progBestVisible: null,
  progBossKey: "",
  statusVisible: null,
  statusWidth: "",
  statusAccent: "",
  statusLabel: "",
  stageVisible: null,
  stageIsVerse: null,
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
  thumbSurgeVisible: null,
  surgeReady: null,
  surgeLabel: "",
  surgeFill: "",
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
  frameSaveMs: 0,
  spikes: [],
  lastSpike: null,
  lastText: "",
  lastLevel: "",
};
const MODAL_GUARD_MS = 750;
const PAUSE_CONFIRM_MS = 3500;
let modalReadyAt = 0;
let modalGuardTimer = null;
let pauseArmedAction = null; // null | "restart" | "abandon"
let pauseArmTimer = null;
let menuOverwriteArmed = false;
let menuOverwriteTimer = null;

// Rundin alun ennätysrajat (tavoitteet eivät karkaa kesken rundin)
let runBaselineBestTime = 0;
let runBaselineBestLevel = 1;
let runBaselineBestStageIndex = -1;
let runBaselineTimelineCleared = false;

// Kiinteäaskelinen aikakerroin & sandbox-suojattu live-botti
let timeScale = 1;
let simAccumulator = 0;
let sandboxRun = false;
let liveBotActive = false;
let liveBotHideBadge = false;
let liveBotMetaOverride = null;
let liveBotMetaLabel = null;
let liveBot = new SurvivorBot({ skill: "human_optimal", build: "adaptive" });

const BOT_MENU_UNLOCK_TAPS = 10;
const BOT_MENU_TAP_WINDOW_MS = 2500;
let versionTapCount = 0;
let versionTapResetTimer = null;

const BOT_STUDIO_OPTIONS = {
  builds: [
    { id: "pulse_orbit", label: "PULSE+ORBIT", detail: "Orbital burst" },
    { id: "lightning_lance", label: "LIGHT+LANCE", detail: "Pierce + chain" },
    { id: "shockwave_acid", label: "SHOCK+ACID", detail: "Zone control" },
    { id: "adaptive", label: "ADAPTIVE", detail: "Flex draft" },
  ],
  skills: [
    { id: "superhuman", label: "SUPER", detail: "0ms / max" },
    { id: "human_optimal", label: "HUMAN", detail: "220ms" },
    { id: "average", label: "AVERAGE", detail: "320ms" },
  ],
  metas: [
    { id: "current", label: "CURRENT", detail: "Your save" },
    { id: "full", label: "FULL", detail: "38/38" },
    { id: "none", label: "0-META", detail: "0/38" },
  ],
  speeds: [
    { value: 1, label: "1x", detail: "Capture" },
    { value: 4, label: "4x", detail: "Fast" },
    { value: 10, label: "10x", detail: "Turbo" },
  ],
};

const botStudioState = {
  build: "pulse_orbit",
  skill: "superhuman",
  meta: "current",
  timeScale: 1,
  hideBadge: true,
};
let activeRegressionPromise = null;

// Kenttäesineiden, vaiheilmoitusten ja saavutusten aktiiviset HUD-tilat
let fieldNotice = null; // { text, color, timer, maxTimer, itemId }
let stageNotice = null; // { text, color, timer, maxTimer, isVerse }
const stageNoticeQueue = [];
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

function clearModalGuard() {
  if (modalGuardTimer !== null) {
    clearTimeout(modalGuardTimer);
    modalGuardTimer = null;
  }
  modalReadyAt = 0;
  for (const el of [luWindowEl, vicWindowEl, goWindowEl]) {
    if (el) el.classList.remove("guard-locked");
  }
}

function armModalGuard(windowEl, delayMs = MODAL_GUARD_MS) {
  clearModalGuard();
  if (!windowEl || delayMs <= 0) return;
  modalReadyAt = performance.now() + delayMs;
  windowEl.style.setProperty("--guard-ms", `${delayMs}ms`);
  // Pakotetaan CSS-animaation uudelleenkäynnistys peräkkäisissä level-upeissa
  windowEl.classList.remove("guard-locked");
  void windowEl.offsetWidth;
  windowEl.classList.add("guard-locked");
  modalGuardTimer = setTimeout(() => {
    modalGuardTimer = null;
    windowEl.classList.remove("guard-locked");
  }, delayMs);
}

function isModalGuarded() {
  return performance.now() < modalReadyAt;
}

function resetMenuOverwriteArm() {
  if (menuOverwriteTimer !== null) {
    clearTimeout(menuOverwriteTimer);
    menuOverwriteTimer = null;
  }
  menuOverwriteArmed = false;
  const hasSave = storage.hasSavedRun();
  if (startBtn) {
    startBtn.textContent = hasSave ? "▸ [N] NEW RUN" : "▸ [ENTER] START RUN";
    startBtn.classList.remove("confirm-armed");
    startBtn.classList.toggle("primary", !hasSave);
  }
  if (menuFeedbackEl) {
    menuFeedbackEl.textContent = "";
  }
}

function handleStartNewRunClick() {
  audio.unlock();
  if (storage.hasSavedRun()) {
    if (menuOverwriteArmed) {
      resetMenuOverwriteArm();
      startNewRun();
      return;
    }
    resetMenuOverwriteArm();
    menuOverwriteArmed = true;
    if (startBtn) {
      startBtn.textContent = "▲ OVERWRITE SAVED RUN? [PRESS AGAIN / N]";
      startBtn.classList.add("confirm-armed");
    }
    if (menuFeedbackEl) {
      menuFeedbackEl.textContent = "▲ Press again within 3.5s to discard saved run and start fresh.";
    }
    audio.playUiClick();
    menuOverwriteTimer = setTimeout(() => {
      resetMenuOverwriteArm();
    }, PAUSE_CONFIRM_MS);
    return;
  }
  startNewRun();
}

function resetPauseArm() {
  if (pauseArmTimer !== null) {
    clearTimeout(pauseArmTimer);
    pauseArmTimer = null;
  }
  pauseArmedAction = null;
  if (pauseRestartBtn) {
    pauseRestartBtn.textContent = "▸ [R] RESTART RUN";
    pauseRestartBtn.classList.remove("confirm-armed");
  }
  if (pauseAbandonBtn) {
    pauseAbandonBtn.textContent = "▸ [X] ABANDON RUN";
    pauseAbandonBtn.classList.remove("confirm-armed");
  }
  if (pauseMenuBtn) {
    pauseMenuBtn.textContent = sandboxRun ? "▸ [Q] MAIN MENU" : "▸ [Q] SAVE & MENU";
  }
  if (pauseFeedbackEl) {
    pauseFeedbackEl.textContent = "";
  }
}

function handlePauseConfirmAction(action) {
  if (gameState !== "paused") return;
  audio.unlock();
  if (pauseArmedAction === action) {
    resetPauseArm();
    if (action === "restart") {
      startNewRun();
    } else if (action === "abandon") {
      audio.playUiClick();
      openMainMenu({ keepSavedRun: false });
    }
    return;
  }

  resetPauseArm();
  pauseArmedAction = action;
  if (action === "restart") {
    pauseRestartBtn.textContent = "▲ CONFIRM RESTART? [PRESS AGAIN / R]";
    pauseRestartBtn.classList.add("confirm-armed");
    if (pauseFeedbackEl) {
      pauseFeedbackEl.textContent = "▲ Press again within 3.5s to restart current run.";
    }
  } else {
    pauseAbandonBtn.textContent = "▲ CONFIRM ABANDON? [PRESS AGAIN / X]";
    pauseAbandonBtn.classList.add("confirm-armed");
    if (pauseFeedbackEl) {
      pauseFeedbackEl.textContent = "▲ Press again within 3.5s to end run and clear saved state.";
    }
  }
  audio.playUiClick();
  pauseArmTimer = setTimeout(() => {
    resetPauseArm();
  }, PAUSE_CONFIRM_MS);
}

let bgSaveHandle = null;
let bgSaveUsesIdle = false;

function cancelBackgroundSave() {
  if (bgSaveHandle === null) return;
  if (bgSaveUsesIdle && typeof cancelIdleCallback === "function") {
    cancelIdleCallback(bgSaveHandle);
  } else {
    clearTimeout(bgSaveHandle);
  }
  bgSaveHandle = null;
  bgSaveUsesIdle = false;
}

function scheduleBackgroundSave() {
  if (!runActive || sandboxRun || liveBotActive || player.hp <= 0) return;
  cancelBackgroundSave();
  const runSave = () => {
    bgSaveHandle = null;
    bgSaveUsesIdle = false;
    if (runActive && !sandboxRun && !liveBotActive && player.hp > 0) {
      saveCurrentRunSnapshot();
    }
  };
  if (typeof requestIdleCallback === "function") {
    bgSaveUsesIdle = true;
    bgSaveHandle = requestIdleCallback(runSave, { timeout: 600 });
  } else {
    bgSaveUsesIdle = false;
    bgSaveHandle = setTimeout(runSave, 60);
  }
}

function saveCurrentRunSnapshot() {
  cancelBackgroundSave();
  if (!runActive || sandboxRun || liveBotActive || player.hp <= 0) return false;
  const saveT0 = performance.now();
  commitRunProgress({ deferSave: true });
  storage.flush();

  let pendingModal = null;
  if (gameState === "levelup" && currentChoices.length > 0) {
    pendingModal = {
      mode: upgradeModalMode,
      choices: currentChoices.map((c) => ({ ...c })),
      chestInfo: currentChestInfo ? { ...currentChestInfo } : null,
    };
  } else if (gameState === "victory") {
    pendingModal = {
      mode: "victory",
      bossName: lastVictoryBossName || ENEMY_TYPES.boss_colossus.name,
    };
  }

  const stageInfo = waves.getStageSummary();
  return storage.saveActiveRun({
    summary: {
      elapsedTime: sim.elapsedTime,
      level: upgrades.level,
      stageIndex: stageInfo.index,
      stageTotal: stageInfo.total,
      endlessMode: Boolean(stageInfo.endlessMode),
      hp: player.hp,
      maxHp: player.maxHp,
      kills: weapons.kills,
    },
    sim: sim.exportState(),
    compendiumRun: compendium.exportRunState(),
    metaTracking: {
      runAwardedCredits,
      runReportedCredits,
      runLastResumeReason,
      lastModalCreditsGain,
      runRevivesUsed,
      runSavedTime,
      runSavedKills,
      runSavedBosses,
      runBaselineBestTime,
      runBaselineBestLevel,
      runBaselineBestStageIndex,
      runBaselineTimelineCleared,
    },
    pendingModal,
  });
  perf.frameSaveMs += performance.now() - saveT0;
  return true;
}

function saveAndExitToMenu() {
  audio.unlock();
  if (runActive && !sandboxRun && !liveBotActive && player.hp > 0) {
    saveCurrentRunSnapshot();
    audio.playUiClick();
    openMainMenu({ keepSavedRun: true });
    return;
  }
  audio.playUiClick();
  openMainMenu({ keepSavedRun: false });
}

function resumeSavedRun() {
  audio.unlock();
  const saved = storage.loadSavedRun();
  if (!saved || !saved.sim) {
    storage.clearSavedRun();
    updateMenuStatsUi();
    audio.playUiError();
    if (menuFeedbackEl) {
      menuFeedbackEl.textContent = "▲ No valid saved run found.";
    }
    return false;
  }

  stopLiveBot({ resetSpeed: true, restoreMeta: false });
  liveBotMetaOverride = null;
  liveBotMetaLabel = null;
  sandboxRun = false;
  clearInputs();
  resetMenuOverwriteArm();

  upgradeModalMode = "levelup";
  currentChoices = [];
  currentChestInfo = null;
  lastWeaponHudKey = "";
  hudCache.hp = "";
  fieldNotice = null;
  stageNotice = null;
  stageNoticeQueue.length = 0;
  achNotice = null;
  achNoticeQueue.length = 0;
  simAccumulator = 0;

  const ok = sim.importState(saved.sim);
  if (!ok || player.hp <= 0) {
    storage.clearSavedRun();
    updateMenuStatsUi();
    audio.playUiError();
    if (menuFeedbackEl) {
      menuFeedbackEl.textContent = "▲ Saved run could not be restored.";
    }
    return false;
  }

  applyPlayerCosmetic();
  compendium.setSandbox(false);
  compendium.importRunState(saved.compendiumRun);

  const mt = saved.metaTracking || {};
  runAwardedCredits = Math.max(0, Math.floor(Number(mt.runAwardedCredits) || 0));
  runReportedCredits = Math.max(0, Math.floor(Number(mt.runReportedCredits) || 0));
  runLastResumeReason = mt.runLastResumeReason || null;
  lastModalCreditsGain = Math.max(0, Math.floor(Number(mt.lastModalCreditsGain) || 0));
  runRevivesUsed = Math.max(0, Math.floor(Number(mt.runRevivesUsed) || 0));
  runSavedTime = Math.max(0, Number(mt.runSavedTime) || sim.elapsedTime);
  runSavedKills = Math.max(0, Math.floor(Number(mt.runSavedKills) || weapons.kills));
  runSavedBosses = Math.max(0, Math.floor(Number(mt.runSavedBosses) || sim.runBossesDefeated));

  const fallbackStats = storage.getStats();
  runBaselineBestTime = Number.isFinite(Number(mt.runBaselineBestTime))
    ? Number(mt.runBaselineBestTime)
    : fallbackStats.bestTime || 0;
  runBaselineBestLevel = Number.isFinite(Number(mt.runBaselineBestLevel))
    ? Math.max(1, Math.floor(Number(mt.runBaselineBestLevel)))
    : fallbackStats.highestLevel || 1;
  runBaselineBestStageIndex = Number.isFinite(Number(mt.runBaselineBestStageIndex))
    ? Math.floor(Number(mt.runBaselineBestStageIndex))
    : fallbackStats.bestStageIndex ?? -1;
  runBaselineTimelineCleared =
    typeof mt.runBaselineTimelineCleared === "boolean"
      ? mt.runBaselineTimelineCleared
      : Boolean(fallbackStats.bestTimelineCleared);

  runActive = true;
  hideAllModals();
  hudWrapEl.classList.remove("hidden");

  const pending = saved.pendingModal;
  if (
    pending &&
    (pending.mode === "levelup" || pending.mode === "chest") &&
    Array.isArray(pending.choices) &&
    pending.choices.length > 0
  ) {
    openUpgradeModal(pending.mode, pending.chestInfo || null, {
      choices: pending.choices,
      chestInfo: pending.chestInfo || null,
    });
  } else if (pending && pending.mode === "victory") {
    triggerVictoryModal(pending.bossName || ENEMY_TYPES.boss_colossus.name, { fromRestore: true });
  } else {
    gameState = "playing";
    openPauseMenu({ skipSave: true });
  }

  syncGameMusic(true);
  audio.playUiClick();
  updateHud();
  return true;
}

let cachedCampaignLayout = null;
function getCampaignLayout() {
  if (cachedCampaignLayout) return cachedCampaignLayout;
  const timeline = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  let totalDuration = 0;
  let bossNum = 0;
  const stages = timeline.map((s, idx) => {
    const dur = Math.max(1, s.duration || (s.type === "boss" ? 75 : 45));
    const startSec = totalDuration;
    totalDuration += dur;
    const isBoss = s.type === "boss";
    if (isBoss) bossNum += 1;
    return {
      index: idx,
      id: s.id,
      type: s.type,
      isBoss,
      shortLabel: isBoss ? `B${bossNum}` : String(idx + 1),
      duration: dur,
      startSec,
      endSec: totalDuration,
    };
  });
  const safeTotal = Math.max(1, totalDuration);
  for (const st of stages) {
    st.endRatio = st.endSec / safeTotal;
  }
  cachedCampaignLayout = {
    stages,
    bossStages: stages.filter((s) => s.isBoss),
    totalDuration: safeTotal,
  };
  return cachedCampaignLayout;
}

function getRunCampaignRatio() {
  const layout = getCampaignLayout();
  if (waves.completedTimeline || waves.endlessMode) return 1;
  const idx = Math.max(0, Math.min(layout.stages.length - 1, waves.stageIndex || 0));
  const cur = layout.stages[idx];
  if (!cur) return 0;
  const maxFrac = cur.isBoss ? 0.94 : 1.0;
  const stageFrac = Math.max(0, Math.min(maxFrac, (waves.stageTimer || 0) / cur.duration));
  return Math.max(0, Math.min(1, (cur.startSec + cur.duration * stageFrac) / layout.totalDuration));
}

function getBestCampaignRatio(bestTime, bestTimelineCleared) {
  if (bestTimelineCleared) return 1;
  const layout = getCampaignLayout();
  if (!bestTime || bestTime <= 0) return 0;
  return Math.max(0, Math.min(1, bestTime / layout.totalDuration));
}

function renderCampaignBox(containerEl, mode = "menu") {
  if (!containerEl) return;
  const layout = getCampaignLayout();
  const totalStages = layout.stages.length;
  if (totalStages === 0) return;

  const stats = storage.getStats();
  const isMenu = mode === "menu";

  let titleText = "";
  let titleCleared = false;
  let targetText = "";
  let targetBeaten = false;
  let footLeft = "";
  let footRight = "";

  const currentIdx = Math.max(0, Math.min(totalStages - 1, waves.stageIndex || 0));
  const currentCleared = Boolean(waves.completedTimeline || waves.endlessMode);

  if (isMenu) {
    const hasRuns = stats.bestTime > 0 || stats.bestStageIndex >= 0;
    const bestIdx = Math.max(-1, Math.min(totalStages - 1, stats.bestStageIndex ?? -1));
    const bestPct = stats.bestTimelineCleared
      ? 100
      : Math.round(getBestCampaignRatio(stats.bestTime, false) * 100);

    titleCleared = Boolean(stats.bestTimelineCleared);
    titleText = stats.bestTimelineCleared
      ? `★ TIMELINE CLEARED (${totalStages}/${totalStages})`
      : hasRuns
        ? `CAMPAIGN BEST // STAGE ${bestIdx + 1}/${totalStages} (${bestPct}%)`
        : `CAMPAIGN // 0/${totalStages} STAGES`;

    targetText = hasRuns
      ? `GOAL: ${formatTime(stats.bestTime)} • LV ${stats.highestLevel}`
      : `CONTENT: ${formatTime(layout.totalDuration)} • 3 BOSSES`;
    targetBeaten = Boolean(stats.bestTimelineCleared);

    footLeft = `TOTAL CONTENT: ${totalStages} STAGES (${formatTime(layout.totalDuration)})`;
    footRight = stats.bestTimelineCleared
      ? `<strong>∞ ENDLESS UNLOCKED</strong>`
      : hasRuns
        ? `BEAT <strong>${formatTime(stats.bestTime)}</strong> &amp; <strong>LV ${stats.highestLevel}</strong>`
        : `START TO SET RECORD`;

    const segHtml = layout.stages
      .map((st) => {
        const cls = ["camp-seg"];
        if (st.isBoss) cls.push("boss");
        if (stats.bestTimelineCleared) {
          cls.push("cleared");
        } else if (bestIdx >= 0) {
          if (st.index < bestIdx) cls.push("reached");
          else if (st.index === bestIdx) cls.push("current", "best-edge");
        }
        return `<div class="${cls.join(" ")}">${st.shortLabel}</div>`;
      })
      .join("");

    containerEl.innerHTML = `
      <div class="campaign-head">
        <span class="campaign-title${titleCleared ? " cleared" : ""}">${titleText}</span>
        <span class="campaign-target${targetBeaten ? " beaten" : ""}">${targetText}</span>
      </div>
      <div class="campaign-segs" style="grid-template-columns:repeat(${totalStages}, minmax(0, 1fr))">${segHtml}</div>
      <div class="campaign-foot">
        <span>${footLeft}</span>
        <span>${footRight}</span>
      </div>
    `;
    return;
  }

  // Run-tila (Pause, Victory, Game Over): vertaa nykyistä rundia rundin alun ennätyksiin
  const runPct = Math.round(getRunCampaignRatio() * 100);
  const beatTime = runBaselineBestTime > 0 && sim.elapsedTime > runBaselineBestTime;
  const beatLevel = runBaselineBestLevel > 1 && upgrades.level > runBaselineBestLevel;
  const baseIdx = Math.max(-1, Math.min(totalStages - 1, runBaselineBestStageIndex));

  titleCleared = currentCleared;
  titleText = currentCleared
    ? `★ TIMELINE CLEARED (100%)${waves.endlessMode ? " • ∞" : ""}`
    : `PROGRESS // STAGE ${currentIdx + 1}/${totalStages} (${runPct}%)`;

  if (runBaselineBestTime > 0) {
    targetText = beatTime
      ? `★ NEW TIME (${formatTime(sim.elapsedTime)} > ${formatTime(runBaselineBestTime)})`
      : `BEST: ${formatTime(runBaselineBestTime)} • LV ${runBaselineBestLevel}`;
    targetBeaten = beatTime || beatLevel;
  } else {
    targetText = `FIRST RECORD RUN`;
    targetBeaten = true;
  }

  footLeft = `TIME ${formatTime(sim.elapsedTime)} / ${formatTime(layout.totalDuration)}`;
  footRight = beatLevel
    ? `<strong>★ NEW LV ${upgrades.level}</strong> (PREV ${runBaselineBestLevel})`
    : `LV ${upgrades.level} / BEST <strong>LV ${Math.max(runBaselineBestLevel, upgrades.level)}</strong>`;

  const segHtml = layout.stages
    .map((st) => {
      const cls = ["camp-seg"];
      if (st.isBoss) cls.push("boss");
      if (currentCleared) {
        cls.push("cleared");
      } else if (st.index < currentIdx) {
        cls.push("reached");
      } else if (st.index === currentIdx) {
        cls.push("current");
      }
      if (!runBaselineTimelineCleared && baseIdx >= 0 && st.index === baseIdx) {
        cls.push("best-edge");
      }
      return `<div class="${cls.join(" ")}">${st.shortLabel}</div>`;
    })
    .join("");

  containerEl.innerHTML = `
    <div class="campaign-head">
      <span class="campaign-title${titleCleared ? " cleared" : ""}">${titleText}</span>
      <span class="campaign-target${targetBeaten ? " beaten" : ""}">${targetText}</span>
    </div>
    <div class="campaign-segs" style="grid-template-columns:repeat(${totalStages}, minmax(0, 1fr))">${segHtml}</div>
    <div class="campaign-foot">
      <span>${footLeft}</span>
      <span>${footRight}</span>
    </div>
  `;
}

function updateUnclaimedBanner(bannerEl) {
  if (!bannerEl) return;
  if (sandboxRun) {
    bannerEl.classList.remove("visible");
    bannerEl.textContent = "";
    return;
  }
  const summary = compendium.getSummary();
  if (summary.unclaimedCount <= 0) {
    bannerEl.classList.remove("visible");
    bannerEl.textContent = "";
    return;
  }
  const sym = META_CONFIG.currencySymbol || "¢";
  const plural = summary.unclaimedCount === 1 ? "REWARD" : "REWARDS";
  bannerEl.textContent = `★ ${summary.unclaimedCount} COMPENDIUM ${plural} READY (+${summary.unclaimedCredits} ${sym}) — CLAIM IN COMPENDIUM`;
  bannerEl.classList.add("visible");
}

function formatGameOverCreditsBanner(earned, currency) {
  const sym = META_CONFIG.currencySymbol || "¢";
  if (sandboxRun) {
    return `TEST RUN (SANDBOX) // +${earned} ${sym} (NOT SAVED)`;
  }
  if (runLastResumeReason === "revive") {
    return `${sym} +${earned} CREDITS AFTER REVIVE • BALANCE: ${currency} ${sym}`;
  }
  if (runLastResumeReason === "endless") {
    return `${sym} +${earned} CREDITS IN ENDLESS • BALANCE: ${currency} ${sym}`;
  }
  return `${sym} +${earned} CREDITS EARNED • BALANCE: ${currency} ${sym}`;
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
  particles.setQuality(settings.vfxQuality || SETTINGS_CONFIG.defaultVfxQuality || "high");
  const postFxOn = settings.postFx !== false;
  const scanlinesOn = Boolean(settings.scanlines);
  grid.setGlowEnabled(postFxOn);
  if (fxVignetteEl) fxVignetteEl.classList.toggle("hidden", !postFxOn);
  if (fxScanlinesEl) fxScanlinesEl.classList.toggle("hidden", !scanlinesOn);
  updatePerfOverlayVisibility();

  const joyOpt = resolveJoystickOption(settings.joystickRadiusPx);
  activeJoystickRadiusPx = joyOpt.radiusPx;
  activeJoystickDeadzonePx = joyOpt.deadzonePx;
  doubleTapSurgeEnabled = Boolean(settings.doubleTapSurge);

  audio.applySettings({
    muted: settings.muted,
    volume: settings.volume,
    musicMuted: settings.musicMuted,
    musicVolume: settings.musicVolume,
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
  liveBotHideBadge = false;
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
  const estCredits =
    calculateCreditsForRun(
      {
        runTime: sim.elapsedTime,
        runKills: weapons.kills,
        runBosses: sim.runBossesDefeated,
        victory: sim.runVictoryEarned,
      },
      mods
    ) + (sim.runCoinsCollected || 0);
  console.info(`=== LIVE BOT FINISHED (${outcome.toUpperCase()}) ===`);
  console.table([
    {
      profile: liveBotMetaLabel || "current-meta",
      skill: liveBot.skill,
      build: liveBot.build,
      outcome: outcome === "victory" ? "VICTORY" : "GAME OVER",
      stage:
        outcome === "victory"
          ? `${totalStages}/${totalStages} (VICTORY)`
          : `${stageInfo.index + 1}/${totalStages} (${stageInfo.id})`,
      time: formatTime(sim.elapsedTime),
      level: `LV ${upgrades.level}`,
      kills: weapons.kills,
      bosses: sim.runBossesDefeated,
      damage: `${sim.damageTaken} (${sim.hitsTaken} hits)`,
      credits: `+${estCredits} ¢`,
      evolutions: wpnSummary.evolutionsText,
      weapons: wpnSummary.weaponsText,
    },
  ]);
}

function enqueueAchievementToast(ach) {
  if (!ach) return;
  const sym = META_CONFIG.currencySymbol || "¢";
  const rewardPart = ach.rewardCredits > 0 ? ` +${ach.rewardCredits} ${sym}` : "";
  achNoticeQueue.push({
    text: `★ DEED COMPLETE // ${ach.name} (${rewardPart.trim() || "REWARD"} — CLAIM IN COMPENDIUM)`,
    duration: 3.4,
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

  if (gameState === "menu") {
    updateMenuStatsUi();
  }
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

let preMuteAllMemory = null;

function updateMuteUi() {
  const allMuted = audio.isAllMuted();
  hudMuteBtn.textContent = allMuted ? "[×]" : "[♪]";
  hudMuteBtn.classList.toggle("muted", allMuted);
}

let lastMusicSyncKey = "";
function syncGameMusic(immediate = false) {
  const inMenu =
    gameState === "menu" ||
    gameState === "compendium" ||
    gameState === "meta" ||
    gameState === "botstudio" ||
    (gameState === "settings" && settingsReturnState === "menu");

  let trackId;
  let intensity;
  let ducked;
  let paused;

  if (inMenu) {
    trackId = WAVE_CONFIG.menuTrackId || "menu_stanza";
    intensity = "ambient";
    ducked = false;
    paused = false;
  } else {
    const curStage = waves.getCurrentStage();
    const isEndless = Boolean(waves.endlessMode);
    trackId =
      curStage?.trackId ||
      (isEndless ? WAVE_CONFIG.endless?.trackId : null) ||
      WAVE_CONFIG.defaultTrackId ||
      "act1_circuit";

    const isBossPhase =
      curStage?.type === "boss" ||
      waves.bossState === "warning" ||
      waves.bossState === "active" ||
      Boolean(enemies.getActiveBoss());
    const isOverdrive = sim.overdriveTimer > 0;
    const introSec = Number(curStage?.trackIntroSec) || 0;
    const isActIntro =
      !isEndless &&
      !isBossPhase &&
      introSec > 0 &&
      (waves.stageTimer || 0) < introSec;

    intensity = "action";
    if (gameState === "gameover" || gameState === "victory") {
      intensity = "ambient";
    } else if (isBossPhase || isOverdrive) {
      intensity = "high";
    } else if (isActIntro) {
      intensity = "ambient";
    }

    ducked =
      gameState === "paused" ||
      gameState === "levelup" ||
      gameState === "gameover" ||
      (gameState === "settings" && settingsReturnState === "paused");
    paused = liveBotActive && timeScale >= 4;
  }

  const syncKey = `${trackId}|${intensity}|${ducked ? 1 : 0}|${paused ? 1 : 0}`;
  if (!immediate && syncKey === lastMusicSyncKey) return;
  lastMusicSyncKey = syncKey;

  audio.syncMusicState({
    trackId,
    intensity,
    ducked,
    paused,
    immediate,
  });
}

function queueVerseSurge() {
  if (gameState !== "playing" || liveBotActive) return;
  surgeQueued = true;
}

function updateThumbSurgeUi() {
  if (!thumbSurgeBtn) return;
  const showSurge = gameState === "playing" && !liveBotActive;
  if (hudCache.thumbSurgeVisible !== showSurge) {
    hudCache.thumbSurgeVisible = showSurge;
    thumbSurgeBtn.classList.toggle("hidden", !showSurge);
  }
  if (!showSurge) return;

  const cd = Math.max(0, player.surgeCooldown || 0);
  const maxCd = Math.max(0.1, player.surgeMaxCooldown || VERSE_SURGE_CONFIG.cooldown);
  const ready = cd <= 0;
  const fillStr = ready ? "100%" : quantizeWidth(1 - cd / maxCd);
  const labelStr = ready ? "SURGE" : cd.toFixed(1) + "s";

  if (hudCache.surgeReady !== ready) {
    hudCache.surgeReady = ready;
    thumbSurgeBtn.classList.toggle("ready", ready);
    thumbSurgeBtn.classList.toggle("charging", !ready);
  }
  if (hudCache.surgeFill !== fillStr && thumbSurgeFillEl) {
    hudCache.surgeFill = fillStr;
    thumbSurgeFillEl.style.height = fillStr;
  }
  if (hudCache.surgeLabel !== labelStr && thumbSurgeLabelEl) {
    hudCache.surgeLabel = labelStr;
    thumbSurgeLabelEl.textContent = labelStr;
  }
}

function updateThumbPauseUi() {
  const showPause = gameState === "playing" || gameState === "paused";
  if (hudCache.thumbPauseVisible !== showPause) {
    hudCache.thumbPauseVisible = showPause;
    thumbPauseBtn.classList.toggle("hidden", !showPause);
  }
  updateThumbSurgeUi();
}

function updateMenuStatsUi() {
  const stats = storage.getStats();
  const sym = META_CONFIG.currencySymbol || "¢";
  const currency = meta.getCurrency();
  const levels = meta.getTotalUpgradeLevels();
  const maxLevels = meta.getMaxTotalLevels();
  const enabled = meta.isEnabled();
  const compSum = compendium.getSummary();

  menuCreditsEl.textContent = `${sym} ${META_CONFIG.currencyShort || "CRED."} ${currency}`;
  menuMetaLevelsEl.textContent = enabled
    ? `META ${levels}/${maxLevels}`
    : `META OFF (${levels}/${maxLevels})`;
  menuMetaLevelsEl.classList.toggle("off", !enabled);

  const sbSum = compendium.getSongbookSummary();
  if (compSum.unclaimedCount > 0) {
    menuCompendiumBtn.textContent = `▸ [C] COMPENDIUM (${compSum.unlockedCount}/${compSum.totalCount} • !${compSum.unclaimedCount} CLAIM)`;
    menuCompendiumBtn.classList.add("gold-btn");
  } else {
    menuCompendiumBtn.textContent = `▸ [C] COMPENDIUM (${compSum.unlockedCount}/${compSum.totalCount} • ♪ ${sbSum.discoveredCount}/${sbSum.totalCount})`;
    menuCompendiumBtn.classList.remove("gold-btn");
  }
  menuMetaBtn.textContent = enabled
    ? `▸ [U] META SHOP (${sym} ${currency})`
    : `▸ [U] META SHOP (${sym} ${currency} • OFF)`;

  menuBestTimeEl.textContent = formatTime(stats.bestTime);
  menuHighestLevelEl.textContent = `LV ${stats.highestLevel}`;
  menuBestKillsEl.textContent = String(stats.bestKills);
  menuTotalKillsEl.textContent = String(stats.totalKills);
  menuTotalRunsEl.textContent = String(stats.totalRuns);
  menuBossesEl.textContent = String(stats.bossesDefeated);
  renderCampaignBox(menuCampaignBoxEl, "menu");

  const savedRun = storage.loadSavedRun();
  if (resumeBtn) {
    if (savedRun && savedRun.summary) {
      const s = savedRun.summary;
      const stagePart = s.endlessMode
        ? "∞"
        : `STG ${(s.stageIndex || 0) + 1}/${Math.max(1, s.stageTotal || 11)}`;
      resumeBtn.textContent = `▸ [ENTER] RESUME RUN (${formatTime(s.elapsedTime || 0)} • LV ${s.level || 1} • ${stagePart})`;
      resumeBtn.classList.remove("hidden");
    } else {
      resumeBtn.classList.add("hidden");
    }
  }
  resetMenuOverwriteArm();
  applyPlayerCosmetic();
}

function renderVolumeBar(volume, muted) {
  const steps = 10;
  const filled = Math.round(Math.max(0, Math.min(1, volume)) * steps);
  const bar = "█".repeat(filled) + "░".repeat(steps - filled);
  const pct = Math.round(Math.max(0, Math.min(1, volume)) * 100);
  return muted ? `${bar} ${pct}% (MUTE)` : `${bar} ${pct}%`;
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

  if (setVfxGroupEl) {
    setVfxGroupEl.innerHTML = "";
    for (const opt of SETTINGS_CONFIG.vfxOptions || []) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "seg-btn";
      btn.dataset.vfx = opt.id;
      btn.innerHTML = `<span class="seg-main">${opt.label}</span><span class="seg-sub">${opt.detail}</span>`;
      btn.addEventListener("click", () => {
        audio.unlock();
        const next = storage.updateSettings({ vfxQuality: opt.id });
        applySettings(next);
        audio.playUiClick();
      });
      setVfxGroupEl.appendChild(btn);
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
  if (setDoubleTapBtn) {
    const dtOn = Boolean(s.doubleTapSurge);
    setDoubleTapBtn.textContent = dtOn
      ? "▸ DOUBLE-TAP VERSE SURGE: ON"
      : "▸ DOUBLE-TAP VERSE SURGE: OFF";
    setDoubleTapBtn.classList.toggle("primary", dtOn);
  }
  if (setDprGroupEl) {
    for (const btn of setDprGroupEl.querySelectorAll(".seg-btn")) {
      btn.classList.toggle("active", Math.abs(Number(btn.dataset.dpr) - (s.maxDpr ?? 2)) < 0.01);
    }
  }
  if (setPerfBtn) {
    setPerfBtn.textContent = s.showPerf ? "▸ FPS COUNTER: ON" : "▸ FPS COUNTER: OFF";
    setPerfBtn.classList.toggle("primary", Boolean(s.showPerf));
  }
  if (setVfxGroupEl) {
    const activeVfx = s.vfxQuality || SETTINGS_CONFIG.defaultVfxQuality || "high";
    for (const btn of setVfxGroupEl.querySelectorAll(".seg-btn")) {
      btn.classList.toggle("active", btn.dataset.vfx === activeVfx);
    }
  }
  if (setPostfxBtn) {
    const on = s.postFx !== false;
    setPostfxBtn.textContent = on ? "▸ GLOW & VIGNETTE: ON" : "▸ GLOW & VIGNETTE: OFF";
    setPostfxBtn.classList.toggle("primary", on);
  }
  if (setScanlinesBtn) {
    const on = Boolean(s.scanlines);
    setScanlinesBtn.textContent = on ? "▸ CRT SCANLINES: ON" : "▸ CRT SCANLINES: OFF";
    setScanlinesBtn.classList.toggle("primary", on);
  }

  setMuteBtn.textContent = s.muted ? "▸ [×] SFX: MUTED" : "▸ [♪] SFX: ON";
  setMuteBtn.classList.toggle("primary", !s.muted);
  setVolBarEl.textContent = renderVolumeBar(s.volume, s.muted);
  setVolBarEl.classList.toggle("muted", s.muted);
  if (setMusicMuteBtn) {
    setMusicMuteBtn.textContent = s.musicMuted ? "▸ [×] MUSIC: MUTED" : "▸ [♪] MUSIC: ON";
    setMusicMuteBtn.classList.toggle("primary", !s.musicMuted);
  }
  if (setMusicVolBarEl) {
    setMusicVolBarEl.textContent = renderVolumeBar(s.musicVolume, s.musicMuted);
    setMusicVolBarEl.classList.toggle("muted", s.musicMuted);
  }
}

function hideResetConfirmation() {
  setResetConfirmEl.classList.remove("visible");
  setResetAskBtn.style.display = "";
}

let pendingImportCode = "";

function hideImportConfirmation() {
  pendingImportCode = "";
  if (setImportConfirmEl) setImportConfirmEl.classList.remove("visible");
}

function setBackupFeedback(message, isError = false) {
  if (!setBackupFeedbackEl) return;
  setBackupFeedbackEl.textContent = message || "";
  setBackupFeedbackEl.classList.toggle("error", Boolean(isError));
}

function applyImportedSaveCode(code) {
  const res = storage.importSaveCode(code);
  if (!res.ok) {
    return res;
  }
  applySettings(storage.getSettings());
  applyMetaToCurrentRun();
  applyPlayerCosmetic();
  if (runActive) {
    runSavedTime = sim.elapsedTime;
    runSavedKills = weapons.kills;
    runSavedBosses = sim.runBossesDefeated;
    runAwardedCredits =
      meta.calculateRunCredits({
        runTime: sim.elapsedTime,
        runKills: weapons.kills,
        runBosses: sim.runBossesDefeated,
        victory: sim.runVictoryEarned,
      }).total + (sim.runCoinsCollected || 0);
    runReportedCredits = runAwardedCredits;
    lastModalCreditsGain = 0;
  }
  updateMenuStatsUi();
  updateHud();
  return res;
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
      ? "✓ Meta bonuses ON — purchased upgrades apply to runs."
      : "✓ 0-meta challenge active — bonuses OFF (purchased levels are preserved).",
    false
  );
}

// --- KOKOELMA- & SONGBOOK-IKKUNA (#compendium-modal) ---
function setCompendiumMode(mode) {
  const next = mode === "songbook" ? "songbook" : "deeds";
  if (selectedCompMode === next) return;
  selectedCompMode = next;
  compFeedbackEl.textContent = "";
  renderCompendiumModal();
}

function renderSongbookView(sbSummary) {
  if (compHeadingEl) compHeadingEl.textContent = "COMPENDIUM // THE SONGBOOK";
  compHeaderTagEl.textContent = `BOOK I • ${sbSummary.discoveredCount}/${sbSummary.totalCount} (${sbSummary.pct}%)`;
  compSummaryCountEl.textContent = `BOOK I DISCOVERED: ${sbSummary.discoveredCount}/${sbSummary.totalCount} • ${sbSummary.pct}%`;
  compSummaryCreditsEl.textContent = IS_FULL_EDITION
    ? "BOOKS I–III // FULL"
    : "BOOK I // FREE EDITION";
  compSummaryFillEl.style.width = `${sbSummary.pct}%`;

  if (compCosmeticBoxEl) compCosmeticBoxEl.classList.add("hidden");
  compListEl.classList.add("songbook-mode");

  const sbCats = compendium.getSongbookCategoryStats();
  if (!sbCats.some((c) => c.id === selectedSongbookCategory) && sbCats.length > 0) {
    selectedSongbookCategory = sbCats[0].id;
  }

  compTabsEl.innerHTML = "";
  for (const cat of sbCats) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.role = "tab";
    btn.className = `comp-tab${selectedSongbookCategory === cat.id ? " active" : ""}`;
    btn.innerHTML = `<span>${cat.shortName}</span><span class="comp-tab-pct">${cat.discovered}/${cat.total}</span>`;
    btn.addEventListener("click", () => {
      audio.unlock();
      selectedSongbookCategory = cat.id;
      audio.playUiClick();
      renderCompendiumModal();
    });
    compTabsEl.appendChild(btn);
  }

  const entries = compendium.getSongbookEntries(selectedSongbookCategory);
  compListEl.innerHTML = "";

  for (const item of entries) {
    const card = document.createElement("div");
    card.className = `lore-card${item.discovered ? "" : " locked"}`;
    card.style.setProperty("--accent", item.color || PALETTE.weaponIce);

    const glyphHtml = item.discovered
      ? item.isMultiLine
        ? `<pre class="lore-glyph-art">${item.glyph}</pre>`
        : `<span>${item.glyph}</span>`
      : `<span>?</span>`;

    const verseHtml = item.verse
      ? `<div class="lore-verse">« ${item.verse} »</div>`
      : item.verseHint
        ? `<div class="lore-verse muted">${item.verseHint}</div>`
        : "";

    card.innerHTML = item.discovered
      ? `
        <div class="lore-glyph" aria-hidden="true">${glyphHtml}</div>
        <div class="lore-body">
          <div class="lore-top">
            <span class="lore-name">${item.name}</span>
            <span class="lore-badge">${item.badge}</span>
          </div>
          <div class="lore-role">${item.role}</div>
          <div class="lore-text">${item.lore}</div>
          ${verseHtml}
        </div>
      `
      : `
        <div class="lore-glyph" aria-hidden="true"><span>?</span></div>
        <div class="lore-body">
          <div class="lore-top">
            <span class="lore-name">??? // UNDISCOVERED</span>
            <span class="lore-badge">BOOK I</span>
          </div>
          <div class="lore-role">${item.hint}</div>
        </div>
      `;

    compListEl.appendChild(card);
  }

  if (!IS_FULL_EDITION && Array.isArray(sbSummary.sealedBooks) && sbSummary.sealedBooks.length > 0) {
    const div = document.createElement("div");
    div.className = "lore-sealed-divider";
    div.textContent = "— SEALED VOLUMES // FULL EDITION —";
    compListEl.appendChild(div);

    for (const book of sbSummary.sealedBooks) {
      const card = document.createElement("div");
      card.className = "lore-card sealed";
      card.style.setProperty("--accent", book.color || PALETTE.gold);
      card.innerHTML = `
        <div class="lore-glyph" aria-hidden="true"><span>${book.glyph || "❖"}</span></div>
        <div class="lore-body">
          <div class="lore-top">
            <span class="lore-name">${book.title}</span>
            <span class="lore-badge">[${book.badge}]</span>
          </div>
          <div class="lore-role">${book.role}</div>
          <div class="lore-text">${book.lore}</div>
        </div>
      `;
      compListEl.appendChild(card);
    }
  }
}

function renderCompendiumModal() {
  const sym = META_CONFIG.currencySymbol || "¢";
  const summary = compendium.getSummary();
  const sbSummary = compendium.getSongbookSummary();

  if (compModeDeedsBtn) {
    const claimAlert = summary.unclaimedCount > 0 ? ` !${summary.unclaimedCount}` : "";
    compModeDeedsBtn.textContent = `✦ DEEDS (${summary.unlockedCount}/${summary.totalCount}${claimAlert})`;
    compModeDeedsBtn.classList.toggle("active", selectedCompMode === "deeds");
    compModeDeedsBtn.setAttribute("aria-selected", String(selectedCompMode === "deeds"));
  }
  if (compModeSongbookBtn) {
    compModeSongbookBtn.textContent = `♪ SONGBOOK (${sbSummary.discoveredCount}/${sbSummary.totalCount})`;
    compModeSongbookBtn.classList.toggle("active", selectedCompMode === "songbook");
    compModeSongbookBtn.setAttribute("aria-selected", String(selectedCompMode === "songbook"));
  }

  if (selectedCompMode === "songbook") {
    renderSongbookView(sbSummary);
    return;
  }

  if (compHeadingEl) compHeadingEl.textContent = "COMPENDIUM // DEEDS";
  if (compCosmeticBoxEl) compCosmeticBoxEl.classList.remove("hidden");
  compListEl.classList.remove("songbook-mode");

  const catStats = compendium.getCategoryStats();
  const equipped = compendium.getEquippedCosmetic();

  compHeaderTagEl.textContent =
    summary.unclaimedCount > 0
      ? `${summary.unlockedCount}/${summary.totalCount} • !${summary.unclaimedCount} CLAIM`
      : `${summary.unlockedCount}/${summary.totalCount} (${summary.pct}%)`;
  compSummaryCountEl.textContent =
    summary.unclaimedCount > 0
      ? `UNLOCKED: ${summary.unlockedCount}/${summary.totalCount} • ${summary.unclaimedCount} TO CLAIM`
      : `UNLOCKED: ${summary.unlockedCount}/${summary.totalCount} • ${summary.pct}%`;
  compSummaryCreditsEl.textContent =
    summary.unclaimedCredits > 0
      ? `${sym} ${summary.totalCreditsEarned}/${summary.totalCreditsPossible} (+${summary.unclaimedCredits} READY)`
      : `${sym} ${summary.totalCreditsEarned} / ${summary.totalCreditsPossible}`;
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
      ? `${item.name} — click to equip`
      : item.readyToClaim
        ? `Ready: claim achievement "${item.achievementName}" below`
        : `Locked: unlock achievement "${item.achievementName}"`;
    btn.textContent = item.unlocked ? `${item.glyph}` : item.readyToClaim ? "!" : "·";

    btn.addEventListener("click", () => {
      audio.unlock();
      if (!item.unlocked) {
        audio.playUiError();
        compFeedbackEl.textContent = item.readyToClaim
          ? `▲ Claim "${item.achievementName}" below to unlock glyph ${item.glyph}.`
          : `▲ Locked glyph — unlock achievement: ${item.achievementName}`;
        return;
      }
      const res = compendium.equipCosmetic(item.id);
      if (res.ok) {
        applyPlayerCosmetic();
        audio.playUiClick();
        compFeedbackEl.textContent = `✓ Player glyph equipped: ${item.glyph} ${item.name}`;
        renderCompendiumModal();
      }
    });
    compCosmeticRowEl.appendChild(btn);
  }

  // Kategoria-suodattimet täyttöprosentteineen & lunastamattomien merkinnällä
  compTabsEl.innerHTML = "";
  const tabs = catStats.map((c) => ({
    id: c.id,
    shortName: c.shortName,
    pct: c.pct,
    unclaimed: c.unclaimed || 0,
  }));
  if (!tabs.some((t) => t.id === selectedCompCategory) && tabs.length > 0) {
    selectedCompCategory = tabs[0].id;
  }
  for (const t of tabs) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.role = "tab";
    btn.className = `comp-tab${selectedCompCategory === t.id ? " active" : ""}`;
    const alertHtml = t.unclaimed > 0 ? `<span class="comp-tab-alert">!${t.unclaimed}</span>` : "";
    btn.innerHTML = `<span>${t.shortName}${alertHtml}</span><span class="comp-tab-pct">${t.pct}%</span>`;
    btn.addEventListener("click", () => {
      audio.unlock();
      selectedCompCategory = t.id;
      audio.playUiClick();
      renderCompendiumModal();
    });
    compTabsEl.appendChild(btn);
  }

  // Saavutuskortit (lunastamattomat kärjessä yksittäisellä CLAIM-napilla)
  const horizonLabels = { short: "SHORT", medium: "MID", long: "MASTERY" };
  const items = compendium.getAchievements(selectedCompCategory);
  compListEl.innerHTML = "";

  for (const ach of items) {
    const card = document.createElement("div");
    const cls = ach.unclaimed
      ? "unlocked unclaimed"
      : ach.claimed
        ? "unlocked"
        : ach.hiddenSecret
          ? "secret"
          : "";
    card.className = `ach-card ${cls}`.trim();

    const rewardBadge = ach.claimed
      ? `✓ CLAIMED`
      : ach.unclaimed
        ? `READY +${ach.rewardCredits} ${sym}`
        : `+${ach.rewardCredits} ${sym}`;
    const barPct = Math.round(ach.ratio * 100);
    const cosmTag = ach.cosmetic
      ? `<span class="ach-cosmetic-tag">GLYPH: ${ach.unlocked ? `${ach.cosmetic.glyph} ${ach.cosmetic.name}` : "?"}</span>`
      : "";
    const metaTag = `${horizonLabels[ach.horizon] || "GOAL"} • CHAIN: ${(ach.chain || "-").toUpperCase()}`;
    const statusText = ach.claimed ? "CLAIMED" : ach.unclaimed ? "READY" : ach.progressText;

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
          <span>${statusText}</span>
        </div>
        <div class="ach-tags">
          <span>${metaTag}</span>
          ${cosmTag}
        </div>
      </div>
    `;

    if (ach.unclaimed) {
      const claimBtn = document.createElement("button");
      claimBtn.type = "button";
      claimBtn.className = "ach-claim-btn";
      const cosmExtra = ach.cosmetic ? ` + GLYPH ${ach.cosmetic.glyph}` : "";
      claimBtn.textContent = `▸ CLAIM +${ach.rewardCredits} ${sym}${cosmExtra}`;
      claimBtn.addEventListener("click", () => {
        audio.unlock();
        const res = compendium.claimAchievement(ach.id);
        if (res.ok) {
          audio.playMetaBuy();
          applyPlayerCosmetic();
          updateMenuStatsUi();
          renderCompendiumModal();
          const glyphNote = res.cosmetic
            ? ` • Glyph unlocked: ${res.cosmetic.glyph} ${res.cosmetic.name}`
            : "";
          compFeedbackEl.textContent = `✓ Claimed "${ach.name}" (+${res.rewardCredits} ${sym} • Balance: ${res.currency} ${sym})${glyphNote}`;
        }
      });
      card.querySelector(".ach-body").appendChild(claimBtn);
    }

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
    ? "▸ [T] META BONUSES: ON"
    : "▸ [T] META BONUSES: OFF (0-META CHALLENGE)";
  metaToggleBtn.classList.toggle("meta-toggle-on", enabled);
  metaToggleBtn.classList.toggle("meta-toggle-off", !enabled);

  metaSummaryLineEl.textContent = enabled
    ? `▸ Invested: ${sym} ${invested} • Levels: ${levels}/${maxLevels} • 100% free refund`
    : `▸ META DISABLED (0-meta) • Invested: ${sym} ${invested} (${levels}/${maxLevels})`;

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
            ? ` • ★ ${unlocked.map((a) => a.name).join(", ")} (claim in Compendium)`
            : "";
        const offNote = meta.isEnabled() ? "" : " (meta is OFF — press [T])";
        setMetaFeedback(`✓ ${res.name} → Lv ${res.level} (-${res.cost} ${sym})${offNote}${achNote}`, false);
        updateMenuStatsUi();
        renderMetaShop();
      } else if (res.reason === "maxed") {
        audio.playUiError();
        setMetaFeedback(`▲ ${item.name} is already maxed (${item.maxLevel}/${item.maxLevel}).`, true);
      } else {
        const missing = Math.max(1, (res.cost || 0) - (res.currency || 0));
        audio.playUiError();
        setMetaFeedback(`▲ Not enough credits (${item.name}: need ${missing} ${sym} more).`, true);
      }
    });

    metaListEl.appendChild(btn);
  }

  metaRefundAskBtn.textContent = `▸ [X] REFUND ALL (100% FREE • +${invested} ${sym})`;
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

// --- PIILOTETTU BOTTISTUDIO (10 napautusta [v1.1]-tunnisteeseen) ---
function buildBotStudioButtons() {
  if (!botBuildGroupEl) return;

  botBuildGroupEl.innerHTML = "";
  for (const opt of BOT_STUDIO_OPTIONS.builds) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg-btn";
    btn.dataset.val = opt.id;
    btn.innerHTML = `<span class="seg-main">${opt.label}</span><span class="seg-sub">${opt.detail}</span>`;
    btn.addEventListener("click", () => {
      audio.unlock();
      botStudioState.build = opt.id;
      updateBotStudioUi();
      audio.playUiClick();
    });
    botBuildGroupEl.appendChild(btn);
  }

  botSkillGroupEl.innerHTML = "";
  for (const opt of BOT_STUDIO_OPTIONS.skills) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg-btn";
    btn.dataset.val = opt.id;
    btn.innerHTML = `<span class="seg-main">${opt.label}</span><span class="seg-sub">${opt.detail}</span>`;
    btn.addEventListener("click", () => {
      audio.unlock();
      botStudioState.skill = opt.id;
      updateBotStudioUi();
      audio.playUiClick();
    });
    botSkillGroupEl.appendChild(btn);
  }

  botMetaGroupEl.innerHTML = "";
  for (const opt of BOT_STUDIO_OPTIONS.metas) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg-btn";
    btn.dataset.val = opt.id;
    btn.innerHTML = `<span class="seg-main">${opt.label}</span><span class="seg-sub">${opt.detail}</span>`;
    btn.addEventListener("click", () => {
      audio.unlock();
      botStudioState.meta = opt.id;
      updateBotStudioUi();
      audio.playUiClick();
    });
    botMetaGroupEl.appendChild(btn);
  }

  botSpeedGroupEl.innerHTML = "";
  for (const opt of BOT_STUDIO_OPTIONS.speeds) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg-btn";
    btn.dataset.val = String(opt.value);
    btn.innerHTML = `<span class="seg-main">${opt.label}</span><span class="seg-sub">${opt.detail}</span>`;
    btn.addEventListener("click", () => {
      audio.unlock();
      botStudioState.timeScale = opt.value;
      updateBotStudioUi();
      audio.playUiClick();
    });
    botSpeedGroupEl.appendChild(btn);
  }

  updateBotStudioUi();
}

function updateBotStudioUi() {
  if (!botModalEl) return;
  for (const btn of botBuildGroupEl.querySelectorAll(".seg-btn")) {
    btn.classList.toggle("active", btn.dataset.val === botStudioState.build);
  }
  for (const btn of botSkillGroupEl.querySelectorAll(".seg-btn")) {
    btn.classList.toggle("active", btn.dataset.val === botStudioState.skill);
  }
  for (const btn of botMetaGroupEl.querySelectorAll(".seg-btn")) {
    btn.classList.toggle("active", btn.dataset.val === botStudioState.meta);
  }
  for (const btn of botSpeedGroupEl.querySelectorAll(".seg-btn")) {
    btn.classList.toggle("active", Number(btn.dataset.val) === botStudioState.timeScale);
  }
  if (botHideBadgeBtn) {
    botHideBadgeBtn.textContent = botStudioState.hideBadge
      ? "▸ HIDE [BOT] BADGE: ON"
      : "▸ HIDE [BOT] BADGE: OFF";
    botHideBadgeBtn.classList.toggle("primary", botStudioState.hideBadge);
  }
}

function openBotStudioModal() {
  if (!botModalEl) return;
  clearInputs();
  hideAllModals();
  updateBotStudioUi();
  botModalEl.classList.add("visible");
  gameState = "botstudio";
  updateThumbPauseUi();
}

function closeBotStudioModal() {
  if (gameState !== "botstudio") return;
  if (botModalEl) botModalEl.classList.remove("visible");
  updateMenuStatsUi();
  startMenuEl.classList.add("visible");
  gameState = "menu";
  updateThumbPauseUi();
  audio.playUiClick();
}

function launchBotFromStudio() {
  audio.unlock();
  window.survivorBot.startLive({
    timeScale: botStudioState.timeScale,
    meta: botStudioState.meta,
    skill: botStudioState.skill,
    build: botStudioState.build,
    hideBadge: botStudioState.hideBadge,
    sandbox: true,
  });
}

function resetVersionTapCounter() {
  if (versionTapResetTimer !== null) {
    clearTimeout(versionTapResetTimer);
    versionTapResetTimer = null;
  }
  versionTapCount = 0;
}

function handleVersionTagTap() {
  if (gameState !== "menu") return;
  audio.unlock();
  versionTapCount += 1;
  if (versionTapResetTimer !== null) {
    clearTimeout(versionTapResetTimer);
  }
  if (versionTapCount >= BOT_MENU_UNLOCK_TAPS) {
    resetVersionTapCounter();
    openBotStudioModal();
    audio.playUiClick();
    return;
  }
  versionTapResetTimer = setTimeout(() => {
    resetVersionTapCounter();
  }, BOT_MENU_TAP_WINDOW_MS);
}

function askMetaRefund() {
  const invested = meta.getTotalInvested();
  const levels = meta.getTotalUpgradeLevels();
  const sym = META_CONFIG.currencySymbol || "¢";

  if (invested <= 0 && levels <= 0) {
    audio.playUiError();
    setMetaFeedback("▲ No meta upgrades to refund.", true);
    return;
  }

  setMetaFeedback("");
  metaRefundWarnEl.textContent = `▲ Refund all ${levels} meta levels and restore +${invested} ${sym} (100% free)?`;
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

function showStageNotice(text, color = PALETTE.weaponIce, duration = 3.2, isVerse = false) {
  const entry = {
    text,
    color,
    timer: duration,
    maxTimer: duration,
    isVerse: Boolean(isVerse),
  };
  if (stageNotice && stageNotice.isVerse && stageNotice.timer > 0 && !entry.isVerse) {
    stageNoticeQueue.push(entry);
    return;
  }
  if (entry.isVerse) {
    stageNoticeQueue.length = 0;
  }
  stageNotice = entry;
}

function consumeWaveEvents(events) {
  if (!Array.isArray(events) || events.length === 0) return;
  for (const ev of events) {
    const isVerse = ev.kind === "boss_death";
    const label = isVerse && ev.subtitle
      ? `« ${ev.subtitle} »`
      : ev.subtitle
        ? `${ev.title} • ${ev.subtitle}`
        : ev.title;
    showStageNotice(label, ev.color || PALETTE.weaponIce, ev.duration || 3.2, isVerse);
  }
}

function updateWeaponHud() {
  let key = "";
  const lvls = upgrades.weaponLevels;
  const evos = upgrades.evolutions;
  for (const id in lvls) {
    const lv = lvls[id];
    if (lv > 0) key += `${id}:${lv}:${evos[id] ? 1 : 0}|`;
  }
  if (key === lastWeaponHudKey) return;
  lastWeaponHudKey = key;
  const active = weapons.getActiveWeapons();

  hudWeaponsEl.innerHTML = active
    .map((w) => {
      const cls = w.evolved ? "hud-wpn evolved" : "hud-wpn";
      const title = w.evolved ? `${w.name} (EVOLUTION)` : `${w.name} Lv ${w.level}`;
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
      const tempoTag = (FIELD_ITEMS.overdrive.shortName || "GALE-TEMPO").toUpperCase();
      label = `» ${tempoTag} ${sim.overdriveTimer.toFixed(1)}s • +35% SPEED & RATE`;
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
    if (!visible) {
      hudCache.stageIsVerse = false;
      stageBarWrapEl.classList.remove("verse");
    }
  }
  if (!visible) return;

  const isVerse = Boolean(stageNotice.isVerse);
  if (hudCache.stageIsVerse !== isVerse) {
    hudCache.stageIsVerse = isVerse;
    stageBarWrapEl.classList.toggle("verse", isVerse);
  }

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
  const stateTag =
    banner.shieldPylons > 0
      ? ` [SHIELD ╫×${banner.shieldPylons}]`
      : banner.stunned
        ? " [STUNNED 1.5x]"
        : "";
  const label = isWarning
    ? `▲ WARNING // ${banner.bossName} INCOMING [${banner.timeLeft.toFixed(1)}s] ▲`
    : `[BOSS] ${banner.bossName}${stateTag}  HP ${banner.hp}/${banner.maxHp}`;

  if (hudCache.bossWidth !== widthStr) {
    hudCache.bossWidth = widthStr;
    bossBarFillEl.style.width = widthStr;
  }
  if (hudCache.bossLabel !== label) {
    hudCache.bossLabel = label;
    bossBarLabelEl.textContent = label;
  }
}

const HEART_SVG_PATH =
  "M2 0h2v1H2zM7 0h2v1H7zM1 1h4v1H1zM6 1h4v1H6zM0 2h11v3H0zM1 5h9v1H1zM2 6h7v1H2zM3 7h5v1H3zM4 8h3v1H4zM5 9h1v1H5z";

function renderHeartsHtml(hp, maxHp) {
  const safeMax = Math.max(1, Math.floor(maxHp || 1));
  const safeHp = Math.max(0, Math.min(safeMax, Math.floor(hp || 0)));
  let html = "";
  for (let i = 0; i < safeMax; i++) {
    const cls = i < safeHp ? "hud-heart full" : "hud-heart empty";
    html += `<svg class="${cls}" viewBox="0 0 11 10" shape-rendering="crispEdges" aria-hidden="true"><path d="${HEART_SVG_PATH}"/></svg>`;
  }
  return html;
}

function updateHud() {
  const hpKey = `${player.hp}/${player.maxHp}`;
  if (hudCache.hp !== hpKey) {
    hudCache.hp = hpKey;
    if (hudHeartsEl) {
      hudHeartsEl.innerHTML = renderHeartsHtml(player.hp, player.maxHp);
      hudHeartsEl.setAttribute("aria-label", `HP ${player.hp} of ${player.maxHp}`);
    }
  }

  const lvBeat = runBaselineBestLevel > 1 && upgrades.level > runBaselineBestLevel;
  const lvText =
    runBaselineBestLevel > 1
      ? lvBeat
        ? `★ LV ${upgrades.level}`
        : `LV ${upgrades.level} / ★${runBaselineBestLevel}`
      : `LV ${upgrades.level}`;
  if (hudCache.lv !== lvText) {
    hudCache.lv = lvText;
    hudLvEl.textContent = lvText;
  }
  if (hudCache.lvBeaten !== lvBeat) {
    hudCache.lvBeaten = lvBeat;
    hudLvEl.classList.toggle("beaten", lvBeat);
  }

  const baseTime = waves.endlessMode
    ? `∞ ${formatTime(sim.elapsedTime)}`
    : formatTime(sim.elapsedTime);
  const showBotBadge = liveBotActive && !liveBotHideBadge;
  const speedTag = showBotBadge
    ? ` [BOT ${timeScale}x]`
    : !liveBotActive && timeScale !== 1
      ? ` [${timeScale}x]`
      : "";
  const timeText = `${baseTime}${speedTag}`;
  if (hudCache.time !== timeText) {
    hudCache.time = timeText;
    hudTimeEl.textContent = timeText;
  }

  const timeBeat = runBaselineBestTime > 0 && sim.elapsedTime > runBaselineBestTime;
  const timeBestText =
    runBaselineBestTime > 0
      ? timeBeat
        ? "★BEST"
        : `/★${formatTime(runBaselineBestTime)}`
      : "";
  if (hudCache.timeBest !== timeBestText) {
    hudCache.timeBest = timeBestText;
    if (hudTimeBestEl) hudTimeBestEl.textContent = timeBestText;
  }
  if (hudCache.timeBestBeaten !== timeBeat) {
    hudCache.timeBestBeaten = timeBeat;
    if (hudTimeBestEl) hudTimeBestEl.classList.toggle("beaten", timeBeat);
  }

  const isEndless = Boolean(waves.endlessMode);
  if (hudCache.timeEndless !== isEndless) {
    hudCache.timeEndless = isEndless;
    hudTimeEl.classList.toggle("endless", isEndless);
  }

  const isBotTime = !isEndless && (showBotBadge || (!liveBotActive && timeScale !== 1));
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

  updateProgressHud();
  updateWeaponHud();
  updateStatusHud();
  updateStageHud();
  updateAchHud();
  updateBossHud();
  updateThumbPauseUi();
}

function updateProgressHud() {
  if (!progressBarWrapEl || !progressBarFillEl) return;
  const layout = getCampaignLayout();
  const isEndless = Boolean(waves.endlessMode);
  const timeBeat = runBaselineBestTime > 0 && sim.elapsedTime > runBaselineBestTime;

  let fillRatio = getRunCampaignRatio();
  if (isEndless && runBaselineBestTime > 0) {
    fillRatio = Math.max(0, Math.min(1, sim.elapsedTime / runBaselineBestTime));
  }
  const progWidth = quantizeWidth(fillRatio);
  if (hudCache.progWidth !== progWidth) {
    hudCache.progWidth = progWidth;
    progressBarFillEl.style.width = progWidth;
  }
  if (hudCache.progEndless !== isEndless) {
    hudCache.progEndless = isEndless;
    progressBarWrapEl.classList.toggle("endless", isEndless);
  }
  if (hudCache.progBeaten !== timeBeat) {
    hudCache.progBeaten = timeBeat;
    progressBarWrapEl.classList.toggle("beaten", timeBeat);
  }

  // Pomomerkit kampanjajanalla (piilotetaan Endless-tilassa)
  const bossStages = layout.bossStages;
  const currentStageIdx = waves.stageIndex || 0;
  const clearedAll = Boolean(waves.completedTimeline || isEndless);
  const bossKey = isEndless ? -1 : clearedAll ? 999 : currentStageIdx;

  if (hudCache.progBossKey !== bossKey && progressBossPipsEl) {
    hudCache.progBossKey = bossKey;
    if (isEndless) {
      progressBossPipsEl.innerHTML = "";
    } else {
      progressBossPipsEl.innerHTML = bossStages
        .map((b) => {
          const cleared = clearedAll || currentStageIdx > b.index;
          const pct = (b.endRatio * 100).toFixed(2);
          return `<span class="prog-boss-pip${cleared ? " cleared" : ""}" style="left:${pct}%"></span>`;
        })
        .join("");
    }
  }

  // Ennätyslippu
  const showBest = !isEndless && runBaselineBestTime > 0;
  if (hudCache.progBestVisible !== showBest && progressBestMarkerEl) {
    hudCache.progBestVisible = showBest;
    progressBestMarkerEl.classList.toggle("visible", showBest);
  }
  if (showBest && progressBestMarkerEl) {
    const bestRatio = timeBeat
      ? fillRatio
      : getBestCampaignRatio(runBaselineBestTime, runBaselineTimelineCleared);
    const leftStr = `${(bestRatio * 100).toFixed(1)}%`;
    if (hudCache.progBestLeft !== leftStr) {
      hudCache.progBestLeft = leftStr;
      progressBestMarkerEl.style.left = leftStr;
    }
  }
}

function updateGameOverReviveUi() {
  const sym = META_CONFIG.currencySymbol || "¢";
  if (sandboxRun) {
    reviveBtn.textContent = "▸ [V] REVIVE DISABLED IN TEST RUN (SANDBOX)";
    reviveBtn.classList.add("disabled");
    return;
  }

  const info = meta.getReviveInfo(runRevivesUsed, player.maxHp);

  if (info.remaining <= 0) {
    reviveBtn.textContent = `▸ [V] REVIVE EXHAUSTED (0/${info.maxPerRun} LEFT)`;
    reviveBtn.classList.add("disabled");
    return;
  }

  if (!info.canAfford) {
    const missing = Math.max(1, info.cost - info.currency);
    reviveBtn.textContent = `▸ [V] REVIVE (+${info.hpRestore} HP • ${info.cost} ${sym} — NEED ${missing} ${sym})`;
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
  surgeQueued = false;
  tapCandidate = null;
}

function hideAllModals() {
  clearModalGuard();
  resetPauseArm();
  resetMenuOverwriteArm();
  startMenuEl.classList.remove("visible");
  compendiumModalEl.classList.remove("visible");
  metaModalEl.classList.remove("visible");
  if (botModalEl) botModalEl.classList.remove("visible");
  pauseMenuEl.classList.remove("visible");
  settingsModalEl.classList.remove("visible");
  levelUpEl.classList.remove("visible");
  luWindowEl.classList.remove("gold");
  victoryModalEl.classList.remove("visible");
  gameOverEl.classList.remove("visible");
}

function commitRunProgress({ deferSave = false } = {}) {
  if (!runActive || sandboxRun) {
    const mods = liveBotMetaOverride || meta.getModifiers();
    const simulatedTotal =
      calculateCreditsForRun(
        {
          runTime: sim.elapsedTime,
          runKills: weapons.kills,
          runBosses: sim.runBossesDefeated,
          victory: sim.runVictoryEarned,
        },
        mods
      ) + (sim.runCoinsCollected || 0);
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
    runStageIndex: waves.stageIndex || 0,
    runClearedTimeline: Boolean(waves.completedTimeline || sim.runVictoryEarned),
    deferSave: true,
  });

  const creditCalc = meta.calculateRunCredits({
    runTime: sim.elapsedTime,
    runKills: weapons.kills,
    runBosses: sim.runBossesDefeated,
    victory: sim.runVictoryEarned,
  });
  const totalRunCredits = creditCalc.total + (sim.runCoinsCollected || 0);
  const creditsDelta = Math.max(0, totalRunCredits - runAwardedCredits);
  if (creditsDelta > 0) {
    storage.addCurrency(creditsDelta, true);
    runAwardedCredits += creditsDelta;
  }
  if (!deferSave) {
    const t0 = performance.now();
    storage.flush();
    perf.frameSaveMs += performance.now() - t0;
  }

  if (gameState === "menu" || gameState === "compendium" || gameState === "meta") {
    updateMenuStatsUi();
  }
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
  currentChestInfo = null;
  lastVictoryBossName = ENEMY_TYPES.boss_colossus.name;
  lastWeaponHudKey = "";
  hudCache.hp = "";
  fieldNotice = null;
  stageNotice = null;
  stageNoticeQueue.length = 0;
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
  perf.spikes.length = 0;
  perf.lastSpike = null;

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

  cancelBackgroundSave();
  sandboxRun = isSandbox;
  const prevStats = storage.getStats();
  runBaselineBestTime = prevStats.bestTime || 0;
  runBaselineBestLevel = prevStats.highestLevel || 1;
  runBaselineBestStageIndex = prevStats.bestStageIndex ?? -1;
  runBaselineTimelineCleared = Boolean(prevStats.bestTimelineCleared);

  clearInputs();
  resetWorldState(options.metaModifiers || liveBotMetaOverride || null);

  const isZeroMeta = liveBotMetaOverride
    ? (liveBotMetaOverride._totalLevels || 0) === 0
    : !meta.isEnabled() || meta.getTotalUpgradeLevels() === 0;
  compendium.onRunStart({ isZeroMeta, sandbox: sandboxRun });

  runActive = true;
  if (!sandboxRun) {
    storage.clearSavedRun();
    storage.recordRunStart();
    updateMenuStatsUi();
  }

  hideAllModals();
  hudWrapEl.classList.remove("hidden");
  gameState = "playing";
  syncGameMusic(true);
  updateThumbPauseUi();
  if (!liveBotActive || timeScale < 4) {
    audio.playUiClick();
  }
  updateHud();
}

function openMainMenu({ keepSavedRun = false } = {}) {
  cancelBackgroundSave();
  if (runActive && !sandboxRun) {
    commitRunProgress();
  }
  if (!keepSavedRun && !sandboxRun) {
    storage.clearSavedRun();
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
  syncGameMusic(true);
  updateThumbPauseUi();
}

function buildPauseSummaryText() {
  const info = waves.getStageSummary();
  const stageTag = info.endlessMode
    ? `∞ Wave`
    : `Stage ${info.index + 1}/${Math.max(1, info.total)}`;
  const botTag = liveBotActive && !liveBotHideBadge ? ` • BOT ${timeScale}x` : "";
  return `▸ ${stageTag} • Level ${upgrades.level} • KO ${weapons.kills} • HP ${player.hp}/${player.maxHp}${botTag}`;
}

function openPauseMenu({ skipSave = false } = {}) {
  if (gameState !== "playing") return;
  clearInputs();
  hideAllModals();

  pauseTimeTagEl.textContent = waves.endlessMode
    ? `∞ ${formatTime(sim.elapsedTime)}`
    : formatTime(sim.elapsedTime);
  pauseSummaryEl.textContent = buildPauseSummaryText();
  renderCampaignBox(pauseCampaignBoxEl, "run");
  resetPauseArm();
  pauseMenuEl.classList.add("visible");
  gameState = "paused";
  updateThumbPauseUi();
  if (!skipSave) {
    saveCurrentRunSnapshot();
  }
}

function resumeFromPause() {
  if (gameState !== "paused") return;
  clearInputs();
  resetPauseArm();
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
  hideImportConfirmation();
  setFeedbackEl.textContent = "";
  setBackupFeedback("");
  if (setSaveCodeEl) setSaveCodeEl.value = "";
  updateSettingsUi();

  settingsModalEl.classList.add("visible");
  gameState = "settings";
  updateThumbPauseUi();
}

function closeSettingsModal() {
  if (gameState !== "settings") return;
  settingsModalEl.classList.remove("visible");
  hideResetConfirmation();
  hideImportConfirmation();
  setFeedbackEl.textContent = "";
  setBackupFeedback("");
  if (setSaveCodeEl) setSaveCodeEl.value = "";

  if (settingsReturnState === "paused") {
    pauseTimeTagEl.textContent = waves.endlessMode
      ? `∞ ${formatTime(sim.elapsedTime)}`
      : formatTime(sim.elapsedTime);
    pauseSummaryEl.textContent = buildPauseSummaryText();
    renderCampaignBox(pauseCampaignBoxEl, "run");
    resetPauseArm();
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
  const cur = storage.getSettings();
  const allMuted = audio.isAllMuted();
  let next;
  if (!allMuted) {
    preMuteAllMemory = { muted: cur.muted, musicMuted: cur.musicMuted };
    next = storage.updateSettings({ muted: true, musicMuted: true });
  } else {
    const mem = preMuteAllMemory;
    const restoreSfxMuted = mem ? mem.muted : false;
    const restoreMusicMuted = mem ? mem.musicMuted : false;
    const bothStillOff = restoreSfxMuted && restoreMusicMuted;
    const nextSfxMuted = bothStillOff ? false : restoreSfxMuted;
    const nextMusicMuted = bothStillOff ? false : restoreMusicMuted;
    const nextSfxVol = !nextSfxMuted && cur.volume <= 0 ? SETTINGS_CONFIG.defaultVolume : cur.volume;
    const nextMusicVol = !nextMusicMuted && cur.musicVolume <= 0 ? 0.7 : cur.musicVolume;
    next = storage.updateSettings({
      muted: nextSfxMuted,
      musicMuted: nextMusicMuted,
      volume: nextSfxVol,
      musicVolume: nextMusicVol,
    });
    preMuteAllMemory = null;
  }
  applySettings(next);
  syncGameMusic(false);
  if (!next.muted) {
    audio.playUiClick();
  }
}

function toggleSfxMuteAndSave() {
  audio.unlock();
  const cur = storage.getSettings();
  const nextMuted = !cur.muted;
  const nextVol = !nextMuted && cur.volume <= 0 ? SETTINGS_CONFIG.defaultVolume : cur.volume;
  const next = storage.updateSettings({ muted: nextMuted, volume: nextVol });
  preMuteAllMemory = null;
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
  const nextMuted = clamped === 0;
  const next = storage.updateSettings({ volume: clamped, muted: nextMuted });
  preMuteAllMemory = null;
  applySettings(next);
  if (!nextMuted) {
    audio.playUiClick();
  }
}

function toggleMusicMuteAndSave() {
  audio.unlock();
  const cur = storage.getSettings();
  const nextMuted = !cur.musicMuted;
  const nextVol = !nextMuted && cur.musicVolume <= 0 ? 0.7 : cur.musicVolume;
  const next = storage.updateSettings({ musicMuted: nextMuted, musicVolume: nextVol });
  preMuteAllMemory = null;
  applySettings(next);
  syncGameMusic(false);
  audio.playUiClick();
}

function adjustMusicVolume(delta) {
  audio.unlock();
  const current = storage.getSettings();
  const raw = Math.round((current.musicVolume + delta) * 10) / 10;
  const clamped = Math.max(0, Math.min(1, raw));
  const nextMuted = clamped === 0;
  const next = storage.updateSettings({ musicVolume: clamped, musicMuted: nextMuted });
  preMuteAllMemory = null;
  applySettings(next);
  syncGameMusic(false);
  audio.playUiClick();
}

function openUpgradeModal(mode = "levelup", chestInfo = null, restored = null) {
  gameState = "levelup";
  upgradeModalMode = mode;
  currentChestInfo = chestInfo ? { ...chestInfo } : null;
  clearInputs();
  updateThumbPauseUi();
  armModalGuard(luWindowEl, MODAL_GUARD_MS);

  const isChest = mode === "chest";
  luWindowEl.classList.toggle("gold", isChest);

  if (isChest) {
    const healed = restored
      ? Math.max(0, Number(chestInfo?.healed) || 0)
      : typeof chestInfo?.healed === "number"
        ? chestInfo.healed
        : player.heal(CHEST_CONFIG.healAmount);
    if (!restored) {
      audio.playChestOpen();
      particles.spawnPickupEffect(player.x, player.y, "chest");
    }

    currentChoices = restored?.choices
      ? restored.choices.map((c) => ({ ...c }))
      : upgrades.getChestChoices(3);
    const hasEvolution = currentChoices.some((c) => c.isEvolution);
    luHeadingEl.textContent = hasEvolution
      ? "▣ BOSS CHEST // EVOLUTION READY"
      : "▣ BOSS CHEST // REWARD";
    luLevelTagEl.textContent = healed > 0 ? `+${healed} HP` : hasEvolution ? "EVOLUTION" : "LOOT";
    const healNote = healed > 0 ? ` (+${healed} HP restored)` : "";
    luSubtitleEl.textContent = hasEvolution
      ? `▸ ${chestInfo?.bossName || "Boss"} felled${healNote} — weapon evolution unlocked [1-3]`
      : `▸ ${chestInfo?.bossName || "Boss"} felled${healNote} — choose a reward upgrade [1-3]`;
    if (luVerseEl) {
      const bossEntry = Object.values(ENEMY_TYPES).find(
        (e) => e.isBoss && e.name === chestInfo?.bossName
      );
      const v = bossEntry?.deathVerse || "";
      luVerseEl.textContent = v ? `« ${v} »` : "";
      luVerseEl.classList.toggle("hidden", !v);
    }
  } else {
    if (!restored) {
      audio.playLevelUp();
      particles.spawnPickupEffect(player.x, player.y, "levelup");
    }

    currentChoices = restored?.choices
      ? restored.choices.map((c) => ({ ...c }))
      : upgrades.getChoices(3);
    luHeadingEl.textContent = "LEVEL UP // UPGRADE";
    luLevelTagEl.textContent = `LV ${upgrades.level}`;
    luSubtitleEl.textContent = `▸ Level ${upgrades.level} reached — choose 1 upgrade [1-3]`;
    if (luVerseEl) {
      luVerseEl.textContent = "";
      luVerseEl.classList.add("hidden");
    }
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
    let flavorText = "";
    if (choice.id.startsWith("weapon:")) {
      flavorText = WEAPONS[choice.id.slice("weapon:".length)]?.flavor || "";
    } else if (choice.id.startsWith("passive:")) {
      flavorText = PASSIVES[choice.id.slice("passive:".length)]?.flavor || "";
    } else if (choice.id.startsWith("evolution:")) {
      flavorText = EVOLUTIONS[choice.id.slice("evolution:".length)]?.flavor || "";
    }
    const flavorHtml = flavorText ? `<span class="lu-flavor">${flavorText}</span>` : "";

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
        ${flavorHtml}
      </span>
    `;
    btn.addEventListener("click", () => {
      audio.unlock();
      selectUpgrade(idx);
    });
    luCardsEl.appendChild(btn);
  });

  levelUpEl.classList.add("visible");
  if (!restored) {
    saveCurrentRunSnapshot();
  }
  updateHud();
}

function selectUpgrade(index) {
  if (gameState !== "levelup") return;
  if (isModalGuarded()) return;

  const choice = currentChoices[index];
  if (!choice) return;

  const consumeLevelUp = upgradeModalMode === "levelup";
  upgrades.applyChoice(choice.id, player, weapons, consumeLevelUp);

  handleCompendiumUnlocks(
    compendium.onUpgradeApplied({ choiceId: choice.id, upgrades, weapons })
  );

  if (choice.id.startsWith("evolution:")) {
    const evoId = choice.id.slice("evolution:".length);
    const evoRamp =
      EVOLUTIONS[evoId]?.vfx?.evoScreenPulse ||
      EVOLUTIONS[evoId]?.vfx?.ramp ||
      "bismuth_prism";
    audio.playEvolution();
    particles.spawnEvolutionSpectacle(player.x, player.y, evoRamp);
  } else if (choice.id === "bonus:heal") {
    audio.playHeal();
    particles.spawnPickupEffect(player.x, player.y, "heal");
  } else if (choice.id.startsWith("weapon:")) {
    const wId = choice.id.slice("weapon:".length);
    const wRamp = WEAPONS[wId]?.vfx?.ramp || "ice_cyan";
    particles.spawnPattern("expanding_ring", player.x, player.y, wRamp, {
      endRadius: 8.5,
      speed: 28,
      prio: 6,
    });
    particles.spawnPattern("cross_star", player.x, player.y, wRamp, {
      scale: 1.1,
      arms: 4,
      perArm: 2,
      prio: 7,
    });
  }
  updateHud();

  if (upgrades.pendingLevelUps > 0) {
    openUpgradeModal("levelup");
  } else {
    clearModalGuard();
    levelUpEl.classList.remove("visible");
    luWindowEl.classList.remove("gold");
    currentChoices = [];
    currentChestInfo = null;
    gameState = "playing";
    updateThumbPauseUi();
    saveCurrentRunSnapshot();
  }
}

function triggerVictoryModal(bossName = ENEMY_TYPES.boss_colossus.name, { fromRestore = false } = {}) {
  if (gameState === "victory") return;
  if (liveBotActive) {
    logLiveBotSummary("victory");
    stopLiveBot({ resetSpeed: true, restoreMeta: false });
  }

  lastVictoryBossName = bossName || ENEMY_TYPES.boss_colossus.name;
  gameState = "victory";
  sim.runVictoryEarned = true;
  clearInputs();
  hideAllModals();
  updateThumbPauseUi();

  const vicUnlocked = fromRestore
    ? []
    : handleCompendiumUnlocks(compendium.onVictory({ sim, runRevivesUsed }));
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
      ? ` • ★ DEED READY: ${vicUnlocked.map((a) => a.name).join(", ")}`
      : "";
  if (vicHeadingEl) {
    vicHeadingEl.textContent = BOOK_LORE.victoryHeading;
  }
  vicSubtitleEl.textContent = `▸ ${lastVictoryBossName} sung under — Book I cleared!${achPart}`;
  if (vicVerseEl) {
    vicVerseEl.textContent = `« ${BOOK_LORE.victoryVerse} »`;
  }
  vicRecordTagEl.classList.toggle("visible", isNewBestTime);
  vicCreditsTagEl.textContent = sandboxRun
    ? `TEST RUN (SANDBOX) // +${newlyEarned} ${sym} (NOT SAVED)`
    : `${sym} +${newlyEarned} CREDITS (INCL. VICTORY BONUS) • BALANCE: ${currency} ${sym}`;
  updateUnclaimedBanner(vicUnclaimedBannerEl);
  renderCampaignBox(vicCampaignBoxEl, "run");
  vicTimeEl.textContent = formatTime(sim.elapsedTime);
  vicLevelEl.textContent = `LV ${upgrades.level}`;
  vicKillsEl.textContent = String(weapons.kills);
  vicBossesEl.textContent = String(sim.runBossesDefeated);
  renderNearCompletion(vicNearWrapEl, vicNearListEl);

  victoryModalEl.classList.add("visible");
  armModalGuard(vicWindowEl, MODAL_GUARD_MS);
  if (!fromRestore) {
    saveCurrentRunSnapshot();
  }
  updateHud();
}

function continueEndlessMode() {
  if (gameState !== "victory" || isModalGuarded()) return;
  audio.unlock();
  clearInputs();
  clearModalGuard();
  victoryModalEl.classList.remove("visible");

  runLastResumeReason = "endless";
  waves.enterEndlessMode(audio);
  consumeWaveEvents(waves.drainEvents());

  gameState = "playing";
  updateThumbPauseUi();
  audio.playUiClick();
  saveCurrentRunSnapshot();
  updateHud();
}

function triggerGameOver() {
  if (gameState === "gameover") return;
  if (liveBotActive) {
    logLiveBotSummary("gameover");
    stopLiveBot({ resetSpeed: true, restoreMeta: false });
  }

  cancelBackgroundSave();
  gameState = "gameover";
  clearInputs();
  updateThumbPauseUi();
  if (!sandboxRun) {
    storage.clearSavedRun();
  }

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
  updateUnclaimedBanner(goUnclaimedBannerEl);
  renderCampaignBox(goCampaignBoxEl, "run");
  goTimeEl.textContent = formatTime(sim.elapsedTime);
  goKillsEl.textContent = String(weapons.kills);
  goLevelEl.textContent = String(upgrades.level);
  renderNearCompletion(goNearWrapEl, goNearListEl);
  goFeedbackEl.textContent = "";
  updateGameOverReviveUi();
  gameOverEl.classList.add("visible");
  armModalGuard(goWindowEl, MODAL_GUARD_MS);
  updateHud();
}

function revivePlayer() {
  if (gameState !== "gameover" || isModalGuarded()) return;
  audio.unlock();

  if (sandboxRun) {
    audio.playUiError();
    goFeedbackEl.textContent = "▲ Revive is disabled during bot sandbox test runs.";
    return;
  }

  const sym = META_CONFIG.currencySymbol || "¢";
  const info = meta.getReviveInfo(runRevivesUsed, player.maxHp);

  if (info.remaining <= 0) {
    audio.playUiError();
    goFeedbackEl.textContent = `▲ All ${info.maxPerRun} Revives for this run have been used.`;
    updateGameOverReviveUi();
    return;
  }

  if (!info.canAfford) {
    const missing = Math.max(1, info.cost - info.currency);
    audio.playUiError();
    goFeedbackEl.textContent = `▲ Need ${missing} ${sym} more to Revive (cost ${info.cost} ${sym}, balance ${info.currency} ${sym}).`;
    updateGameOverReviveUi();
    return;
  }

  const paid = meta.spendForRevive(runRevivesUsed);
  if (!paid.ok) {
    audio.playUiError();
    goFeedbackEl.textContent = `▲ Revive payment failed (balance ${paid.currency} ${sym}).`;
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
  clearModalGuard();
  goFeedbackEl.textContent = "";
  gameOverEl.classList.remove("visible");
  gameState = "playing";
  saveCurrentRunSnapshot();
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
  audio.setAppHidden(document.hidden);
  if (document.hidden) {
    storage.flush();
    if (runActive && !sandboxRun && !liveBotActive && player.hp > 0) {
      saveCurrentRunSnapshot();
    }
    if (gameState === "playing") {
      openPauseMenu({ skipSave: true });
    }
  } else {
    syncGameMusic(false);
  }
});

window.addEventListener("pagehide", () => {
  audio.setAppHidden(true);
  storage.flush();
  if (runActive && !sandboxRun && !liveBotActive && player.hp > 0) {
    saveCurrentRunSnapshot();
  }
});

window.addEventListener("pointerdown", () => {
  audio.unlock();
  clearGamepadFocus();
}, { passive: true });

hudMuteBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
hudMuteBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleMuteAndSave();
});

if (thumbSurgeBtn) {
  thumbSurgeBtn.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    audio.unlock();
    queueVerseSurge();
  });
  thumbSurgeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
  });
}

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

if (resumeBtn) {
  resumeBtn.addEventListener("click", () => resumeSavedRun());
}
startBtn.addEventListener("click", () => handleStartNewRunClick());
menuCompendiumBtn.addEventListener("click", () => {
  audio.unlock();
  openCompendiumModal();
  audio.playUiClick();
});
if (compModeDeedsBtn) {
  compModeDeedsBtn.addEventListener("click", () => {
    audio.unlock();
    setCompendiumMode("deeds");
    audio.playUiClick();
  });
}
if (compModeSongbookBtn) {
  compModeSongbookBtn.addEventListener("click", () => {
    audio.unlock();
    setCompendiumMode("songbook");
    audio.playUiClick();
  });
}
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
if (menuVersionTagEl) {
  menuVersionTagEl.addEventListener("click", handleVersionTagTap);
}
if (botHideBadgeBtn) {
  botHideBadgeBtn.addEventListener("click", () => {
    audio.unlock();
    botStudioState.hideBadge = !botStudioState.hideBadge;
    updateBotStudioUi();
    audio.playUiClick();
  });
}
if (botLaunchBtn) {
  botLaunchBtn.addEventListener("click", launchBotFromStudio);
}
if (botBackBtn) {
  botBackBtn.addEventListener("click", () => {
    audio.unlock();
    closeBotStudioModal();
  });
}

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
        ? ` • ★ ${unlocked.map((a) => a.name).join(", ")} (claim in Compendium)`
        : "";
    setMetaFeedback(`✓ All meta upgrades refunded (+${res.refunded} ${sym}, 100% free).${achNote}`, false);
    updateMenuStatsUi();
    renderMetaShop();
  } else {
    audio.playUiError();
    setMetaFeedback("▲ No meta upgrades to refund.", true);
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
pauseRestartBtn.addEventListener("click", () => handlePauseConfirmAction("restart"));
pauseMenuBtn.addEventListener("click", () => saveAndExitToMenu());
if (pauseAbandonBtn) {
  pauseAbandonBtn.addEventListener("click", () => handlePauseConfirmAction("abandon"));
}

if (setDoubleTapBtn) {
  setDoubleTapBtn.addEventListener("click", () => {
    audio.unlock();
    const cur = storage.getSettings();
    const next = storage.updateSettings({ doubleTapSurge: !cur.doubleTapSurge });
    applySettings(next);
    audio.playUiClick();
  });
}

setMuteBtn.addEventListener("click", toggleSfxMuteAndSave);
if (setPerfBtn) {
  setPerfBtn.addEventListener("click", () => {
    audio.unlock();
    const cur = storage.getSettings();
    const next = storage.updateSettings({ showPerf: !cur.showPerf });
    applySettings(next);
    audio.playUiClick();
  });
}
if (setPostfxBtn) {
  setPostfxBtn.addEventListener("click", () => {
    audio.unlock();
    const cur = storage.getSettings();
    const next = storage.updateSettings({ postFx: cur.postFx === false });
    applySettings(next);
    audio.playUiClick();
  });
}
if (setScanlinesBtn) {
  setScanlinesBtn.addEventListener("click", () => {
    audio.unlock();
    const cur = storage.getSettings();
    const next = storage.updateSettings({ scanlines: !cur.scanlines });
    applySettings(next);
    audio.playUiClick();
  });
}
setVolDownBtn.addEventListener("click", () => adjustVolume(-SETTINGS_CONFIG.volumeStep));
setVolUpBtn.addEventListener("click", () => adjustVolume(SETTINGS_CONFIG.volumeStep));
if (setMusicMuteBtn) {
  setMusicMuteBtn.addEventListener("click", toggleMusicMuteAndSave);
}
if (setMusicVolDownBtn) {
  setMusicVolDownBtn.addEventListener("click", () => adjustMusicVolume(-SETTINGS_CONFIG.volumeStep));
}
if (setMusicVolUpBtn) {
  setMusicVolUpBtn.addEventListener("click", () => adjustMusicVolume(SETTINGS_CONFIG.volumeStep));
}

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
  runAwardedCredits =
    meta.calculateRunCredits({
      runTime: sim.elapsedTime,
      runKills: weapons.kills,
      runBosses: sim.runBossesDefeated,
      victory: sim.runVictoryEarned,
    }).total + (sim.runCoinsCollected || 0);
  runReportedCredits = runAwardedCredits;
  lastModalCreditsGain = 0;
  updateMenuStatsUi();
  hideResetConfirmation();
  setFeedbackEl.textContent = "✓ Stats, credits, meta upgrades, and compendium reset.";
  audio.playUiClick();
});

if (setExportBtn) {
  setExportBtn.addEventListener("click", () => {
    audio.unlock();
    hideImportConfirmation();
    hideResetConfirmation();
    const code = storage.exportSaveCode();
    if (setSaveCodeEl) {
      setSaveCodeEl.value = code;
      setSaveCodeEl.focus();
      setSaveCodeEl.select();
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard
        .writeText(code)
        .then(() => {
          setBackupFeedback(`✓ Backup code copied to clipboard (${code.length} chars).`, false);
        })
        .catch(() => {
          setBackupFeedback(`✓ Backup code ready — copy from the box above (${code.length} chars).`, false);
        });
    } else {
      let copied = false;
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
      setBackupFeedback(
        copied
          ? `✓ Backup code copied (${code.length} chars).`
          : `✓ Backup code ready — copy from the box above (${code.length} chars).`,
        false
      );
    }
    audio.playUiClick();
  });
}

if (setImportBtn) {
  setImportBtn.addEventListener("click", () => {
    audio.unlock();
    hideResetConfirmation();
    const raw = setSaveCodeEl ? setSaveCodeEl.value : "";
    const check = storage.validateSaveCode(raw);
    if (!check.ok) {
      hideImportConfirmation();
      audio.playUiError();
      setBackupFeedback(`▲ ${check.error}`, true);
      return;
    }
    pendingImportCode = raw;
    const s = check.summary;
    const sym = META_CONFIG.currencySymbol || "¢";
    if (setImportWarnEl) {
      setImportWarnEl.textContent = `▲ Overwrite save with backup? (${sym} ${s.currency} • Meta ${s.metaLevels} • ${s.totalRuns} runs • Best ${formatTime(s.bestTime)} • ${s.unlockedCount} deeds)`;
    }
    if (setImportConfirmEl) {
      setImportConfirmEl.classList.add("visible");
    }
    setBackupFeedback("");
    audio.playUiClick();
  });
}

if (setImportNoBtn) {
  setImportNoBtn.addEventListener("click", () => {
    audio.unlock();
    hideImportConfirmation();
    audio.playUiClick();
  });
}

if (setImportYesBtn) {
  setImportYesBtn.addEventListener("click", () => {
    audio.unlock();
    const code = pendingImportCode || (setSaveCodeEl ? setSaveCodeEl.value : "");
    const res = applyImportedSaveCode(code);
    hideImportConfirmation();
    if (!res.ok) {
      audio.playUiError();
      setBackupFeedback(`▲ ${res.error}`, true);
      return;
    }
    if (setSaveCodeEl) setSaveCodeEl.value = "";
    audio.playMetaBuy();
    setBackupFeedback("✓ Backup imported! Stats, credits, meta, compendium & settings restored.", false);
  });
}

settingsBackBtn.addEventListener("click", () => {
  audio.unlock();
  closeSettingsModal();
});

vicEndlessBtn.addEventListener("click", continueEndlessMode);
vicRestartBtn.addEventListener("click", () => {
  if (isModalGuarded()) return;
  startNewRun();
});
vicMenuBtn.addEventListener("click", () => {
  if (isModalGuarded()) return;
  audio.unlock();
  audio.playUiClick();
  openMainMenu();
});

reviveBtn.addEventListener("click", revivePlayer);
restartBtn.addEventListener("click", () => {
  if (isModalGuarded()) return;
  startNewRun();
});
goMenuBtn.addEventListener("click", () => {
  if (isModalGuarded()) return;
  audio.unlock();
  audio.playUiClick();
  openMainMenu();
});

window.addEventListener("keydown", (e) => {
  audio.unlock();
  clearGamepadFocus();
  const targetTag = e.target && e.target.tagName;
  if (targetTag === "INPUT" || targetTag === "TEXTAREA") {
    if (e.key === "Escape") {
      e.target.blur();
    }
    return;
  }
  const k = e.key.toLowerCase();

  if (k === "m") {
    toggleMuteAndSave();
    return;
  }

  if (gameState === "menu") {
    if (k === "enter" || k === " ") {
      e.preventDefault();
      if (storage.hasSavedRun()) {
        resumeSavedRun();
      } else {
        startNewRun();
      }
    } else if (k === "n") {
      e.preventDefault();
      handleStartNewRunClick();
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
    } else if (k === "tab") {
      e.preventDefault();
      setCompendiumMode(selectedCompMode === "deeds" ? "songbook" : "deeds");
      audio.playUiClick();
    } else if (k === "1") {
      e.preventDefault();
      setCompendiumMode("deeds");
      audio.playUiClick();
    } else if (k === "2") {
      e.preventDefault();
      setCompendiumMode("songbook");
      audio.playUiClick();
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

  if (gameState === "botstudio") {
    if (k === "escape" || k === "q") {
      e.preventDefault();
      closeBotStudioModal();
    } else if (k === "enter" || k === " ") {
      e.preventDefault();
      launchBotFromStudio();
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
      handlePauseConfirmAction("restart");
    } else if (k === "q") {
      e.preventDefault();
      saveAndExitToMenu();
    } else if (k === "x") {
      e.preventDefault();
      handlePauseConfirmAction("abandon");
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
    if (isModalGuarded()) return;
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
    if (isModalGuarded()) return;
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

  if (k === " " || k === "shift") {
    e.preventDefault();
    if (!e.repeat) {
      queueVerseSurge();
    }
    return;
  }

  keys.add(k);
});

window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener("contextmenu", (e) => {
  if (gameState === "playing") e.preventDefault();
});

canvas.addEventListener("pointerdown", (e) => {
  audio.unlock();
  if (gameState !== "playing") return;
  e.preventDefault();

  // Hiiren oikea nappi -> Verse Surge (ei aloita joystickia)
  if (e.button === 2) {
    queueVerseSurge();
    return;
  }

  // Valinnainen kaksoisnapautus (<220 ms, <18 px) -> Verse Surge
  if (doubleTapSurgeEnabled && e.button === 0) {
    const now = performance.now();
    const maxMs = VERSE_SURGE_CONFIG.doubleTapMaxMs || 220;
    const maxPx = VERSE_SURGE_CONFIG.doubleTapMaxPx || 18;
    if (
      lastTapTime > 0 &&
      now - lastTapTime <= maxMs &&
      Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) <= maxPx
    ) {
      lastTapTime = 0;
      tapCandidate = null;
      queueVerseSurge();
    } else {
      tapCandidate = { time: now, x: e.clientX, y: e.clientY, moved: false };
    }
  } else {
    tapCandidate = null;
  }

  pointerActive = true;
  pointerStart = { x: e.clientX, y: e.clientY };
  pointerCurrent = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener("pointermove", (e) => {
  if (!pointerActive || gameState !== "playing") return;
  e.preventDefault();
  pointerCurrent = { x: e.clientX, y: e.clientY };

  if (tapCandidate && !tapCandidate.moved) {
    const maxPx = VERSE_SURGE_CONFIG.doubleTapMaxPx || 18;
    if (Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y) > maxPx) {
      tapCandidate.moved = true;
    }
  }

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

function clearPointer(e) {
  if (
    e &&
    e.type === "pointerup" &&
    doubleTapSurgeEnabled &&
    tapCandidate &&
    !tapCandidate.moved &&
    performance.now() - tapCandidate.time <= (VERSE_SURGE_CONFIG.doubleTapMaxMs || 220)
  ) {
    lastTapTime = tapCandidate.time;
    lastTapX = tapCandidate.x;
    lastTapY = tapCandidate.y;
  }
  tapCandidate = null;
  pointerActive = false;
  pointerStart = null;
  pointerCurrent = null;
}

window.addEventListener("pointerup", clearPointer);
window.addEventListener("pointercancel", clearPointer);

// ---------- GAMEPAD-PERUSSYÖTE (0-GC POLLING + MODAALINAVIGAATIO) ----------
const gpState = {
  connected: false,
  id: "",
  moveX: 0,
  moveY: 0,
  prevMask: 0,
  navDirY: 0,
  navDirX: 0,
  nextNavRepeatAt: 0,
  focusEl: null,
};

const GP_STICK_DEADZONE = 0.2;
const GP_NAV_THRESHOLD = 0.55;
const GP_NAV_FIRST_DELAY_MS = 320;
const GP_NAV_REPEAT_MS = 150;

function clearGamepadFocus() {
  if (gpState.focusEl) {
    gpState.focusEl.classList.remove("gp-focus");
    gpState.focusEl = null;
  }
}

function getActiveModalEl() {
  if (gameState === "levelup") return levelUpEl;
  if (gameState === "paused") return pauseMenuEl;
  if (gameState === "menu") return startMenuEl;
  if (gameState === "settings") return settingsModalEl;
  if (gameState === "meta") return metaModalEl;
  if (gameState === "compendium") return compendiumModalEl;
  if (gameState === "victory") return victoryModalEl;
  if (gameState === "gameover") return gameOverEl;
  if (gameState === "botstudio") return botModalEl;
  return null;
}

function getModalButtons(modalEl) {
  if (!modalEl) return [];
  const raw = modalEl.querySelectorAll("button");
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const btn = raw[i];
    if (btn.disabled || btn.classList.contains("hidden") || btn.offsetParent === null) {
      continue;
    }
    out.push(btn);
  }
  return out;
}

function setGamepadFocus(btn) {
  if (gpState.focusEl === btn) return;
  if (gpState.focusEl) gpState.focusEl.classList.remove("gp-focus");
  gpState.focusEl = btn || null;
  if (gpState.focusEl) {
    gpState.focusEl.classList.add("gp-focus");
    if (typeof gpState.focusEl.scrollIntoView === "function") {
      gpState.focusEl.scrollIntoView({ block: "nearest" });
    }
  }
}

function moveGamepadFocus(delta) {
  const modalEl = getActiveModalEl();
  const btns = getModalButtons(modalEl);
  if (btns.length === 0) {
    clearGamepadFocus();
    return;
  }
  const curIdx = gpState.focusEl ? btns.indexOf(gpState.focusEl) : -1;
  let nextIdx;
  if (curIdx === -1) {
    nextIdx = delta < 0 ? btns.length - 1 : 0;
  } else {
    nextIdx = (curIdx + delta + btns.length) % btns.length;
  }
  setGamepadFocus(btns[nextIdx]);
  audio.playUiClick();
}

function cycleCompendiumTab(delta) {
  if (selectedCompMode === "songbook") {
    const tabs = compendium.getSongbookCategoryStats();
    if (!tabs || tabs.length === 0) return;
    const idx = tabs.findIndex((t) => t.id === selectedSongbookCategory);
    const next = (Math.max(0, idx) + delta + tabs.length) % tabs.length;
    selectedSongbookCategory = tabs[next].id;
  } else {
    const tabs = compendium.getCategoryStats();
    if (!tabs || tabs.length === 0) return;
    const idx = tabs.findIndex((t) => t.id === selectedCompCategory);
    const next = (Math.max(0, idx) + delta + tabs.length) % tabs.length;
    selectedCompCategory = tabs[next].id;
  }
  audio.playUiClick();
  renderCompendiumModal();
  clearGamepadFocus();
}

function handleGamepadBack() {
  if (gameState === "paused") {
    resumeFromPause();
  } else if (gameState === "settings") {
    if (setImportConfirmEl && setImportConfirmEl.classList.contains("visible")) {
      hideImportConfirmation();
      audio.playUiClick();
    } else if (setResetConfirmEl && setResetConfirmEl.classList.contains("visible")) {
      hideResetConfirmation();
      audio.playUiClick();
    } else {
      closeSettingsModal();
    }
  } else if (gameState === "meta") {
    if (metaRefundConfirmEl && metaRefundConfirmEl.classList.contains("visible")) {
      hideMetaRefundConfirmation();
      audio.playUiClick();
    } else {
      closeMetaModal();
    }
  } else if (gameState === "compendium") {
    closeCompendiumModal();
  } else if (gameState === "botstudio") {
    closeBotStudioModal();
  } else if ((gameState === "victory" || gameState === "gameover") && !isModalGuarded()) {
    audio.playUiClick();
    openMainMenu();
  }
}

function pickActiveGamepad() {
  if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") {
    return null;
  }
  const pads = navigator.getGamepads();
  if (!pads) return null;
  let fallback = null;
  for (let i = 0; i < pads.length; i++) {
    const gp = pads[i];
    if (!gp || !gp.connected) continue;
    if (gp.mapping === "standard") return gp;
    if (!fallback) fallback = gp;
  }
  return fallback;
}

if (typeof window !== "undefined") {
  window.addEventListener("gamepadconnected", (e) => {
    gpState.connected = true;
    gpState.id = e.gamepad?.id || "";
  });
  window.addEventListener("gamepaddisconnected", () => {
    const next = pickActiveGamepad();
    gpState.connected = Boolean(next);
    gpState.id = next ? next.id : "";
    if (!next) {
      gpState.moveX = 0;
      gpState.moveY = 0;
      gpState.prevMask = 0;
      clearGamepadFocus();
    }
  });
}

function pollGamepad(now) {
  const gp = pickActiveGamepad();
  if (!gp) {
    if (gpState.connected) {
      gpState.connected = false;
      gpState.id = "";
      gpState.moveX = 0;
      gpState.moveY = 0;
      gpState.prevMask = 0;
      clearGamepadFocus();
    }
    return;
  }

  gpState.connected = true;
  gpState.id = gp.id || "";

  const btns = gp.buttons || [];
  let mask = 0;
  const maxCheck = Math.min(16, btns.length);
  for (let i = 0; i < maxCheck; i++) {
    const b = btns[i];
    if (b && (b.pressed || b.value > 0.5)) {
      mask |= 1 << i;
    }
  }
  const pressed = mask & ~gpState.prevMask;
  gpState.prevMask = mask;

  if (pressed !== 0) {
    audio.unlock();
  }

  const rawX = Number.isFinite(gp.axes?.[0]) ? gp.axes[0] : 0;
  const rawY = Number.isFinite(gp.axes?.[1]) ? gp.axes[1] : 0;
  const dpadX = ((mask & (1 << 15)) ? 1 : 0) - ((mask & (1 << 14)) ? 1 : 0);
  const dpadY = ((mask & (1 << 13)) ? 1 : 0) - ((mask & (1 << 12)) ? 1 : 0);

  if (dpadX !== 0 || dpadY !== 0) {
    gpState.moveX = dpadX;
    gpState.moveY = dpadY;
  } else {
    const mag = Math.hypot(rawX, rawY);
    if (mag > GP_STICK_DEADZONE) {
      const scaled = Math.min(1, (mag - GP_STICK_DEADZONE) / (1 - GP_STICK_DEADZONE));
      gpState.moveX = (rawX / mag) * scaled;
      gpState.moveY = (rawY / mag) * scaled;
    } else {
      gpState.moveX = 0;
      gpState.moveY = 0;
    }
  }

  const startPressed = (pressed & (1 << 9)) !== 0;
  const aPressed = (pressed & (1 << 0)) !== 0;
  const bPressed = (pressed & (1 << 1)) !== 0;
  const lbPressed = (pressed & (1 << 4)) !== 0;
  const rbPressed = (pressed & (1 << 5)) !== 0;

  if (gameState === "playing") {
    if (gpState.focusEl) clearGamepadFocus();
    gpState.navDirY = 0;
    gpState.navDirX = 0;
    if (startPressed) {
      openPauseMenu();
      audio.playUiClick();
      return;
    }
    const surgeGpPressed = (pressed & ((1 << 0) | (1 << 2) | (1 << 7))) !== 0;
    if (surgeGpPressed) {
      queueVerseSurge();
    }
    return;
  }

  // Modaalitila: pidä fokus elossa ja käsittele D-pad / tatti / A / B / Start
  const modalEl = getActiveModalEl();
  if (!modalEl) return;

  if (
    gpState.focusEl &&
    (!modalEl.contains(gpState.focusEl) ||
      gpState.focusEl.offsetParent === null ||
      gpState.focusEl.classList.contains("hidden"))
  ) {
    clearGamepadFocus();
  }

  if (gameState === "paused" && startPressed) {
    resumeFromPause();
    return;
  }
  if (gameState === "menu" && startPressed) {
    if (storage.hasSavedRun()) resumeSavedRun();
    else startNewRun();
    return;
  }
  if (bPressed) {
    handleGamepadBack();
    return;
  }
  if (gameState === "compendium" && (lbPressed || rbPressed)) {
    cycleCompendiumTab(rbPressed ? 1 : -1);
    return;
  }
  if (gameState === "levelup" && (lbPressed || rbPressed)) {
    moveGamepadFocus(rbPressed ? 1 : -1);
    return;
  }

  const navY = dpadY !== 0 ? dpadY : rawY > GP_NAV_THRESHOLD ? 1 : rawY < -GP_NAV_THRESHOLD ? -1 : 0;
  const navX = dpadX !== 0 ? dpadX : rawX > GP_NAV_THRESHOLD ? 1 : rawX < -GP_NAV_THRESHOLD ? -1 : 0;
  const navStep = navY !== 0 ? navY : navX;

  if (navStep !== 0) {
    const dirChanged = navY !== gpState.navDirY || navX !== gpState.navDirX;
    if (dirChanged) {
      gpState.navDirY = navY;
      gpState.navDirX = navX;
      gpState.nextNavRepeatAt = now + GP_NAV_FIRST_DELAY_MS;
      moveGamepadFocus(navStep);
    } else if (now >= gpState.nextNavRepeatAt) {
      gpState.nextNavRepeatAt = now + GP_NAV_REPEAT_MS;
      moveGamepadFocus(navStep);
    }
  } else {
    gpState.navDirY = 0;
    gpState.navDirX = 0;
  }

  // Auto-korosta ensimmäinen nappi heti kun modaali aukeaa ohjain kytkettynä
  if (!gpState.focusEl) {
    const modalBtns = getModalButtons(modalEl);
    if (modalBtns.length > 0) {
      setGamepadFocus(modalBtns[0]);
    }
  }

  if (aPressed) {
    if (
      (gameState === "levelup" || gameState === "victory" || gameState === "gameover") &&
      isModalGuarded()
    ) {
      return;
    }
    const targetBtn = gpState.focusEl || getModalButtons(modalEl)[0];
    if (targetBtn) {
      targetBtn.click();
    }
  }
}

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

  if (x === 0 && y === 0 && gpState.connected) {
    x = gpState.moveX;
    y = gpState.moveY;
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
        "=== SING THEM UNDER BOT // BALANCE & REGRESSION TOOL (v1.5) ===",
        "All bot runs are sandbox-isolated and never modify localStorage or Compendium.",
        `Skills: "human_optimal" (200–250 ms human-like) | "superhuman" | "average" | "afk"`,
        `Builds: ${buildList}`,
        "",
        "Browser-friendly chunked regression test (non-blocking):",
        "  await survivorBot.regress(25)                      // full regression suite",
        '  await survivorBot.regress(10, { mode: "quick" })   // quick 10-seed build check',
        "",
        "Fast headless simulations (deterministic dt=1/60s + Mulberry32 PRNG):",
        '  survivorBot.benchmark(10, { build: "adaptive" })   // 10 seeds/profile: 0-meta, mid, max',
        '  survivorBot.runBatch({ runs: 10, meta: "none", build: "pulse_orbit" })',
        '  survivorBot.run({ seed: 1, meta: "none", skill: "human_optimal", build: "lightning_lance" })',
        "",
        "On-screen live bot + time scale:",
        '  survivorBot.startLive({ timeScale: 4, meta: "none", build: "shockwave_acid" })',
        "  survivorBot.setTimeScale(10)                       // change speed on the fly (1, 4, 10)",
        "  survivorBot.stopLive()                             // stop bot and restore 1x + real meta",
        "  survivorBot.status()                               // check live bot status",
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
      console.warn("Regression test is already running — awaiting current run.");
      return activeRegressionPromise;
    }

    const opts =
      seedsOrOptions && typeof seedsOrOptions === "object"
        ? { ...seedsOrOptions }
        : { seeds: seedsOrOptions, ...extraOptions };

    const seedCount = Math.max(1, Math.min(500, Math.floor(Number(opts.seeds) || 100)));
    let lastLoggedKey = "";

    console.info(
      `Starting chunked regression test (${seedCount} seeds, mode="${opts.mode || "core"}")...`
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
            `[Regression ${info.scenarioIndex}/${info.scenarioTotal}] ${info.scenarioId}: ${info.doneSeeds}/${info.totalSeeds} seeds`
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
    hideBadge = false,
    sandbox = true,
  } = {}) {
    liveBot = new SurvivorBot({ skill, build });
    liveBotActive = true;
    liveBotHideBadge = Boolean(hideBadge);

    let mods = null;
    if (metaPreset === "current") {
      mods = meta.getModifiers();
      liveBotMetaOverride = null;
      liveBotMetaLabel = "current-meta";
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
      `Live bot started: ${liveBotMetaLabel}, skill=${liveBot.skill}, build=${liveBot.build}, speed=${timeScale}x, sandbox=${sandboxRun}. Stop with survivorBot.stopLive().`
    );
    return this.status();
  },

  stopLive() {
    const was = stopLiveBot({ resetSpeed: true, restoreMeta: true });
    console.info(
      was
        ? "Live bot stopped (speed 1x, player meta restored)."
        : "Live bot was not running."
    );
    return this.status();
  },

  setTimeScale(scale = 1) {
    const next = setTimeScaleValue(scale);
    console.info(`Time scale set: ${next}x (fixed dt = 1/60 s).`);
    return next;
  },

  status() {
    return {
      liveBotActive,
      hideBadge: liveBotHideBadge,
      regressionRunning: Boolean(activeRegressionPromise),
      sandboxRun,
      compendiumSandbox: compendium.isSandbox(),
      timeScale,
      skill: liveBot.skill,
      build: liveBot.build,
      metaLabel: liveBotMetaLabel || "current-meta",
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
    console.info(`FPS counter: ${target ? "ON" : "OFF"}.`);
    return target;
  },
  perfSpikes() {
    if (perf.spikes.length === 0) {
      console.info("No >35 ms spikes recorded in this run.");
      return [];
    }
    console.table(perf.spikes);
    return perf.spikes;
  },
  triggerSurge() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    audio.unlock();
    player.surgeCooldown = 0;
    const res = sim.triggerVerseSurge();
    updateHud();
    console.info("Verse Surge:", res);
    return res;
  },
  surgeStatus() {
    const info = {
      cooldown: Math.round((player.surgeCooldown || 0) * 100) / 100,
      maxCooldown: player.surgeMaxCooldown,
      ready: player.canTriggerSurge(),
      runSurgesUsed: sim.runSurgesUsed,
      runSurgeProjectilesCleared: sim.runSurgeProjectilesCleared,
      doubleTapSurgeEnabled,
    };
    console.info("Verse Surge status:", info);
    return info;
  },
  gamepadStatus() {
    const info = {
      connected: gpState.connected,
      id: gpState.id,
      moveX: Math.round(gpState.moveX * 100) / 100,
      moveY: Math.round(gpState.moveY * 100) / 100,
      focusedButton: gpState.focusEl ? gpState.focusEl.id || gpState.focusEl.textContent.trim().slice(0, 32) : null,
    };
    console.info("Gamepad:", info);
    return info;
  },
  exportSave() {
    const code = storage.exportSaveCode();
    console.info(`Save code (${code.length} chars):`, code);
    return code;
  },
  importSave(code) {
    const res = applyImportedSaveCode(code);
    if (!res.ok) {
      console.warn("Save import failed:", res.error);
    } else {
      console.info("Save imported:", res.summary);
    }
    return res;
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
    console.info(`Max DPR set: ${next.maxDpr} (active ${grid.dpr}).`);
    return next.maxDpr;
  },
  setVfxQuality(quality = "overdrive") {
    const next = storage.updateSettings({ vfxQuality: quality });
    applySettings(next);
    console.info(`VFX quality set: "${next.vfxQuality}" ("low" | "high" | "overdrive").`);
    return next.vfxQuality;
  },
  setPostFx(enabled = true) {
    const next = storage.updateSettings({ postFx: Boolean(enabled) });
    applySettings(next);
    console.info(`Post-FX (Glow & Vignette): ${next.postFx ? "ON" : "OFF"}.`);
    return next.postFx;
  },
  setScanlines(enabled = false) {
    const next = storage.updateSettings({ scanlines: Boolean(enabled) });
    applySettings(next);
    console.info(`CRT Scanlines: ${next.scanlines ? "ON" : "OFF"}.`);
    return next.scanlines;
  },
  vfxStats() {
    const info = {
      ...particles.getVfxStats(),
      atlasGlyphs: grid.lastStats.atlasGlyphs,
      atlasPages: grid.lastStats.atlasPages,
      atlasMaxSlots: grid.lastStats.atlasMaxSlots,
    };
    console.info("VFX & Atlas:", info);
    return info;
  },
  triggerEvolutionBurst(evoId = "supernova") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    audio.unlock();
    const ramp = EVOLUTIONS[evoId]?.vfx?.evoScreenPulse || EVOLUTIONS[evoId]?.vfx?.ramp || "bismuth_prism";
    audio.playEvolution();
    particles.spawnEvolutionSpectacle(player.x, player.y, ramp);
    console.info(`Triggered evolution spectacle ("${evoId}", ramp="${ramp}").`);
  },
  triggerMultiKill(tier = 3) {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    particles.spawnMultiKillBurst(player.x, player.y, Math.max(1, Math.min(3, Math.floor(tier || 3))));
    console.info(`Triggered Multi-Kill Resonance tier ${tier}.`);
  },
  triggerBossDeathFx(rampId = "bismuth_prism") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    particles.spawnBossDeathSequence(player.x, player.y - 4, rampId);
    console.info(`Triggered Boss Death Supernova (ramp="${rampId}").`);
  },
  triggerStageSweep(rampId = "bismuth_prism") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    particles.spawnStageSweep(player.x, player.y, grid.cols, grid.rows, rampId);
    console.info(`Triggered Stage Sweep (ramp="${rampId}").`);
  },
  musicStatus() {
    const info = audio.getMusicStatus();
    console.info("Music:", info);
    return info;
  },
  setMusic(trackId = "act1_circuit", intensity = "action") {
    audio.unlock();
    audio.syncMusicState({ trackId, intensity, ducked: false, paused: false, immediate: true });
    return audio.getMusicStatus();
  },
  async pwaStatus() {
    const supported = "serviceWorker" in navigator;
    const reg = supported ? await navigator.serviceWorker.getRegistration() : null;
    const cacheKeys = "caches" in window ? await caches.keys() : [];
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    const info = {
      version: "v1.5",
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
    console.info("PWA cache and Service Worker cleared. Reload the page (F5).");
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
  songbookInfo() {
    const info = {
      summary: compendium.getSongbookSummary(),
      categories: compendium.getSongbookCategoryStats().map((c) => ({
        id: c.id,
        name: c.name,
        progress: `${c.discovered}/${c.total} (${c.pct}%)`,
      })),
    };
    console.info("Songbook:", info);
    return info;
  },
  unlockAllSongbook() {
    const sum = compendium.unlockAllSongbook();
    refreshMetaUiEverywhere();
    console.info(`Songbook Book I fully inscribed (${sum.discoveredCount}/${sum.totalCount}).`);
    return sum;
  },
  unlockAchievement(id = "surv_brink") {
    audio.unlock();
    const res = compendium.forceUnlock(id);
    if (!res.ok) {
      console.warn(
        `Achievement unlock failed (${res.reason}):`,
        id,
        "Examples:",
        compendium.achievements.slice(0, 6).map((a) => a.id)
      );
      return res;
    }
    enqueueAchievementToast(res.achievement);
    refreshMetaUiEverywhere();
    console.info(`Achievement unlocked (claim in Compendium): ${res.achievement.name} (+${res.achievement.rewardCredits} ¢).`);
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
    console.info(`Unlocked ${count} new achievements (total ${compendium.getSummary().unlockedCount}/${compendium.getSummary().totalCount}).`);
    return compendium.getSummary();
  },
  resetCompendium() {
    storage.resetCompendium();
    applyPlayerCosmetic();
    refreshMetaUiEverywhere();
    console.info("Achievement compendium and cosmetic glyphs reset.");
  },
  testAchToast() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") {
      startNewRun();
    }
    audio.unlock();
    enqueueAchievementToast(compendium.achievements[1]);
    updateHud();
    console.info("Live achievement toast + audio tested in HUD.");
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
    console.info(`Meta bonuses now: ${enabled ? "ON" : "OFF (0-meta challenge)"}.`);
    return enabled;
  },
  addCredits(amount = 200) {
    const next = meta.addCurrency(amount);
    refreshMetaUiEverywhere();
    console.info(`Added +${Math.max(0, Math.floor(amount))} ¢. New balance: ${next} ¢.`);
    return next;
  },
  setCredits(amount = 500) {
    const updated = storage.setMetaState({ currency: Math.max(0, Math.floor(amount)) });
    refreshMetaUiEverywhere();
    console.info(`Credit balance set: ${updated.currency} ¢.`);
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
    console.info("Meta progression:", info);
    return info;
  },
  setMeta(id = "might", level = 5) {
    if (!META_CONFIG.upgrades[id]) {
      console.warn("Unknown meta upgrade:", id, "Valid:", Object.keys(META_CONFIG.upgrades));
      return null;
    }
    const updated = meta.setUpgradeLevel(id, level);
    handleCompendiumUnlocks(compendium.onMetaChanged({ meta, refunded: false }));
    refreshMetaUiEverywhere();
    console.info(`Meta upgrade "${id}" set to level ${updated.upgrades[id] || 0}.`);
    return updated;
  },
  maxMeta() {
    const updated = meta.maxAll();
    handleCompendiumUnlocks(compendium.onMetaChanged({ meta, refunded: false }));
    refreshMetaUiEverywhere();
    console.info(
      `All 8 meta upgrades maxed (${meta.getTotalUpgradeLevels()}/${meta.getMaxTotalLevels()}).`,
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
    console.info(`Refunded +${res.refunded} ¢. Balance: ${res.currency} ¢.`);
    return res;
  },
  resetMeta(keepCurrency = false) {
    const updated = meta.resetAll(Boolean(keepCurrency));
    refreshMetaUiEverywhere();
    console.info(`Meta reset (balance: ${updated.currency} ¢).`);
    return updated;
  },
  killPlayer() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    player.hp = 0;
    triggerGameOver();
    console.info("Game Over triggered (test).");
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
    console.info("Current stage:", info);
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
    console.info(`Jumped to stage [${info.index}]: ${info.title} (${info.type}).`);
    return info;
  },
  spawnFormation(id = "ring") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    if (!WAVE_CONFIG.formations[id]) {
      console.warn("Unknown formation:", id, "Valid:", Object.keys(WAVE_CONFIG.formations));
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
    console.info(`Spawned formation "${id}" (${count} enemies).`);
    return count;
  },
  triggerVictory() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    audio.unlock();
    waves.completedTimeline = true;
    triggerVictoryModal(ENEMY_TYPES.boss_colossus.name);
    console.info("Victory modal opened (test).");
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
    console.info("Endless mode (∞) started.");
  },

  // --- Evoluutiot, viholliset & kenttäesineet ---
  prepEvolution(weaponId = "pulse") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const wpn = WEAPONS[weaponId];
    const evo = upgrades.getEvolutionForWeapon(weaponId);
    if (!wpn || !evo) {
      console.warn("Unknown weapon:", weaponId, "Valid:", Object.keys(WEAPONS));
      return;
    }
    delete upgrades.evolutions[weaponId];
    upgrades.weaponLevels[weaponId] = wpn.maxLevel;
    upgrades.passiveLevels[evo.passiveId] = Math.max(1, upgrades.passiveLevels[evo.passiveId] || 0);
    upgrades.syncPlayerAndWeapons(player, weapons);
    pickups.spawnChest(player.x + 3.2, player.y, "TEST BOSS");
    updateHud();
    console.info(`Ready! ${wpn.name} Lv 5 + ${evo.passiveId} Lv 1. Walk onto the golden ▣ chest.`);
  },
  spawnChest() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    pickups.spawnChest(player.x + 3.2, player.y, "TEST BOSS", particles);
  },
  spawnCoin(dist = 4.0) {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    pickups.spawnCreditCoin(player.x + dist, player.y, 1, particles);
    console.info("Spawned +1 ¢ credit coin nearby.");
  },
  spawnEnemy(typeId = "charger", count = 1) {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const base = ENEMY_TYPES[typeId];
    if (!base || base.isBoss) {
      const valid = Object.values(ENEMY_TYPES)
        .filter((t) => !t.isBoss)
        .map((t) => t.id);
      console.warn("Unknown regular enemy:", typeId, "Valid:", valid);
      return;
    }
    const n = Math.max(1, Math.min(25, Math.floor(count || 1)));
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2 + 0.3;
      const dist = 8.5 + (i % 3) * 1.4;
      enemies.spawnNearPlayer(player.x, player.y, typeId, dist, 1, angle, particles);
    }
    console.info(`Spawned ${n} × ${base.name} (${base.id}).`);
  },
  spawnBoss(bossId = "boss_warden") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const base = ENEMY_TYPES[bossId];
    if (!base || !base.isBoss) {
      const valid = Object.values(ENEMY_TYPES)
        .filter((t) => t.isBoss)
        .map((t) => t.id);
      console.warn("Unknown boss:", bossId, "Valid:", valid);
      return;
    }
    const boss = enemies.spawnNearPlayer(player.x, player.y, bossId, 11.5, 1, -Math.PI / 2, particles);
    updateHud();
    console.info(`Spawned boss: ${boss.name} (${boss.type}, HP ${boss.maxHp}).`);
  },
  clearEnemies() {
    waves.clearActiveBossTracking();
    enemies.list = [];
    enemies.projectiles = [];
    enemies.hazardRings = [];
    updateHud();
    console.info("Cleared enemies, projectiles, and hazard rings.");
  },
  evolveNow(evoId = "overload") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const evo = EVOLUTIONS[evoId];
    if (!evo) {
      console.warn("Unknown evolution:", evoId, "Valid:", Object.keys(EVOLUTIONS));
      return;
    }
    upgrades.weaponLevels[evo.baseWeaponId] = WEAPONS[evo.baseWeaponId].maxLevel;
    upgrades.passiveLevels[evo.passiveId] = Math.max(1, upgrades.passiveLevels[evo.passiveId] || 0);
    upgrades.evolutions[evo.baseWeaponId] = evo.id;
    upgrades.syncPlayerAndWeapons(player, weapons);
    handleCompendiumUnlocks(
      compendium.onUpgradeApplied({ choiceId: `evolution:${evo.id}`, upgrades, weapons })
    );
    storage.flush();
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
    storage.flush();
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
      console.warn("Unknown field item:", itemId, "Valid:", Object.keys(FIELD_ITEMS));
      return;
    }
    pickups.spawnFieldItem(player.x + dist, player.y, itemId, particles);
    console.info(`Spawned field item: ${FIELD_ITEMS[itemId].name} (${FIELD_ITEMS[itemId].icon})`);
  },
  spawnAllFieldItems() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const ids = Object.keys(FIELD_ITEMS);
    ids.forEach((id, idx) => {
      const a = (idx / ids.length) * Math.PI * 2;
      pickups.spawnFieldItem(player.x + Math.cos(a) * 5.0, player.y + Math.sin(a) * 5.0, id, particles);
    });
    console.info("Spawned all 4 field items around the player:", ids);
  },
  triggerFieldItem(itemId = "overdrive") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    if (!FIELD_ITEMS[itemId]) {
      console.warn("Unknown field item:", itemId, "Valid:", Object.keys(FIELD_ITEMS));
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
    console.info(`Scattered ${count} XP crystals on the field. Try Magnet Pulse (◉) now!`);
  },
};

// Alustus
buildSettingsOptionButtons();
buildBotStudioButtons();
applySettings(initialSettings);
applyMetaToCurrentRun();
applyPlayerCosmetic();
updateMenuStatsUi();
updateHud();
syncGameMusic(true);

let lastTime = performance.now();

function handleLiveBotUpgrades(chestOpened) {
  if (chestOpened) {
    const choices = upgrades.getChestChoices(3);
    const idx = liveBot.chooseUpgrade(choices, upgrades, player, "chest");
    if (choices[idx]) {
      upgrades.applyChoice(choices[idx].id, player, weapons, false);
      if (choices[idx].id.startsWith("evolution:")) {
        const evoId = choices[idx].id.slice("evolution:".length);
        const evoRamp =
          EVOLUTIONS[evoId]?.vfx?.evoScreenPulse ||
          EVOLUTIONS[evoId]?.vfx?.ramp ||
          "bismuth_prism";
        particles.spawnEvolutionSpectacle(player.x, player.y, evoRamp);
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

  // Automaattinen FPS-suoja Androidin massaparvissa (leikkaa pikkukipinöitä, säilyttää isot kohtaukset)
  if (gameState === "playing") {
    if (perf.avgFrameMs > 24.0) {
      particles.setPerfThrottle(0.45);
    } else if (perf.avgFrameMs > 18.5) {
      particles.setPerfThrottle(0.68);
    } else if (perf.avgFrameMs < 14.5) {
      particles.setPerfThrottle(1.0);
    }
  } else {
    particles.setPerfThrottle(1.0);
  }

  if (!perfOverlayEnabled || !perfOverlayEl) return;

  const g = grid.lastStats;
  const modeTag = g.renderMode === "atlas" ? `ATL:${g.atlasGlyphs}(${g.atlasPages}/8)` : "BATCH";
  const line1 = `${Math.round(perf.fps)} FPS │ ${perf.avgFrameMs.toFixed(1)}ms (pk ${perf.peakFrameMs.toFixed(1)}) │ S:${perf.avgSimMs.toFixed(1)} D:${perf.avgDrawMs.toFixed(1)}`;
  const line2 = `E:${enemies.list.length} P:${enemies.projectiles.length} PT:${particles.list.length} DC:${particles.activeDecalCount} │ C:${g.drawnCells} ${modeTag} dpr:${g.dpr.toFixed(1)}`;
  const sp = perf.lastSpike;
  const line3 = sp
    ? `\nSPK ${sp.ms.toFixed(0)}ms @${sp.at} │ S:${sp.simMs.toFixed(1)} D:${sp.drawMs.toFixed(1)} H:${sp.hudMs.toFixed(1)} IO:${sp.saveMs.toFixed(1)} O:${sp.otherMs.toFixed(1)} B:${sp.baked}`
    : "";
  const text = `${line1}\n${line2}${line3}`;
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
  pollGamepad(now);
  const rawFrameMs = Math.max(0, now - lastTime);
  const frameDt = Math.min(0.05, rawFrameMs / 1000);
  lastTime = now;

  let simMs = 0;
  let hudMs = 0;
  if (gameState === "playing") {
    const simT0 = performance.now();

    // Ilmoituspalkit kuluvat reaaliajassa, jotta ne pysyvät luettavina myös 4x/10x-nopeudella
    if (fieldNotice) {
      fieldNotice.timer -= frameDt;
      if (fieldNotice.timer <= 0) fieldNotice = null;
    }
    if (stageNotice) {
      stageNotice.timer -= frameDt;
      if (stageNotice.timer <= 0) stageNotice = stageNoticeQueue.shift() || null;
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

      const triggerSurge = !liveBotActive && surgeQueued;
      if (triggerSurge) surgeQueued = false;

      const tick = sim.step(FIXED_DT, move.x, move.y, grid.cols, grid.rows, triggerSurge);

      if (!sandboxRun) {
        handleCompendiumUnlocks(
          compendium.onTick({ dt: FIXED_DT, sim, tick })
        );
      }

      if (tick.waveEvents.length > 0) {
        consumeWaveEvents(tick.waveEvents);
        if (tick.waveEvents.some((ev) => ev.kind === "stage" || ev.kind === "boss_stage")) {
          scheduleBackgroundSave();
        }
      }
      if (tick.fieldNotices.length > 0) {
        const last = tick.fieldNotices[tick.fieldNotices.length - 1];
        showFieldNotice(last.text, last.color, last.duration, last.itemId);
      }
      if (tick.bossKilled || tick.coinsCollected > 0) {
        commitRunProgress({ deferSave: true });
        if (tick.bossKilled) {
          scheduleBackgroundSave();
        }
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
    const hudT0 = performance.now();
    updateHud();
    hudMs = performance.now() - hudT0;
  } else {
    simAccumulator = 0;
  }

  const atlasBefore = grid.atlasGlyphCount;
  const drawT0 = performance.now();
  const showingMenuBackdrop =
    gameState === "menu" ||
    gameState === "compendium" ||
    gameState === "meta" ||
    gameState === "botstudio" ||
    (gameState === "settings" && settingsReturnState === "menu");

  if (showingMenuBackdrop) {
    menuCamX += frameDt * 1.3;
    menuCamY += frameDt * 0.55;
    grid.setShake(0, 0);
    grid.setRimFlash(null, 0);
    grid.clear();
    grid.drawTerrain(menuCamX, menuCamY);
    grid.render();
  } else {
    const camX = player.x;
    const camY = player.y;
    const camFx =
      gameState === "playing"
        ? particles.consumeCameraFx(frameDt)
        : { shakeX: 0, shakeY: 0, rimColor: null, rimAlpha: 0 };

    grid.setShake(camFx.shakeX, camFx.shakeY);
    grid.setRimFlash(camFx.rimColor, camFx.rimAlpha);
    grid.clear();
    grid.drawTerrain(camX, camY, waves.getCurrentBiomeTint());
    pickups.draw(grid, camX, camY);
    particles.draw(grid, camX, camY);
    enemies.draw(grid, camX, camY);
    weapons.draw(grid, camX, camY, player.x, player.y);
    player.draw(grid, camX, camY);
    grid.render();
  }
  const drawMs = performance.now() - drawT0;
  const atlasBaked = grid.atlasGlyphCount - atlasBefore;

  if (
    gameState === "playing" &&
    sim.elapsedTime > 1.0 &&
    rawFrameMs >= 35 &&
    rawFrameMs < 1500
  ) {
    const otherMs = Math.max(0, rawFrameMs - (simMs + drawMs + hudMs));
    const spike = {
      at: formatTime(sim.elapsedTime),
      stage: (waves.stageIndex || 0) + 1,
      ms: Math.round(rawFrameMs * 10) / 10,
      simMs: Math.round(simMs * 10) / 10,
      drawMs: Math.round(drawMs * 10) / 10,
      hudMs: Math.round(hudMs * 10) / 10,
      saveMs: Math.round(perf.frameSaveMs * 10) / 10,
      otherMs: Math.round(otherMs * 10) / 10,
      baked: atlasBaked,
      enemies: enemies.list.length,
      particles: particles.list.length,
      audioVoices: audio.music.activeVoices + audio.activeSfxVoices,
    };
    perf.lastSpike = spike;
    perf.spikes.push(spike);
    if (perf.spikes.length > 25) perf.spikes.shift();
  }

  perf.frameSaveMs = 0;
  syncGameMusic(false);
  recordPerfFrame(now, rawFrameMs, simMs, drawMs);
  requestAnimationFrame(loop);
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (location.protocol !== "https:" && location.protocol !== "http:") return;

  const doRegister = () => {
    navigator.serviceWorker
      .register("./sw.js", { scope: "./" })
      .then((reg) => {
        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              console.info("Sing Them Under PWA: New version cached — activates on next launch.");
            }
          });
        });
      })
      .catch((err) => {
        console.warn("Service Worker registration failed:", err);
      });
  };

  if (document.readyState === "complete") {
    doRegister();
  } else {
    window.addEventListener("load", doRegister, { once: true });
  }
}

// ---------- 60 FPS MARKKINOINTIKAAPPAUSKOUKKU (?capture=1) ----------
const CAPTURE_MODE = new URLSearchParams(location.search).get("capture") === "1";
let captureGodMode = false;
let captureHidePause = true;

function renderCaptureFrame(dtForCam = FIXED_DT) {
  const showingMenuBackdrop =
    gameState === "menu" ||
    gameState === "compendium" ||
    gameState === "meta" ||
    gameState === "botstudio" ||
    (gameState === "settings" && settingsReturnState === "menu");

  if (showingMenuBackdrop) {
    menuCamX += dtForCam * 1.3;
    menuCamY += dtForCam * 0.55;
    grid.setShake(0, 0);
    grid.setRimFlash(null, 0);
    grid.clear();
    grid.drawTerrain(menuCamX, menuCamY);
    grid.render();
  } else {
    const camX = player.x;
    const camY = player.y;
    const camFx =
      gameState === "playing"
        ? particles.consumeCameraFx(dtForCam)
        : { shakeX: 0, shakeY: 0, rimColor: null, rimAlpha: 0 };
    grid.setShake(camFx.shakeX, camFx.shakeY);
    grid.setRimFlash(camFx.rimColor, camFx.rimAlpha);
    grid.clear();
    grid.drawTerrain(camX, camY, waves.getCurrentBiomeTint());
    pickups.draw(grid, camX, camY);
    particles.draw(grid, camX, camY);
    enemies.draw(grid, camX, camY);
    weapons.draw(grid, camX, camY, player.x, player.y);
    player.draw(grid, camX, camY);
    grid.render();
  }
}

function captureStepOnce(consumeCamFx) {
  if (gameState !== "playing") return { status: gameState };

  if (fieldNotice) {
    fieldNotice.timer -= FIXED_DT;
    if (fieldNotice.timer <= 0) fieldNotice = null;
  }
  if (stageNotice) {
    stageNotice.timer -= FIXED_DT;
    if (stageNotice.timer <= 0) stageNotice = stageNoticeQueue.shift() || null;
  }
  if (achNotice) {
    achNotice.timer -= FIXED_DT;
    if (achNotice.timer <= 0) {
      achNotice = null;
      pumpAchievementQueue();
    }
  }

  const move = liveBotActive
    ? liveBot.getMoveVector(sim, FIXED_DT, grid.cols, grid.rows)
    : getMoveVector();
  const tick = sim.step(FIXED_DT, move.x, move.y, grid.cols, grid.rows);

  if (captureGodMode && player.hp < 2) {
    player.hp = 2;
    tick.gameOver = false;
  }

  if (tick.waveEvents.length > 0) consumeWaveEvents(tick.waveEvents);
  if (tick.fieldNotices.length > 0) {
    const last = tick.fieldNotices[tick.fieldNotices.length - 1];
    showFieldNotice(last.text, last.color, last.duration, last.itemId);
  }
  if (tick.chestOpened || tick.levelUpReady) {
    handleLiveBotUpgrades(tick.chestOpened);
  }
  if (consumeCamFx) {
    particles.consumeCameraFx(FIXED_DT);
  }
  if (tick.victoryBossName) {
    triggerVictoryModal(tick.victoryBossName);
    return { status: "victory" };
  }
  if (tick.gameOver) {
    triggerGameOver();
    return { status: "gameover" };
  }
  return { status: "playing" };
}

function syncCaptureCleanHud() {
  if (captureHidePause && thumbPauseBtn) {
    thumbPauseBtn.classList.add("hidden");
    hudCache.thumbPauseVisible = false;
  }
  if (captureHidePause && thumbSurgeBtn) {
    thumbSurgeBtn.classList.add("hidden");
    hudCache.thumbSurgeVisible = false;
  }
}

if (CAPTURE_MODE) {
  window.survivorCapture = {
    configure({ vfxQuality = "overdrive", postFx = true, scanlines = false, zoomCols = 50, maxDpr = 2, hidePause = true } = {}) {
      captureHidePause = Boolean(hidePause);
      applySettings({
        ...storage.getSettings(),
        vfxQuality,
        postFx: Boolean(postFx),
        scanlines: Boolean(scanlines),
        zoomCols,
        maxDpr,
        showPerf: false,
        muted: true,
        musicMuted: true,
      });
      particles.setPerfThrottle(1.0);
      grid.resize();
      renderCaptureFrame(0);
      return this.getState();
    },

    startBotRun({ build = "pulse_orbit", skill = "superhuman", meta: metaPreset = "full", godMode = true } = {}) {
      captureGodMode = Boolean(godMode);
      window.survivorBot.startLive({
        timeScale: 1,
        meta: metaPreset,
        skill,
        build,
        hideBadge: true,
        sandbox: true,
      });
      sim.setAudio(null);
      particles.setPerfThrottle(1.0);
      updateHud();
      syncCaptureCleanHud();
      renderCaptureFrame(0);
      return this.getState();
    },

    fastForwardUntil({ stageIndex = 0, stageTimer = 0, maxSimSec = 90 } = {}) {
      const maxSteps = Math.max(1, Math.ceil(maxSimSec / FIXED_DT));
      let reason = "timeout";
      for (let i = 0; i < maxSteps; i++) {
        if (
          waves.stageIndex > stageIndex ||
          (waves.stageIndex === stageIndex && (waves.stageTimer || 0) >= stageTimer)
        ) {
          reason = "reached";
          break;
        }
        const res = captureStepOnce(true);
        if (res.status !== "playing") {
          reason = res.status;
          break;
        }
      }
      updateHud();
      syncCaptureCleanHud();
      renderCaptureFrame(0);
      return { reason, ...this.getState() };
    },

    stepAndRender(frames = 1) {
      const n = Math.max(1, Math.floor(frames));
      let lastStatus = gameState;
      for (let i = 0; i < n; i++) {
        const res = captureStepOnce(i < n - 1);
        lastStatus = res.status;
        if (res.status !== "playing") break;
      }
      updateHud();
      syncCaptureCleanHud();
      renderCaptureFrame(FIXED_DT);
      return { status: lastStatus, elapsedTime: sim.elapsedTime, stageIndex: waves.stageIndex || 0 };
    },

    renderOnly() {
      updateHud();
      syncCaptureCleanHud();
      renderCaptureFrame(0);
      return this.getState();
    },

    getState() {
      const boss = enemies.getActiveBoss();
      return {
        gameState,
        elapsedTime: sim.elapsedTime,
        stageIndex: waves.stageIndex || 0,
        stageTimer: waves.stageTimer || 0,
        level: upgrades.level,
        kills: weapons.kills,
        hp: player.hp,
        maxHp: player.maxHp,
        enemies: enemies.list.length,
        hasBoss: Boolean(boss),
        bossName: boss ? boss.name : null,
        evolutions: Object.values(upgrades.evolutions),
      };
    },
  };

  renderCaptureFrame(0);
} else {
  registerServiceWorker();
  requestAnimationFrame(loop);
}
