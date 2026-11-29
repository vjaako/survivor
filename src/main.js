import { GRID_CONFIG, PLAYER_CONFIG } from "./config.js";
import { GridBuffer } from "./grid.js";
import { Player } from "./player.js";
import { EnemyManager } from "./enemies.js";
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

const levelUpEl = document.getElementById("level-up");
const luSubtitleEl = document.getElementById("lu-subtitle");
const luCardsEl = document.getElementById("lu-cards");

const gameOverEl = document.getElementById("game-over");
const goTimeEl = document.getElementById("go-time");
const goKillsEl = document.getElementById("go-kills");
const goLevelEl = document.getElementById("go-level");
const restartBtn = document.getElementById("restart-btn");

const grid = new GridBuffer(canvas, GRID_CONFIG.targetCols, GRID_CONFIG.aspectRatio);
const player = new Player(0, 0);
const enemies = new EnemyManager();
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
let elapsedTime = 0;
let currentChoices = [];
let levelUpOpenedAt = 0;
let lastWeaponHudKey = "";
const LEVEL_UP_INPUT_DELAY_MS = 280; // estää vahinkoklikkauksen kesken kosketusliikkeen

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(total / 60)).padStart(2, "0");
  const secs = String(total % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function updateMuteUi() {
  const muted = audio.isMuted();
  hudMuteBtn.textContent = muted ? "♪ OFF" : "♪ ON";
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
        `<span class="hud-wpn" style="--accent:${w.color}">${w.icon} ${w.name} Lv${w.level}</span>`
    )
    .join("");
}

function updateHud() {
  hudHpEl.textContent = `HP ${player.hp}/${player.maxHp}`;
  hudLvEl.textContent = `LV ${upgrades.level}`;
  hudTimeEl.textContent = formatTime(elapsedTime);
  hudKillsEl.textContent = `KO ${weapons.kills}`;

  const xpRatio = Math.max(0, Math.min(1, upgrades.xp / Math.max(1, upgrades.xpToNext)));
  xpBarFillEl.style.width = `${(xpRatio * 100).toFixed(1)}%`;

  updateWeaponHud();
}

function clearInputs() {
  keys.clear();
  pointerActive = false;
  pointerStart = null;
  pointerCurrent = null;
}

function openLevelUpModal() {
  gameState = "levelup";
  clearInputs();
  levelUpOpenedAt = performance.now();

  audio.playLevelUp();
  particles.spawnPickupEffect(player.x, player.y, "levelup");

  currentChoices = upgrades.getChoices(3);
  luSubtitleEl.textContent = `Taso ${upgrades.level} saavutettu — valitse 1 päivitys`;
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
          <span class="lu-name">${choice.name}</span>
          <span class="lu-badge">${choice.badge}</span>
        </span>
        <span class="lu-meta">${choice.category} • Näppäin ${idx + 1}</span>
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

  upgrades.applyChoice(choice.id, player, weapons);
  if (choice.id === "bonus:heal") {
    audio.playHeal();
    particles.spawnPickupEffect(player.x, player.y, "heal");
  }
  updateHud();

  if (upgrades.pendingLevelUps > 0) {
    openLevelUpModal();
  } else {
    levelUpEl.classList.remove("visible");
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
  goTimeEl.textContent = formatTime(elapsedTime);
  goKillsEl.textContent = String(weapons.kills);
  goLevelEl.textContent = String(upgrades.level);
  gameOverEl.classList.add("visible");
  updateHud();
}

function restartGame() {
  audio.unlock();
  elapsedTime = 0;
  gameState = "playing";
  currentChoices = [];
  lastWeaponHudKey = "";
  clearInputs();

  player.reset(0, 0);
  enemies.reset();
  weapons.reset();
  particles.reset();
  pickups.reset();
  upgrades.reset();
  upgrades.syncPlayerAndWeapons(player, weapons);

  levelUpEl.classList.remove("visible");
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
});

function clearPointer() {
  pointerActive = false;
  pointerStart = null;
  pointerCurrent = null;
}

window.addEventListener("pointerup", clearPointer);
window.addEventListener("pointercancel", clearPointer);
restartBtn.addEventListener("click", restartGame);

function getMoveVector() {
  let x = 0;
  let y = 0;
  if (keys.has("w") || keys.has("arrowup")) y -= 1;
  if (keys.has("s") || keys.has("arrowdown")) y += 1;
  if (keys.has("a") || keys.has("arrowleft")) x -= 1;
  if (keys.has("d") || keys.has("arrowright")) x += 1;

  if (x === 0 && y === 0 && pointerActive && pointerStart && pointerCurrent) {
    // Suhteellinen liuku: vetomatka määrittää suunnan ilman että sormi peittää @-hahmon
    const dx = pointerCurrent.x - pointerStart.x;
    const dy = pointerCurrent.y - pointerStart.y;
    const dragDist = Math.hypot(dx, dy);

    if (dragDist > 10) {
      x = dx;
      y = dy;
    } else {
      const centerPxX = (Math.floor(grid.cols / 2) + 0.5) * grid.cellW;
      const centerPxY = (Math.floor(grid.rows / 2) + 0.5) * grid.cellH;
      const toCenterX = pointerCurrent.x - centerPxX;
      const toCenterY = pointerCurrent.y - 36 - centerPxY;
      if (Math.hypot(toCenterX, toCenterY) > 12) {
        x = toCenterX;
        y = toCenterY;
      }
    }
  }
  return { x, y };
}

function checkEnemyContacts() {
  for (const enemy of enemies.list) {
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (dist <= PLAYER_CONFIG.contactRadius) {
      const damaged = player.takeDamage(enemy.damage || 1);
      if (damaged) {
        audio.playPlayerHurt();
        if (player.hp <= 0) {
          triggerGameOver();
          break;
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
    enemies.update(dt, player.x, player.y, grid.cols, grid.rows);

    const killedEnemies = weapons.update(dt, player.x, player.y, enemies, particles, audio);
    for (const dead of killedEnemies) {
      pickups.maybeDropFromEnemy(dead.x, dead.y, dead, player);
    }

    const { xpGained, healed } = pickups.update(dt, player);
    if (healed > 0) {
      audio.playHeal();
      particles.spawnPickupEffect(player.x, player.y, "heal");
    }
    if (xpGained > 0) {
      audio.playXp();
      if (upgrades.addXp(xpGained)) {
        openLevelUpModal();
      }
    }

    particles.update(dt, player.x, player.y);

    if (gameState === "playing") {
      checkEnemyContacts();
    }
    updateHud();
  }

  const camX = player.x;
  const camY = player.y;

  grid.clear();
  pickups.draw(grid, camX, camY);
  particles.draw(grid, camX, camY);
  enemies.draw(grid, camX, camY);
  weapons.draw(grid, camX, camY, player.x, player.y);
  player.draw(grid, camX, camY);
  grid.render();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);