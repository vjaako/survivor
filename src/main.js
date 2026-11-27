import { GridBuffer } from "./grid.js";
import { Player } from "./player.js";
import { EnemyManager } from "./enemies.js";
import { AutoWeapon } from "./weapons.js";

const canvas = document.getElementById("screen");
const grid = new GridBuffer(canvas, 11, 17);
const player = new Player(Math.floor(grid.cols / 2), Math.floor(grid.rows / 2));
const enemies = new EnemyManager();
const weapon = new AutoWeapon();

const keys = new Set();
let pointerActive = false;
let pointerTarget = null;

window.addEventListener("resize", () => grid.resize());
window.addEventListener("keydown", (e) => keys.add(e.key.toLowerCase()));
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener("pointerdown", (e) => {
  pointerActive = true;
  updatePointer(e);
});
canvas.addEventListener("pointermove", (e) => {
  if (pointerActive) updatePointer(e);
});
window.addEventListener("pointerup", () => {
  pointerActive = false;
  pointerTarget = null;
});

function updatePointer(e) {
  pointerTarget = {
    x: e.clientX / grid.cellW,
    y: e.clientY / grid.cellH,
  };
}

function getMoveVector() {
  let x = 0;
  let y = 0;
  if (keys.has("w") || keys.has("arrowup")) y -= 1;
  if (keys.has("s") || keys.has("arrowdown")) y += 1;
  if (keys.has("a") || keys.has("arrowleft")) x -= 1;
  if (keys.has("d") || keys.has("arrowright")) x += 1;

  if (x === 0 && y === 0 && pointerTarget) {
    const dx = pointerTarget.x - player.x;
    const dy = pointerTarget.y - player.y;
    if (Math.hypot(dx, dy) > 0.6) {
      x = dx;
      y = dy;
    }
  }
  return { x, y };
}

let lastTime = performance.now();

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  const move = getMoveVector();
  player.update(dt, move.x, move.y, grid.cols, grid.rows);
  enemies.update(dt, player.x, player.y, grid.cols, grid.rows);
  weapon.update(dt, player.x, player.y, enemies.list, grid.cols, grid.rows);

  grid.clear();
  enemies.draw(grid);
  weapon.draw(grid);
  player.draw(grid);
  grid.render();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
