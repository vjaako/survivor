import { GridBuffer } from "./grid.js";
import { Player } from "./player.js";
import { EnemyManager } from "./enemies.js";
import { AutoWeapon } from "./weapons.js";

const canvas = document.getElementById("screen");
const hudHpEl = document.getElementById("hud-hp");
const hudTimeEl = document.getElementById("hud-time");
const hudKillsEl = document.getElementById("hud-kills");
const gameOverEl = document.getElementById("game-over");
const goTimeEl = document.getElementById("go-time");
const goKillsEl = document.getElementById("go-kills");
const restartBtn = document.getElementById("restart-btn");

const grid = new GridBuffer(canvas, 11, 17);
const player = new Player(Math.floor(grid.cols / 2), Math.floor(grid.rows / 2));
const enemies = new EnemyManager();
const weapon = new AutoWeapon();

const keys = new Set();
let pointerActive = false;
let pointerStart = null;
let pointerCurrent = null;

let gameState = "playing"; // "playing" | "gameover"
let elapsedTime = 0;
const contactRadius = 1.05; // vihollisen kosketusetäisyys soluina

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(total / 60)).padStart(2, "0");
  const secs = String(total % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function updateHud() {
  hudHpEl.textContent = `HP ${player.hp}/${player.maxHp}`;
  hudTimeEl.textContent = formatTime(elapsedTime);
  hudKillsEl.textContent = `KO ${weapon.kills}`;
}

function triggerGameOver() {
  if (gameState === "gameover") return;
  gameState = "gameover";
  pointerActive = false;
  pointerStart = null;
  pointerCurrent = null;

  goTimeEl.textContent = formatTime(elapsedTime);
  goKillsEl.textContent = String(weapon.kills);
  gameOverEl.classList.add("visible");
  updateHud();
}

function restartGame() {
  elapsedTime = 0;
  gameState = "playing";
  pointerActive = false;
  pointerStart = null;
  pointerCurrent = null;

  player.reset(Math.floor(grid.cols / 2), Math.floor(grid.rows / 2));
  enemies.reset();
  weapon.reset();

  gameOverEl.classList.remove("visible");
  updateHud();
}

window.addEventListener("resize", () => grid.resize());

window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);

  if (gameState === "gameover" && (k === "r" || k === "enter" || k === " ")) {
    e.preventDefault();
    restartGame();
  }
});

window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener("pointerdown", (e) => {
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
      // Jos sormi pysyy lähes paikallaan, tähdätään hieman sormen yläpuolelle
      const targetX = pointerCurrent.x / grid.cellW;
      const targetY = (pointerCurrent.y - 36) / grid.cellH;
      const toTargetX = targetX - player.x;
      const toTargetY = targetY - player.y;
      if (Math.hypot(toTargetX, toTargetY) > 0.6) {
        x = toTargetX;
        y = toTargetY;
      }
    }
  }
  return { x, y };
}

function checkEnemyContacts() {
  for (const enemy of enemies.list) {
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (dist <= contactRadius) {
      const damaged = player.takeDamage(1);
      if (damaged && player.hp <= 0) {
        triggerGameOver();
        break;
      }
    }
  }
}

updateHud();

let lastTime = performance.now();

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (gameState === "playing") {
    elapsedTime += dt;
    const move = getMoveVector();
    player.update(dt, move.x, move.y, grid.cols, grid.rows);
    enemies.update(dt, player.x, player.y, grid.cols, grid.rows);
    weapon.update(dt, player.x, player.y, enemies.list, grid.cols, grid.rows);
    checkEnemyContacts();
    updateHud();
  }

  grid.clear();
  enemies.draw(grid);
  weapon.draw(grid);
  player.draw(grid);
  grid.render();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);