import { GRID_CONFIG, INPUT_CONFIG, PLAYER_CONFIG, CHEST_CONFIG } from "./config.js";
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
const hudHpEl = document.getElementById("hud-hp");
const hudLvEl = document.getElementById("hud-lv");
const hudTimeEl = document.getElementById("hud-time");
const hudKillsEl = document.getElementById("hud-kills");
const hudMuteBtn = document.getElementById("hud-mute");
const hudWeaponsEl = document.getElementById("hud-weapons");
const xpBarFillEl = document.getElementById("xp-bar-fill");

const bossBarWrapEl = document.getElementById("boss-bar-wrap");
const bossBarFillEl = document.getElementById("boss-bar-fill");
const bossBarLabelEl = document.getElementById("boss-bar-label");

const levelUpEl = document.getElementById("level-up");
const luWindowEl = document.getElementById("lu-window");
const luHeadingEl = document.getElementById("lu-heading");
const luLevelTagEl = document.getElementById("lu-level-tag");
const luSubtitleEl = document.getElementById("lu-subtitle");
const luCardsEl = document.getElementById("lu-cards");

const gameOverEl = document.getElementById("game-over");
const goTimeEl = document.getElementById("go-time");
const goKillsEl = document.getElementById("go-kills");
const goLevelEl = document.getElementById("go-level");
const reviveBtn = document.getElementById("revive-btn");
const restartBtn = document.getElementById("restart-btn");

const grid = new GridBuffer(canvas, GRID_CONFIG.targetCols, GRID_CONFIG.aspectRatio);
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

let gameState = "playing"; // "playing" | "levelup" | "gameover"
let upgradeModalMode = "levelup"; // "levelup" | "chest"
let elapsedTime = 0;
let currentChoices = [];
let levelUpOpenedAt = 0;
let lastWeaponHudKey = "";
const LEVEL_UP_INPUT_DELAY_MS = 280;

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(total / 60)).padStart(2, "0");
  const secs = String(total % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function updateMuteUi() {
  const muted = audio.isMuted();
  hudMuteBtn.textContent = muted ? "[×]" : "[♪]";
  hudMuteBtn.classList.toggle("muted", muted);
}

function updateWeaponHud() {
  const active = weapons.getActiveWeapons();
  const key = active.map((w) => `${w.id}:${w.level}`).join("|");
  if (key === lastWeaponHudKey) return;
  lastWeaponHudKey = key;

  hudWeaponsEl.innerHTML = active
    .map(
      (w) =>
        `<span class="hud-wpn" style="--accent:${w.color}" title="${w.name} Lv ${w.level}">${w.icon}${w.level}</span>`
    )
    .join("");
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
  hudTimeEl.textContent = formatTime(elapsedTime);
  hudKillsEl.textContent = `KO ${weapons.kills}`;

  const xpRatio = Math.max(0, Math.min(1, upgrades.xp / Math.max(1, upgrades.xpToNext)));
  xpBarFillEl.style.width = `${(xpRatio * 100).toFixed(1)}%`;

  updateWeaponHud();
  updateBossHud();
}

function clearInputs() {
  keys.clear();
  pointerActive = false;
  pointerStart = null;
  pointerCurrent = null;
}

function openUpgradeModal(mode = "levelup", chestInfo = null) {
  gameState = "levelup";
  upgradeModalMode = mode;
  clearInputs();
  levelUpOpenedAt = performance.now();

  const isChest = mode === "chest";
  luWindowEl.classList.toggle("gold", isChest);

  if (isChest) {
    const healed = player.heal(CHEST_CONFIG.healAmount);
    audio.playChestOpen();
    particles.spawnPickupEffect(player.x, player.y, "chest");

    currentChoices = upgrades.getChestChoices(3);
    luHeadingEl.textContent = "▣ POMOARKKU // PALKINTO";
    luLevelTagEl.textContent = healed > 0 ? `+${healed} HP` : "AARRE";
    const healNote = healed > 0 ? ` (+${healed} HP palautettu)` : "";
    luSubtitleEl.textContent = `▸ ${chestInfo?.bossName || "Pomo"} kaadettu${healNote} — valitse palkintopäivitys [1-3]`;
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
    btn.className = "lu-card";
    btn.style.setProperty("--accent", choice.color);
    btn.innerHTML = `
      <span class="lu-icon" aria-hidden="true">${choice.icon}</span>
      <span class="lu-body">
        <span class="lu-top">
          <span class="lu-name"><span class="lu-key">[${idx + 1}]</span>${choice.name}</span>
          <span class="lu-badge">${choice.badge}</span>
        </span>
        <span class="lu-meta">${choice.category}</span>
        <span class="lu-desc">${choice.desc}</span>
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
  if (choice.id === "bonus:heal") {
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
  }
}

function triggerGameOver() {
  if (gameState === "gameover") return;
  gameState = "gameover";
  clearInputs();

  audio.playGameOver();

  levelUpEl.classList.remove("visible");
  luWindowEl.classList.remove("gold");
  goTimeEl.textContent = formatTime(elapsedTime);
  goKillsEl.textContent = String(weapons.kills);
  goLevelEl.textContent = String(upgrades.level);
  reviveBtn.textContent = `▸ [V] REVIVE (+${PLAYER_CONFIG.reviveHp} HP • TESTI)`;
  gameOverEl.classList.add("visible");
  updateHud();
}

function revivePlayer() {
  if (gameState !== "gameover") return;
  audio.unlock();

  player.hp = Math.min(player.maxHp, PLAYER_CONFIG.reviveHp);
  player.invulnTimer = PLAYER_CONFIG.reviveInvulnDuration;
  enemies.pushEnemiesAway(
    player.x,
    player.y,
    PLAYER_CONFIG.revivePushRadius,
    PLAYER_CONFIG.revivePushDistance
  );

  audio.playHeal();
  particles.spawnPickupEffect(player.x, player.y, "heal");

  clearInputs();
  gameOverEl.classList.remove("visible");
  gameState = "playing";
  updateHud();
}

function restartGame() {
  audio.unlock();
  elapsedTime = 0;
  gameState = "playing";
  upgradeModalMode = "levelup";
  currentChoices = [];
  lastWeaponHudKey = "";
  clearInputs();

  player.reset(0, 0);
  enemies.reset();
  waves.reset();
  weapons.reset();
  particles.reset();
  pickups.reset();
  upgrades.reset();
  upgrades.syncPlayerAndWeapons(player, weapons);

  levelUpEl.classList.remove("visible");
  luWindowEl.classList.remove("gold");
  gameOverEl.classList.remove("visible");
  updateHud();
}

window.addEventListener("resize", () => grid.resize());

hudMuteBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  audio.toggleMute();
  updateMuteUi();
});

window.addEventListener("keydown", (e) => {
  audio.unlock();
  const k = e.key.toLowerCase();

  if (k === "m") {
    audio.toggleMute();
    updateMuteUi();
    return;
  }

  if (gameState === "levelup") {
    if (k === "1" || k === "2" || k === "3") {
      e.preventDefault();
      selectUpgrade(Number(k) - 1);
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
      restartGame();
    }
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
    const maxR = Math.max(8, INPUT_CONFIG.joystickRadiusPx);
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
reviveBtn.addEventListener("click", revivePlayer);
restartBtn.addEventListener("click", restartGame);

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

    if (dragDist >= INPUT_CONFIG.joystickDeadzonePx) {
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

  // 2. Vihollisammukset (Ampuja ja Pomo)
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
}

upgrades.syncPlayerAndWeapons(player, weapons);
updateMuteUi();
updateHud();

let lastTime = performance.now();

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (gameState === "playing") {
    elapsedTime += dt;
    const move = getMoveVector();
    player.update(dt, move.x, move.y);

    waves.update(dt, elapsedTime, enemies, grid.cols, grid.rows, player.x, player.y, audio);
    enemies.update(dt, player.x, player.y, grid.cols, grid.rows, particles, audio);

    const killedEnemies = weapons.update(dt, player.x, player.y, enemies, particles, audio);
    for (const dead of killedEnemies) {
      pickups.maybeDropFromEnemy(dead.x, dead.y, dead, player);
    }

    const { xpGained, healed, chestOpened } = pickups.update(dt, player);
    if (healed > 0) {
      audio.playHeal();
      particles.spawnPickupEffect(player.x, player.y, "heal");
    }
    if (xpGained > 0) {
      audio.playXp();
      upgrades.addXp(xpGained);
    }

    particles.update(dt, player.x, player.y);

    if (chestOpened) {
      openUpgradeModal("chest", chestOpened);
    } else if (upgrades.pendingLevelUps > 0) {
      openUpgradeModal("levelup");
    }

    if (gameState === "playing") {
      checkEnemyContacts();
    }
    updateHud();
  }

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

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);