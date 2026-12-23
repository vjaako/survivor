import {
  GRID_CONFIG,
  INPUT_CONFIG,
  PLAYER_CONFIG,
  VERSE_SURGE_CONFIG,
  SINGERS,
  DEFAULT_SINGER_ID,
  getAvailableSingers,
  resolveSinger,
  DEFAULT_BOOK_MODE,
  getAvailableBookModes,
  resolveBookMode,
  RUNIC_SEALS,
  CHEST_CONFIG,
  SETTINGS_CONFIG,
  ENEMY_TYPES,
  WAVE_CONFIG,
  WEAPONS,
  PASSIVES,
  EVOLUTIONS,
  REFORGES,
  FIELD_ITEMS,
  META_CONFIG,
  MENU_PROGRESSION_CONFIG,
  getAvailableMenuSeals,
  BOOK_LORE,
  WORLD_BUILDING_CONFIG,
  BOSS_ARENA_CONFIG,
  DEATH_HINTS,
  IS_FULL_EDITION,
  DEMO_STORE_CONFIG,
  PALETTE,
} from "./config.js";
import { StorageManager } from "./storage.js";
import { MetaManager } from "./meta.js";
import { CompendiumManager } from "./compendium.js";
import { GridBuffer } from "./grid.js";
import { MenuArtCanvas } from "./menuArt.js";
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
const menuArtCanvasEl = document.getElementById("menu-art-canvas");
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
const thumbSurgeGlyphEl = document.getElementById("thumb-surge-glyph");
const thumbSurgeLabelEl = document.getElementById("thumb-surge-label");
const hudSurgeBadgeEl = document.getElementById("hud-surge-badge");
const hudSurgeFillEl = document.getElementById("hud-surge-fill");
const hudSurgeGlyphEl = document.getElementById("hud-surge-glyph");
const hudSurgeTextEl = document.getElementById("hud-surge-text");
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

// Aloitusvalikko & PREPARE-valintanakymä
const startMenuEl = document.getElementById("start-menu");
const menuEditionTagEl = document.getElementById("menu-edition-tag");
const menuVersionTagEl = document.getElementById("menu-version-tag");
const menuLogoGlyphEl = document.getElementById("menu-logo-glyph");
const menuTaglineEl = document.getElementById("menu-tagline");
const menuUnsealedBannerEl = document.getElementById("menu-unsealed-banner");
const menuSealGaugeEl = document.getElementById("menu-seal-gauge");
const menuSealLabelEl = document.getElementById("menu-seal-label");
const menuSealPipsEl = document.getElementById("menu-seal-pips");
const menuSealPctEl = document.getElementById("menu-seal-pct");
const menuSealBarFillEl = document.getElementById("menu-seal-bar-fill");
const menuSealHintEl = document.getElementById("menu-seal-hint");
const menuUtilRowEl = document.getElementById("menu-util-row");
const menuConfigBtn = document.getElementById("menu-config-btn");
const menuConfigSummaryEl = document.getElementById("menu-config-summary");
const menuConfigCtaEl = document.getElementById("menu-config-cta");
const menuFullBtn = document.getElementById("menu-full-btn");

const prepareModalEl = document.getElementById("prepare-modal");
const prepHeaderTagEl = document.getElementById("prep-header-tag");
const prepBalanceBarEl = document.getElementById("prep-balance-bar");
const prepSealsStripEl = document.getElementById("prep-seals-strip");
const prepSealsTextEl = document.getElementById("prep-seals-text");
const prepSealsEditBtn = document.getElementById("prep-seals-edit-btn");
const prepDemoStripEl = document.getElementById("prep-demo-strip");
const prepFullBtn = document.getElementById("prep-full-btn");
const prepFeedbackEl = document.getElementById("prep-feedback");
const prepStartBtn = document.getElementById("prep-start-btn");
const prepBackBtn = document.getElementById("prep-back-btn");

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
const menuQuitBtn = document.getElementById("menu-quit-btn");
const menuCampaignBoxEl = document.getElementById("menu-campaign-box");
const singerPickerEl = document.getElementById("singer-picker");
const singerHeadWpnEl = document.getElementById("singer-head-wpn");
const singerRowEl = document.getElementById("singer-row");
const singerInfoEl = document.getElementById("singer-info");
const singerStatsEl = document.getElementById("singer-stats");
const singerLoreEl = document.getElementById("singer-lore");
const bookPickerEl = document.getElementById("book-picker");
const bookHeadTagEl = document.getElementById("book-head-tag");
const bookRowEl = document.getElementById("book-row");
const bookDescEl = document.getElementById("book-desc");

// TUI-Saavutuskokoelma & The Songbook (#compendium-modal)
const compendiumModalEl = document.getElementById("compendium-modal");
const compBodyEl = compendiumModalEl ? compendiumModalEl.querySelector(".tui-body") : null;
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
const metaModeSwitchEl = document.getElementById("meta-mode-switch");
const metaTabUpgradesBtn = document.getElementById("meta-tab-upgrades");
const metaTabSealsBtn = document.getElementById("meta-tab-seals");
const metaUpgradesPaneEl = document.getElementById("meta-upgrades-pane");
const metaSealsPaneEl = document.getElementById("meta-seals-pane");
const metaSealsSummaryEl = document.getElementById("meta-seals-summary");
const metaSealsListEl = document.getElementById("meta-seals-list");
const metaSealsClearBtn = document.getElementById("meta-seals-clear-btn");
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
const pauseHeadingEl = document.getElementById("pause-heading");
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
const setDisplayGroupEl = document.getElementById("set-display-group");
const setFullscreenBtn = document.getElementById("set-fullscreen-btn");
const setSaveDirHintEl = document.getElementById("set-save-dir-hint");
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
const luRerollWrapEl = document.getElementById("lu-reroll-wrap");
const luRerollBtn = document.getElementById("lu-reroll-btn");

// Voitto / Loputon tila
const victoryModalEl = document.getElementById("victory-modal");
const vicWindowEl = document.getElementById("vic-window");
const vicHeadingEl = document.getElementById("vic-heading");
const vicBookTagEl = document.getElementById("vic-book-tag");
const vicSubtitleEl = document.getElementById("vic-subtitle");
const vicVerseEl = document.getElementById("vic-verse");
const vicRecordTagEl = document.getElementById("vic-record-tag");
const vicCreditsTagEl = document.getElementById("vic-credits-tag");
const vicUnsealedBannerEl = document.getElementById("vic-unsealed-banner");
const vicUnclaimedBannerEl = document.getElementById("vic-unclaimed-banner");
const vicCampaignBoxEl = document.getElementById("vic-campaign-box");
const vicTimeEl = document.getElementById("vic-time");
const vicLevelEl = document.getElementById("vic-level");
const vicKillsEl = document.getElementById("vic-kills");
const vicBossesEl = document.getElementById("vic-bosses");
const vicSilentThroatEl = document.getElementById("vic-silent-throat");
const vicDemoBoxEl = document.getElementById("vic-demo-box");
const vicDemoListEl = document.getElementById("vic-demo-list");
const vicDemoCarryEl = document.getElementById("vic-demo-carry");
const vicDemoStatusEl = document.getElementById("vic-demo-status");
const vicNearWrapEl = document.getElementById("vic-near-wrap");
const vicNearListEl = document.getElementById("vic-near-list");
const vicEndlessBtn = document.getElementById("vic-endless-btn");
const vicFullBtn = document.getElementById("vic-full-btn");
const vicRestartBtn = document.getElementById("vic-restart-btn");
const vicMenuBtn = document.getElementById("vic-menu-btn");

// Game Over
const gameOverEl = document.getElementById("game-over");
const goWindowEl = document.getElementById("go-window");
const goSubtitleEl = document.getElementById("go-subtitle");
const goRecordTagEl = document.getElementById("go-record-tag");
const goCreditsTagEl = document.getElementById("go-credits-tag");
const goUnsealedBannerEl = document.getElementById("go-unsealed-banner");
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
const menuArt = new MenuArtCanvas(menuArtCanvasEl);
const particles = new ParticleManager();
const audio = new AudioManager();
const sim = new GameSimulation({ particles, audio });
const { player, enemies, waves, weapons, pickups, upgrades } = sim;

const keys = new Set();
let pointerActive = false;
let activePointerId = null;
const pointerStart = { x: 0, y: 0 };
const pointerCurrent = { x: 0, y: 0 };
const moveVecOut = { x: 0, y: 0 };
const ZERO_CAM_FX = Object.freeze({ shakeX: 0, shakeY: 0, rimColor: null, rimAlpha: 0 });
let activeJoystickRadiusPx = INPUT_CONFIG.joystickRadiusPx;
let activeJoystickDeadzonePx = INPUT_CONFIG.joystickDeadzonePx;
let doubleTapSurgeEnabled = Boolean(SETTINGS_CONFIG.defaultDoubleTapSurge);
let surgeQueued = false;
let lastTapTime = 0;
let lastTapX = 0;
let lastTapY = 0;
let tapCandidate = null;
let inputMode =
  typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches
    ? "touch"
    : "pc";

// Pelitila: "menu" | "prepare" | "compendium" | "meta" | "playing" | "paused" | "settings" | "levelup" | "victory" | "gameover" | "echo_death"
let gameState = "menu";
let settingsReturnState = "menu";
let metaReturnState = "menu";
let upgradeModalMode = "levelup"; // "levelup" | "chest"
let selectedCompMode = "deeds"; // "deeds" | "songbook"
let selectedCompCategory = "survival";
let selectedSongbookCategory = "foes";
let selectedMetaTab = "upgrades"; // "upgrades" | "seals"

function getFinalTimelineBossName() {
  const tl = Array.isArray(WAVE_CONFIG.timeline) ? WAVE_CONFIG.timeline : [];
  const last = tl[tl.length - 1];
  if (last?.bossDisplayName) return last.bossDisplayName;
  if (last?.bossType === "boss_forge_twins") return "THE FORGE TWINS";
  return ENEMY_TYPES[last?.bossType || "boss_colossus"]?.name || ENEMY_TYPES.boss_colossus.name;
}

let currentChoices = [];
let currentChestInfo = null;
let lastVictoryBossName = getFinalTimelineBossName();
const WEAPON_IDS_LIST = Object.keys(WEAPONS);
const prevWpnLv = new Int16Array(WEAPON_IDS_LIST.length);
const prevWpnEvo = new Array(WEAPON_IDS_LIST.length).fill(null);
const prevWpnRef = new Array(WEAPON_IDS_LIST.length).fill(null);
let weaponHudDirty = true;
let perfOverlayEnabled = false;
const hudCache = {
  hp: "",
  hpNum: -1,
  maxHpNum: -1,
  lv: "",
  lvBeaten: null,
  time: "",
  timeSec: -1,
  timeBest: "",
  timeBestBeaten: null,
  timeEndless: null,
  timeBot: null,
  kills: "",
  killsNum: -1,
  xpVal: -1,
  xpMax: -1,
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
  hudSurgeVisible: null,
  surgeReady: null,
  surgeGlyph: "",
  surgeAccent: "",
  surgeLabel: "",
  surgeBadgeText: "",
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
let prepOverwriteArmed = false;
let prepOverwriteTimer = null;
let pendingMenuUnsealedRite = null;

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

// v1.9d-3: Diegeettiset vinkit & Easter egg -tilat (0-GC, erillään sim.rng:stä)
const stageVerseVisitCount = new Map();
const FORBIDDEN_STANZA_RESPONSES = {
  SAMPO: "ERR: ARTIFACT FRAGMENTED [3 PIECES MISSING]",
  JOUKAHAINEN: "ERR: SINKING DEPTH EXCEEDED",
  KALEVALA: "ERR: RUNO BUFFER OVERFLOW [50/50 STANZAS LOCKED]",
};
let eggGridSweep = null;
let metaVisitRefundCount = 0;
let metaIronTiresActive = false;
const pauseEggTimestamps = [];
let pauseTuningTimer = null;
let runoOverscrollCount = 0;
let runoRevealed = false;
let runoLastBumpAt = 0;
let runoTouchStartY = null;
let echoDeathState = null;

// Pomoareenan puhdas renderöintitila (v1.9d-4: 0-GC, erillään sim.rng:stä)
const BOSS_NAME_TO_ARENA_KEY = new Map();
for (const entry of Object.values(ENEMY_TYPES)) {
  if (!entry || !entry.isBoss) continue;
  const k = entry.bossArchetype || BOSS_ARENA_CONFIG.bossIdToKey[entry.id];
  if (k) {
    if (entry.name) BOSS_NAME_TO_ARENA_KEY.set(entry.name.toUpperCase(), k);
    if (entry.shortName) BOSS_NAME_TO_ARENA_KEY.set(entry.shortName.toUpperCase(), k);
  }
}
BOSS_NAME_TO_ARENA_KEY.set("THE FORGE TWINS", "forge_twin");

const bossArenaState = {
  active: false,
  key: null,
  mode: "idle", // "idle" | "warning" | "active" | "defeated"
  ax: 0,
  ay: 0,
  targetX: 0,
  targetY: 0,
  recenterPhase: "none", // "none" | "out" | "in"
  recenterTimer: 0,
  scale: 1,
  alpha: 0,
  defeatTimer: 0,
  animTime: 0,
  phase: 1,
  enraged: false,
};

function resetBossArenaState() {
  bossArenaState.active = false;
  bossArenaState.key = null;
  bossArenaState.mode = "idle";
  bossArenaState.ax = 0;
  bossArenaState.ay = 0;
  bossArenaState.targetX = 0;
  bossArenaState.targetY = 0;
  bossArenaState.recenterPhase = "none";
  bossArenaState.recenterTimer = 0;
  bossArenaState.scale = 1;
  bossArenaState.alpha = 0;
  bossArenaState.defeatTimer = 0;
  bossArenaState.animTime = 0;
  bossArenaState.phase = 1;
  bossArenaState.enraged = false;
}

function resolveWarningBossArenaKey(banner) {
  const stage = waves.getCurrentStage();
  if (stage && stage.bossType && BOSS_ARENA_CONFIG.bossIdToKey[stage.bossType]) {
    return BOSS_ARENA_CONFIG.bossIdToKey[stage.bossType];
  }
  if (banner && banner.bossName) {
    const mapped = BOSS_NAME_TO_ARENA_KEY.get(String(banner.bossName).toUpperCase());
    if (mapped) return mapped;
  }
  return "warden";
}

function updateBossArenaState(dt) {
  const s = bossArenaState;
  if (!BOSS_ARENA_CONFIG.enabled) {
    if (s.active) resetBossArenaState();
    return;
  }
  const safeDt = dt > 0 ? dt : 0;
  s.animTime += safeDt;

  let primaryBoss = null;
  let bossCount = 0;
  let bossSumX = 0;
  let bossSumY = 0;
  let anyEnraged = false;
  let sampoPhase = 1;
  const elist = enemies.list;
  for (let i = 0; i < elist.length; i++) {
    const e = elist[i];
    if (!e.isBoss) continue;
    if (!primaryBoss) primaryBoss = e;
    bossCount += 1;
    bossSumX += e.x;
    bossSumY += e.y;
    if (e.enraged) anyEnraged = true;
    if (e.bossArchetype === "sampo" && e.sampoPhase > sampoPhase) {
      sampoPhase = e.sampoPhase;
    }
  }

  // 1. Aktiivinen pomo
  if (primaryBoss) {
    const nextKey =
      primaryBoss.bossArchetype ||
      BOSS_ARENA_CONFIG.bossIdToKey[primaryBoss.type] ||
      "warden";
    const cfg = BOSS_ARENA_CONFIG.arenas[nextKey] || BOSS_ARENA_CONFIG.arenas.warden;
    const bossCx = bossSumX / bossCount;
    const bossCy = bossSumY / bossCount;
    const fightCx = (player.x + bossCx) * 0.5;
    const fightCy = (player.y + bossCy) * 0.5;
    const outSec = Math.max(0.05, BOSS_ARENA_CONFIG.recenterFadeOutSec || 0.35);
    const inSec = Math.max(0.05, BOSS_ARENA_CONFIG.recenterFadeInSec || 0.45);

    if (!s.active || s.key !== nextKey || s.mode === "defeated") {
      s.active = true;
      s.key = nextKey;
      s.mode = "active";
      s.scale = 1;
      if (cfg.anchor === "boss_follow") {
        s.ax = bossCx;
        s.ay = bossCy;
      } else if (cfg.anchor === "river_channel") {
        s.ax = player.x;
        s.ay = player.y;
      } else {
        s.ax = fightCx;
        s.ay = fightCy;
      }
      s.recenterPhase = "in";
      s.recenterTimer = inSec;
      s.alpha = 0.05;
    } else if (s.mode === "warning") {
      s.mode = "active";
      s.scale = 1;
      s.alpha = 1;
      s.recenterPhase = "none";
      s.recenterTimer = 0;
    }

    s.phase = sampoPhase;
    s.enraged = anyEnraged;

    if (cfg.anchor === "boss_follow") {
      const dx = bossCx - s.ax;
      const dy = bossCy - s.ay;
      const dist = Math.hypot(dx, dy);
      if (dist > 32) {
        s.ax = bossCx;
        s.ay = bossCy;
      } else if (dist > 0.01 && safeDt > 0) {
        const step = Math.min(dist, (BOSS_ARENA_CONFIG.bossFollowMaxSpeed || 3.5) * safeDt);
        s.ax += (dx / dist) * step;
        s.ay += (dy / dist) * step;
      }
      if (s.recenterPhase === "in") {
        s.recenterTimer -= safeDt;
        if (s.recenterTimer <= 0) {
          s.recenterPhase = "none";
          s.recenterTimer = 0;
          s.alpha = 1;
        } else {
          s.alpha = Math.max(0.05, Math.min(1, 1 - s.recenterTimer / inSec));
        }
      } else {
        s.alpha = 1;
      }
    } else if (cfg.anchor === "river_channel") {
      s.ax = player.x;
      const maxY = BOSS_ARENA_CONFIG.riverRecenterY || 14.0;
      if (s.recenterPhase === "none") {
        s.alpha = 1;
        if (Math.abs(player.y - s.ay) > maxY) {
          s.recenterPhase = "out";
          s.recenterTimer = outSec;
          s.targetY = player.y;
        }
      } else if (s.recenterPhase === "out") {
        s.recenterTimer -= safeDt;
        if (s.recenterTimer <= 0) {
          s.ay = player.y;
          s.recenterPhase = "in";
          s.recenterTimer = inSec;
          s.alpha = 0.05;
        } else {
          s.alpha = Math.max(0, s.recenterTimer / outSec);
        }
      } else if (s.recenterPhase === "in") {
        s.recenterTimer -= safeDt;
        if (s.recenterTimer <= 0) {
          s.recenterPhase = "none";
          s.recenterTimer = 0;
          s.alpha = 1;
        } else {
          s.alpha = Math.max(0.05, Math.min(1, 1 - s.recenterTimer / inSec));
        }
      }
    } else {
      // world_recenter: pysyy vakaana syöksyissä, uudelleenpiirtyy kun taistelu karkaa
      const maxDist = BOSS_ARENA_CONFIG.recenterDist || 22.0;
      if (s.recenterPhase === "none") {
        s.alpha = 1;
        const fdx = fightCx - s.ax;
        const fdy = fightCy - s.ay;
        if (fdx * fdx + fdy * fdy > maxDist * maxDist) {
          s.recenterPhase = "out";
          s.recenterTimer = outSec;
          s.targetX = fightCx;
          s.targetY = fightCy;
        }
      } else if (s.recenterPhase === "out") {
        s.recenterTimer -= safeDt;
        if (s.recenterTimer <= 0) {
          s.ax = fightCx;
          s.ay = fightCy;
          s.recenterPhase = "in";
          s.recenterTimer = inSec;
          s.alpha = 0.05;
        } else {
          s.alpha = Math.max(0, s.recenterTimer / outSec);
        }
      } else if (s.recenterPhase === "in") {
        s.recenterTimer -= safeDt;
        if (s.recenterTimer <= 0) {
          s.recenterPhase = "none";
          s.recenterTimer = 0;
          s.alpha = 1;
        } else {
          s.alpha = Math.max(0.05, Math.min(1, 1 - s.recenterTimer / inSec));
        }
      }
    }
    return;
  }

  // 2. Pomovaroitus (3.5 s): areena laajenee pelaajan ympärille
  if (waves.bossState === "warning") {
    const banner = waves.getBannerState(enemies);
    const warnKey = resolveWarningBossArenaKey(banner);
    if (!s.active || s.key !== warnKey || s.mode !== "warning") {
      s.active = true;
      s.key = warnKey;
      s.mode = "warning";
      s.ax = player.x;
      s.ay = player.y;
      s.recenterPhase = "none";
      s.recenterTimer = 0;
      s.phase = 1;
      s.enraged = false;
    } else if (safeDt > 0) {
      const follow = Math.min(1, safeDt * 1.5);
      s.ax += (player.x - s.ax) * follow;
      s.ay += (player.y - s.ay) * follow;
    }
    const warnDur = Math.max(0.1, WAVE_CONFIG.bossWarningDuration || 3.5);
    const timeLeft = Math.max(0, banner?.timeLeft ?? warnDur);
    const prog = Math.max(0, Math.min(1, 1 - timeLeft / warnDur));
    s.scale = 0.35 + 0.65 * prog;
    s.alpha = Math.min(1, 0.25 + 0.75 * prog);
    return;
  }

  // 3. Pomo kaadettu -> liukeneminen takaisin Act-maastoon (2.2 s)
  if (s.active) {
    if (s.mode === "active") {
      s.mode = "defeated";
      s.defeatTimer = Math.max(0.1, BOSS_ARENA_CONFIG.defeatFadeSec || 2.2);
      s.recenterPhase = "none";
      s.recenterTimer = 0;
      s.scale = 1;
      s.alpha = 1;
    } else if (s.mode === "warning") {
      resetBossArenaState();
    } else if (s.mode === "defeated") {
      s.defeatTimer -= safeDt;
      if (s.defeatTimer <= 0) {
        resetBossArenaState();
      } else {
        s.alpha = Math.max(0, s.defeatTimer / Math.max(0.1, BOSS_ARENA_CONFIG.defeatFadeSec || 2.2));
      }
    }
  }
}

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
let runSealBrokenThisRun = false;
let runUnsealedRite = null;
let runResonanceEarned = 0;
let runSavedResonance = 0;

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(total / 60)).padStart(2, "0");
  const secs = String(total % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function cleanUiSep(text) {
  return typeof text === "string" ? text.replace(/\s*\/\/\s*/g, " · ") : text;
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
    startBtn.className = hasSave ? "menu-subtle-link" : "kal-btn kal-gold";
    startBtn.textContent = hasSave ? "NEW RUN" : "START RUN";
    startBtn.classList.remove("confirm-armed");
  }
  if (menuFeedbackEl) {
    menuFeedbackEl.textContent = "";
  }
}

function resetPrepOverwriteArm() {
  if (prepOverwriteTimer !== null) {
    clearTimeout(prepOverwriteTimer);
    prepOverwriteTimer = null;
  }
  prepOverwriteArmed = false;
  const hasSave = storage.hasSavedRun();
  if (prepStartBtn) {
    prepStartBtn.textContent = hasSave ? "▸ [ENTER] NEW RUN" : "▸ [ENTER] START RUN";
    prepStartBtn.classList.remove("confirm-armed");
  }
  if (prepFeedbackEl) {
    prepFeedbackEl.textContent = "";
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
      startBtn.textContent = "OVERWRITE SAVED RUN?";
      startBtn.classList.add("confirm-armed");
    }
    if (menuFeedbackEl) {
      menuFeedbackEl.textContent = "Press again to discard saved run.";
    }
    audio.playUiClick();
    menuOverwriteTimer = setTimeout(() => {
      resetMenuOverwriteArm();
    }, PAUSE_CONFIRM_MS);
    return;
  }
  startNewRun();
}

function handlePrepStartClick() {
  audio.unlock();
  if (storage.hasSavedRun()) {
    if (prepOverwriteArmed) {
      resetPrepOverwriteArm();
      startNewRun();
      return;
    }
    resetPrepOverwriteArm();
    prepOverwriteArmed = true;
    if (prepStartBtn) {
      prepStartBtn.textContent = "▲ CONFIRM OVERWRITE?";
      prepStartBtn.classList.add("confirm-armed");
    }
    if (prepFeedbackEl) {
      prepFeedbackEl.textContent = "▲ Press again within 3.5s to discard saved run and launch.";
    }
    audio.playUiClick();
    prepOverwriteTimer = setTimeout(() => {
      resetPrepOverwriteArm();
    }, PAUSE_CONFIRM_MS);
    return;
  }
  startNewRun();
}

function renderUnsealedBanner(el, rite, { allowDismiss = false } = {}) {
  if (!el) return;
  if (!rite) {
    el.classList.remove("visible");
    el.innerHTML = "";
    return;
  }
  const dismissHtml = allowDismiss ? `<span class="unsealed-dismiss">[TAP / ESC]</span>` : "";
  el.innerHTML = `
    <div class="unsealed-kicker">
      <span>❖ SEAL ${rite.roman} BROKEN · RITE UNSEALED</span>
      ${dismissHtml}
    </div>
    <div class="unsealed-title">${rite.icon || "✦"} ${rite.revealTitle} · ${rite.revealLabel}</div>
    <div class="unsealed-desc">${rite.revealDesc}</div>
  `;
  el.classList.add("visible");
}

function getSealIndexForRite(rite) {
  if (!rite) return 0;
  const seals = getAvailableMenuSeals();
  const idx = seals.findIndex((s) => s.id === rite.id);
  return idx >= 0 ? idx : 0;
}

function dismissMenuUnsealedBanner() {
  if (!pendingMenuUnsealedRite) return;
  pendingMenuUnsealedRite = null;
  renderUnsealedBanner(menuUnsealedBannerEl, null);
}

function openPrepareModal() {
  if (!prepareModalEl) return;
  clearInputs();
  dismissMenuUnsealedBanner();
  hideAllModals();
  updateMenuStatsUi();
  resetPrepOverwriteArm();
  prepareModalEl.classList.add("visible");
  gameState = "prepare";
  updateThumbPauseUi();
}

function closePrepareModal() {
  if (gameState !== "prepare") return;
  resetPrepOverwriteArm();
  prepareModalEl.classList.remove("visible");
  updateMenuStatsUi();
  startMenuEl.classList.add("visible");
  gameState = "menu";
  updateThumbPauseUi();
  audio.playUiClick("back");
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
      bossName: lastVictoryBossName || getFinalTimelineBossName(),
    };
  }

  const stageInfo = waves.getStageSummary();
  const activeSinger = sim.getSinger();
  const activeBook = sim.getBookMode();
  const savedOk = storage.saveActiveRun({
    summary: {
      singerId: activeSinger.id,
      singerName: activeSinger.shortName || activeSinger.name.toUpperCase(),
      bookMode: activeBook.id,
      bookLabel: activeBook.shortLabel,
      sealsCount: (sim.sealModifiers?.seals || []).length,
      elapsedTime: sim.elapsedTime,
      level: upgrades.level,
      stageIndex: stageInfo.index,
      stageTotal: (stageInfo.endStageIndex ?? stageInfo.total - 1) + 1,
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
      runSealBrokenThisRun,
      runUnsealedRiteId: runUnsealedRite?.id || null,
      runResonanceEarned,
      runSavedResonance,
    },
    pendingModal,
  });
  perf.frameSaveMs += performance.now() - saveT0;
  return savedOk;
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
  pendingMenuUnsealedRite = null;
  clearInputs();
  resetMenuOverwriteArm();

  upgradeModalMode = "levelup";
  currentChoices = [];
  currentChestInfo = null;
  weaponHudDirty = true;
  hudCache.hp = "";
  hudCache.hpNum = -1;
  hudCache.maxHpNum = -1;
  hudCache.killsNum = -1;
  hudCache.timeSec = -1;
  hudCache.xpVal = -1;
  hudCache.xpMax = -1;
  fieldNotice = null;
  stageNotice = null;
  stageNoticeQueue.length = 0;
  achNotice = null;
  achNoticeQueue.length = 0;
  pauseEggTimestamps.length = 0;
  echoDeathState = null;
  resetBossArenaState();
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
  runSealBrokenThisRun = Boolean(mt.runSealBrokenThisRun);
  runUnsealedRite = mt.runUnsealedRiteId
    ? (MENU_PROGRESSION_CONFIG.seals || []).find((s) => s.id === mt.runUnsealedRiteId) || null
    : null;
  runResonanceEarned = Math.max(0, Number(mt.runResonanceEarned) || 0);
  runSavedResonance = Math.max(0, Math.floor(Number(mt.runSavedResonance) || 0));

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
    triggerVictoryModal(pending.bossName || getFinalTimelineBossName(), { fromRestore: true });
  } else {
    gameState = "playing";
    openPauseMenu({ skipSave: true });
  }

  syncGameMusic(true);
  audio.playUiClick("confirm");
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
      book: s.book || 1,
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

  const bookMetaMap = new Map(
    (BOOK_LORE.books || []).map((b) => [b.book, b])
  );
  const books = [];
  for (const st of stages) {
    let grp = books.find((b) => b.book === st.book);
    if (!grp) {
      const metaBook = bookMetaMap.get(st.book);
      grp = {
        book: st.book,
        shortTitle: metaBook?.shortTitle || `BOOK ${st.book}`,
        title: metaBook?.title || `BOOK ${st.book}`,
        startIndex: st.index,
        endIndex: st.index,
        startRatio: st.startSec / safeTotal,
        endRatio: st.endRatio,
        stages: [],
      };
      books.push(grp);
    }
    grp.endIndex = st.index;
    grp.endRatio = st.endRatio;
    grp.stages.push(st);
  }

  cachedCampaignLayout = {
    stages,
    books,
    bossStages: stages.filter((s) => s.isBoss),
    totalDuration: safeTotal,
  };
  return cachedCampaignLayout;
}

function getRunCampaignSpan() {
  const layout = getCampaignLayout();
  const lastIdx = Math.max(0, layout.stages.length - 1);
  const startIdx = Math.max(0, Math.min(lastIdx, waves.startStageIndex || 0));
  const endIdx = Math.max(startIdx, Math.min(lastIdx, waves.endStageIndex ?? lastIdx));
  const startSec = layout.stages[startIdx]?.startSec || 0;
  const endSec = layout.stages[endIdx]?.endSec || layout.totalDuration;
  return {
    layout,
    startIdx,
    endIdx,
    startSec,
    endSec,
    duration: Math.max(1, endSec - startSec),
    stages: layout.stages.slice(startIdx, endIdx + 1),
  };
}

function getRunCampaignRatio() {
  const span = getRunCampaignSpan();
  if (waves.completedTimeline || waves.endlessMode) return 1;
  const idx = Math.max(span.startIdx, Math.min(span.endIdx, waves.stageIndex || span.startIdx));
  const cur = span.layout.stages[idx];
  if (!cur) return 0;
  const maxFrac = cur.isBoss ? 0.94 : 1.0;
  const stageFrac = Math.max(0, Math.min(maxFrac, (waves.stageTimer || 0) / cur.duration));
  return Math.max(0, Math.min(1, (cur.startSec - span.startSec + cur.duration * stageFrac) / span.duration));
}

function getBestCampaignRatio(bestTime, bestTimelineCleared) {
  if (bestTimelineCleared) return 1;
  const layout = getCampaignLayout();
  if (!bestTime || bestTime <= 0) return 0;
  return Math.max(0, Math.min(1, bestTime / layout.totalDuration));
}

function buildCampaignRowsHtml(layout, getSegClasses, getBookState) {
  if (layout.books.length <= 1) {
    const segHtml = layout.stages
      .map((st) => `<div class="${getSegClasses(st).join(" ")}">${st.shortLabel}</div>`)
      .join("");
    return `<div class="campaign-segs" style="grid-template-columns:repeat(${layout.stages.length}, minmax(0, 1fr))">${segHtml}</div>`;
  }

  const rowsHtml = layout.books
    .map((bk) => {
      const state = getBookState(bk);
      const segHtml = bk.stages
        .map((st) => `<div class="${getSegClasses(st).join(" ")}">${st.shortLabel}</div>`)
        .join("");
      return `
        <div class="campaign-book-row">
          <div class="campaign-book-head${state.cls ? ` ${state.cls}` : ""}">
            <span>${cleanUiSep(bk.title)}</span>
            <span>${state.label}</span>
          </div>
          <div class="campaign-segs" style="grid-template-columns:repeat(${bk.stages.length}, minmax(0, 1fr))">${segHtml}</div>
        </div>
      `;
    })
    .join("");
  return `<div class="campaign-books">${rowsHtml}</div>`;
}

function renderCampaignBox(containerEl, mode = "menu") {
  if (!containerEl) return;
  const layout = getCampaignLayout();
  const totalStages = layout.stages.length;
  if (totalStages === 0) return;

  const stats = storage.getStats();
  const isMenu = mode === "menu";
  const multiBook = layout.books.length > 1;
  const bossTotal = layout.bossStages.length;

  let titleText = "";
  let titleCleared = false;
  let targetText = "";
  let targetBeaten = false;
  let footLeft = "";
  let footRight = "";

  const currentIdx = Math.max(0, Math.min(totalStages - 1, waves.stageIndex || 0));
  const currentBook = layout.stages[currentIdx]?.book || 1;
  const currentCleared = Boolean(waves.completedTimeline || waves.endlessMode);

  if (isMenu) {
    const hasRuns = stats.bestTime > 0 || stats.bestStageIndex >= 0;
    const bestIdx = Math.max(-1, Math.min(totalStages - 1, stats.bestStageIndex ?? -1));
    const bestBook = bestIdx >= 0 ? layout.stages[bestIdx]?.book || 1 : 1;
    const bestPct = stats.bestTimelineCleared
      ? 100
      : Math.round(getBestCampaignRatio(stats.bestTime, false) * 100);

    const booksSpanLabel =
      layout.books.length >= 3 ? "BOOKS I–III" : multiBook ? "BOOKS I–II" : "TIMELINE";
    titleCleared = Boolean(stats.bestTimelineCleared);
    titleText = stats.bestTimelineCleared
      ? `★ ${booksSpanLabel} CLEARED (${totalStages}/${totalStages})`
      : hasRuns
        ? `CAMPAIGN BEST · ${multiBook ? `B${bestBook} ` : ""}STAGE ${bestIdx + 1}/${totalStages} (${bestPct}%)`
        : `CAMPAIGN · 0/${totalStages} STAGES`;

    targetText = hasRuns
      ? `GOAL: ${formatTime(stats.bestTime)} • LV ${stats.highestLevel}`
      : `CONTENT: ${formatTime(layout.totalDuration)} • ${bossTotal} BOSSES`;
    targetBeaten = Boolean(stats.bestTimelineCleared);

    footLeft = `${totalStages} STAGES (${formatTime(layout.totalDuration)}) • ${bossTotal} BOSSES`;
    footRight = stats.bestTimelineCleared
      ? `<strong>∞ ENDLESS UNLOCKED</strong>`
      : hasRuns
        ? `BEAT <strong>${formatTime(stats.bestTime)}</strong> &amp; <strong>LV ${stats.highestLevel}</strong>`
        : `START TO SET RECORD`;

    const bodyHtml = buildCampaignRowsHtml(
      layout,
      (st) => {
        const cls = ["camp-seg"];
        if (st.isBoss) cls.push("boss");
        if (stats.bestTimelineCleared) {
          cls.push("cleared");
        } else if (bestIdx >= 0) {
          if (st.index < bestIdx) cls.push("reached");
          else if (st.index === bestIdx) cls.push("current", "best-edge");
        }
        return cls;
      },
      (bk) => {
        if (stats.bestTimelineCleared || bestIdx > bk.endIndex) {
          return { cls: "cleared", label: "★ CLEARED" };
        }
        if (bestIdx >= bk.startIndex && bestIdx <= bk.endIndex) {
          return { cls: "active", label: `BEST V${bestIdx + 1}` };
        }
        return { cls: "", label: `V${bk.startIndex + 1}–V${bk.endIndex + 1}` };
      }
    );

    containerEl.innerHTML = `
      <div class="campaign-head">
        <span class="campaign-title${titleCleared ? " cleared" : ""}">${titleText}</span>
        <span class="campaign-target${targetBeaten ? " beaten" : ""}">${targetText}</span>
      </div>
      ${bodyHtml}
      <div class="campaign-foot">
        <span>${footLeft}</span>
        <span>${footRight}</span>
      </div>
    `;
    return;
  }

  // Run-tila (Pause, Victory, Game Over): vertaa nykyistä rundia rundin alun ennätyksiin
  const span = getRunCampaignSpan();
  const activeBookMode = sim.getBookMode();
  const isSingleBookRun = activeBookMode.id !== "full" && layout.books.length > 1;
  const displayEndStage = span.endIdx + 1;
  const runPct = Math.round(getRunCampaignRatio() * 100);
  const beatTime = runBaselineBestTime > 0 && sim.elapsedTime > runBaselineBestTime;
  const beatLevel = runBaselineBestLevel > 1 && upgrades.level > runBaselineBestLevel;
  const baseIdx = Math.max(-1, Math.min(totalStages - 1, runBaselineBestStageIndex));

  const booksSpanLabelRun = isSingleBookRun
    ? activeBookMode.shortLabel
    : layout.books.length >= 3
      ? "BOOKS I–III"
      : multiBook
        ? "BOOKS I–II"
        : "TIMELINE";
  titleCleared = currentCleared;
  titleText = currentCleared
    ? `★ ${booksSpanLabelRun} CLEARED (100%)${waves.endlessMode ? " • ∞" : ""}`
    : `${multiBook ? `BOOK ${currentBook}` : "PROGRESS"} · STAGE ${currentIdx + 1}/${displayEndStage} (${runPct}%)`;

  if (runBaselineBestTime > 0) {
    targetText = beatTime
      ? `★ NEW TIME (${formatTime(sim.elapsedTime)} > ${formatTime(runBaselineBestTime)})`
      : `BEST: ${formatTime(runBaselineBestTime)} • LV ${runBaselineBestLevel}`;
    targetBeaten = beatTime || beatLevel;
  } else {
    targetText = `FIRST RECORD RUN`;
    targetBeaten = true;
  }

  footLeft = `TIME ${formatTime(sim.elapsedTime)} / ${formatTime(span.duration)}`;
  footRight = beatLevel
    ? `<strong>★ NEW LV ${upgrades.level}</strong> (PREV ${runBaselineBestLevel})`
    : `LV ${upgrades.level} / BEST <strong>LV ${Math.max(runBaselineBestLevel, upgrades.level)}</strong>`;

  const bodyHtml = buildCampaignRowsHtml(
    layout,
    (st) => {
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
      return cls;
    },
    (bk) => {
      if (currentCleared || currentIdx > bk.endIndex) {
        return { cls: "cleared", label: "★ CLEARED" };
      }
      if (currentIdx >= bk.startIndex && currentIdx <= bk.endIndex) {
        return { cls: "active", label: `ACTIVE • V${currentIdx + 1}` };
      }
      return { cls: "", label: `V${bk.startIndex + 1}–V${bk.endIndex + 1}` };
    }
  );

  containerEl.innerHTML = `
    <div class="campaign-head">
      <span class="campaign-title${titleCleared ? " cleared" : ""}">${titleText}</span>
      <span class="campaign-target${targetBeaten ? " beaten" : ""}">${targetText}</span>
    </div>
    ${bodyHtml}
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
    return `TEST RUN (SANDBOX) · +${earned} ${sym} (NOT SAVED)`;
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
  syncMenuArtState();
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
  menuArt.setMaxDpr(settings.maxDpr ?? 2);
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
    text: `★ DEED COMPLETE · ${ach.name} (${rewardPart.trim() || "REWARD"} — CLAIM IN COMPENDIUM)`,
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

  const near = compendium.getNearCompletion(2);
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
  hudMuteBtn.textContent = allMuted ? "×" : "♪";
  hudMuteBtn.classList.toggle("muted", allMuted);
}

function getCurrentWorldAct() {
  if (waves.endlessMode) {
    const maxAct = IS_FULL_EDITION ? 9 : 3;
    const w = Math.max(0, (waves.endlessWave || 1) - 1);
    return (w % maxAct) + 1;
  }
  const curStage = waves.getCurrentStage();
  const mapped =
    curStage?.trackId && WORLD_BUILDING_CONFIG.trackToAct
      ? WORLD_BUILDING_CONFIG.trackToAct[curStage.trackId]
      : 0;
  if (mapped >= 1 && mapped <= 9) return mapped;
  const idx = waves.stageIndex || 0;
  if (idx < 4) return 1;
  if (idx < 8) return 2;
  if (idx < 11) return 3;
  if (idx < 15) return 4;
  if (idx < 19) return 5;
  if (idx < 22) return 6;
  if (idx < 26) return 7;
  if (idx < 30) return 8;
  return 9;
}

function getCurrentVisualBook() {
  if (waves.endlessMode) return IS_FULL_EDITION ? 3 : 1;
  const curStage = waves.getCurrentStage();
  if (curStage && Number(curStage.book) >= 1) return Number(curStage.book);
  const idx = waves.stageIndex || 0;
  return idx >= 22 ? 3 : idx >= 11 ? 2 : 1;
}

let lastMusicTrackId = "";
let lastMusicIntensity = "";
let lastMusicDucked = null;
let lastMusicPaused = null;
function syncGameMusic(immediate = false) {
  const inMenu =
    gameState === "menu" ||
    gameState === "prepare" ||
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
    if (gameState === "gameover" || gameState === "victory" || gameState === "echo_death") {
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
      gameState === "echo_death" ||
      (gameState === "settings" && settingsReturnState === "paused");
    paused = liveBotActive && timeScale >= 4;
  }

  if (
    !immediate &&
    trackId === lastMusicTrackId &&
    intensity === lastMusicIntensity &&
    ducked === lastMusicDucked &&
    paused === lastMusicPaused
  ) {
    return;
  }
  lastMusicTrackId = trackId;
  lastMusicIntensity = intensity;
  lastMusicDucked = ducked;
  lastMusicPaused = paused;

  audio.syncMusicState({
    trackId,
    intensity,
    ducked,
    paused,
    immediate,
  });
}

function setInputMode(mode) {
  const next = mode === "touch" ? "touch" : "pc";
  if (inputMode === next) return;
  inputMode = next;
  updateThumbPauseUi();
  syncHudSafeTopRows();
}

function syncHudSafeTopRows() {
  if (!hudWrapEl || hudWrapEl.classList.contains("hidden")) {
    grid.hudTopRows = 3;
    return;
  }
  const rows = Math.max(1, grid.rows || 30);
  const viewH = canvas.clientHeight || window.innerHeight || 600;
  const cellH = Math.max(8, viewH / rows);
  const hudPx = hudWrapEl.offsetHeight || 0;
  const maxSafe = Math.max(3, Math.floor(rows * 0.35));
  grid.hudTopRows = Math.max(3, Math.min(maxSafe, Math.ceil(hudPx / cellH) + 1));
}

function queueVerseSurge() {
  if (gameState !== "playing" || liveBotActive) return;
  surgeQueued = true;
}

function updateThumbSurgeUi() {
  const canShowSurge = gameState === "playing" && !liveBotActive;
  const showTouchSurge = canShowSurge && inputMode === "touch";
  const showHudSurge = canShowSurge && inputMode !== "touch";

  if (thumbSurgeBtn && hudCache.thumbSurgeVisible !== showTouchSurge) {
    hudCache.thumbSurgeVisible = showTouchSurge;
    thumbSurgeBtn.classList.toggle("hidden", !showTouchSurge);
  }
  if (hudSurgeBadgeEl && hudCache.hudSurgeVisible !== showHudSurge) {
    hudCache.hudSurgeVisible = showHudSurge;
    hudSurgeBadgeEl.classList.toggle("hidden", !showHudSurge);
  }
  if (!canShowSurge) return;

  const surgeCfg = sim.getSinger().surge || VERSE_SURGE_CONFIG;
  const glyphStr = surgeCfg.icon || "♪";
  const accentStr = surgeCfg.color || "#5eead4";
  const cd = Math.max(0, player.surgeCooldown || 0);
  const maxCd = Math.max(0.1, player.surgeMaxCooldown || surgeCfg.cooldown || VERSE_SURGE_CONFIG.cooldown);
  const ready = cd <= 0;
  const fillStr = ready ? "100%" : quantizeWidth(1 - cd / maxCd);
  const shortLbl = surgeCfg.shortLabel || "SURGE";
  const labelStr = ready ? shortLbl : cd.toFixed(1) + "s";
  const keyHint = gpState.connected ? "[A]" : "[SPC]";
  const badgeTextStr = ready ? `${shortLbl} ${keyHint}` : `${shortLbl} ${cd.toFixed(1)}s`;

  if (hudCache.surgeGlyph !== glyphStr) {
    hudCache.surgeGlyph = glyphStr;
    if (thumbSurgeGlyphEl) thumbSurgeGlyphEl.textContent = glyphStr;
    if (hudSurgeGlyphEl) hudSurgeGlyphEl.textContent = glyphStr;
    if (thumbSurgeBtn) thumbSurgeBtn.setAttribute("aria-label", surgeCfg.name || "Verse Surge");
  }
  if (hudCache.surgeAccent !== accentStr) {
    hudCache.surgeAccent = accentStr;
    if (thumbSurgeBtn) thumbSurgeBtn.style.setProperty("--surge-accent", accentStr);
    if (hudSurgeBadgeEl) hudSurgeBadgeEl.style.setProperty("--surge-accent", accentStr);
  }
  if (hudCache.surgeReady !== ready) {
    hudCache.surgeReady = ready;
    if (thumbSurgeBtn) {
      thumbSurgeBtn.classList.toggle("ready", ready);
      thumbSurgeBtn.classList.toggle("charging", !ready);
    }
    if (hudSurgeBadgeEl) {
      hudSurgeBadgeEl.classList.toggle("ready", ready);
      hudSurgeBadgeEl.classList.toggle("charging", !ready);
    }
  }
  if (hudCache.surgeFill !== fillStr) {
    hudCache.surgeFill = fillStr;
    if (thumbSurgeFillEl) thumbSurgeFillEl.style.height = fillStr;
    if (hudSurgeFillEl) hudSurgeFillEl.style.width = fillStr;
  }
  if (hudCache.surgeLabel !== labelStr && thumbSurgeLabelEl) {
    hudCache.surgeLabel = labelStr;
    thumbSurgeLabelEl.textContent = labelStr;
  }
  if (hudCache.surgeBadgeText !== badgeTextStr && hudSurgeTextEl) {
    hudCache.surgeBadgeText = badgeTextStr;
    hudSurgeTextEl.textContent = badgeTextStr;
  }
}

function updateThumbPauseUi() {
  const showPause = (gameState === "playing" || gameState === "paused") && inputMode === "touch";
  if (hudCache.thumbPauseVisible !== showPause) {
    hudCache.thumbPauseVisible = showPause;
    thumbPauseBtn.classList.toggle("hidden", !showPause);
  }
  updateThumbSurgeUi();
}

function getEffectiveSelectedSinger() {
  if (!storage.isMenuUnlocked("singers")) return DEFAULT_SINGER_ID;
  const saved = storage.getSelectedSinger();
  return compendium.isSingerUnlocked(saved) ? saved : DEFAULT_SINGER_ID;
}

function getEffectiveSelectedBook() {
  if (!storage.isMenuUnlocked("books")) return DEFAULT_BOOK_MODE;
  return storage.getSelectedBook();
}

function formatMysteryGaugeLine(gauge, unsealedRite = null) {
  if (unsealedRite) {
    return `❖ SEAL ${unsealedRite.roman} BROKEN · ${unsealedRite.revealTitle} (${unsealedRite.revealLabel})`;
  }
  if (!gauge || gauge.allUnlocked || !gauge.nextSeal) return "";
  const steps = 10;
  const filled = Math.round(Math.max(0, Math.min(1, gauge.ratio)) * steps);
  const bar = "█".repeat(filled) + "░".repeat(steps - filled);
  return `❖ ${cleanUiSep(gauge.nextSeal.mysteryLabel)} [${bar}] ${gauge.pct}%`;
}

function selectSinger(singerId, { playSound = true } = {}) {
  if (!storage.isMenuUnlocked("singers")) return DEFAULT_SINGER_ID;
  const info = compendium.getSingerUnlockInfo(singerId);
  if (!info.unlocked) {
    if (playSound) {
      audio.unlock();
      audio.playUiError();
    }
    const target = SINGERS[singerId];
    if (singerLoreEl && target) {
      singerLoreEl.textContent = info.readyToClaim
        ? `▲ Ready! Claim "${info.achievementName}" in Deeds to unlock ${target.name}.`
        : `▲ Locked — Complete Deed "${info.achievementName}": ${info.achievementDesc}`;
    }
    return getEffectiveSelectedSinger();
  }
  const nextId = storage.setSelectedSinger(singerId);
  renderSingerPicker();
  updateMenuConfigSummary();
  syncMenuArtState();
  if (playSound) {
    audio.unlock();
    audio.playUiClick("toggle");
  }
  return nextId;
}

function cycleSelectedSinger(delta = 1) {
  if (!storage.isMenuUnlocked("singers")) return;
  const list = compendium.getUnlockedSingers();
  if (list.length <= 1) return;
  const curId = getEffectiveSelectedSinger();
  const idx = Math.max(0, list.findIndex((s) => s.id === curId));
  const next = list[(idx + delta + list.length) % list.length];
  if (next) {
    selectSinger(next.id, { playSound: true });
  }
}

function renderSingerPicker() {
  if (!singerPickerEl || !singerRowEl) return;
  const list = getAvailableSingers();
  if (list.length <= 1 || !storage.isMenuUnlocked("singers")) {
    singerPickerEl.classList.add("hidden");
    return;
  }
  singerPickerEl.classList.remove("hidden");

  const activeId = getEffectiveSelectedSinger();
  const active = resolveSinger(activeId);
  const startWpn = WEAPONS[active.startWeapon];

  if (singerHeadWpnEl) {
    singerHeadWpnEl.textContent = startWpn
      ? `${startWpn.icon} ${startWpn.name.toUpperCase()}`
      : "✦ RUNE BOLT";
    singerHeadWpnEl.style.color = active.color || PALETTE.weaponIce;
  }

  singerRowEl.innerHTML = "";
  list.forEach((s, idx) => {
    const info = compendium.getSingerUnlockInfo(s.id);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.role = "radio";
    const isActive = info.unlocked && s.id === active.id;
    btn.setAttribute("aria-checked", String(isActive));
    btn.className = `singer-chip${isActive ? " active" : ""}${info.unlocked ? "" : " locked"}`;
    btn.style.setProperty("--accent", s.color || PALETTE.weaponIce);
    if (!info.unlocked) {
      btn.style.opacity = info.readyToClaim ? "0.85" : "0.45";
    }
    btn.title = info.unlocked
      ? `[${idx + 1}] ${s.name} — ${s.title}`
      : info.readyToClaim
        ? `Ready: claim "${info.achievementName}" in Deeds`
        : `Locked: ${info.achievementName} (${info.achievementDesc})`;
    const iconText = info.unlocked ? s.icon : info.readyToClaim ? "!" : "·";
    btn.innerHTML = `<span class="singer-chip-icon" aria-hidden="true">${iconText}</span><span class="singer-chip-name">${s.shortName || s.name.toUpperCase()}</span>`;
    btn.addEventListener("click", () => {
      selectSinger(s.id, { playSound: true });
    });
    singerRowEl.appendChild(btn);
  });

  if (singerInfoEl) {
    singerInfoEl.style.setProperty("--singer-accent", active.color || PALETTE.weaponIce);
  }
  if (singerStatsEl) {
    singerStatsEl.textContent = `${active.name.toUpperCase()} • ${active.profileTag}`;
  }
  if (singerLoreEl) {
    singerLoreEl.textContent = `${active.lore} ${active.surge.name}: ${active.surge.desc}`;
  }
}

function selectBookMode(bookModeId, { playSound = true } = {}) {
  if (!storage.isMenuUnlocked("books")) return DEFAULT_BOOK_MODE;
  const nextId = storage.setSelectedBook(bookModeId);
  renderBookPicker();
  updateMenuConfigSummary();
  if (playSound) {
    audio.unlock();
    audio.playUiClick();
  }
  return nextId;
}

function cycleSelectedBookMode(delta = 1) {
  if (!storage.isMenuUnlocked("books")) return;
  const list = getAvailableBookModes();
  if (list.length <= 1) return;
  const curId = getEffectiveSelectedBook();
  const idx = Math.max(0, list.findIndex((b) => b.id === curId));
  const next = list[(idx + delta + list.length) % list.length];
  if (next) {
    selectBookMode(next.id, { playSound: true });
  }
}

function renderBookPicker() {
  if (!bookPickerEl || !bookRowEl) return;
  const list = getAvailableBookModes();
  if (list.length <= 1 || !storage.isMenuUnlocked("books")) {
    bookPickerEl.classList.add("hidden");
    return;
  }
  bookPickerEl.classList.remove("hidden");

  const active = resolveBookMode(storage.getSelectedBook());
  if (bookHeadTagEl) {
    bookHeadTagEl.textContent = active.tag;
  }
  bookRowEl.innerHTML = "";
  for (const mode of list) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.role = "radio";
    const isActive = mode.id === active.id;
    btn.setAttribute("aria-checked", String(isActive));
    btn.className = `book-chip${isActive ? " active" : ""}`;
    btn.textContent = mode.shortLabel;
    btn.title = mode.summary;
    btn.addEventListener("click", () => {
      selectBookMode(mode.id, { playSound: true });
    });
    bookRowEl.appendChild(btn);
  }
  if (bookDescEl) {
    bookDescEl.textContent = active.summary;
  }
}

function syncMenuArtState() {
  if (!menuArt) return;
  const seals = getAvailableMenuSeals();
  const sealStates = seals.map((s) => storage.isMenuUnlocked(s.id));
  const unlockedSeals = sealStates.filter(Boolean).length;
  const gauge = storage.getMysteryGaugeState();
  const singer = resolveSinger(getEffectiveSelectedSinger());
  const equipped = compendium.getEquippedCosmetic();
  menuArt.setState({
    unlockedSeals,
    totalSeals: Math.max(1, seals.length),
    sealStates,
    nextSealRatio: gauge?.allUnlocked ? 1 : (gauge?.ratio || 0),
    playerGlyph: equipped?.glyph || "@",
    singerIcon: singer?.icon || "♪",
    singerColor: singer?.color || PALETTE.weaponIce,
  });
}

function updateMenuConfigSummary() {
  const seals = getAvailableMenuSeals();
  const unlockedCount = seals.filter((s) => storage.isMenuUnlocked(s.id)).length;
  const gauge = storage.getMysteryGaugeState();
  const allUnlocked = Boolean(gauge?.allUnlocked) || unlockedCount >= seals.length;

  const singersOpen = storage.isMenuUnlocked("singers") && getAvailableSingers().length > 1;
  const booksOpen = storage.isMenuUnlocked("books") && getAvailableBookModes().length > 1;
  const runicSealsOpen = IS_FULL_EDITION && storage.isMenuUnlocked("seals");
  const showConfigBar = singersOpen || booksOpen || allUnlocked;

  const activeSinger = resolveSinger(getEffectiveSelectedSinger());
  const activeBook = resolveBookMode(getEffectiveSelectedBook());
  const activeSealsCount = runicSealsOpen ? meta.getActiveSeals().length : 0;
  const enabled = meta.isEnabled();

  if (menuConfigBtn) {
    menuConfigBtn.classList.toggle("hidden", !showConfigBar);
  }
  if (showConfigBar && menuConfigSummaryEl) {
    const parts = [activeSinger.shortName || activeSinger.name.toUpperCase()];
    if (booksOpen) {
      parts.push(activeBook.shortLabel);
    } else if (!IS_FULL_EDITION) {
      parts.push("BOOK I");
    }
    if (runicSealsOpen && activeSealsCount > 0) {
      parts.push(`${activeSealsCount} ${activeSealsCount === 1 ? "SEAL" : "SEALS"}`);
    }
    if (!enabled && storage.isMenuUnlocked("meta")) {
      parts.push("0-META");
    }
    menuConfigSummaryEl.textContent = parts.join(" · ");
  }
  if (menuConfigCtaEl) {
    menuConfigCtaEl.textContent = "· PREPARE";
  }
  if (prepHeaderTagEl) {
    prepHeaderTagEl.textContent = booksOpen
      ? `${activeSinger.shortName || activeSinger.name.toUpperCase()} · ${activeBook.shortLabel}`
      : activeSinger.shortName || activeSinger.name.toUpperCase();
  }
}

function updateMenuStatsUi() {
  const stats = storage.getStats();
  const sym = META_CONFIG.currencySymbol || "¢";
  const currency = meta.getCurrency();
  const levels = meta.getTotalUpgradeLevels();
  const maxLevels = meta.getMaxTotalLevels();
  const enabled = meta.isEnabled();
  const compSum = compendium.getSummary();

  const seals = getAvailableMenuSeals();
  const sealStates = seals.map((s) => storage.isMenuUnlocked(s.id));
  const unlockedCount = sealStates.filter(Boolean).length;
  const gauge = storage.getMysteryGaugeState();
  const allUnlocked = Boolean(gauge?.allUnlocked) || unlockedCount >= seals.length;

  const metaOpen = storage.isMenuUnlocked("meta");
  const compOpen = storage.isMenuUnlocked("compendium");
  const singersOpen = storage.isMenuUnlocked("singers") && getAvailableSingers().length > 1;
  const booksOpen = storage.isMenuUnlocked("books") && getAvailableBookModes().length > 1;
  const runicSealsOpen = IS_FULL_EDITION && storage.isMenuUnlocked("seals");
  const showConfigBar = singersOpen || booksOpen || allUnlocked;

  const activeSealsCount = runicSealsOpen ? meta.getActiveSeals().length : 0;
  const sealTag = activeSealsCount > 0 ? ` • ${activeSealsCount} SEALS` : "";

  if (menuTaglineEl) {
    menuTaglineEl.textContent = IS_FULL_EDITION
      ? "BOOKS I–III · SING DOWN THE SAMPO"
      : "BOOK I · FREE DEMO · SING DOWN THE SWARM";
  }
  if (menuVersionTagEl && !IS_FULL_EDITION) {
    menuVersionTagEl.textContent = "v2.0.0 · DEMO";
  }

  // Hillitty 5-portainen sinettiviiva pohjalla (piilotetaan, kun kaikki 5 auki)
  if (menuSealGaugeEl) {
    const showGauge = !allUnlocked && Boolean(gauge?.nextSeal);
    menuSealGaugeEl.classList.toggle("hidden", !showGauge);
    if (showGauge) {
      const next = gauge.nextSeal;
      if (menuSealPipsEl) {
        menuSealPipsEl.innerHTML = sealStates
          .map((opened, idx) => {
            if (opened) return "◆";
            if (idx === unlockedCount) return `<span class="seal-pip-next">◈</span>`;
            return `<span class="seal-pip-dim">◇</span>`;
          })
          .join("");
      }
      if (menuSealPctEl) {
        menuSealPctEl.textContent = `${next.roman} · ${gauge.pct}%`;
      }
      if (menuSealBarFillEl) {
        menuSealBarFillEl.style.width = `${Math.max(0, Math.min(100, gauge.pct))}%`;
      }
    }
  }

  // Paamenun "SEAL BROKEN // RITE UNSEALED" -ilmoitus
  renderUnsealedBanner(menuUnsealedBannerEl, pendingMenuUnsealedRite, { allowDismiss: true });

  // Alarivin avatut napit (0/5: yksi tayslevea SETTINGS; 1/5+: 2-3 rinnakkaista)
  const visibleUtilCount = 1 + (metaOpen ? 1 : 0) + (compOpen ? 1 : 0);
  if (menuUtilRowEl) {
    menuUtilRowEl.classList.toggle("multi", visibleUtilCount > 1);
  }
  if (menuMetaBtn) {
    menuMetaBtn.classList.toggle("hidden", !metaOpen);
    menuMetaBtn.textContent = enabled ? "META" : "META·OFF";
    menuMetaBtn.title = `Meta Shop (${sym}${currency})`;
  }
  if (menuCompendiumBtn) {
    menuCompendiumBtn.classList.toggle("hidden", !compOpen);
    if (compSum.unclaimedCount > 0) {
      menuCompendiumBtn.textContent = `DEEDS·${compSum.unclaimedCount}`;
      menuCompendiumBtn.classList.add("kal-alert");
    } else {
      menuCompendiumBtn.textContent = "DEEDS";
      menuCompendiumBtn.classList.remove("kal-alert");
    }
  }

  // PREPARE-ikkunan krediitti-, sinetti- ja tilastotiedot
  if (prepBalanceBarEl) {
    prepBalanceBarEl.classList.toggle("hidden", !metaOpen);
  }
  if (menuCreditsEl) {
    menuCreditsEl.textContent = `${sym} ${META_CONFIG.currencyShort || "CRED."} ${currency}`;
  }
  if (menuMetaLevelsEl) {
    menuMetaLevelsEl.textContent = enabled
      ? `META ${levels}/${maxLevels}${sealTag}`
      : `META OFF (${levels}/${maxLevels})${sealTag}`;
    menuMetaLevelsEl.classList.toggle("off", !enabled);
  }
  if (prepSealsStripEl) {
    const sealMods = meta.getSealModifiers();
    const bonusPct = Math.round((sealMods.currencyBonus || 0) * 100);
    prepSealsStripEl.classList.toggle("hidden", !runicSealsOpen);
    if (prepSealsTextEl) {
      prepSealsTextEl.textContent = `❖ RUNIC SEALS: ${sealMods.count}/${meta.getSealCatalog().length} (+${bonusPct}% ${sym})`;
    }
  }

  if (menuBestTimeEl) menuBestTimeEl.textContent = formatTime(stats.bestTime);
  if (menuHighestLevelEl) menuHighestLevelEl.textContent = `LV ${stats.highestLevel}`;
  if (menuBestKillsEl) menuBestKillsEl.textContent = String(stats.bestKills);
  if (menuTotalKillsEl) menuTotalKillsEl.textContent = String(stats.totalKills);
  if (menuTotalRunsEl) menuTotalRunsEl.textContent = String(stats.totalRuns);
  if (menuBossesEl) menuBossesEl.textContent = String(stats.bossesDefeated);
  renderCampaignBox(menuCampaignBoxEl, "menu");

  const savedRun = storage.loadSavedRun();
  if (resumeBtn) {
    if (savedRun && savedRun.summary) {
      const s = savedRun.summary;
      const totalStg = Math.max(1, s.stageTotal || WAVE_CONFIG.timeline.length || 11);
      const stgIdx = Math.max(0, s.stageIndex || 0);
      const stagePart = s.endlessMode ? "∞" : `S${stgIdx + 1}/${totalStg}`;
      const singerTag = IS_FULL_EDITION && s.singerName ? ` · ${s.singerName}` : "";
      resumeBtn.innerHTML = `<span>RESUME RUN</span><span class="kal-btn-sub">${formatTime(s.elapsedTime || 0)}${singerTag} · ${stagePart}</span>`;
      resumeBtn.classList.remove("hidden");
    } else {
      resumeBtn.classList.add("hidden");
    }
  }

  renderSingerPicker();
  renderBookPicker();
  updateMenuConfigSummary();
  syncDemoStoreUi();
  resetMenuOverwriteArm();
  resetPrepOverwriteArm();
  applyPlayerCosmetic();
}

function getDemoStoreAction() {
  const cfg = DEMO_STORE_CONFIG || {};
  const url = String(cfg.steamUrl || cfg.itchUrl || "").trim();
  const status = String(cfg.status || "coming_soon").toLowerCase();
  if (url && status === "wishlist") {
    return {
      url,
      menuLabel: "❖ WISHLIST ON STEAM",
      vicLabel: "❖ WISHLIST ON STEAM (BOOKS I–III)",
      shortLabel: "WISHLIST",
    };
  }
  if (url && status === "live") {
    return {
      url,
      menuLabel: "❖ GET FULL EDITION",
      vicLabel: "❖ GET FULL EDITION (BOOKS I–III)",
      shortLabel: "FULL EDITION",
    };
  }
  return {
    url: "",
    menuLabel: "❖ FULL EDITION · BOOKS I–III",
    vicLabel: "❖ FULL EDITION · COMING SOON",
    shortLabel: "FULL EDITION",
  };
}

function openDemoStoreLink(feedbackEl = null) {
  const action = getDemoStoreAction();
  if (action.url) {
    window.open(action.url, "_blank", "noopener,noreferrer");
    return;
  }
  if (feedbackEl) {
    feedbackEl.textContent =
      "❖ Full Edition (Books I–III) coming soon to Steam & itch.io — your STU1 save carries over.";
  }
}

function syncDemoStoreUi() {
  const showDemo = !IS_FULL_EDITION;
  const action = getDemoStoreAction();
  if (menuFullBtn) {
    menuFullBtn.classList.toggle("hidden", !showDemo);
    if (showDemo) menuFullBtn.textContent = action.menuLabel;
  }
  if (prepDemoStripEl) {
    prepDemoStripEl.classList.toggle("hidden", !showDemo);
  }
  if (prepFullBtn && showDemo) {
    prepFullBtn.textContent = action.shortLabel;
  }
}

function renderVolumeBar(volume, muted) {
  const steps = 10;
  const filled = Math.round(Math.max(0, Math.min(1, volume)) * steps);
  const bar = "█".repeat(filled) + "░".repeat(steps - filled);
  const pct = Math.round(Math.max(0, Math.min(1, volume)) * 100);
  return muted ? `${bar} OFF` : `${bar} ${pct}%`;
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
  syncDesktopDisplayUi();

  setMuteBtn.textContent = s.muted ? "× SFX" : "♪ SFX";
  setMuteBtn.classList.toggle("primary", !s.muted);
  setVolBarEl.textContent = renderVolumeBar(s.volume, s.muted);
  setVolBarEl.classList.toggle("muted", s.muted);
  if (setMusicMuteBtn) {
    setMusicMuteBtn.textContent = s.musicMuted ? "× MUS" : "♪ MUS";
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
  audio.playUiClick("toggle");
  setMetaFeedback(
    nextEnabled
      ? "✓ Meta bonuses ON — purchased upgrades apply to runs."
      : "✓ 0-meta challenge active — bonuses OFF (purchased levels are preserved).",
    false
  );
}

// --- KOKOELMA- & SONGBOOK-IKKUNA (#compendium-modal) ---
function resetRunoEggState() {
  runoOverscrollCount = 0;
  runoRevealed = false;
  runoTouchStartY = null;
}

function appendRunoLCardIfRevealed() {
  if (!runoRevealed || selectedCompMode !== "songbook" || !compListEl) return;
  if (compListEl.querySelector(".runo-unwritten")) return;
  const card = document.createElement("div");
  card.className = "lore-card runo-unwritten";
  card.innerHTML = `
    <div class="lore-glyph" aria-hidden="true"><span>L</span></div>
    <div class="lore-body">
      <div class="lore-top">
        <span class="lore-name">[L] · THE SINGER DEPARTS</span>
      </div>
      <div class="lore-verse">The copper boat is launched.<br/>The kantele remains on the shore.<br/>Sing on.</div>
    </div>
  `;
  compListEl.appendChild(card);
}

function isCompBodyAtBottom() {
  if (!compBodyEl) return false;
  return compBodyEl.scrollTop + compBodyEl.clientHeight >= compBodyEl.scrollHeight - 5;
}

function registerRunoOverscroll() {
  if (gameState !== "compendium" || selectedCompMode !== "songbook" || runoRevealed) return;
  if (!isCompBodyAtBottom()) return;
  const now = performance.now();
  if (now - runoLastBumpAt < 200) return;
  runoLastBumpAt = now;
  runoOverscrollCount += 1;
  if (runoOverscrollCount >= 3) {
    runoRevealed = true;
    appendRunoLCardIfRevealed();
    audio.unlock();
    audio.playEggRunoBell();
    if (compBodyEl) {
      compBodyEl.scrollTop = compBodyEl.scrollHeight;
    }
  }
}

function setCompendiumMode(mode) {
  const next = mode === "songbook" ? "songbook" : "deeds";
  if (selectedCompMode === next) return;
  selectedCompMode = next;
  if (next !== "songbook") {
    resetRunoEggState();
  }
  compFeedbackEl.textContent = "";
  renderCompendiumModal();
}

function renderSongbookView(sbSummary) {
  const scopeLabel = IS_FULL_EDITION ? "BOOKS I–III" : "BOOK I";
  if (compHeadingEl) compHeadingEl.textContent = "COMPENDIUM · THE SONGBOOK";
  compHeaderTagEl.textContent = `${scopeLabel} • ${sbSummary.discoveredCount}/${sbSummary.totalCount} (${sbSummary.pct}%)`;
  compSummaryCountEl.textContent = `${scopeLabel} DISCOVERED: ${sbSummary.discoveredCount}/${sbSummary.totalCount} • ${sbSummary.pct}%`;
  compSummaryCreditsEl.textContent = IS_FULL_EDITION
    ? "BOOKS I–III · FULL EDITION"
    : "BOOK I · FREE EDITION";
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
            <span class="lore-name">??? · UNDISCOVERED</span>
            <span class="lore-badge">${item.bookLabel || "BOOK I"}</span>
          </div>
          <div class="lore-role">${item.hint}</div>
        </div>
      `;

    compListEl.appendChild(card);
  }

  if (!IS_FULL_EDITION && Array.isArray(sbSummary.sealedBooks) && sbSummary.sealedBooks.length > 0) {
    const div = document.createElement("div");
    div.className = "lore-sealed-divider";
    div.textContent = "— SEALED VOLUMES · FULL EDITION —";
    compListEl.appendChild(div);

    for (const book of sbSummary.sealedBooks) {
      const card = document.createElement("div");
      card.className = "lore-card sealed";
      card.style.setProperty("--accent", book.color || PALETTE.gold);
      card.innerHTML = `
        <div class="lore-glyph" aria-hidden="true"><span>${book.glyph || "❖"}</span></div>
        <div class="lore-body">
          <div class="lore-top">
            <span class="lore-name">${cleanUiSep(book.title)}</span>
            <span class="lore-badge">${cleanUiSep(book.badge)}</span>
          </div>
          <div class="lore-role">${book.role}</div>
          <div class="lore-text">${book.lore}</div>
        </div>
      `;
      compListEl.appendChild(card);
    }

    const demoAction = getDemoStoreAction();
    const ctaRow = document.createElement("div");
    ctaRow.className = "lore-demo-cta";
    const ctaText = document.createElement("span");
    ctaText.className = "lore-demo-cta-text";
    ctaText.textContent =
      DEMO_STORE_CONFIG?.carryOverNote ||
      "Your progress carries over to the Full Edition.";
    const ctaBtn = document.createElement("button");
    ctaBtn.type = "button";
    ctaBtn.className = "prep-seals-btn";
    ctaBtn.textContent = demoAction.shortLabel;
    ctaBtn.addEventListener("click", () => {
      audio.unlock();
      audio.playUiClick();
      openDemoStoreLink(document.getElementById("comp-feedback"));
    });
    ctaRow.appendChild(ctaText);
    ctaRow.appendChild(ctaBtn);
    compListEl.appendChild(ctaRow);
  }

  appendRunoLCardIfRevealed();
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

  if (compHeadingEl) compHeadingEl.textContent = "COMPENDIUM · DEEDS";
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

  // Saavutuskortit kategorian luonnollisessa järjestyksessä (lunastamattomat pysyvät omalla paikallaan)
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
    const singerDef =
      ach.unlocksSinger && IS_FULL_EDITION ? SINGERS[ach.unlocksSinger] : null;
    const singerTag = singerDef
      ? `<span class="ach-cosmetic-tag">SINGER: ${singerDef.icon} ${singerDef.name.toUpperCase()}</span>`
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
          ${singerTag}
        </div>
      </div>
    `;

    if (ach.unclaimed) {
      const claimBtn = document.createElement("button");
      claimBtn.type = "button";
      claimBtn.className = "ach-claim-btn";
      const cosmExtra = ach.cosmetic ? ` + GLYPH ${ach.cosmetic.glyph}` : "";
      const singerExtra = singerDef ? ` + SINGER ${singerDef.shortName || singerDef.name.toUpperCase()}` : "";
      claimBtn.textContent = `▸ CLAIM +${ach.rewardCredits} ${sym}${cosmExtra}${singerExtra}`;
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
          const singerNote = res.unlockedSinger
            ? ` • Singer unlocked: ${res.unlockedSinger.icon} ${res.unlockedSinger.name}`
            : "";
          compFeedbackEl.textContent = `✓ Claimed "${ach.name}" (+${res.rewardCredits} ${sym} • Balance: ${res.currency} ${sym})${glyphNote}${singerNote}`;
        }
      });
      card.querySelector(".ach-body").appendChild(claimBtn);
    }

    compListEl.appendChild(card);
  }
}

function openCompendiumModal() {
  clearInputs();
  dismissMenuUnsealedBanner();
  hideAllModals();
  resetRunoEggState();
  compFeedbackEl.textContent = "";
  renderCompendiumModal();
  compendiumModalEl.classList.add("visible");
  gameState = "compendium";
  updateThumbPauseUi();
}

function closeCompendiumModal() {
  if (gameState !== "compendium") return;
  resetRunoEggState();
  compendiumModalEl.classList.remove("visible");
  compFeedbackEl.textContent = "";
  updateMenuStatsUi();
  startMenuEl.classList.add("visible");
  gameState = "menu";
  updateThumbPauseUi();
  audio.playUiClick("back");
}

// --- METAKAUPPA ---
function setMetaShopTab(tab) {
  const next = tab === "seals" && IS_FULL_EDITION ? "seals" : "upgrades";
  selectedMetaTab = next;
  hideMetaRefundConfirmation();
  renderMetaShop();
}

function renderMetaShop() {
  const sym = META_CONFIG.currencySymbol || "¢";
  const currency = meta.getCurrency();
  const invested = meta.getTotalInvested();
  const levels = meta.getTotalUpgradeLevels();
  const maxLevels = meta.getMaxTotalLevels();
  const enabled = meta.isEnabled();
  const items = meta.getShopItems();
  const sealCatalog = meta.getSealCatalog();
  const sealMods = meta.getSealModifiers();

  metaBalanceTagEl.textContent = `${sym} ${currency}`;

  if (metaModeSwitchEl) {
    const showSeals = IS_FULL_EDITION && sealCatalog.length > 0 && storage.isMenuUnlocked("seals");
    metaModeSwitchEl.classList.toggle("hidden", !showSeals);
    if (!showSeals) selectedMetaTab = "upgrades";
  }
  if (metaTabUpgradesBtn) {
    metaTabUpgradesBtn.textContent = `✦ UPGRADES (${levels}/${maxLevels})`;
    metaTabUpgradesBtn.classList.toggle("active", selectedMetaTab === "upgrades");
    metaTabUpgradesBtn.setAttribute("aria-selected", String(selectedMetaTab === "upgrades"));
  }
  if (metaTabSealsBtn) {
    metaTabSealsBtn.textContent = `❖ RUNIC SEALS (${sealMods.count}/${sealCatalog.length})`;
    metaTabSealsBtn.classList.toggle("active", selectedMetaTab === "seals");
    metaTabSealsBtn.setAttribute("aria-selected", String(selectedMetaTab === "seals"));
  }
  if (metaUpgradesPaneEl) {
    metaUpgradesPaneEl.classList.toggle("hidden", selectedMetaTab !== "upgrades");
  }
  if (metaSealsPaneEl) {
    metaSealsPaneEl.classList.toggle("hidden", selectedMetaTab !== "seals");
  }

  if (metaSealsSummaryEl) {
    const bonusPct = Math.round((sealMods.currencyBonus || 0) * 100);
    metaSealsSummaryEl.textContent = `▸ Active Seals: ${sealMods.count}/${sealCatalog.length} • Bonus Credits: +${bonusPct}% ${sym}`;
  }
  if (metaSealsListEl) {
    metaSealsListEl.innerHTML = "";
    for (const seal of sealCatalog) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `seal-card${seal.active ? " active" : ""}`;
      btn.style.setProperty("--accent", seal.color || PALETTE.dangerOrange);
      btn.innerHTML = `
        <span class="meta-icon" aria-hidden="true">${seal.icon}</span>
        <span class="meta-body">
          <span class="meta-top">
            <span class="meta-name">${seal.name}</span>
            <span class="meta-cost">${seal.active ? `ACTIVE • ${seal.rewardLabel}` : `OFF • ${seal.rewardLabel}`}</span>
          </span>
          <span class="meta-desc">${seal.desc}</span>
        </span>
      `;
      btn.addEventListener("click", () => {
        audio.unlock();
        const res = meta.toggleSeal(seal.id);
        if (res.ok) {
          audio.playUiClick();
          setMetaFeedback(
            res.active
              ? `✓ ${seal.name} ACTIVATED (${seal.rewardLabel} on next run).`
              : `✓ ${seal.name} deactivated.`,
            false
          );
          updateMenuStatsUi();
          renderMetaShop();
        }
      });
      metaSealsListEl.appendChild(btn);
    }
  }
  if (metaSealsClearBtn) {
    metaSealsClearBtn.classList.toggle("disabled", sealMods.count <= 0);
  }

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

  metaRefundAskBtn.textContent = metaIronTiresActive
    ? "▸ [X] THE IRON TIRES"
    : `▸ [X] REFUND ALL (100% FREE • +${invested} ${sym})`;
  metaRefundAskBtn.classList.toggle("disabled", invested <= 0 && levels <= 0);
}

function openMetaModal({ tab = null, returnTo = "menu" } = {}) {
  clearInputs();
  dismissMenuUnsealedBanner();
  hideAllModals();
  hideMetaRefundConfirmation();
  metaVisitRefundCount = 0;
  metaIronTiresActive = false;
  setMetaFeedback("");
  metaReturnState = returnTo === "prepare" ? "prepare" : "menu";
  if (tab) {
    selectedMetaTab = tab === "seals" && IS_FULL_EDITION && storage.isMenuUnlocked("seals") ? "seals" : "upgrades";
  }
  if (metaBackBtn) {
    metaBackBtn.textContent =
      metaReturnState === "prepare" ? "▸ [ESC] BACK TO PREPARE" : "▸ [ESC] BACK TO MAIN MENU";
  }
  renderMetaShop();
  metaModalEl.classList.add("visible");
  gameState = "meta";
  updateThumbPauseUi();
}

function closeMetaModal() {
  if (gameState !== "meta") return;
  metaModalEl.classList.remove("visible");
  hideMetaRefundConfirmation();
  metaVisitRefundCount = 0;
  metaIronTiresActive = false;
  setMetaFeedback("");
  updateMenuStatsUi();
  if (metaReturnState === "prepare" && prepareModalEl) {
    prepareModalEl.classList.add("visible");
    gameState = "prepare";
  } else {
    startMenuEl.classList.add("visible");
    gameState = "menu";
  }
  metaReturnState = "menu";
  updateThumbPauseUi();
  audio.playUiClick("back");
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
    let subtitle = ev.subtitle || "";
    let duration = ev.duration || 3.2;

    if (ev.kind === "stage" || ev.kind === "boss_stage") {
      const curStage = waves.getCurrentStage();
      if (curStage && curStage.hintVerse) {
        const visits = stageVerseVisitCount.get(curStage.id) || 0;
        stageVerseVisitCount.set(curStage.id, visits + 1);
        const runParity = storage.getStats().totalRuns || 0;
        if ((runParity + visits) % 2 === 0) {
          subtitle = curStage.hintVerse;
        }
      }
      duration = Math.max(5.2, duration + 2.0);
    } else if (isVerse) {
      duration = Math.max(5.5, duration + 1.5);
    }

    const cleanTitle = cleanUiSep(ev.title);
    const label = isVerse && subtitle
      ? `« ${subtitle} »`
      : subtitle
        ? `${cleanTitle} • ${subtitle}`
        : cleanTitle;
    showStageNotice(label, ev.color || PALETTE.weaponIce, duration, isVerse);
  }
}

function updateWeaponHud() {
  const lvls = upgrades.weaponLevels;
  const evos = upgrades.evolutions;
  const refs = upgrades.reforges || {};
  let changed = weaponHudDirty;
  for (let i = 0; i < WEAPON_IDS_LIST.length; i++) {
    const id = WEAPON_IDS_LIST[i];
    const lv = lvls[id] || 0;
    const ev = evos[id] || null;
    const rf = refs[id] || null;
    if (prevWpnLv[i] !== lv || prevWpnEvo[i] !== ev || prevWpnRef[i] !== rf) {
      prevWpnLv[i] = lv;
      prevWpnEvo[i] = ev;
      prevWpnRef[i] = rf;
      changed = true;
    }
  }
  if (!changed) return;
  weaponHudDirty = false;
  const active = weapons.getActiveWeapons();

  hudWeaponsEl.innerHTML = active
    .map((w) => {
      const cls = w.reforged
        ? "hud-wpn evolved reforged"
        : w.evolved
          ? "hud-wpn evolved"
          : "hud-wpn";
      const title = w.reforged
        ? `${w.name} (SAMPO REFORGE)`
        : w.evolved
          ? `${w.name} (EVOLUTION)`
          : `${w.name} Lv ${w.level}`;
      return `<span class="${cls}" style="--accent:${w.color}" title="${title}">${w.icon}${w.level}</span>`;
    })
    .join("");
}

function quantizeWidth(ratio) {
  const clamped = Math.max(0, Math.min(1, ratio));
  return `${(Math.round(clamped * 200) * 0.5).toFixed(1)}%`;
}

function updateStatusHud() {
  const hexCaster = enemies.getActiveHexCantor ? enemies.getActiveHexCantor() : null;
  const hasHexBrand = Boolean(hexCaster);
  const hasOverdrive = sim.overdriveTimer > 0;
  const hasSampo = sim.sampoShardTimer > 0;
  const hasEcho = Boolean(sim.echoMirror && sim.echoMirror.timer > 0);
  const topAnchor =
    sim.sinkingAnchors && sim.sinkingAnchors.length > 0
      ? sim.sinkingAnchors[sim.sinkingAnchors.length - 1]
      : null;
  const hasAnchor = Boolean(topAnchor && topAnchor.timer > 0);
  const hasSurgeBuff = sim.surgeBuffTimer > 0;
  const hasNotice = Boolean(fieldNotice && fieldNotice.timer > 0);
  const visible =
    hasHexBrand ||
    hasOverdrive ||
    hasSampo ||
    hasEcho ||
    hasAnchor ||
    hasSurgeBuff ||
    hasNotice;

  if (hudCache.statusVisible !== visible) {
    hudCache.statusVisible = visible;
    statusBarWrapEl.classList.toggle("visible", visible);
  }
  if (!visible) return;

  let widthStr;
  let accent;
  let label;

  if (hasHexBrand) {
    const brandCd = Math.max(0.1, hexCaster.cfg?.brandCooldown || 2.8);
    const ratio =
      hexCaster.windupTimer > 0
        ? 1
        : Math.max(0.05, Math.min(1, 1 - (hexCaster.brandTimer || 0) / brandCd));
    widthStr = quantizeWidth(ratio);
    accent = hexCaster.windupTimer > 0 ? PALETTE.dangerWarning : PALETTE.dangerOrange;
    const buffTail = hasOverdrive
      ? `  │  » ${sim.overdriveTimer.toFixed(1)}s`
      : hasSampo
        ? `  │  ✧ ${sim.sampoShardTimer.toFixed(1)}s`
        : "";
    label = `§ BRANDED · SLAY HEX-CANTOR (§) TO CLEANSE${buffTail}`;
  } else if (hasOverdrive && hasSampo) {
    const ratio = Math.min(
      sim.overdriveTimer / Math.max(0.1, sim.overdriveMaxDuration),
      sim.sampoShardTimer / Math.max(0.1, sim.sampoShardMaxDuration)
    );
    widthStr = quantizeWidth(ratio);
    accent = PALETTE.goldBright;
    label = `» ${sim.overdriveTimer.toFixed(1)}s  │  ✧ SAMPO ${sim.sampoShardTimer.toFixed(1)}s`;
  } else if (hasOverdrive && hasEcho) {
    const ratio = Math.min(
      sim.overdriveTimer / Math.max(0.1, sim.overdriveMaxDuration),
      sim.echoMirror.timer / Math.max(0.1, sim.echoMirror.maxDuration)
    );
    widthStr = quantizeWidth(ratio);
    accent = PALETTE.weaponIce;
    label = `» ${sim.overdriveTimer.toFixed(1)}s  │  ◈ ECHO ${sim.echoMirror.timer.toFixed(1)}s`;
  } else if (hasSampo) {
    const ratio = sim.sampoShardTimer / Math.max(0.1, sim.sampoShardMaxDuration);
    widthStr = quantizeWidth(ratio);
    if (hasNotice && fieldNotice.itemId !== "sampo_shard") {
      accent = fieldNotice.color;
      label = `✧ ${sim.sampoShardTimer.toFixed(1)}s  │  ${fieldNotice.text}`;
    } else if (hasAnchor) {
      accent = PALETTE.goldBright;
      label = `✧ SAMPO ${sim.sampoShardTimer.toFixed(1)}s  │  ╩ ANCHOR ${topAnchor.timer.toFixed(1)}s`;
    } else if (hasEcho) {
      accent = PALETTE.goldBright;
      label = `✧ SAMPO ${sim.sampoShardTimer.toFixed(1)}s  │  ◈ ECHO ${sim.echoMirror.timer.toFixed(1)}s`;
    } else {
      accent = sim.sampoShardTimer <= 2.0 ? PALETTE.weaponSpark : PALETTE.goldBright;
      label = `✧ SAMPO SHARD ${sim.sampoShardTimer.toFixed(1)}s • +25% DMG • +35% XP`;
    }
  } else if (hasOverdrive) {
    const ratio = sim.overdriveTimer / Math.max(0.1, sim.overdriveMaxDuration);
    widthStr = quantizeWidth(ratio);
    if (hasNotice && fieldNotice.itemId !== "overdrive") {
      accent = fieldNotice.color;
      label = `» ${sim.overdriveTimer.toFixed(1)}s  │  ${fieldNotice.text}`;
    } else if (hasSurgeBuff) {
      accent = sim.surgeBuffColor || PALETTE.weaponIce;
      label = `» ${sim.overdriveTimer.toFixed(1)}s  │  ${sim.surgeBuffLabel} ${sim.surgeBuffTimer.toFixed(1)}s`;
    } else {
      accent = sim.overdriveTimer <= 2.0 ? PALETTE.weaponSpark : PALETTE.weaponIce;
      const tempoTag = (FIELD_ITEMS.overdrive.shortName || "GALE-TEMPO").toUpperCase();
      label = `» ${tempoTag} ${sim.overdriveTimer.toFixed(1)}s • +35% SPEED & RATE`;
    }
  } else if (hasEcho) {
    const ratio = sim.echoMirror.timer / Math.max(0.1, sim.echoMirror.maxDuration);
    widthStr = quantizeWidth(ratio);
    if (hasNotice && fieldNotice.itemId !== "echo_mirror") {
      accent = fieldNotice.color;
      label = `◈ ${sim.echoMirror.timer.toFixed(1)}s  │  ${fieldNotice.text}`;
    } else if (hasSurgeBuff) {
      accent = sim.surgeBuffColor || PALETTE.weaponIce;
      label = `◈ ${sim.echoMirror.timer.toFixed(1)}s  │  ${sim.surgeBuffLabel} ${sim.surgeBuffTimer.toFixed(1)}s`;
    } else {
      accent = sim.echoMirror.timer <= 2.0 ? PALETTE.weaponSpark : (FIELD_ITEMS.echo_mirror?.color || "#38bdf8");
      const wName = sim.echoMirror.weaponName ? ` • ${sim.echoMirror.weaponName.toUpperCase()}` : "";
      label = `◈ ECHO MIRROR ${sim.echoMirror.timer.toFixed(1)}s${wName}`;
    }
  } else if (hasAnchor) {
    const ratio = topAnchor.timer / Math.max(0.1, topAnchor.maxDuration);
    widthStr = quantizeWidth(ratio);
    if (hasNotice && fieldNotice.itemId !== "sinking_anchor") {
      accent = fieldNotice.color;
      label = `╩ ${topAnchor.timer.toFixed(1)}s  │  ${fieldNotice.text}`;
    } else {
      accent = topAnchor.timer <= 1.8 ? PALETTE.weaponSpark : "#5eead4";
      label = `╩ SINKING ANCHOR ${topAnchor.timer.toFixed(1)}s • SLOW FIELD`;
    }
  } else if (hasSurgeBuff) {
    const ratio = sim.surgeBuffTimer / Math.max(0.1, sim.surgeBuffMaxDuration || 1);
    widthStr = quantizeWidth(ratio);
    if (hasNotice) {
      accent = fieldNotice.color;
      label = `${sim.surgeBuffLabel} ${sim.surgeBuffTimer.toFixed(1)}s  │  ${fieldNotice.text}`;
    } else {
      accent = sim.surgeBuffColor || PALETTE.weaponIce;
      label = `${sim.surgeBuffLabel} ${sim.surgeBuffTimer.toFixed(1)}s`;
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
  const activeBossObj = enemies.getActiveBoss();
  const jawPillars =
    activeBossObj?.bossArchetype === "pike" && activeBossObj.shieldActive
      ? enemies.countJawbonePillarsForBoss(activeBossObj.id)
      : 0;
  const swanDived =
    activeBossObj?.bossArchetype === "swan" &&
    (activeBossObj.aiState === "submerged" || activeBossObj.aiState === "emerge_windup");
  const isSampo = activeBossObj?.bossArchetype === "sampo";
  const sampoStateTag = isSampo
    ? banner.finalVerseActive
      ? ` [P3 FINAL VERSE • ♪ ${banner.finalVerseCount}/${banner.finalVerseTarget}]`
      : banner.sampoPhase === 2
        ? banner.sampoPillarsLeft > 0
          ? ` [P2 GRAIN • PILLARS ╫×${banner.sampoPillarsLeft}]`
          : banner.stunned
            ? " [P2 GRAIN • STUNNED]"
            : " [P2 GRAIN]"
        : banner.breakerPadsLeft > 0
          ? ` [P1 SALT • PADS ◈×${banner.breakerPadsLeft}]`
          : banner.stunned
            ? " [P1 SALT • STUNNED]"
            : " [P1 SALT]"
    : "";
  const stateTag = isSampo
    ? sampoStateTag
    : banner.shieldPylons > 0
      ? ` [SHIELD ╫×${banner.shieldPylons}]`
      : jawPillars > 0
        ? ` [SHIELD ╥×${jawPillars}]`
        : banner.breakerPadsLeft > 0
          ? ` [PADS ◈×${banner.breakerPadsLeft}]`
          : swanDived
            ? activeBossObj.emergeRevealed
              ? " [BREACH MARKED]"
              : " [DIVED • STAND ON ▒]"
            : banner.stunned
              ? " [STUNNED]"
              : banner.enraged
                ? " [ENRAGED]"
                : "";
  const isMulti = banner.bossCount > 1 && Array.isArray(banner.segments);
  const label = isWarning
    ? `▲ WARNING · ${banner.bossName} INCOMING [${banner.timeLeft.toFixed(1)}s] ▲`
    : isMulti
      ? `[BOSS] ${banner.bossName}  ${banner.segments.map((s) => `${s.name} ${s.hp}`).join(" │ ")}`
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
  const prevHp = hudCache.hp;
  const prevStatusVis = hudCache.statusVisible;
  const prevStageVis = hudCache.stageVisible;
  const prevStageVerse = hudCache.stageIsVerse;
  const prevStageLbl = hudCache.stageLabel;
  const prevAchVis = hudCache.achVisible;
  const prevBossVis = hudCache.bossVisible;
  const prevHudSurgeVis = hudCache.hudSurgeVisible;

  if (hudCache.hpNum !== player.hp || hudCache.maxHpNum !== player.maxHp) {
    hudCache.hpNum = player.hp;
    hudCache.maxHpNum = player.maxHp;
    hudCache.hp = `${player.hp}/${player.maxHp}`;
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

  const wholeSec = Math.max(0, Math.floor(sim.elapsedTime));
  const isEndless = Boolean(waves.endlessMode);
  const showBotBadge = liveBotActive && !liveBotHideBadge;
  const isBotTime = !isEndless && (showBotBadge || (!liveBotActive && timeScale !== 1));
  if (
    hudCache.timeSec !== wholeSec ||
    hudCache.timeEndless !== isEndless ||
    hudCache.timeBot !== isBotTime
  ) {
    hudCache.timeSec = wholeSec;
    const baseTime = isEndless ? `∞ ${formatTime(wholeSec)}` : formatTime(wholeSec);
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

  if (hudCache.timeEndless !== isEndless) {
    hudCache.timeEndless = isEndless;
    hudTimeEl.classList.toggle("endless", isEndless);
  }
  if (hudCache.timeBot !== isBotTime) {
    hudCache.timeBot = isBotTime;
    hudTimeEl.classList.toggle("bot", isBotTime);
  }

  if (hudCache.killsNum !== weapons.kills) {
    hudCache.killsNum = weapons.kills;
    hudCache.kills = `KO ${weapons.kills}`;
    hudKillsEl.textContent = hudCache.kills;
  }

  if (hudCache.xpVal !== upgrades.xp || hudCache.xpMax !== upgrades.xpToNext) {
    hudCache.xpVal = upgrades.xp;
    hudCache.xpMax = upgrades.xpToNext;
    const xpWidth = quantizeWidth(upgrades.xp / Math.max(1, upgrades.xpToNext));
    if (hudCache.xpWidth !== xpWidth) {
      hudCache.xpWidth = xpWidth;
      xpBarFillEl.style.width = xpWidth;
    }
  }

  updateProgressHud();
  updateWeaponHud();
  updateStatusHud();
  updateStageHud();
  updateAchHud();
  updateBossHud();
  updateThumbPauseUi();
  if (
    !grid.hudTopRows ||
    prevHp !== hudCache.hp ||
    prevStatusVis !== hudCache.statusVisible ||
    prevStageVis !== hudCache.stageVisible ||
    prevStageVerse !== hudCache.stageIsVerse ||
    prevStageLbl !== hudCache.stageLabel ||
    prevAchVis !== hudCache.achVisible ||
    prevBossVis !== hudCache.bossVisible ||
    prevHudSurgeVis !== hudCache.hudSurgeVisible
  ) {
    syncHudSafeTopRows();
  }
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

  // Pomomerkit kampanjajanalla (skaalautuu valittuun kirjaan, piilotetaan Endless-tilassa)
  const span = getRunCampaignSpan();
  const bossStages = span.stages.filter((s) => s.isBoss);
  const currentStageIdx = waves.stageIndex || 0;
  const clearedAll = Boolean(waves.completedTimeline || isEndless);
  const bossKey = isEndless ? -1 : `${sim.bookMode}:${clearedAll ? 999 : currentStageIdx}`;

  if (hudCache.progBossKey !== bossKey && progressBossPipsEl) {
    hudCache.progBossKey = bossKey;
    if (isEndless) {
      progressBossPipsEl.innerHTML = "";
    } else {
      const bossHtml = bossStages
        .map((b) => {
          const cleared = clearedAll || currentStageIdx > b.index;
          const ratio = (b.endSec - span.startSec) / span.duration;
          const pct = (Math.max(0, Math.min(1, ratio)) * 100).toFixed(2);
          return `<span class="prog-boss-pip${cleared ? " cleared" : ""}" style="left:${pct}%"></span>`;
        })
        .join("");
      const showBookDivs = sim.bookMode === "full" && layout.books.length > 1;
      const bookDivHtml = showBookDivs
        ? layout.books
            .slice(0, -1)
            .map((bk) => {
              const cleared = clearedAll || currentStageIdx > bk.endIndex;
              const pct = (bk.endRatio * 100).toFixed(2);
              return `<span class="prog-book-pip${cleared ? " cleared" : ""}" style="left:${pct}%"></span>`;
            })
            .join("")
        : "";
      progressBossPipsEl.innerHTML = bossHtml + bookDivHtml;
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
    reviveBtn.textContent = "[V] REVIVE OFF (SANDBOX)";
    reviveBtn.classList.add("disabled");
    return;
  }

  const info = meta.getReviveInfo(runRevivesUsed, player.maxHp);

  if (info.remaining <= 0) {
    reviveBtn.textContent = `[V] REVIVE EXHAUSTED (0/${info.maxPerRun})`;
    reviveBtn.classList.add("disabled");
    return;
  }

  if (!info.canAfford) {
    const missing = Math.max(1, info.cost - info.currency);
    reviveBtn.textContent = `[V] REVIVE · ${info.cost}${sym} (NEED ${missing}${sym})`;
    reviveBtn.classList.add("disabled");
    return;
  }

  reviveBtn.textContent = `[V] REVIVE (+${info.hpRestore} HP · ${info.cost}${sym} · ${info.remaining}/${info.maxPerRun})`;
  reviveBtn.classList.remove("disabled");
}

function clearInputs() {
  keys.clear();
  pointerActive = false;
  activePointerId = null;
  surgeQueued = false;
  tapCandidate = null;
}

function clearPauseTuningFlash() {
  if (pauseTuningTimer !== null) {
    clearTimeout(pauseTuningTimer);
    pauseTuningTimer = null;
  }
  if (pauseHeadingEl) {
    pauseHeadingEl.textContent = "PAUSE · HALTED";
  }
  audio.clearMusicSilence();
}

function hideAllModals() {
  clearModalGuard();
  clearPauseTuningFlash();
  resetPauseArm();
  resetMenuOverwriteArm();
  resetPrepOverwriteArm();
  startMenuEl.classList.remove("visible");
  if (prepareModalEl) prepareModalEl.classList.remove("visible");
  compendiumModalEl.classList.remove("visible");
  metaModalEl.classList.remove("visible");
  if (botModalEl) botModalEl.classList.remove("visible");
  pauseMenuEl.classList.remove("visible");
  settingsModalEl.classList.remove("visible");
  levelUpEl.classList.remove("visible");
  luWindowEl.classList.remove("gold");
  victoryModalEl.classList.remove("visible");
  if (vicWindowEl) vicWindowEl.classList.remove("silent-throat");
  if (vicSilentThroatEl) vicSilentThroatEl.classList.remove("visible");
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
    runClearedTimeline: Boolean(
      (waves.completedTimeline || sim.runVictoryEarned) &&
        (sim.bookMode === "full" || !IS_FULL_EDITION)
    ),
    deferSave: true,
  });

  const rawResDelta =
    deltaTime * (MENU_PROGRESSION_CONFIG.resonancePerSec ?? 1.0) +
    deltaKills * (MENU_PROGRESSION_CONFIG.resonancePerKill ?? 0.4) +
    deltaBosses * (MENU_PROGRESSION_CONFIG.resonancePerBoss ?? 45);
  if (rawResDelta > 0) {
    runResonanceEarned += rawResDelta;
    const wholeResDelta = Math.floor(runResonanceEarned) - runSavedResonance;
    if (wholeResDelta > 0) {
      runSavedResonance += wholeResDelta;
      if (!runSealBrokenThisRun) {
        const sealRes = storage.advanceMenuSeal(wholeResDelta, {
          allowBreak: true,
          deferSave: true,
        });
        if (sealRes.brokeSeal) {
          runSealBrokenThisRun = true;
          runUnsealedRite = sealRes.brokeSeal;
        }
      }
    }
  }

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

function resetWorldState(metaModsOverride = null, singerId = null, bookModeId = null, sealsOverride = null) {
  upgradeModalMode = "levelup";
  currentChoices = [];
  currentChestInfo = null;
  lastVictoryBossName = getFinalTimelineBossName();
  weaponHudDirty = true;
  hudCache.hp = "";
  hudCache.hpNum = -1;
  hudCache.maxHpNum = -1;
  hudCache.killsNum = -1;
  hudCache.timeSec = -1;
  hudCache.xpVal = -1;
  hudCache.xpMax = -1;
  hudCache.surgeGlyph = "";
  hudCache.surgeAccent = "";
  fieldNotice = null;
  stageNotice = null;
  stageNoticeQueue.length = 0;
  achNotice = null;
  achNoticeQueue.length = 0;
  pauseEggTimestamps.length = 0;
  echoDeathState = null;
  resetBossArenaState();
  simAccumulator = 0;

  runAwardedCredits = 0;
  runReportedCredits = 0;
  runLastResumeReason = null;
  lastModalCreditsGain = 0;
  runRevivesUsed = 0;
  runSavedTime = 0;
  runSavedKills = 0;
  runSavedBosses = 0;
  runSealBrokenThisRun = false;
  runUnsealedRite = null;
  runResonanceEarned = 0;
  runSavedResonance = 0;
  perf.spikes.length = 0;
  perf.lastSpike = null;

  const activeMods = metaModsOverride || meta.getModifiers();
  const resolvedSingerId = resolveSinger(singerId || getEffectiveSelectedSinger()).id;
  const resolvedBookId = resolveBookMode(bookModeId || getEffectiveSelectedBook()).id;
  const activeSeals =
    sealsOverride !== null
      ? sealsOverride
      : metaModsOverride
        ? metaModsOverride.seals || []
        : storage.isMenuUnlocked("seals")
          ? meta.getActiveSeals()
          : [];
  sim.reset(activeMods, {
    singerId: resolvedSingerId,
    bookMode: resolvedBookId,
    seals: activeSeals,
  });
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
  pendingMenuUnsealedRite = null;
  sandboxRun = isSandbox;
  const prevStats = storage.getStats();
  runBaselineBestTime = prevStats.bestTime || 0;
  runBaselineBestLevel = prevStats.highestLevel || 1;
  runBaselineBestStageIndex = prevStats.bestStageIndex ?? -1;
  runBaselineTimelineCleared = Boolean(prevStats.bestTimelineCleared);

  const activeSingerId = resolveSinger(
    options.singerId || (options.keepBot ? DEFAULT_SINGER_ID : getEffectiveSelectedSinger())
  ).id;
  const activeBookId = resolveBookMode(
    options.bookMode || (options.keepBot ? DEFAULT_BOOK_MODE : getEffectiveSelectedBook())
  ).id;

  clearInputs();
  resetWorldState(
    options.metaModifiers || liveBotMetaOverride || null,
    activeSingerId,
    activeBookId,
    Array.isArray(options.seals) ? options.seals : null
  );

  const isZeroMeta = liveBotMetaOverride
    ? (liveBotMetaOverride._totalLevels || 0) === 0
    : !meta.isEnabled() || meta.getTotalUpgradeLevels() === 0;
  compendium.onRunStart({
    isZeroMeta,
    sandbox: sandboxRun,
    singerId: activeSingerId,
    bookMode: activeBookId,
  });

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
    audio.playUiClick("confirm");
  }
  if (upgrades.pendingLevelUps > 0) {
    if (liveBotActive) {
      handleLiveBotUpgrades(null);
    } else {
      openUpgradeModal("levelup");
    }
  }
  updateHud();
}

function openMainMenu({ keepSavedRun = false } = {}) {
  cancelBackgroundSave();
  if (runActive && !sandboxRun) {
    commitRunProgress();
  }
  const justUnsealed = !sandboxRun ? runUnsealedRite : null;
  if (!keepSavedRun && !sandboxRun) {
    storage.clearSavedRun();
  }
  runActive = false;
  sandboxRun = false;
  compendium.setSandbox(false);
  stopLiveBot({ resetSpeed: true, restoreMeta: true });

  clearInputs();
  resetWorldState(null);
  if (justUnsealed) {
    pendingMenuUnsealedRite = justUnsealed;
    menuArt.triggerSealPulse(justUnsealed.color);
    audio.playRiteUnsealed(getSealIndexForRite(justUnsealed));
  }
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
  const endDisplay = Math.max(1, (info.endStageIndex ?? info.total - 1) + 1);
  const bookNum = info.index >= 22 ? 3 : info.index >= 11 ? 2 : 1;
  const bookPrefix = !info.endlessMode && info.total > 11 ? `B${bookNum} ` : "";
  const stageTag = info.endlessMode
    ? `∞ Wave`
    : `${bookPrefix}Stage ${info.index + 1}/${endDisplay}`;
  const sealsCount = (sim.sealModifiers?.seals || []).length;
  const sealTag = sealsCount > 0 ? ` • SEALS ${sealsCount}` : "";
  const botTag = liveBotActive && !liveBotHideBadge ? ` • BOT ${timeScale}x` : "";
  return `▸ ${stageTag} • Level ${upgrades.level} • KO ${weapons.kills} • HP ${player.hp}/${player.maxHp}${sealTag}${botTag}`;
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
    const hasPikeboneTrigger =
      sim.singerId === "aino" || (upgrades.weaponLevels.kantele_string || 0) > 0;
    if (hasPikeboneTrigger) {
      const now = performance.now();
      pauseEggTimestamps.push(now);
      while (pauseEggTimestamps.length > 0 && now - pauseEggTimestamps[0] > 4000) {
        pauseEggTimestamps.shift();
      }
      if (pauseEggTimestamps.length >= 3) {
        pauseEggTimestamps.length = 0;
        clearPauseTuningFlash();
        audio.silenceMusicBriefly(1150);
        audio.playEggPikeboneScale();
        if (pauseHeadingEl) {
          pauseHeadingEl.textContent = "TUNING...";
        }
        pauseTuningTimer = setTimeout(() => {
          pauseTuningTimer = null;
          if (pauseHeadingEl) {
            pauseHeadingEl.textContent = "PAUSE · HALTED";
          }
        }, 1150);
      }
    }
  }
}

function resumeFromPause() {
  if (gameState !== "paused") return;
  clearInputs();
  clearPauseTuningFlash();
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
  audio.playUiClick("back");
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
    const nextMusicVol = !nextMusicMuted && cur.musicVolume <= 0 ? (SETTINGS_CONFIG.defaultMusicVolume ?? 0.7) : cur.musicVolume;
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
  const nextVol = !nextMuted && cur.musicVolume <= 0 ? (SETTINGS_CONFIG.defaultMusicVolume ?? 0.7) : cur.musicVolume;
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
      : upgrades.getChestChoices(3, sim.getChestContext(chestInfo));
    const hasReforge = currentChoices.some((c) => c.isReforge);
    const hasEvolution = currentChoices.some((c) => c.isEvolution && !c.isReforge);
    luHeadingEl.textContent = hasReforge
      ? "❖ SAMPO CHEST · TIER-3 REFORGE"
      : hasEvolution
        ? "▣ BOSS CHEST · EVOLUTION READY"
        : "▣ BOSS CHEST · REWARD";
    luLevelTagEl.textContent =
      healed > 0
        ? `+${healed} HP`
        : hasReforge
          ? "REFORGE ❖"
          : hasEvolution
            ? "EVOLUTION"
            : "LOOT";
    const healNote = healed > 0 ? ` (+${healed} HP restored)` : "";
    luSubtitleEl.textContent = hasReforge
      ? `▸ ${chestInfo?.bossName || "Boss"} felled${healNote} — choose a Tier-3 Sampo Reforge branch [1-3]`
      : hasEvolution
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
    luHeadingEl.textContent = "LEVEL UP · UPGRADE";
    luLevelTagEl.textContent = `LV ${upgrades.level}`;
    luSubtitleEl.textContent = `▸ Level ${upgrades.level} reached — choose 1 upgrade [1-3]`;
    if (luVerseEl) {
      luVerseEl.textContent = "";
      luVerseEl.classList.add("hidden");
    }
  }

  renderUpgradeCards();
  updateUpgradeRerollUi();

  levelUpEl.classList.add("visible");
  if (!restored) {
    saveCurrentRunSnapshot();
  }
  updateHud();
}

function updateUpgradeRerollUi() {
  if (!luRerollWrapEl || !luRerollBtn) return;
  const show = IS_FULL_EDITION && upgradeModalMode === "levelup";
  luRerollWrapEl.classList.toggle("hidden", !show);
  if (!show) return;

  const left = Math.max(0, upgrades.rerollsLeft || 0);
  const max = Math.max(0, upgrades.maxRerolls || 0);
  const hasRerolls = left > 0;

  luRerollBtn.disabled = !hasRerolls;
  luRerollBtn.classList.toggle("gold-btn", hasRerolls);
  luRerollBtn.classList.toggle("disabled", !hasRerolls);

  if (hasRerolls) {
    luRerollBtn.textContent = `▸ [R] REROLL CHOICES (${left} LEFT)`;
  } else if (max > 0) {
    luRerollBtn.textContent = `▸ [R] REROLL CHOICES (0/${max} LEFT)`;
  } else if (!sandboxRun && !meta.isEnabled() && meta.getUpgradeLevel("rerolls") > 0) {
    luRerollBtn.textContent = "▸ REROLL OFF (0-META CHALLENGE)";
  } else {
    luRerollBtn.textContent = "▸ REROLL LOCKED (META SHOP: FATE-WEAVE)";
  }
}

function rerollLevelUpChoices() {
  if (gameState !== "levelup" || upgradeModalMode !== "levelup") return;
  if (isModalGuarded()) return;
  if ((upgrades.rerollsLeft || 0) <= 0) return;

  const excludeIds = currentChoices.map((c) => c.id);
  const next = upgrades.rerollChoices(3, excludeIds);
  if (!next || next.length === 0) return;

  currentChoices = next;
  audio.unlock();
  audio.playUiClick();
  renderUpgradeCards();
  updateUpgradeRerollUi();
  saveCurrentRunSnapshot();
}

function renderUpgradeCards() {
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
      const wDef = WEAPONS[choice.id.slice("weapon:".length)];
      flavorText = wDef?.hint || wDef?.flavor || "";
    } else if (choice.id.startsWith("passive:")) {
      flavorText = PASSIVES[choice.id.slice("passive:".length)]?.flavor || "";
    } else if (choice.id.startsWith("evolution:")) {
      const eDef = EVOLUTIONS[choice.id.slice("evolution:".length)];
      flavorText = eDef?.hint || eDef?.flavor || "";
    } else if (choice.id.startsWith("reforge:")) {
      const rDef = REFORGES[choice.id.slice("reforge:".length)];
      flavorText = rDef?.hint || rDef?.flavor || "";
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

  if (choice.id.startsWith("reforge:")) {
    const refId = choice.id.slice("reforge:".length);
    const refDef = REFORGES[refId];
    const refRamp =
      refDef?.vfx?.reforgeScreenPulse ||
      refDef?.vfx?.ramp ||
      "solar_gold";
    audio.playReforge();
    particles.spawnReforgeSpectacle(player.x, player.y, refRamp);
    if (refDef) {
      showFieldNotice(
        `❖ REFORGED · ${refDef.name.toUpperCase()} (${refDef.ruleTag || "TIER 3"})`,
        PALETTE.goldBright,
        2.6,
        "reforge"
      );
    }
  } else if (choice.id.startsWith("evolution:")) {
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

function triggerVictoryModal(bossName = getFinalTimelineBossName(), { fromRestore = false } = {}) {
  if (gameState === "victory") return;
  if (liveBotActive) {
    logLiveBotSummary("victory");
    stopLiveBot({ resetSpeed: true, restoreMeta: false });
  }

  lastVictoryBossName = bossName || getFinalTimelineBossName();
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
  if (!fromRestore && !sandboxRun && runUnsealedRite) {
    audio.playRiteUnsealed(getSealIndexForRite(runUnsealedRite), { delay: 0.52 });
  }
  particles.spawnPickupEffect(player.x, player.y, "evolution");

  const achPart =
    vicUnlocked.length > 0
      ? ` • ★ DEED READY: ${vicUnlocked.map((a) => a.name).join(", ")}`
      : "";
  const activeBook = sim.getBookMode();
  const clearedLabel =
    activeBook.id === "full"
      ? "Books I–III cleared!"
      : `${activeBook.shortLabel} cleared!`;
  if (vicHeadingEl) {
    vicHeadingEl.textContent = cleanUiSep(activeBook.victoryHeading || BOOK_LORE.victoryHeading);
  }
  if (vicBookTagEl) {
    vicBookTagEl.textContent = activeBook.tag || BOOK_LORE.victoryTag || "[BOOK I]";
  }
  const sealPart =
    !sandboxRun && runUnsealedRite
      ? ` • ❖ ${runUnsealedRite.revealTitle} (${runUnsealedRite.revealLabel})`
      : "";
  vicSubtitleEl.textContent = `▸ ${lastVictoryBossName} sung under — ${clearedLabel}${achPart}${sealPart}`;
  if (vicVerseEl) {
    vicVerseEl.textContent = `« ${activeBook.victoryVerse || BOOK_LORE.victoryVerse} »`;
  }
  vicRecordTagEl.classList.toggle("visible", isNewBestTime);
  vicCreditsTagEl.textContent = sandboxRun
    ? `TEST RUN (SANDBOX) · +${newlyEarned} ${sym} (NOT SAVED)`
    : `${sym} +${newlyEarned} CREDITS (INCL. VICTORY BONUS) • BALANCE: ${currency} ${sym}`;
  renderUnsealedBanner(vicUnsealedBannerEl, sandboxRun ? null : runUnsealedRite);
  updateUnclaimedBanner(vicUnclaimedBannerEl);
  renderCampaignBox(vicCampaignBoxEl, "run");
  vicTimeEl.textContent = formatTime(sim.elapsedTime);
  vicLevelEl.textContent = `LV ${upgrades.level}`;
  vicKillsEl.textContent = String(weapons.kills);
  vicBossesEl.textContent = String(sim.runBossesDefeated);

  const isSilentThroat = sim.singerId === "vaino" && (sim.runSurgesUsed || 0) === 0;
  if (vicWindowEl) vicWindowEl.classList.toggle("silent-throat", isSilentThroat);
  if (vicSilentThroatEl) vicSilentThroatEl.classList.toggle("visible", isSilentThroat);

  const showVicDemo = !IS_FULL_EDITION;
  if (vicDemoBoxEl) {
    vicDemoBoxEl.classList.toggle("hidden", !showVicDemo);
    if (showVicDemo) {
      if (vicDemoListEl) {
        vicDemoListEl.textContent =
          DEMO_STORE_CONFIG?.highlights ||
          "Books II–III (33 Stages) · 9 Guardians & Arenas · 4 Singers · Tier-3 Sampo Reforges";
      }
      if (vicDemoCarryEl) {
        vicDemoCarryEl.textContent =
          DEMO_STORE_CONFIG?.carryOverNote ||
          "Your progress carries over to the Full Edition.";
      }
      if (vicDemoStatusEl) {
        vicDemoStatusEl.textContent = "";
      }
    }
  }
  if (vicFullBtn) {
    vicFullBtn.classList.toggle("hidden", !showVicDemo);
    if (showVicDemo) {
      vicFullBtn.textContent = getDemoStoreAction().vicLabel;
    }
  }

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

function resolveDeathHint() {
  const src = sim.lastDamageSource || {};
  const kind = src.kind;
  const detail = src.detail;

  if (kind === "projectile" && detail === "mirror_shell_reflect") {
    return DEATH_HINTS.mirror_shell_reflect;
  }
  if (kind === "projectile" && detail === "swan_emerge") {
    return DEATH_HINTS.swan_emerge;
  }
  if (kind === "hazard_zone" && detail === "hex_brand") {
    return DEATH_HINTS.hex_brand;
  }
  if (kind === "hazard_zone" && detail === "ichor_burst") {
    return DEATH_HINTS.mire_leech_ichor;
  }
  if (kind === "shatter_blast") {
    return DEATH_HINTS.shatter_hulk_blast;
  }

  const activeBosses = enemies.getActiveBosses();
  const hasBoss = (type) => activeBosses.some((b) => b.type === type);

  if (kind === "hazard_ring" && hasBoss("boss_colossus")) {
    return DEATH_HINTS.boss_colossus_ring;
  }
  const enragedForge = activeBosses.some(
    (b) => (b.type === "boss_forge_a" || b.type === "boss_forge_b") && b.enraged
  );
  if (
    enragedForge &&
    (src.enraged ||
      kind === "hazard_ring" ||
      (kind === "enemy" && (detail === "boss_forge_a" || detail === "boss_forge_b")))
  ) {
    return DEATH_HINTS.forge_twin_enraged;
  }
  const activeWarden = activeBosses.find((b) => b.type === "boss_warden");
  if (activeWarden && enemies.countPylonsForBoss(activeWarden.id) > 0) {
    return DEATH_HINTS.boss_warden_pylon;
  }
  const activePike = activeBosses.find((b) => b.type === "boss_pike");
  if (activePike && enemies.countJawbonePillarsForBoss(activePike.id) > 0) {
    return DEATH_HINTS.boss_pike_pillar;
  }
  if (hasBoss("boss_vortex")) {
    return DEATH_HINTS.boss_vortex;
  }

  for (let i = 0; i < pickups.list.length; i++) {
    const p = pickups.list[i];
    if (p.type === "field_item" && p.itemId === "verse_shrine") {
      const shrineR = (p.cfg?.ringRadius || 2.85) + 1.5;
      if (Math.hypot(player.x - p.x, player.y - p.y) <= shrineR) {
        return DEATH_HINTS.verse_shrine;
      }
    }
  }

  if (kind === "enemy" && (detail === "splitter" || detail === "shard")) {
    return DEATH_HINTS.splitter_shard;
  }
  if (kind === "projectile" && detail === "shooter") {
    return DEATH_HINTS.shooter_proj;
  }

  return null;
}

function startEchoDeathSequence() {
  cancelBackgroundSave();
  clearInputs();
  gameState = "echo_death";
  updateThumbPauseUi();
  const sx = sim.echoMirror.x;
  const sy = sim.echoMirror.y;
  const dx = player.x - sx;
  const dy = player.y - sy;
  const len = Math.max(0.001, Math.hypot(dx, dy));
  echoDeathState = {
    timer: 0,
    duration: 1.2,
    x: sx,
    y: sy,
    stepX: sx + (dx / len) * Math.min(1.0, len),
    stepY: sy + (dy / len) * Math.min(1.0, len),
    shifted: false,
  };
}

function triggerGameOver() {
  if (gameState === "gameover") return;
  echoDeathState = null;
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
  if (!sandboxRun && runUnsealedRite) {
    audio.playRiteUnsealed(getSealIndexForRite(runUnsealedRite), { delay: 0.42 });
  }

  levelUpEl.classList.remove("visible");
  luWindowEl.classList.remove("gold");
  victoryModalEl.classList.remove("visible");
  if (goSubtitleEl) {
    const deathHint = resolveDeathHint();
    goSubtitleEl.textContent = deathHint
      ? `▸ « ${deathHint} »`
      : "▸ The mire claimed the refrain.";
    goSubtitleEl.classList.toggle("hint-active", Boolean(deathHint));
  }
  goRecordTagEl.classList.toggle("visible", isNewBestTime);
  goCreditsTagEl.textContent = formatGameOverCreditsBanner(newlyEarned, currency);
  renderUnsealedBanner(goUnsealedBannerEl, sandboxRun ? null : runUnsealedRite);
  updateUnclaimedBanner(goUnclaimedBannerEl);
  renderCampaignBox(goCampaignBoxEl, "run");
  goTimeEl.textContent = formatTime(sim.elapsedTime);
  goKillsEl.textContent = String(weapons.kills);
  goLevelEl.textContent = String(upgrades.level);
  renderNearCompletion(goNearWrapEl, goNearListEl);
  goFeedbackEl.textContent =
    sandboxRun || runUnsealedRite
      ? ""
      : formatMysteryGaugeLine(storage.getMysteryGaugeState(), null);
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
    `+ REVIVE · +${player.hp} HP (-${paid.cost} ${sym})`,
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
window.addEventListener("resize", () => {
  grid.resize();
  menuArt.resize();
  syncHudSafeTopRows();
});
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", () => {
    grid.resize();
    menuArt.resize();
    syncHudSafeTopRows();
  });
}

document.addEventListener("visibilitychange", () => {
  audio.setAppHidden(document.hidden);
  if (document.hidden) {
    clearInputs();
    storage.flush();
    if (runActive && !sandboxRun && !liveBotActive && player.hp > 0) {
      saveCurrentRunSnapshot();
    }
    if (gameState === "playing") {
      openPauseMenu({ skipSave: true });
    }
  } else {
    lastTime = performance.now();
    syncGameMusic(false);
  }
});

window.addEventListener("blur", () => {
  clearInputs();
});

window.addEventListener("pagehide", () => {
  clearInputs();
  audio.setAppHidden(true);
  storage.flush();
  if (runActive && !sandboxRun && !liveBotActive && player.hp > 0) {
    saveCurrentRunSnapshot();
  }
});

window.addEventListener("pointerdown", (e) => {
  audio.unlock();
  clearGamepadFocus();
  if (e.pointerType === "touch") {
    setInputMode("touch");
  } else if (e.pointerType === "mouse") {
    setInputMode("pc");
  }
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
  thumbSurgeBtn.addEventListener("pointerup", (e) => {
    e.stopPropagation();
  });
  thumbSurgeBtn.addEventListener("pointercancel", (e) => {
    e.stopPropagation();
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
if (menuConfigBtn) {
  menuConfigBtn.addEventListener("click", () => {
    audio.unlock();
    openPrepareModal();
    audio.playUiClick();
  });
}
if (menuUnsealedBannerEl) {
  menuUnsealedBannerEl.addEventListener("click", () => {
    audio.unlock();
    dismissMenuUnsealedBanner();
    audio.playUiClick();
  });
}
if (prepStartBtn) {
  prepStartBtn.addEventListener("click", () => handlePrepStartClick());
}
if (prepBackBtn) {
  prepBackBtn.addEventListener("click", () => {
    audio.unlock();
    closePrepareModal();
  });
}
if (prepSealsEditBtn) {
  prepSealsEditBtn.addEventListener("click", () => {
    audio.unlock();
    openMetaModal({ tab: "seals", returnTo: "prepare" });
    audio.playUiClick();
  });
}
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
if (compBodyEl) {
  compBodyEl.addEventListener(
    "wheel",
    (e) => {
      if (e.deltaY > 4) registerRunoOverscroll();
    },
    { passive: true }
  );
  compBodyEl.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches && e.touches.length === 1 && isCompBodyAtBottom()) {
        runoTouchStartY = e.touches[0].clientY;
      } else {
        runoTouchStartY = null;
      }
    },
    { passive: true }
  );
  compBodyEl.addEventListener(
    "touchend",
    (e) => {
      if (runoTouchStartY !== null && e.changedTouches && e.changedTouches.length === 1) {
        const dy = runoTouchStartY - e.changedTouches[0].clientY;
        if (dy > 24) registerRunoOverscroll();
      }
      runoTouchStartY = null;
    },
    { passive: true }
  );
}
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
function syncDesktopDisplayUi() {
  const desktop = window.stuDesktop;
  if (!desktop || !desktop.isDesktop || !setFullscreenBtn) return;
  const fs = Boolean(desktop.isFullscreen());
  setFullscreenBtn.textContent = fs ? "▸ FULLSCREEN: ON" : "▸ FULLSCREEN: OFF";
  setFullscreenBtn.classList.toggle("primary", fs);
}
if (window.stuDesktop && window.stuDesktop.isDesktop) {
  if (menuQuitBtn) {
    menuQuitBtn.classList.remove("hidden");
    menuQuitBtn.addEventListener("click", () => {
      storage.flush();
      window.stuDesktop.quit();
    });
  }
  if (setDisplayGroupEl) {
    setDisplayGroupEl.classList.remove("hidden");
  }
  if (setSaveDirHintEl) {
    const saveDir = window.stuDesktop.getSaveDir();
    if (saveDir) setSaveDirHintEl.textContent = `SAVE DIR: ${saveDir}`;
  }
  if (setFullscreenBtn) {
    setFullscreenBtn.addEventListener("click", () => {
      audio.unlock();
      window.stuDesktop.toggleFullscreen();
      syncDesktopDisplayUi();
      audio.playUiClick();
    });
  }
  window.addEventListener("resize", () => {
    if (setFullscreenBtn && setFullscreenBtn.offsetParent !== null) {
      syncDesktopDisplayUi();
    }
  });
  syncDesktopDisplayUi();
}
if (menuVersionTagEl) {
  menuVersionTagEl.addEventListener("click", handleVersionTagTap);
}
if (menuFullBtn) {
  menuFullBtn.addEventListener("click", () => {
    audio.unlock();
    audio.playUiClick();
    openDemoStoreLink(document.getElementById("menu-feedback"));
  });
}
if (prepFullBtn) {
  prepFullBtn.addEventListener("click", () => {
    audio.unlock();
    audio.playUiClick();
    openDemoStoreLink(prepFeedbackEl);
  });
}
if (vicFullBtn) {
  vicFullBtn.addEventListener("click", () => {
    if (isModalGuarded()) return;
    audio.unlock();
    audio.playUiClick();
    openDemoStoreLink(vicDemoStatusEl);
  });
}
syncDemoStoreUi();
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

if (metaTabUpgradesBtn) {
  metaTabUpgradesBtn.addEventListener("click", () => {
    audio.unlock();
    setMetaShopTab("upgrades");
    audio.playUiClick();
  });
}
if (metaTabSealsBtn) {
  metaTabSealsBtn.addEventListener("click", () => {
    audio.unlock();
    setMetaShopTab("seals");
    audio.playUiClick();
  });
}
if (metaSealsClearBtn) {
  metaSealsClearBtn.addEventListener("click", () => {
    audio.unlock();
    if (meta.getActiveSeals().length === 0) {
      audio.playUiError();
      setMetaFeedback("▲ No active Runic Seals to clear.", true);
      return;
    }
    meta.clearSeals();
    audio.playUiClick();
    setMetaFeedback("✓ All Runic Seals cleared.", false);
    updateMenuStatsUi();
    renderMetaShop();
  });
}
if (luRerollBtn) {
  luRerollBtn.addEventListener("click", () => {
    audio.unlock();
    rerollLevelUpChoices();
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
    metaVisitRefundCount += 1;
    if (metaVisitRefundCount >= 3 && !metaIronTiresActive) {
      metaIronTiresActive = true;
      audio.playEggAnvilDouble();
    } else {
      audio.playMetaRefund();
    }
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
  runSealBrokenThisRun = false;
  runUnsealedRite = null;
  pendingMenuUnsealedRite = null;
  runResonanceEarned = 0;
  runSavedResonance = 0;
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
  setFeedbackEl.textContent = "✓ Stats, credits, meta upgrades, seals, and compendium reset.";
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
    const eggKey = raw.trim().toUpperCase();
    if (FORBIDDEN_STANZA_RESPONSES[eggKey]) {
      hideImportConfirmation();
      eggGridSweep = { timer: 0.9, duration: 0.9 };
      audio.playEggForbiddenStanza();
      setBackupFeedback(FORBIDDEN_STANZA_RESPONSES[eggKey], true);
      return;
    }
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
  if (!e.key) return;
  audio.unlock();
  clearGamepadFocus();
  setInputMode("pc");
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
    } else if (k === "1" || k === "2" || k === "3" || k === "4") {
      if (storage.isMenuUnlocked("singers")) {
        const singers = getAvailableSingers();
        const picked = singers[Number(k) - 1];
        if (picked) {
          e.preventDefault();
          selectSinger(picked.id, { playSound: true });
        }
      }
    } else if (k === "arrowleft" || k === "arrowright") {
      if (storage.isMenuUnlocked("singers") && getAvailableSingers().length > 1) {
        e.preventDefault();
        cycleSelectedSinger(k === "arrowright" ? 1 : -1);
      }
    } else if (k === "b") {
      if (storage.isMenuUnlocked("books") && getAvailableBookModes().length > 1) {
        e.preventDefault();
        cycleSelectedBookMode(1);
      }
    } else if (k === "n") {
      e.preventDefault();
      handleStartNewRunClick();
    } else if (k === "c") {
      if (storage.isMenuUnlocked("compendium")) {
        e.preventDefault();
        openCompendiumModal();
        audio.playUiClick();
      }
    } else if (k === "u") {
      if (storage.isMenuUnlocked("meta")) {
        e.preventDefault();
        openMetaModal();
        audio.playUiClick();
      }
    } else if (k === "p") {
      if (menuConfigBtn && !menuConfigBtn.classList.contains("hidden")) {
        e.preventDefault();
        openPrepareModal();
        audio.playUiClick();
      }
    } else if (k === "escape") {
      if (pendingMenuUnsealedRite) {
        e.preventDefault();
        dismissMenuUnsealedBanner();
        audio.playUiClick();
      }
    } else if (k === "s") {
      e.preventDefault();
      openSettingsModal("menu");
      audio.playUiClick();
    }
    return;
  }

  if (gameState === "prepare") {
    if (k === "escape" || k === "q" || k === "p") {
      e.preventDefault();
      closePrepareModal();
    } else if (k === "enter" || k === " ") {
      e.preventDefault();
      handlePrepStartClick();
    } else if (k === "1" || k === "2" || k === "3" || k === "4") {
      if (storage.isMenuUnlocked("singers")) {
        const singers = getAvailableSingers();
        const picked = singers[Number(k) - 1];
        if (picked) {
          e.preventDefault();
          selectSinger(picked.id, { playSound: true });
        }
      }
    } else if (k === "arrowleft" || k === "arrowright") {
      if (storage.isMenuUnlocked("singers") && getAvailableSingers().length > 1) {
        e.preventDefault();
        cycleSelectedSinger(k === "arrowright" ? 1 : -1);
      }
    } else if (k === "b") {
      if (storage.isMenuUnlocked("books") && getAvailableBookModes().length > 1) {
        e.preventDefault();
        cycleSelectedBookMode(1);
      }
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
    } else if (k === "arrowdown" && selectedCompMode === "songbook") {
      registerRunoOverscroll();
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
    } else if (k === "r") {
      e.preventDefault();
      rerollLevelUpChoices();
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

window.addEventListener("keyup", (e) => {
  if (e.key) keys.delete(e.key.toLowerCase());
});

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

  // Toinen kosketus ei kaappaa aktiivista joystick-sormea
  if (pointerActive && activePointerId !== null && activePointerId !== e.pointerId) {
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
  activePointerId = e.pointerId;
  pointerStart.x = e.clientX;
  pointerStart.y = e.clientY;
  pointerCurrent.x = e.clientX;
  pointerCurrent.y = e.clientY;
});

canvas.addEventListener("pointermove", (e) => {
  if (!pointerActive || gameState !== "playing") return;
  if (activePointerId !== null && e.pointerId !== activePointerId) return;
  e.preventDefault();
  pointerCurrent.x = e.clientX;
  pointerCurrent.y = e.clientY;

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
  if (e && activePointerId !== null && e.pointerId !== activePointerId) {
    return;
  }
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
  activePointerId = null;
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
  if (gameState === "prepare") return prepareModalEl;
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
  } else if (gameState === "prepare") {
    closePrepareModal();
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
    setInputMode("pc");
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
      setInputMode("pc");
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
  if ((gameState === "menu" || gameState === "prepare") && (lbPressed || rbPressed)) {
    if (storage.isMenuUnlocked("singers")) {
      cycleSelectedSinger(rbPressed ? 1 : -1);
    }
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
  moveVecOut.x = x;
  moveVecOut.y = y;
  return moveVecOut;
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
    singer = DEFAULT_SINGER_ID,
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
      singerId: resolveSinger(singer).id,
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
  listSingers() {
    const active = storage.getSelectedSinger();
    const rows = getAvailableSingers().map((s) => ({
      id: s.id,
      name: s.name,
      weapon: s.startWeapon,
      surge: s.surge.name,
      cd: `${s.surge.cooldown}s`,
      selected: s.id === active,
    }));
    console.table(rows);
    return rows;
  },
  setSinger(singerId = DEFAULT_SINGER_ID) {
    const resolved = selectSinger(singerId, { playSound: false });
    console.info(`Selected Singer: "${resolved}" (${SINGERS[resolved].name}). Start a new run to play.`);
    return resolved;
  },
  listBooks() {
    const active = storage.getSelectedBook();
    const rows = getAvailableBookModes().map((b) => ({
      id: b.id,
      label: b.shortLabel,
      stages: `${b.startStageIndex + 1}..${b.endStageIndex + 1}`,
      starterKit: Boolean(b.starterKit),
      selected: b.id === active,
    }));
    console.table(rows);
    return rows;
  },
  setBook(bookModeId = DEFAULT_BOOK_MODE) {
    const resolved = selectBookMode(bookModeId, { playSound: false });
    console.info(`Selected Book Mode: "${resolved}" (${resolveBookMode(resolved).label}).`);
    return resolved;
  },
  progressionInfo() {
    const gauge = storage.getMysteryGaugeState();
    const singers = getAvailableSingers().map((s) => ({
      id: s.id,
      name: s.name,
      ...compendium.getSingerUnlockInfo(s.id),
    }));
    const info = {
      unlockedMenus: storage.getProgression().unlockedMenus,
      gauge,
      singers,
    };
    console.info("Progression:", info);
    return info;
  },
  unlockAllMenus() {
    const st = storage.unlockAllMenus();
    refreshMetaUiEverywhere();
    console.info(`All menu seals unlocked (${st.unlockedCount}/${st.totalCount}).`);
    return st;
  },
  unlockAllSingers() {
    for (const id of ["boss_warden_down", "boss_vortex_down", "boss_colossus_down"]) {
      compendium.forceUnlock(id);
      compendium.claimAchievement(id);
    }
    refreshMetaUiEverywhere();
    console.info("All 4 Singers unlocked (claimed Boss 1–3 deeds).");
    return compendium.getUnlockedSingers().map((s) => s.id);
  },
  resetProgression() {
    pendingMenuUnsealedRite = null;
    const st = storage.resetProgression();
    refreshMetaUiEverywhere();
    console.info(`Menu seals reset (${st.unlockedCount}/${st.totalCount}).`);
    return st;
  },
  testSealReveal(sealIdx = 0) {
    const seals = getAvailableMenuSeals();
    const clampedIdx = Math.max(0, Math.min(seals.length - 1, Math.floor(sealIdx || 0)));
    const rite = seals[clampedIdx];
    if (!rite) return null;
    audio.unlock();
    pendingMenuUnsealedRite = rite;
    runUnsealedRite = rite;
    menuArt.triggerSealPulse(rite.color);
    audio.playRiteUnsealed(clampedIdx);
    updateMenuStatsUi();
    if (gameState === "gameover") renderUnsealedBanner(goUnsealedBannerEl, rite);
    if (gameState === "victory") renderUnsealedBanner(vicUnsealedBannerEl, rite);
    console.info(`Previewing SEAL BROKEN // RITE UNSEALED for "${rite.id}" (${rite.revealTitle}).`);
    return rite;
  },
  listSeals() {
    const rows = meta.getSealCatalog().map((s) => ({
      id: s.id,
      name: s.name,
      reward: s.rewardLabel,
      active: s.active,
    }));
    console.table(rows);
    return rows;
  },
  toggleSeal(sealId = "seal_gale") {
    const res = meta.toggleSeal(sealId);
    refreshMetaUiEverywhere();
    console.info(`Seal "${sealId}": ${res.active ? "ON" : "OFF"}`, res.seals);
    return res;
  },
  surgeStatus() {
    const singer = sim.getSinger();
    const info = {
      singerId: singer.id,
      surgeName: singer.surge.name,
      variant: singer.surge.variant,
      cooldown: Math.round((player.surgeCooldown || 0) * 100) / 100,
      maxCooldown: player.surgeMaxCooldown,
      ready: player.canTriggerSurge(),
      buffTimer: Math.round((sim.surgeBuffTimer || 0) * 100) / 100,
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
  worldBuildingInfo() {
    const act = getCurrentWorldAct();
    const cfg = WORLD_BUILDING_CONFIG.acts?.[act];
    const info = {
      enabled: Boolean(WORLD_BUILDING_CONFIG.enabled),
      act,
      actId: cfg?.id || null,
      book: cfg?.book || 1,
      pattern: cfg?.pattern || null,
      chunkSize: WORLD_BUILDING_CONFIG.chunkSize,
      props: cfg?.props?.length || 0,
      verses: cfg?.verses?.length || 0,
      drawnCells: grid.lastStats.drawnCells,
      atlasGlyphs: grid.lastStats.atlasGlyphs,
      atlasPages: grid.lastStats.atlasPages,
      atlasMaxSlots: grid.lastStats.atlasMaxSlots,
    };
    console.info("World Building:", info);
    return info;
  },
  bossArenaInfo() {
    const info = {
      enabled: Boolean(BOSS_ARENA_CONFIG.enabled),
      active: bossArenaState.active,
      key: bossArenaState.key,
      mode: bossArenaState.mode,
      ax: Math.round(bossArenaState.ax * 10) / 10,
      ay: Math.round(bossArenaState.ay * 10) / 10,
      scale: Math.round(bossArenaState.scale * 100) / 100,
      alpha: Math.round(bossArenaState.alpha * 100) / 100,
      recenterPhase: bossArenaState.recenterPhase,
      phase: bossArenaState.phase,
      enraged: bossArenaState.enraged,
      atlasGlyphs: grid.lastStats.atlasGlyphs,
      atlasPages: grid.lastStats.atlasPages,
    };
    console.info("Boss Arena:", info);
    return info;
  },
  previewAct(actNum = 1) {
    const stageByAct = [0, 4, 8, 11, 15, 19, 22, 26, 30];
    const maxAct = IS_FULL_EDITION ? 9 : 3;
    const clamped = Math.max(1, Math.min(maxAct, Math.floor(Number(actNum) || 1)));
    this.jumpStage(stageByAct[clamped - 1]);
    return this.worldBuildingInfo();
  },
  toggleWorldBuilding(enabled) {
    WORLD_BUILDING_CONFIG.enabled =
      enabled === undefined ? !WORLD_BUILDING_CONFIG.enabled : Boolean(enabled);
    console.info(`World Building: ${WORLD_BUILDING_CONFIG.enabled ? "ON" : "OFF"}.`);
    return WORLD_BUILDING_CONFIG.enabled;
  },
  triggerEvolutionBurst(evoId = "supernova") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    audio.unlock();
    const ramp = EVOLUTIONS[evoId]?.vfx?.evoScreenPulse || EVOLUTIONS[evoId]?.vfx?.ramp || "bismuth_prism";
    audio.playEvolution();
    particles.spawnEvolutionSpectacle(player.x, player.y, ramp);
    console.info(`Triggered evolution spectacle ("${evoId}", ramp="${ramp}").`);
  },
  triggerReforgeBurst(reforgeId = "overload_rail") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    audio.unlock();
    const ramp = REFORGES[reforgeId]?.vfx?.reforgeScreenPulse || REFORGES[reforgeId]?.vfx?.ramp || "solar_gold";
    audio.playReforge();
    particles.spawnReforgeSpectacle(player.x, player.y, ramp);
    console.info(`Triggered Sampo Reforge spectacle ("${reforgeId}", ramp="${ramp}").`);
  },
  triggerMultiKill(tier = 3) {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    audio.unlock();
    const t = Math.max(1, Math.min(3, Math.floor(tier || 3)));
    particles.spawnMultiKillBurst(player.x, player.y, t);
    audio.playMultiKill(t);
    console.info(`Triggered Multi-Kill Resonance tier ${t}.`);
  },
  testAudioJuice() {
    audio.unlock();
    audio.xpStreak = 0;
    audio.lastXpAt = 0;
    for (let i = 0; i < 10; i++) {
      setTimeout(() => audio.playXp(i === 9 ? 5 : 1), i * 85);
    }
    setTimeout(() => audio.playCritHit(true), 1050);
    setTimeout(() => audio.playArmorBreak(), 1280);
    setTimeout(() => audio.playMirrorShieldBreak(), 1520);
    setTimeout(() => audio.playMultiKill(3), 1800);
    setTimeout(() => audio.playRiteUnsealed(2), 2300);
    console.info("Auditioning v1.9c-5 audio juice (10-note kantele XP, crit, armor break, mirror break, multikill T3, Rite Unsealed).");
  },
  triggerBossDeathFx(rampId = "bismuth_prism", archetype = "warden") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    audio.unlock();
    particles.spawnBossDeathSequence(player.x, player.y - 4, rampId);
    audio.playBossDefeated(archetype);
    console.info(`Triggered Boss Death Supernova + Audio (ramp="${rampId}", archetype="${archetype}").`);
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
      version: "v1.9c-8f",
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
    console.info(`Songbook fully inscribed (${sum.discoveredCount}/${sum.totalCount}).`);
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
    triggerVictoryModal(getFinalTimelineBossName());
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
    if (bossId === "boss_forge_twins") {
      const twins = enemies.spawnForgeTwins(grid.cols, grid.rows, player.x, player.y, 1, particles);
      updateHud();
      console.info(
        `Spawned Forge Twins: ${twins.map((b) => `${b.name} (HP ${b.maxHp})`).join(" & ")}.`
      );
      return twins;
    }
    const base = ENEMY_TYPES[bossId];
    if (!base || !base.isBoss) {
      const valid = [
        ...Object.values(ENEMY_TYPES)
          .filter((t) => t.isBoss)
          .map((t) => t.id),
        "boss_forge_twins",
      ];
      console.warn("Unknown boss:", bossId, "Valid:", valid);
      return null;
    }
    const boss = enemies.spawnNearPlayer(player.x, player.y, bossId, 11.5, 1, -Math.PI / 2, particles);
    updateHud();
    console.info(`Spawned boss: ${boss.name} (${boss.type}, HP ${boss.maxHp}).`);
    return boss;
  },
  clearEnemies() {
    waves.clearActiveBossTracking();
    enemies.list = [];
    enemies.projectiles = [];
    enemies.hazardRings = [];
    enemies.hazardZones = [];
    enemies.explodedZones = [];
    enemies.shatterBombs = [];
    enemies.detonatedShatterBlasts = [];
    enemies.elkPillars = [];
    enemies.breakerPads = [];
    enemies.swanCurrent = null;
    enemies.swanShoals = [];
    enemies.pikePools = [];
    enemies.sampoSectors = [];
    enemies.sampoTiles = [];
    enemies.pendingSungUnderBossIds = [];
    resetBossArenaState();
    updateHud();
    console.info("Cleared enemies, projectiles, hazard rings, zones, and boss obstacles.");
  },
  spawnHazard(typeId = "bog", dist = 5.0) {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const h = sim.hazards.spawnNearPlayer(typeId, player.x, player.y, dist, 0, { telegraph: 0.4 });
    if (!h) {
      console.warn("Unknown hazard:", typeId, "Valid: bog | frost_lane | verse_wall | resonance_circle");
      return null;
    }
    console.info(`Spawned hazard "${h.type}" (id=${h.id}) at (${h.x.toFixed(1)}, ${h.y.toFixed(1)}).`);
    return h;
  },
  spawnAllHazards() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const types = ["bog", "frost_lane", "verse_wall", "resonance_circle"];
    const spawned = types.map((t, idx) =>
      sim.hazards.spawnNearPlayer(t, player.x, player.y, 7.5, (idx / types.length) * Math.PI * 2, {
        telegraph: 0.6,
      })
    );
    console.info("Spawned all 4 Book II terrain hazards around player:", spawned.map((h) => h?.type));
    return spawned;
  },
  clearHazards() {
    sim.hazards.reset();
    player.setTerrainModifiers();
    console.info("Cleared all terrain hazards.");
  },
  hazardStatus() {
    const info = {
      activeCount: sim.hazards.list.length,
      hazards: sim.hazards.list.map((h) => ({
        id: h.id,
        type: h.type,
        state: h.state,
        life: Math.round(h.life * 10) / 10,
        charge: Math.round((h.charge || 0) * 100),
      })),
      enemyZones: enemies.hazardZones.length,
    };
    console.info("Hazards:", info);
    return info;
  },
  spawnBook2Pack() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    this.spawnAllHazards();
    this.spawnEnemy("cantor", 2);
    this.spawnEnemy("mire_leech", 3);
    this.spawnEnemy("mirror_shell", 2);
    console.info("Spawned Book II showcase pack (4 hazards + 2 Cantors + 3 Mire-Leeches + 2 Mirror-Shells).");
  },
  spawnTetherPair(dist = 9.5) {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const pair = enemies.spawnTetherPair(player.x, player.y, dist, 1, null, particles);
    console.info(`Spawned Tether-Pair (○─○) linked ids: ${pair.map((e) => e.id).join(" <-> ")}.`);
    return pair;
  },
  spawnBook3Enemies() {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    enemies.spawnTetherPair(player.x, player.y, 10.0, 1, 0, particles);
    enemies.spawnNearPlayer(player.x, player.y, "burrower", 9.5, 1, 2.0, particles);
    enemies.spawnNearPlayer(player.x, player.y, "burrower", 10.5, 1, -2.0, particles);
    enemies.spawnNearPlayer(player.x, player.y, "shatter_hulk", 8.5, 1, Math.PI, particles);
    enemies.spawnNearPlayer(player.x, player.y, "shatter_hulk", 11.2, 1, Math.PI + 0.25, particles);
    console.info("Spawned Book III enemies pack (1 Tether-Pair + 2 Burrowers + 2 Shatter-Hulks).");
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
  listReforges() {
    const rows = Object.values(REFORGES).map((r) => ({
      id: r.id,
      base: r.baseWeaponId,
      evolution: r.evolutionId,
      branch: r.branch,
      name: r.name,
      rule: r.ruleTag,
    }));
    console.table(rows);
    return rows;
  },
  prepReforge(weaponId = "pulse") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const wpn = WEAPONS[weaponId];
    const evo = upgrades.getEvolutionForWeapon(weaponId);
    if (!wpn || !evo) {
      console.warn("Unknown weapon:", weaponId, "Valid:", Object.keys(WEAPONS));
      return;
    }
    upgrades.weaponLevels[weaponId] = wpn.maxLevel;
    upgrades.passiveLevels[evo.passiveId] = Math.max(1, upgrades.passiveLevels[evo.passiveId] || 0);
    upgrades.evolutions[weaponId] = evo.id;
    delete upgrades.reforges[weaponId];
    upgrades.syncPlayerAndWeapons(player, weapons);
    sim.chestsOpened = Math.max(sim.chestsOpened, 6);
    pickups.spawnChest(player.x + 3.2, player.y, "SAMPO TEST BOSS", particles);
    updateHud();
    console.info(`Ready! ${evo.name} armed for Chest #7. Walk onto the golden ▣ chest to pick Branch A or B.`);
  },
  reforgeNow(reforgeId = "overload_rail") {
    if (gameState === "menu" || gameState === "compendium" || gameState === "meta") startNewRun();
    const ref = REFORGES[reforgeId];
    if (!ref) {
      console.warn("Unknown reforge:", reforgeId, "Valid:", Object.keys(REFORGES));
      return;
    }
    const evo = EVOLUTIONS[ref.evolutionId];
    const wpn = WEAPONS[ref.baseWeaponId];
    upgrades.weaponLevels[ref.baseWeaponId] = wpn.maxLevel;
    upgrades.passiveLevels[evo.passiveId] = Math.max(1, upgrades.passiveLevels[evo.passiveId] || 0);
    upgrades.evolutions[ref.baseWeaponId] = evo.id;
    upgrades.reforges[ref.baseWeaponId] = ref.id;
    upgrades.syncPlayerAndWeapons(player, weapons);
    handleCompendiumUnlocks(
      compendium.onUpgradeApplied({ choiceId: `reforge:${ref.id}`, upgrades, weapons })
    );
    storage.flush();
    audio.playReforge();
    particles.spawnReforgeSpectacle(player.x, player.y, ref.vfx?.reforgeScreenPulse || "solar_gold");
    updateHud();
    console.info(`Reforged ${evo.name} -> ${ref.name} (${ref.ruleTag}).`);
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
    const ids = Object.keys(FIELD_ITEMS).filter(
      (id) => !FIELD_ITEMS[id].edition || FIELD_ITEMS[id].edition !== "full" || IS_FULL_EDITION
    );
    ids.forEach((id, idx) => {
      const a = (idx / ids.length) * Math.PI * 2;
      pickups.spawnFieldItem(player.x + Math.cos(a) * 5.5, player.y + Math.sin(a) * 5.5, id, particles);
    });
    console.info(`Spawned all ${ids.length} field items around the player:`, ids);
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
    const choices = upgrades.getChestChoices(3, sim.getChestContext(chestOpened));
    const idx = liveBot.chooseUpgrade(choices, upgrades, player, "chest");
    if (choices[idx]) {
      upgrades.applyChoice(choices[idx].id, player, weapons, false);
      if (choices[idx].id.startsWith("reforge:")) {
        const refId = choices[idx].id.slice("reforge:".length);
        const refRamp =
          REFORGES[refId]?.vfx?.reforgeScreenPulse ||
          REFORGES[refId]?.vfx?.ramp ||
          "solar_gold";
        particles.spawnReforgeSpectacle(player.x, player.y, refRamp);
      } else if (choices[idx].id.startsWith("evolution:")) {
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
          compendium.onTick({ dt: FIXED_DT, sim, tick, runRevivesUsed })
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
        if (!liveBotActive && !CAPTURE_MODE && sim.echoMirror && sim.echoMirror.timer > 0) {
          startEchoDeathSequence();
        } else {
          triggerGameOver();
        }
        break;
      }
    }

    simMs = performance.now() - simT0;
    const hudT0 = performance.now();
    updateHud();
    hudMs = performance.now() - hudT0;
  } else if (gameState === "echo_death" && echoDeathState) {
    simAccumulator = 0;
    echoDeathState.timer += frameDt;
    if (!echoDeathState.shifted && echoDeathState.timer >= 0.42) {
      echoDeathState.shifted = true;
      echoDeathState.x = echoDeathState.stepX;
      echoDeathState.y = echoDeathState.stepY;
    }
    if (echoDeathState.timer >= echoDeathState.duration) {
      triggerGameOver();
    }
  } else {
    simAccumulator = 0;
  }

  const atlasBefore = grid.atlasGlyphCount;
  const drawT0 = performance.now();
  const showingMenuArt =
    gameState === "menu" ||
    gameState === "prepare" ||
    gameState === "compendium" ||
    gameState === "meta" ||
    gameState === "botstudio";
  const showingSettingsZoomBackdrop =
    gameState === "settings" && settingsReturnState === "menu";

  if (menuArtCanvasEl) {
    const isHidden = menuArtCanvasEl.classList.contains("hidden");
    if (showingMenuArt && isHidden) {
      menuArtCanvasEl.classList.remove("hidden");
      menuArt.resize();
    } else if (!showingMenuArt && !isHidden) {
      menuArtCanvasEl.classList.add("hidden");
    }
  }

  if (showingMenuArt) {
    menuArt.render(frameDt);
  } else if (showingSettingsZoomBackdrop) {
    menuCamX += frameDt * 1.3;
    menuCamY += frameDt * 0.55;
    grid.setShake(0, 0);
    grid.setRimFlash(null, 0);
    grid.clear();
    grid.drawTerrain(menuCamX, menuCamY);
    if (eggGridSweep) {
      eggGridSweep.timer -= frameDt;
      if (eggGridSweep.timer <= 0) {
        eggGridSweep = null;
      } else {
        const prog = 1 - eggGridSweep.timer / Math.max(0.05, eggGridSweep.duration);
        const cx = Math.floor(prog * (grid.cols + 4)) - 2;
        for (let y = 0; y < grid.rows; y++) {
          if (cx >= 0 && cx < grid.cols) grid.setCell(cx, y, "▒", PALETTE.weaponIce, 8);
          if (cx - 1 >= 0 && cx - 1 < grid.cols) grid.setCell(cx - 1, y, "░", PALETTE.gold, 7);
        }
      }
    }
    grid.render();
  } else {
    const camX = player.x;
    const camY = player.y;
    const camFx =
      gameState === "playing" ? particles.consumeCameraFx(frameDt) : ZERO_CAM_FX;

    grid.setShake(camFx.shakeX, camFx.shakeY);
    grid.setRimFlash(camFx.rimColor, camFx.rimAlpha);
    grid.clear();
    updateBossArenaState(gameState === "playing" ? frameDt : 0);
    grid.drawTerrain(camX, camY, waves.getCurrentBiomeTint(), getCurrentWorldAct());
    grid.drawBossArena(camX, camY, bossArenaState);
    sim.hazards.draw(grid, camX, camY);
    sim.drawSinkingAnchors(grid, camX, camY);
    const visualBook = getCurrentVisualBook();
    pickups.draw(grid, camX, camY);
    particles.draw(grid, camX, camY, visualBook);
    enemies.draw(grid, camX, camY, visualBook);
    weapons.draw(grid, camX, camY, player.x, player.y);
    if (gameState === "echo_death" && echoDeathState) {
      const ex = Math.floor(grid.cols / 2) + (echoDeathState.x - camX);
      const ey = Math.floor(grid.rows / 2) + (echoDeathState.y - camY);
      const ch = echoDeathState.shifted ? "?" : "◈";
      grid.setCell(ex, ey, ch, "#5eead4", 9, "#072624", true);
    } else {
      weapons.drawEchoMirror(grid, camX, camY, sim.echoMirror);
      player.draw(grid, camX, camY);
    }
    if (eggGridSweep) {
      eggGridSweep.timer -= frameDt;
      if (eggGridSweep.timer <= 0) {
        eggGridSweep = null;
      } else {
        const prog = 1 - eggGridSweep.timer / Math.max(0.05, eggGridSweep.duration);
        const cx = Math.floor(prog * (grid.cols + 4)) - 2;
        for (let y = 0; y < grid.rows; y++) {
          if (cx >= 0 && cx < grid.cols) grid.setCell(cx, y, "▒", PALETTE.weaponIce, 8);
          if (cx - 1 >= 0 && cx - 1 < grid.cols) grid.setCell(cx - 1, y, "░", PALETTE.gold, 7);
        }
      }
    }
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
  const showingMenuArt =
    gameState === "menu" ||
    gameState === "prepare" ||
    gameState === "compendium" ||
    gameState === "meta" ||
    gameState === "botstudio";
  const showingSettingsZoomBackdrop =
    gameState === "settings" && settingsReturnState === "menu";

  if (menuArtCanvasEl) {
    menuArtCanvasEl.classList.toggle("hidden", !showingMenuArt);
  }

  if (showingMenuArt) {
    menuArt.resize();
    menuArt.render(dtForCam);
  } else if (showingSettingsZoomBackdrop) {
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
      gameState === "playing" ? particles.consumeCameraFx(dtForCam) : ZERO_CAM_FX;
    grid.setShake(camFx.shakeX, camFx.shakeY);
    grid.setRimFlash(camFx.rimColor, camFx.rimAlpha);
    grid.clear();
    updateBossArenaState(dtForCam);
    grid.drawTerrain(camX, camY, waves.getCurrentBiomeTint(), getCurrentWorldAct());
    grid.drawBossArena(camX, camY, bossArenaState);
    sim.hazards.draw(grid, camX, camY);
    sim.drawSinkingAnchors(grid, camX, camY);
    const visualBook = getCurrentVisualBook();
    pickups.draw(grid, camX, camY);
    particles.draw(grid, camX, camY, visualBook);
    enemies.draw(grid, camX, camY, visualBook);
    weapons.draw(grid, camX, camY, player.x, player.y);
    weapons.drawEchoMirror(grid, camX, camY, sim.echoMirror);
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
        activeBossCount: enemies.getActiveBosses().length,
        bossName: boss ? boss.name : null,
        evolutions: Object.values(upgrades.evolutions),
        reforges: Object.values(upgrades.reforges || {}),
      };
    },
  };

  renderCaptureFrame(0);
} else {
  registerServiceWorker();
  requestAnimationFrame(loop);
}
