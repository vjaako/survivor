import { GRID_CONFIG, PALETTE, TERRAIN_CONFIG } from "./config.js";

function hashCell(wx, wy) {
  let h = Math.imul(wx | 0, 374761393) ^ Math.imul(wy | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0);
}

export class GridBuffer {
  constructor(
    canvas,
    targetCols = GRID_CONFIG.targetCols,
    aspectRatio = GRID_CONFIG.aspectRatio
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.targetCols = targetCols;
    this.aspectRatio = aspectRatio;
    this.cellW = 11;
    this.cellH = 17;
    this.cols = 0;
    this.rows = 0;
    this.chars = [];
    this.colors = [];
    this.prios = [];
    this.resize();
  }

  setTargetCols(targetCols) {
    const next = Math.max(20, Math.min(80, Math.round(targetCols || GRID_CONFIG.targetCols)));
    if (next === this.targetCols) return;
    this.targetCols = next;
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Skaalataan solukoko targetCols-asetuksen mukaan (50 = loitonnettu, 38 = keskitaso, 28 = lähennetty).
    // Yläraja skaalautuu suhteessa targetCols-arvoon, jotta zoom toimii selkeästi myös isolla työpöytänäytöllä.
    const safeCols = Math.max(20, this.targetCols);
    const rawCellW = w / safeCols;
    const maxCellW = 24 * (GRID_CONFIG.targetCols / safeCols);
    this.cellW = Math.max(5.5, Math.min(maxCellW, rawCellW));
    this.cellH = Math.max(8, this.cellW * this.aspectRatio);

    this.cols = Math.max(20, Math.floor(w / this.cellW));
    this.rows = Math.max(12, Math.floor(h / this.cellH));
    this.clear();
  }

  clear() {
    const size = this.cols * this.rows;
    this.chars = new Array(size).fill(" ");
    this.colors = new Array(size).fill(PALETTE.bg);
    this.prios = new Int16Array(size); // 0 = tyhjä
  }

  // Kirjoittaa merkin ruutuun vain, jos prioriteetti on suurempi tai yhtä suuri
  setCell(gx, gy, ch, color, prio = 1) {
    const x = Math.floor(gx);
    const y = Math.floor(gy);
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const idx = y * this.cols + x;
    if (prio < this.prios[idx]) return;
    this.chars[idx] = ch;
    this.colors[idx] = color;
    this.prios[idx] = prio;
  }

  // Piirtää himmeät, maailmakoordinaatteihin lukitut maastomerkit (prio 1)
  drawTerrain(camX, camY) {
    if (!TERRAIN_CONFIG.enabled) return;

    const centerX = Math.floor(this.cols / 2);
    const centerY = Math.floor(this.rows / 2);
    const startWx = Math.floor(camX - centerX) - 1;
    const endWx = startWx + this.cols + 2;
    const startWy = Math.floor(camY - centerY) - 1;
    const endWy = startWy + this.rows + 2;

    const step = TERRAIN_CONFIG.sectorGridStep || 0;
    const threshold = Math.floor(Math.max(0, Math.min(1, TERRAIN_CONFIG.density)) * 10000);
    const chars = TERRAIN_CONFIG.chars;

    for (let wy = startWy; wy <= endWy; wy++) {
      const sy = centerY + (wy - camY);
      if (sy < 0 || sy >= this.rows) continue;

      const isGridY = step > 0 && ((wy % step) + step) % step === 0;

      for (let wx = startWx; wx <= endWx; wx++) {
        const sx = centerX + (wx - camX);
        if (sx < 0 || sx >= this.cols) continue;

        if (isGridY && ((wx % step) + step) % step === 0) {
          this.setCell(sx, sy, "+", PALETTE.terrainDim, 1);
          continue;
        }

        const h = hashCell(wx, wy);
        if (h % 10000 < threshold) {
          const ch = chars[(h >>> 14) % chars.length];
          const color = (h & 1) === 0 ? PALETTE.terrainDim : PALETTE.terrain;
          this.setCell(sx, sy, ch, color, 1);
        }
      }
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

    const fontSize = Math.max(7, Math.floor(this.cellH - 1));
    ctx.font = `${fontSize}px "JetBrains Mono", "Cascadia Mono", Consolas, monospace`;
    ctx.textBaseline = "top";

    for (let y = 0; y < this.rows; y++) {
      const rowOffset = y * this.cols;
      const py = y * this.cellH;
      for (let x = 0; x < this.cols; x++) {
        const idx = rowOffset + x;
        const ch = this.chars[idx];
        if (ch === " ") continue;
        ctx.fillStyle = this.colors[idx];
        ctx.fillText(ch, x * this.cellW, py);
      }
    }
  }
}