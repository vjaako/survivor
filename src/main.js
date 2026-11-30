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
import { GridBuffer } from "./grid.js";
import { Player } from "./player.js";
import { EnemyManager } from "./enemies.js";
import { WaveManager } from "./waves.js";
import { WeaponManager } from "./weapons.js";
import { ParticleManager } from "./particles.js";
import { AudioManager } from "./audio.js";
import { PickupManager } from "./pickups.js";
import { UpgradeManager } from "./upgrades.js";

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

const bossBarWrapEl = document.getElementById("boss-bar-wrap");
const bossBarFillEl = document.getElementById("boss-bar-fill");
const bossBarLabelEl = document.getElementById("boss-bar-label");

// Aloitusvalikko
const startMenuEl = document.getElementById("start-menu");
const menuCreditsEl = document.getElementById("menu-credits");
const menuMetaLevelsEl = document.getElementById("menu-meta-levels");
const menuBestTimeEl = document.getElementById("menu-best-time");
const menuHighestLevelEl = document.getElementById("menu-highest-level");
const menuBestKillsEl = document.getElementById("menu-best-kills");
const menuTotalKillsEl = document.getElementById("menu-total-kills");
const menuTotalRunsEl = document.getElementById("menu-total-runs");
const menuBossesEl = document.getElementById("menu-bosses");
const startBtn = document.getElementById("start-btn");
const menuMetaBtn = document.getElementById("menu-meta-btn");
const menuSettingsBtn = document.getElementById("menu-settings-btn");

// TUI-Metakauppa
const metaModalEl = document.getElementById("meta-modal");
const metaBalanceTagEl = document.getElementById("meta-balance-tag");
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
const goFeedbackEl = document.getElementById("go-feedback");
const reviveBtn = document.getElementById("revive-btn");
const restartBtn = document.getElementById("restart-btn");
const goMenuBtn = document.getElementById("go-menu-btn");

const storage = new StorageManager();
const meta = new MetaManager(storage);
const initialSettings = storage.getSettings();

const grid = new GridBuffer(canvas, initialSettings.zoomCols, GRID_CONFIG.aspectRatio);
const player = new Player(0, 0);
const enemies = new EnemyManager();
const waves = new WaveManager();
const weapons = new WeaponManager();
const particles = new ParticleManager();
const audio = new AudioManager();
const pickups = new PickupManager();
const upgrades = new UpgradeManager();

const keys = new Set();
let pointerActive = false;
let pointerStart = null;
let pointerCurrent = null;
let activeJoystickRadiusPx = INPUT_CONFIG.joystickRadiusPx;
let activeJoystickDeadzonePx = INPUT_CONFIG.joystickDeadzonePx;

// Pelitila: "menu" | "meta" | "playing" | "paused" | "settings" | "levelup" | "victory" | "gameover"
let gameState = "menu";
let settingsReturnState = "menu";
let upgradeModalMode = "levelup"; // "levelup" | "chest"

let elapsedTime = 0;
let currentChoices = [];
let levelUpOpenedAt = 0;
let lastWeaponHudKey = "";
const LEVEL_UP_INPUT_DELAY_MS = 280;

// Kenttäesineiden ja vaiheilmoitusten aktiiviset HUD-tilat
let overdriveTimer = 0;
let overdriveMaxDuration = FIELD_ITEMS.overdrive.duration;
let overdriveSparkAccum = 0;
let fieldNotice = null; // { text, color, timer, maxTimer, itemId }
let stageNotice = null; // { text, color, timer, maxTimer }

// Aloitusvalikon ja metakaupan taustaruudukon rauhallinen kameran liuku
let menuCamX = 0;
let menuCamY = 0;

// Kierroksen delta-tallennuksen seuranta (estää tuplalaskennan Revivessä ja Voitto -> Loputon tilassa)
let runActive = false;
let runBossesDefeated = 0;
let runVictoryEarned = false;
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

function normalizeAngleDiff(a, b) {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function formatGameOverCreditsBanner(earned, currency) {
  const sym = META_CONFIG.currencySymbol || "¢";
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

function applySettings(settings) {
  grid.setTargetCols(settings.zoomCols);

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
  upgrades.setMetaModifiers(meta.getModifiers());
  upgrades.syncPlayerAndWeapons(player, weapons);
}

function updateMuteUi() {
  const muted = audio.isMuted();
  hudMuteBtn.textContent = muted ? "[×]" : "[♪]";
  hudMuteBtn.classList.toggle("muted", muted);
}

function updateThumbPauseUi() {
  const showPause = gameState === "playing" || gameState === "paused";
  thumbPauseBtn.classList.toggle("hidden", !showPause);
}

function updateMenuStatsUi() {
  const stats = storage.getStats();
  const sym = META_CONFIG.currencySymbol || "¢";
  const currency = meta.getCurrency();
  const levels = meta.getTotalUpgradeLevels();
  const maxLevels = meta.getMaxTotalLevels();

  menuCreditsEl.textContent = `${sym} ${META_CONFIG.currencyShort || "KRED."} ${currency}`;
  menuMetaLevelsEl.textContent = `META ${levels}/${maxLevels}`;
  menuMetaBtn.textContent = `▸ [U] METAKAUPPA (${sym} ${currency})`;

  menuBestTimeEl.textContent = formatTime(stats.bestTime);
  menuHighestLevelEl.textContent = `LV ${stats.highestLevel}`;
  menuBestKillsEl.textContent = String(stats.bestKills);
  menuTotalKillsEl.textContent = String(stats.totalKills);
  menuTotalRunsEl.textContent = String(stats.totalRuns);
  menuBossesEl.textContent = String(stats.bossesDefeated);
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
}

function updateSettingsUi() {
  const s = storage.getSettings();

  for (const btn of setZoomGroupEl.querySelectorAll(".seg-btn")) {
    btn.classList.toggle("active", Number(btn.dataset.cols) === s.zoomCols);
  }
  for (const btn of setJoyGroupEl.querySelectorAll(".seg-btn")) {
    btn.classList.toggle("active", Number(btn.dataset.radius) === s.joystickRadiusPx);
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

function renderMetaShop() {
  const sym = META_CONFIG.currencySymbol || "¢";
  const currency = meta.getCurrency();
  const invested = meta.getTotalInvested();
  const levels = meta.getTotalUpgradeLevels();
  const maxLevels = meta.getMaxTotalLevels();
  const items = meta.getShopItems();

  metaBalanceTagEl.textContent = `${sym} ${currency}`;
  metaSummaryLineEl.textContent = `▸ Sijoitettu: ${sym} ${invested} • Tasot: ${levels}/${maxLevels} • Palautus 100% ilmainen`;

  metaListEl.innerHTML = "";
  for (const item of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    const stateCls = item.isMax ? "maxed" : item.canAfford ? "affordable" : "locked";
    btn.className = `meta-card ${stateCls}`;
    btn.style.setProperty("--accent", item.color);

    const pips = "█".repeat(item.level) + "░".repeat(item.maxLevel - item.level);
    const costLabel = item.isMax ? "MAX" : `${item.cost} ${sym}`;
    const effectLabel = item.isMax
      ? `MAX: ${item.currentText}`
      : `${item.currentText} → ${item.nextText}`;

    btn.innerHTML = `
      <span class="meta-icon" aria-hidden="true">${item.icon}</span>
      <span class="meta-body">
        <span class="meta-top">
          <span class="meta-name">${item.name}</span>
          <span class="meta-cost">${costLabel}</span>
        </span>
        <span class="meta-mid">
          <span class="meta-pips">${pips} ${item.level}/${item.maxLevel}</span>
          <span class="meta-effect">${effectLabel}</span>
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
        setMetaFeedback(`✓ ${res.name} → Lv ${res.level} (-${res.cost} ${sym})`, false);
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

function syncTempBuffs() {
  if (overdriveTimer > 0) {
    player.setTempSpeedMultiplier(FIELD_ITEMS.overdrive.speedMult);
    weapons.setTempFireRateMultiplier(FIELD_ITEMS.overdrive.fireRateMult);
  } else {
    player.setTempSpeedMultiplier(1);
    weapons.setTempFireRateMultiplier(1);
  }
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

// Keskitetty kuolemakäsittely: hoitaa pomolaskurin, aikajanan etenemisen/voiton, Jakautujan ja pudotukset
function handleEnemyDeath(dead) {
  if (!dead) return { wasBoss: false, victory: false, bossName: null };
  let wasBoss = false;
  let victory = false;
  let bossName = null;

  if (dead.isBoss) {
    runBossesDefeated += 1;
    wasBoss = true;
    const outcome = waves.onBossDefeated(dead);
    if (outcome?.victory) {
      runVictoryEarned = true;
      victory = true;
      bossName = outcome.bossName || dead.name || "POMO";
    }
  }

  enemies.spawnSplitChildren(dead, particles, audio);
  pickups.maybeDropFromEnemy(dead.x, dead.y, dead, player);
  return { wasBoss, victory, bossName };
}

function triggerEmpBomb(originX, originY) {
  const cfg = FIELD_ITEMS.emp_bomb;
  const screenDiagHalf = Math.hypot(grid.cols / 2, grid.rows / 2);
  const radius = Math.max(cfg.minRadius || 22, screenDiagHalf + (cfg.radiusPadding || 4));

  // 1. Pyyhi kaikki vihollisammukset ja pomojen vaararenkaat purkauksen alueelta
  let clearedProj = 0;
  for (let i = enemies.projectiles.length - 1; i >= 0; i--) {
    const p = enemies.projectiles[i];
    if (Math.hypot(p.x - originX, p.y - originY) <= radius) {
      particles.spawnProjectileClear(p.x, p.y);
      enemies.projectiles.splice(i, 1);
      clearedProj += 1;
    }
  }
  for (let i = enemies.hazardRings.length - 1; i >= 0; i--) {
    const r = enemies.hazardRings[i];
    if (Math.hypot(r.x - originX, r.y - originY) <= radius + r.radius) {
      particles.spawnProjectileClear(r.x, r.y);
      enemies.hazardRings.splice(i, 1);
      clearedProj += 1;
    }
  }

  // 2. Raskas vahinko tavallisille vihollisille; pomoille vain rajattu shokkivahinko (ei instakillia)
  const empKilled = [];
  let bossHit = false;

  for (let i = enemies.list.length - 1; i >= 0; i--) {
    const enemy = enemies.list[i];
    const dx = enemy.x - originX;
    const dy = enemy.y - originY;
    const dist = Math.hypot(dx, dy);
    const extraR = Math.max(0, (enemy.hitRadius || 0.55) - 0.55);

    if (dist > radius + extraR) continue;

    const len = Math.max(0.001, dist);
    const kbX = (dx / len) * (cfg.knockback || 3.5);
    const kbY = (dy / len) * (cfg.knockback || 3.5);
    const hitX = enemy.x;
    const hitY = enemy.y;
    const material = enemy.material || "flesh";
    const size = enemy.size || 1;

    let dmg = cfg.normalDamage || 260;
    if (enemy.isBoss) {
      bossHit = true;
      dmg = Math.min(
        cfg.bossMaxDamage || 220,
        Math.max(1, Math.round(enemy.maxHp * (cfg.bossDamagePct || 0.12)))
      );
    }

    const killed = enemies.damageEnemy(i, dmg, kbX, kbY);
    particles.spawnMaterialHit(hitX, hitY, material);

    if (killed) {
      weapons.kills += 1;
      particles.spawnMaterialDeath(hitX, hitY, material, size);
      empKilled.push(killed);
    }
  }

  // Jakautujat jakautuvat sirpaleiksi vasta EMP-silmukan jälkeen, etteivät sirpaleet tuhoudu heti
  let bossKilled = false;
  let victoryBossName = null;
  for (const dead of empKilled) {
    const res = handleEnemyDeath(dead);
    if (res.wasBoss) bossKilled = true;
    if (res.victory) victoryBossName = res.bossName;
  }

  if (bossKilled) {
    commitRunProgress();
  }

  particles.spawnFieldItemEffect(originX, originY, "emp_bomb", { radius });

  if (victoryBossName) {
    triggerVictoryModal(victoryBossName);
  }

  return { killedCount: empKilled.length, bossHit, clearedProj };
}

function activateFieldItem(itemId, originX = player.x, originY = player.y, preHealedAmount = 0) {
  const cfg = FIELD_ITEMS[itemId];
  if (!cfg) return;

  if (itemId === "magnet_pulse") {
    const pulled = pickups.pullAllXp();
    audio.playFieldItem("magnet_pulse");
    particles.spawnFieldItemEffect(originX, originY, "magnet_pulse");
    const detail = pulled > 0 ? `${pulled} XP KERRALLA` : "KENTTÄ SKANNATTU";
    showFieldNotice(`${cfg.icon} MAGNEETTIPULSSI // ${detail}`, cfg.brightColor, 2.2, itemId);
    return;
  }

  if (itemId === "emp_bomb") {
    const { killedCount, bossHit, clearedProj } = triggerEmpBomb(originX, originY);
    audio.playFieldItem("emp_bomb");
    const parts = [`${killedCount} TUHOTTU`];
    if (clearedProj > 0) parts.push(`${clearedProj} AMM`);
    if (bossHit) parts.push("POMO SHOKKI");
    showFieldNotice(`${cfg.icon} EMP-POMMI // ${parts.join(" • ")}`, cfg.color, 2.4, itemId);
    return;
  }

  if (itemId === "overdrive") {
    const nextDuration = Math.min(
      cfg.maxStackDuration || 14.0,
      overdriveTimer + (cfg.duration || 8.0)
    );
    overdriveTimer = nextDuration;
    overdriveMaxDuration = Math.max(cfg.duration || 8.0, nextDuration);
    overdriveSparkAccum = 0;
    syncTempBuffs();

    audio.playFieldItem("overdrive");
    particles.spawnFieldItemEffect(originX, originY, "overdrive");
    showFieldNotice(`${cfg.icon} YLIKELLOTUS // +35% NOPEUS & TULI`, cfg.brightColor, 1.8, itemId);
    return;
  }

  if (itemId === "heal") {
    const amount = preHealedAmount > 0 ? preHealedAmount : player.heal(cfg.healAmount || 2);
    audio.playFieldItem("heal");
    particles.spawnFieldItemEffect(originX, originY, "heal");
    const detail = amount > 0 ? `+${amount} HP` : "HP TÄYSI";
    showFieldNotice(`${cfg.icon} PARANNUS // ${detail}`, cfg.brightColor, 1.8, itemId);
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

function updateStatusHud() {
  const hasOverdrive = overdriveTimer > 0;
  const hasNotice = Boolean(fieldNotice && fieldNotice.timer > 0);

  if (!hasOverdrive && !hasNotice) {
    statusBarWrapEl.classList.remove("visible");
    return;
  }

  statusBarWrapEl.classList.add("visible");

  if (hasOverdrive) {
    const ratio = Math.max(0, Math.min(1, overdriveTimer / Math.max(0.1, overdriveMaxDuration)));
    statusBarFillEl.style.width = `${(ratio * 100).toFixed(1)}%`;

    if (hasNotice && fieldNotice.itemId !== "overdrive") {
      statusBarWrapEl.style.setProperty("--status-accent", fieldNotice.color);
      statusBarLabelEl.textContent = `» ${overdriveTimer.toFixed(1)}s  │  ${fieldNotice.text}`;
    } else {
      const accent = overdriveTimer <= 2.0 ? PALETTE.weaponSpark : PALETTE.weaponIce;
      statusBarWrapEl.style.setProperty("--status-accent", accent);
      statusBarLabelEl.textContent = `» YLIKELLOTUS ${overdriveTimer.toFixed(1)}s • +35% NOPEUS & TULI`;
    }
    return;
  }

  const noticeRatio = Math.max(
    0,
    Math.min(1, fieldNotice.timer / Math.max(0.1, fieldNotice.maxTimer))
  );
  statusBarWrapEl.style.setProperty("--status-accent", fieldNotice.color);
  statusBarFillEl.style.width = `${(noticeRatio * 100).toFixed(1)}%`;
  statusBarLabelEl.textContent = fieldNotice.text;
}

function updateStageHud() {
  if (!stageNotice || stageNotice.timer <= 0) {
    stageBarWrapEl.classList.remove("visible");
    return;
  }

  stageBarWrapEl.classList.add("visible");
  const ratio = Math.max(0, Math.min(1, stageNotice.timer / Math.max(0.1, stageNotice.maxTimer)));
  stageBarWrapEl.style.setProperty("--stage-accent", stageNotice.color);
  stageBarFillEl.style.width = `${(ratio * 100).toFixed(1)}%`;
  stageBarLabelEl.textContent = stageNotice.text;
}

function updateBossHud() {
  const banner = waves.getBannerState(enemies);
  if (!banner) {
    bossBarWrapEl.classList.remove("visible", "warning");
    return;
  }

  bossBarWrapEl.classList.add("visible");

  if (banner.mode === "warning") {
    bossBarWrapEl.classList.add("warning");
    bossBarFillEl.style.width = "100%";
    bossBarLabelEl.textContent = `▲ VAROITUS // ${banner.bossName} SAAPUU [${banner.timeLeft.toFixed(1)}s] ▲`;
    return;
  }

  bossBarWrapEl.classList.remove("warning");
  const ratio = Math.max(0, Math.min(1, banner.hp / banner.maxHp));
  bossBarFillEl.style.width = `${(ratio * 100).toFixed(1)}%`;
  bossBarLabelEl.textContent = `[POMO] ${banner.bossName}  HP ${banner.hp}/${banner.maxHp}`;
}

function updateHud() {
  hudHpEl.textContent = `HP ${player.hp}/${player.maxHp}`;
  hudLvEl.textContent = `LV ${upgrades.level}`;
  hudTimeEl.textContent = waves.endlessMode
    ? `∞ ${formatTime(elapsedTime)}`
    : formatTime(elapsedTime);
  hudTimeEl.classList.toggle("endless", waves.endlessMode);
  hudKillsEl.textContent = `KO ${weapons.kills}`;

  const xpRatio = Math.max(0, Math.min(1, upgrades.xp / Math.max(1, upgrades.xpToNext)));
  xpBarFillEl.style.width = `${(xpRatio * 100).toFixed(1)}%`;

  updateWeaponHud();
  updateStatusHud();
  updateStageHud();
  updateBossHud();
  updateThumbPauseUi();
}

function updateGameOverReviveUi() {
  const sym = META_CONFIG.currencySymbol || "¢";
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
  metaModalEl.classList.remove("visible");
  pauseMenuEl.classList.remove("visible");
  settingsModalEl.classList.remove("visible");
  levelUpEl.classList.remove("visible");
  luWindowEl.classList.remove("gold");
  victoryModalEl.classList.remove("visible");
  gameOverEl.classList.remove("visible");
}

function commitRunProgress() {
  if (!runActive) {
    return {
      isNewBestTime: false,
      stats: storage.getStats(),
      creditsDelta: 0,
      runCreditsTotal: runAwardedCredits,
      currency: meta.getCurrency(),
    };
  }

  const deltaTime = Math.max(0, elapsedTime - runSavedTime);
  const deltaKills = Math.max(0, weapons.kills - runSavedKills);
  const deltaBosses = Math.max(0, runBossesDefeated - runSavedBosses);

  runSavedTime = elapsedTime;
  runSavedKills = weapons.kills;
  runSavedBosses = runBossesDefeated;

  const result = storage.recordRunProgress({
    deltaTime,
    deltaKills,
    deltaBosses,
    runTime: elapsedTime,
    runLevel: upgrades.level,
    runKills: weapons.kills,
  });

  const creditCalc = meta.calculateRunCredits({
    runTime: elapsedTime,
    runKills: weapons.kills,
    runBosses: runBossesDefeated,
    victory: runVictoryEarned,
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

function resetWorldState() {
  elapsedTime = 0;
  upgradeModalMode = "levelup";
  currentChoices = [];
  lastWeaponHudKey = "";
  overdriveTimer = 0;
  overdriveMaxDuration = FIELD_ITEMS.overdrive.duration;
  overdriveSparkAccum = 0;
  fieldNotice = null;
  stageNotice = null;
  runBossesDefeated = 0;
  runVictoryEarned = false;
  runAwardedCredits = 0;
  runReportedCredits = 0;
  runLastResumeReason = null;
  lastModalCreditsGain = 0;
  runRevivesUsed = 0;
  runSavedTime = 0;
  runSavedKills = 0;
  runSavedBosses = 0;

  player.reset(0, 0);
  enemies.reset();
  waves.reset();
  weapons.reset();
  particles.reset();
  pickups.reset();
  upgrades.reset();
  applyMetaToCurrentRun();
  syncTempBuffs();
}

function startNewRun() {
  audio.unlock();
  if (runActive) {
    commitRunProgress();
  }

  clearInputs();
  resetWorldState();

  runActive = true;
  storage.recordRunStart();
  updateMenuStatsUi();

  hideAllModals();
  hudWrapEl.classList.remove("hidden");
  gameState = "playing";
  updateThumbPauseUi();
  audio.playUiClick();
  updateHud();
}

function openMainMenu() {
  if (runActive) {
    commitRunProgress();
    runActive = false;
  }

  clearInputs();
  resetWorldState();
  hideAllModals();
  hudWrapEl.classList.add("hidden");
  statusBarWrapEl.classList.remove("visible");
  stageBarWrapEl.classList.remove("visible");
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
  return `▸ ${stageTag} • Taso ${upgrades.level} • KO ${weapons.kills} • HP ${player.hp}/${player.maxHp}`;
}

function openPauseMenu() {
  if (gameState !== "playing") return;
  clearInputs();
  hideAllModals();

  pauseTimeTagEl.textContent = waves.endlessMode
    ? `∞ ${formatTime(elapsedTime)}`
    : formatTime(elapsedTime);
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
      ? `∞ ${formatTime(elapsedTime)}`
      : formatTime(elapsedTime);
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
    const healed = player.heal(CHEST_CONFIG.healAmount);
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
  gameState = "victory";
  runVictoryEarned = true;
  clearInputs();
  hideAllModals();
  updateThumbPauseUi();

  const { isNewBestTime, runCreditsTotal, currency } = commitRunProgress();
  const newlyEarned = Math.max(0, runCreditsTotal - runReportedCredits);
  runReportedCredits = runCreditsTotal;
  lastModalCreditsGain = newlyEarned;
  const sym = META_CONFIG.currencySymbol || "¢";
  audio.playVictory();
  particles.spawnPickupEffect(player.x, player.y, "evolution");

  vicSubtitleEl.textContent = `▸ ${bossName} kaadettu ja aikajana läpäisty! Voit jatkaa Loputtomassa tilassa.`;
  vicRecordTagEl.classList.toggle("visible", isNewBestTime);
  vicCreditsTagEl.textContent = `${sym} +${newlyEarned} KREDIITTIÄ (SIS. VOITTOBONUS) • SALDO: ${currency} ${sym}`;
  vicTimeEl.textContent = formatTime(elapsedTime);
  vicLevelEl.textContent = `LV ${upgrades.level}`;
  vicKillsEl.textContent = String(weapons.kills);
  vicBossesEl.textContent = String(runBossesDefeated);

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
  goTimeEl.textContent = formatTime(elapsedTime);
  goKillsEl.textContent = String(weapons.kills);
  goLevelEl.textContent = String(upgrades.level);
  goFeedbackEl.textContent = "";
  updateGameOverReviveUi();
  gameOverEl.classList.add("visible");
  updateHud();
}

function revivePlayer() {
  if (gameState !== "gameover") return;
  audio.unlock();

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

startBtn.addEventListener("click", startNewRun);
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
    setMetaFeedback(`✓ Kaikki metapäivitykset palautettu (+${res.refunded} ${sym}, 100% ilmainen).`, false);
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
pauseRestartBtn.addEventListener("click", startNewRun);
pauseMenuBtn.addEventListener("click", () => {
  audio.unlock();
  audio.playUiClick();
  openMainMenu();
});

setMuteBtn.addEventListener("click", toggleMuteAndSave);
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
  runSavedTime = elapsedTime;
  runSavedKills = weapons.kills;
  runSavedBosses = runBossesDefeated;
  runAwardedCredits = meta.calculateRunCredits({
    runTime: elapsedTime,
    runKills: weapons.kills,
    runBosses: runBossesDefeated,
    victory: runVictoryEarned,
  }).total;
  runReportedCredits = runAwardedCredits;
  lastModalCreditsGain = 0;
  updateMenuStatsUi();
  hideResetConfirmation();
  setFeedbackEl.textContent = "✓ Tilastot, krediitit ja metapäivitykset nollattu.";
  audio.playUiClick();
});

settingsBackBtn.addEventListener("click", () => {
  audio.unlock();
  closeSettingsModal();
});

vicEndlessBtn.addEventListener("click", continueEndlessMode);
vicRestartBtn.addEventListener("click", startNewRun);
vicMenuBtn.addEventListener("click", () => {
  audio.unlock();
  audio.playUiClick();
  openMainMenu();
});

reviveBtn.addEventListener("click", revivePlayer);
restartBtn.addEventListener("click", startNewRun);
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

  if (gameState === "meta") {
    if (k === "escape" || k === "q") {
      e.preventDefault();
      closeMetaModal();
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

  // gameState === "playing"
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

function checkEnemyContacts() {
  // 1. Viholliskosketus (tukee 1x1, 2x2 ja 3x3 kokoja)
  for (const enemy of enemies.list) {
    const extraR = Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (dist <= PLAYER_CONFIG.contactRadius + extraR) {
      const damaged = player.takeDamage(enemy.damage || 1);
      if (damaged) {
        audio.playPlayerHurt();
        if (player.hp <= 0) {
          triggerGameOver();
          return;
        }
      }
    }
  }

  // 2. Vihollisammukset (Ampuja ja Pomot)
  const projHitR = PLAYER_CONFIG.contactRadius * 0.85;
  for (let i = enemies.projectiles.length - 1; i >= 0; i--) {
    const p = enemies.projectiles[i];
    if (Math.hypot(p.x - player.x, p.y - player.y) <= projHitR) {
      enemies.projectiles.splice(i, 1);
      const damaged = player.takeDamage(p.damage || 1);
      if (damaged) {
        audio.playPlayerHurt();
        if (player.hp <= 0) {
          triggerGameOver();
          return;
        }
      }
    }
  }

  // 3. Pomojen laajenevat aukolliset vaararenkaat (Ydinkolossi)
  for (const ring of enemies.hazardRings) {
    const dx = player.x - ring.x;
    const dy = player.y - ring.y;
    const dist = Math.hypot(dx, dy);
    if (Math.abs(dist - ring.radius) <= (ring.thickness || 1.0) * 0.85) {
      const angle = Math.atan2(dy, dx);
      if (Math.abs(normalizeAngleDiff(angle, ring.gapAngle)) > ring.gapHalfAngle) {
        const damaged = player.takeDamage(ring.damage || 1);
        if (damaged) {
          audio.playPlayerHurt();
          if (player.hp <= 0) {
            triggerGameOver();
            return;
          }
        }
      }
    }
  }
}

function refreshMetaUiEverywhere() {
  applyMetaToCurrentRun();
  updateMenuStatsUi();
  if (gameState === "meta") {
    renderMetaShop();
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

// Kevyt selainkonsolin pikatestityökalu (ei vaikuta normaaliin pelaamiseen)
window.survivorDebug = {
  // --- Metaprogressio & valuutta ---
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
      currency: state.currency,
      invested: meta.getTotalInvested(),
      levels: `${meta.getTotalUpgradeLevels()}/${meta.getMaxTotalLevels()}`,
      upgrades: state.upgrades,
      modifiers: meta.getModifiers(),
      runAwardedCredits,
      runReportedCredits,
      runRevivesUsed,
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
    refreshMetaUiEverywhere();
    console.info(`Metapäivitys "${id}" asetettu tasolle ${updated.upgrades[id] || 0}.`);
    return updated;
  },
  maxMeta() {
    const updated = meta.maxAll();
    refreshMetaUiEverywhere();
    console.info("Kaikki 8 metapäivitystä maksimitasolla (5/5).", meta.getModifiers());
    return updated;
  },
  refundMeta() {
    const res = meta.refundAll();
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
    if (gameState === "menu" || gameState === "meta") startNewRun();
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
    if (gameState === "menu" || gameState === "meta") startNewRun();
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
    if (gameState === "menu" || gameState === "meta") startNewRun();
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
    if (gameState === "menu" || gameState === "meta") startNewRun();
    audio.unlock();
    waves.completedTimeline = true;
    triggerVictoryModal("YDINKOLOSSI");
    console.info("Voitto-ikkuna avattu (testi).");
  },
  startEndless() {
    if (gameState === "menu" || gameState === "meta") startNewRun();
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
    if (gameState === "menu" || gameState === "meta") startNewRun();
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
    if (gameState === "menu" || gameState === "meta") startNewRun();
    pickups.spawnChest(player.x + 3.2, player.y, "TESTIPOMO");
  },
  spawnEnemy(typeId = "charger", count = 1) {
    if (gameState === "menu" || gameState === "meta") startNewRun();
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
    if (gameState === "menu" || gameState === "meta") startNewRun();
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
    if (gameState === "menu" || gameState === "meta") startNewRun();
    const evo = EVOLUTIONS[evoId];
    if (!evo) {
      console.warn("Tuntematon evoluutio:", evoId, "Kelvolliset:", Object.keys(EVOLUTIONS));
      return;
    }
    upgrades.weaponLevels[evo.baseWeaponId] = WEAPONS[evo.baseWeaponId].maxLevel;
    upgrades.passiveLevels[evo.passiveId] = Math.max(1, upgrades.passiveLevels[evo.passiveId] || 0);
    upgrades.evolutions[evo.baseWeaponId] = evo.id;
    upgrades.syncPlayerAndWeapons(player, weapons);
    audio.playEvolution();
    particles.spawnPickupEffect(player.x, player.y, "evolution");
    updateHud();
  },
  allEvolutions() {
    if (gameState === "menu" || gameState === "meta") startNewRun();
    for (const evo of Object.values(EVOLUTIONS)) {
      upgrades.weaponLevels[evo.baseWeaponId] = WEAPONS[evo.baseWeaponId].maxLevel;
      upgrades.passiveLevels[evo.passiveId] = Math.max(1, upgrades.passiveLevels[evo.passiveId] || 0);
      upgrades.evolutions[evo.baseWeaponId] = evo.id;
    }
    upgrades.syncPlayerAndWeapons(player, weapons);
    audio.playEvolution();
    particles.spawnPickupEffect(player.x, player.y, "evolution");
    updateHud();
  },
  addXp(amount = 30) {
    if (gameState === "menu" || gameState === "meta") startNewRun();
    upgrades.addXp(amount);
    if (upgrades.pendingLevelUps > 0 && gameState === "playing") {
      openUpgradeModal("levelup");
    }
    updateHud();
  },
  spawnFieldItem(itemId = "emp_bomb", dist = 4.0) {
    if (gameState === "menu" || gameState === "meta") startNewRun();
    if (!FIELD_ITEMS[itemId]) {
      console.warn("Tuntematon kenttäesine:", itemId, "Kelvolliset:", Object.keys(FIELD_ITEMS));
      return;
    }
    pickups.spawnFieldItem(player.x + dist, player.y, itemId);
    console.info(`Spawnattu kenttäesine: ${FIELD_ITEMS[itemId].name} (${FIELD_ITEMS[itemId].icon})`);
  },
  spawnAllFieldItems() {
    if (gameState === "menu" || gameState === "meta") startNewRun();
    const ids = Object.keys(FIELD_ITEMS);
    ids.forEach((id, idx) => {
      const a = (idx / ids.length) * Math.PI * 2;
      pickups.spawnFieldItem(player.x + Math.cos(a) * 5.0, player.y + Math.sin(a) * 5.0, id);
    });
    console.info("Spawnattu kaikki 4 kenttäesinettä pelaajan ympärille:", ids);
  },
  triggerFieldItem(itemId = "overdrive") {
    if (gameState === "menu" || gameState === "meta") startNewRun();
    if (!FIELD_ITEMS[itemId]) {
      console.warn("Tuntematon kenttäesine:", itemId, "Kelvolliset:", Object.keys(FIELD_ITEMS));
      return;
    }
    audio.unlock();
    activateFieldItem(itemId, player.x, player.y);
    updateHud();
  },
  spawnXpBurst(count = 25) {
    if (gameState === "menu" || gameState === "meta") startNewRun();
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
updateMenuStatsUi();
updateHud();

let lastTime = performance.now();

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (gameState === "playing") {
    elapsedTime += dt;

    // Väliaikaisten kenttäesine-tehosteiden ja vaiheilmoitusten päivitys
    if (overdriveTimer > 0) {
      overdriveTimer = Math.max(0, overdriveTimer - dt);
      overdriveSparkAccum += dt;
      if (overdriveSparkAccum >= 0.09) {
        overdriveSparkAccum = 0;
        particles.spawnOverdriveSpark(player.x, player.y);
      }
      if (overdriveTimer <= 0) {
        syncTempBuffs();
      }
    }
    if (fieldNotice) {
      fieldNotice.timer -= dt;
      if (fieldNotice.timer <= 0) {
        fieldNotice = null;
      }
    }
    if (stageNotice) {
      stageNotice.timer -= dt;
      if (stageNotice.timer <= 0) {
        stageNotice = null;
      }
    }

    const move = getMoveVector();
    player.update(dt, move.x, move.y);

    const waveRes = waves.update(
      dt,
      elapsedTime,
      enemies,
      grid.cols,
      grid.rows,
      player.x,
      player.y,
      audio
    );
    if (waveRes?.events?.length) {
      consumeWaveEvents(waveRes.events);
    }

    const enemyEffects = enemies.update(
      dt,
      player.x,
      player.y,
      grid.cols,
      grid.rows,
      particles,
      audio
    );
    if (enemyEffects && (enemyEffects.playerPullX || enemyEffects.playerPullY)) {
      player.x += enemyEffects.playerPullX;
      player.y += enemyEffects.playerPullY;
    }

    const killedEnemies = weapons.update(dt, player.x, player.y, enemies, particles, audio);
    let bossKilledThisFrame = false;
    let victoryBossName = null;
    for (const dead of killedEnemies) {
      const res = handleEnemyDeath(dead);
      if (res.wasBoss) bossKilledThisFrame = true;
      if (res.victory) victoryBossName = res.bossName;
    }
    if (bossKilledThisFrame) {
      commitRunProgress();
    }
    if (victoryBossName) {
      triggerVictoryModal(victoryBossName);
    }

    if (gameState === "playing") {
      const { xpGained, chestOpened, fieldItems } = pickups.update(
        dt,
        player,
        grid.cols,
        grid.rows
      );
      if (fieldItems.length > 0) {
        for (const item of fieldItems) {
          activateFieldItem(item.itemId, item.x, item.y, item.amount);
          if (gameState !== "playing") break;
        }
      }
      if (xpGained > 0) {
        audio.playXp();
        upgrades.addXp(xpGained);
      }

      particles.update(dt, player.x, player.y);

      if (gameState === "playing") {
        if (chestOpened) {
          openUpgradeModal("chest", chestOpened);
        } else if (upgrades.pendingLevelUps > 0) {
          openUpgradeModal("levelup");
        }
      }

      if (gameState === "playing") {
        checkEnemyContacts();
      }
    }

    updateHud();
  }

  const showingMenuBackdrop =
    gameState === "menu" ||
    gameState === "meta" ||
    (gameState === "settings" && settingsReturnState === "menu");

  if (showingMenuBackdrop) {
    menuCamX += dt * 1.3;
    menuCamY += dt * 0.55;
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

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);