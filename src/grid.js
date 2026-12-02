import { GRID_CONFIG, PALETTE, TERRAIN_CONFIG } from "./config.js";

const ATLAS_SIZE = 1024;
const MAX_ATLAS_PAGES = 8;
const FONT_STACK =
  '"JetBrains Mono", "Cascadia Mono", ui-monospace, "Roboto Mono", Consolas, monospace';

function hashCell(wx, wy) {
  let h = Math.imul(wx | 0, 374761393) ^ Math.imul(wy | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export class GridBuffer {
  constructor(
    canvas,
    targetCols = GRID_CONFIG.targetCols,
    aspectRatio = GRID_CONFIG.aspectRatio
  ) {
    this.canvas = canvas;
    this.ctx =
      canvas.getContext("2d", { alpha: false }) || canvas.getContext("2d");
    this.targetCols = targetCols;
    this.aspectRatio = aspectRatio;
    this.maxDpr = 2;
    this.dpr = 1;
    this.renderMode = "atlas"; // "atlas" | "batched"

    this.viewW = 1;
    this.viewH = 1;
    this.pixelW = 1;
    this.pixelH = 1;
    this.cellW = 11;
    this.cellH = 17;
    this.cols = 0;
    this.rows = 0;

    this.fontPx = 16;
    this.fontRegular = `16px ${FONT_STACK}`;
    this.fontBold = `700 16px ${FONT_STACK}`;
    this.padPxX = 2;
    this.padPxY = 2;
    this.slotW = 16;
    this.slotH = 22;

    this.chars = [];
    this.colors = [];
    this.prios = new Int16Array(0);
    this.bolds = new Uint8Array(0);
    this.usedIndices = new Int32Array(0);
    this.usedCount = 0;

    this.bgColors = [];
    this.bgPrios = new Int16Array(0);
    this.bgIndices = new Int32Array(0);
    this.bgCount = 0;

    this.colPxX = new Int32Array(0);
    this.rowPxY = new Int32Array(0);

    // Offscreen-glyfiatlas (on-demand, 0 merkkijonoallokaatiota per solu)
    this.atlasSupported = typeof document !== "undefined";
    this.atlasPages = [];
    this.atlasNormal = new Map();
    this.atlasBold = new Map();
    this.atlasGlyphCount = 0;
    this.atlasSlotsPerRow = 1;
    this.atlasSlotsPerPage = 1;
    this.atlasNextSlot = 0;

    // Väribatchatun fillText-tilan uudelleenkäytettävät puskurit
    this.batchNormal = new Map();
    this.batchBold = new Map();
    this.activeNormalColors = [];
    this.activeBoldColors = [];

    this.lastStats = {
      cols: 0,
      rows: 0,
      dpr: 1,
      maxDpr: this.maxDpr,
      renderMode: this.renderMode,
      drawnCells: 0,
      bgCells: 0,
      atlasGlyphs: 0,
      atlasPages: 0,
    };

    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => this.clearAtlas());
    }

    this.resize();
  }

  setTargetCols(targetCols) {
    const next = Math.max(
      20,
      Math.min(80, Math.round(targetCols || GRID_CONFIG.targetCols))
    );
    if (next === this.targetCols) return;
    this.targetCols = next;
    this.resize();
  }

  setMaxDpr(maxDpr) {
    const num = Number(maxDpr);
    const next = Number.isFinite(num) ? Math.max(1, Math.min(2, num)) : 2;
    if (Math.abs(next - this.maxDpr) < 0.01) return;
    this.maxDpr = next;
    this.resize();
  }

  setRenderMode(mode) {
    const next = mode === "batched" ? "batched" : "atlas";
    this.renderMode = next;
    this.lastStats.renderMode = next;
    return next;
  }

  clearAtlas() {
    this.atlasPages = [];
    this.atlasNormal.clear();
    this.atlasBold.clear();
    this.atlasGlyphCount = 0;
    this.atlasNextSlot = 0;
    this.atlasSlotsPerRow = Math.max(1, Math.floor(ATLAS_SIZE / this.slotW));
    const slotsPerCol = Math.max(1, Math.floor(ATLAS_SIZE / this.slotH));
    this.atlasSlotsPerPage = Math.max(1, this.atlasSlotsPerRow * slotsPerCol);
  }

  resize() {
    const rawDpr =
      typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const dpr = Math.max(1, Math.min(rawDpr, this.maxDpr));
    const w = Math.max(
      1,
      typeof window !== "undefined" ? window.innerWidth : this.canvas.width || 360
    );
    const h = Math.max(
      1,
      typeof window !== "undefined" ? window.innerHeight : this.canvas.height || 640
    );

    this.dpr = dpr;
    this.viewW = w;
    this.viewH = h;
    this.pixelW = Math.max(1, Math.floor(w * dpr));
    this.pixelH = Math.max(1, Math.floor(h * dpr));

    this.canvas.width = this.pixelW;
    this.canvas.height = this.pixelH;

    // 1:1 fyysinen pikselikoordinaatisto estää alipikselisumenemisen ja nopeuttaa blittausta
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.textBaseline = "top";
    this.ctx.imageSmoothingEnabled = false;

    // Skaalataan solukoko tarkalleen v0.7.6:n kaavalla, jotta cols/rows pysyy muuttumattomana
    const safeCols = Math.max(20, this.targetCols);
    const rawCellW = w / safeCols;
    const maxCellW = 24 * (GRID_CONFIG.targetCols / safeCols);
    this.cellW = Math.max(5.5, Math.min(maxCellW, rawCellW));
    this.cellH = Math.max(8, this.cellW * this.aspectRatio);

    this.cols = Math.max(20, Math.floor(w / this.cellW));
    this.rows = Math.max(12, Math.floor(h / this.cellH));

    const size = this.cols * this.rows;
    if (this.prios.length !== size) {
      this.chars = new Array(size).fill(" ");
      this.colors = new Array(size).fill(PALETTE.bg);
      this.prios = new Int16Array(size);
      this.bolds = new Uint8Array(size);
      this.usedIndices = new Int32Array(size);

      this.bgColors = new Array(size).fill("");
      this.bgPrios = new Int16Array(size);
      this.bgIndices = new Int32Array(size);
    }

    this.colPxX = new Int32Array(this.cols + 1);
    for (let x = 0; x <= this.cols; x++) {
      this.colPxX[x] = Math.round(x * this.cellW * dpr);
    }
    this.rowPxY = new Int32Array(this.rows + 1);
    for (let y = 0; y <= this.rows; y++) {
      this.rowPxY[y] = Math.round(y * this.cellH * dpr);
    }

    const logicalFontSize = Math.max(7, Math.floor(this.cellH - 1));
    this.fontPx = Math.max(7, Math.round(logicalFontSize * dpr));
    this.fontRegular = `${this.fontPx}px ${FONT_STACK}`;
    this.fontBold = `700 ${this.fontPx}px ${FONT_STACK}`;

    this.padPxX = Math.max(2, Math.ceil(2 * dpr));
    this.padPxY = Math.max(1, Math.ceil(1.5 * dpr));
    this.slotW = Math.ceil(this.cellW * dpr) + this.padPxX * 2;
    this.slotH = Math.ceil(this.cellH * dpr) + this.padPxY * 2;

    this.clearAtlas();
    this.clear();
  }

  clear() {
    this.prios.fill(0);
    this.bgPrios.fill(0);
    this.usedCount = 0;
    this.bgCount = 0;
  }

  // Kirjoittaa solun taustakorostuksen erillisellä prioriteetilla (ei peity tavallisista merkeistä)
  setBg(gx, gy, bgColor, bgPrio = 1) {
    if (!bgColor) return;
    const x = Math.floor(gx);
    const y = Math.floor(gy);
    if (!(x >= 0 && x < this.cols && y >= 0 && y < this.rows)) return;

    const p = bgPrio > 0 ? bgPrio : 1;
    const idx = y * this.cols + x;
    const cur = this.bgPrios[idx];
    if (p < cur) return;
    if (cur === 0) {
      this.bgIndices[this.bgCount++] = idx;
    }
    this.bgColors[idx] = bgColor;
    this.bgPrios[idx] = p;
  }

  // Kirjoittaa merkin ruutuun vain, jos prioriteetti on suurempi tai yhtä suuri
  setCell(gx, gy, ch, color, prio = 1, bgColor = null, bold = false) {
    if (!ch || ch === " ") return;
    const x = Math.floor(gx);
    const y = Math.floor(gy);
    if (!(x >= 0 && x < this.cols && y >= 0 && y < this.rows)) return;

    const p = prio > 0 ? prio : 1;
    const idx = y * this.cols + x;
    const cur = this.prios[idx];
    if (p < cur) return;

    if (cur === 0) {
      this.usedIndices[this.usedCount++] = idx;
    }
    this.chars[idx] = ch;
    this.colors[idx] = color;
    this.prios[idx] = p;
    this.bolds[idx] = bold ? 1 : 0;

    if (bgColor) {
      const curBg = this.bgPrios[idx];
      if (p >= curBg) {
        if (curBg === 0) {
          this.bgIndices[this.bgCount++] = idx;
        }
        this.bgColors[idx] = bgColor;
        this.bgPrios[idx] = p;
      }
    }
  }

  // Piirtää himmeät, maailmakoordinaatteihin lukitut maastomerkit (prio 1)
  drawTerrain(camX, camY) {
    if (!TERRAIN_CONFIG.enabled) return;

    const cols = this.cols;
    const rows = this.rows;
    const centerX = cols >> 1;
    const centerY = rows >> 1;
    const startWx = Math.floor(camX - centerX) - 1;
    const endWx = startWx + cols + 2;
    const startWy = Math.floor(camY - centerY) - 1;
    const endWy = startWy + rows + 2;

    const step = TERRAIN_CONFIG.sectorGridStep || 0;
    const threshold = Math.floor(
      Math.max(0, Math.min(1, TERRAIN_CONFIG.density)) * 10000
    );
    const chars = TERRAIN_CONFIG.chars;
    const charLen = chars.length;
    const dimColor = PALETTE.terrainDim;
    const mainColor = PALETTE.terrain;

    for (let wy = startWy; wy <= endWy; wy++) {
      const sy = centerY + (wy - camY);
      if (sy < 0 || sy >= rows) continue;

      const isGridY = step > 0 && wy % step === 0;
      const py = Math.floor(sy);
      const rowOffset = py * cols;

      for (let wx = startWx; wx <= endWx; wx++) {
        const sx = centerX + (wx - camX);
        if (sx < 0 || sx >= cols) continue;

        let ch = null;
        let color = dimColor;

        if (isGridY && wx % step === 0) {
          ch = "+";
        } else {
          const h = hashCell(wx, wy);
          if (h % 10000 < threshold) {
            ch = chars[(h >>> 14) % charLen];
            color = (h & 1) === 0 ? dimColor : mainColor;
          }
        }

        if (ch !== null) {
          const idx = rowOffset + Math.floor(sx);
          if (this.prios[idx] <= 1) {
            if (this.prios[idx] === 0) {
              this.usedIndices[this.usedCount++] = idx;
            }
            this.chars[idx] = ch;
            this.colors[idx] = color;
            this.prios[idx] = 1;
            this.bolds[idx] = 0;
          }
        }
      }
    }
  }

  getOrCreateAtlasEntry(ch, color, isBold) {
    if (!this.atlasSupported || this.slotW > ATLAS_SIZE || this.slotH > ATLAS_SIZE) {
      return null;
    }

    const styleMap = isBold ? this.atlasBold : this.atlasNormal;
    let charMap = styleMap.get(color);
    if (!charMap) {
      charMap = new Map();
      styleMap.set(color, charMap);
    }

    let entry = charMap.get(ch);
    if (entry !== undefined) return entry;

    const pageIdx = Math.floor(this.atlasNextSlot / this.atlasSlotsPerPage);
    if (pageIdx >= MAX_ATLAS_PAGES) {
      return null;
    }

    while (this.atlasPages.length <= pageIdx) {
      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = ATLAS_SIZE;
      pageCanvas.height = ATLAS_SIZE;
      const pctx = pageCanvas.getContext("2d");
      pctx.textBaseline = "top";
      this.atlasPages.push({ canvas: pageCanvas, ctx: pctx });
    }

    const localSlot = this.atlasNextSlot % this.atlasSlotsPerPage;
    this.atlasNextSlot += 1;

    const sx = (localSlot % this.atlasSlotsPerRow) * this.slotW;
    const sy = Math.floor(localSlot / this.atlasSlotsPerRow) * this.slotH;
    const page = this.atlasPages[pageIdx];
    const pctx = page.ctx;

    pctx.font = isBold ? this.fontBold : this.fontRegular;
    pctx.fillStyle = color;
    pctx.fillText(ch, sx + this.padPxX, sy + this.padPxY);

    entry = { page: page.canvas, sx, sy };
    charMap.set(ch, entry);
    this.atlasGlyphCount += 1;
    return entry;
  }

  renderBackgrounds(ctx) {
    const bgCount = this.bgCount;
    if (bgCount === 0) return;

    const cols = this.cols;
    const colPxX = this.colPxX;
    const rowPxY = this.rowPxY;
    const bgIndices = this.bgIndices;
    const bgColors = this.bgColors;
    let lastColor = "";

    for (let k = 0; k < bgCount; k++) {
      const idx = bgIndices[k];
      const color = bgColors[idx];
      if (color !== lastColor) {
        ctx.fillStyle = color;
        lastColor = color;
      }
      const x = idx % cols;
      const y = (idx - x) / cols;
      const px = colPxX[x];
      const py = rowPxY[y];
      ctx.fillRect(px, py, colPxX[x + 1] - px, rowPxY[y + 1] - py);
    }
  }

  renderAtlas(ctx) {
    const count = this.usedCount;
    const cols = this.cols;
    const colPxX = this.colPxX;
    const rowPxY = this.rowPxY;
    const padX = this.padPxX;
    const padY = this.padPxY;
    const slotW = this.slotW;
    const slotH = this.slotH;
    const usedIndices = this.usedIndices;
    const chars = this.chars;
    const colors = this.colors;
    const bolds = this.bolds;

    for (let k = 0; k < count; k++) {
      const idx = usedIndices[k];
      const ch = chars[idx];
      const color = colors[idx];
      const isBold = bolds[idx] === 1;
      const x = idx % cols;
      const y = (idx - x) / cols;

      const entry = this.getOrCreateAtlasEntry(ch, color, isBold);
      if (entry) {
        ctx.drawImage(
          entry.page,
          entry.sx,
          entry.sy,
          slotW,
          slotH,
          colPxX[x] - padX,
          rowPxY[y] - padY,
          slotW,
          slotH
        );
      } else {
        ctx.font = isBold ? this.fontBold : this.fontRegular;
        ctx.fillStyle = color;
        ctx.fillText(ch, colPxX[x], rowPxY[y]);
      }
    }
  }

  renderBatched(ctx) {
    const count = this.usedCount;
    const cols = this.cols;
    const colPxX = this.colPxX;
    const rowPxY = this.rowPxY;
    const usedIndices = this.usedIndices;
    const chars = this.chars;
    const colors = this.colors;
    const bolds = this.bolds;

    const batchNormal = this.batchNormal;
    const batchBold = this.batchBold;
    const activeNormal = this.activeNormalColors;
    const activeBold = this.activeBoldColors;
    activeNormal.length = 0;
    activeBold.length = 0;

    for (let k = 0; k < count; k++) {
      const idx = usedIndices[k];
      const color = colors[idx];
      const isBold = bolds[idx] === 1;
      const map = isBold ? batchBold : batchNormal;
      let bucket = map.get(color);
      if (!bucket) {
        bucket = [];
        map.set(color, bucket);
      }
      if (bucket.length === 0) {
        if (isBold) activeBold.push(color);
        else activeNormal.push(color);
      }
      bucket.push(idx);
    }

    if (activeNormal.length > 0) {
      ctx.font = this.fontRegular;
      for (let c = 0; c < activeNormal.length; c++) {
        const color = activeNormal[c];
        const bucket = batchNormal.get(color);
        ctx.fillStyle = color;
        for (let i = 0; i < bucket.length; i++) {
          const idx = bucket[i];
          const x = idx % cols;
          const y = (idx - x) / cols;
          ctx.fillText(chars[idx], colPxX[x], rowPxY[y]);
        }
        bucket.length = 0;
      }
      activeNormal.length = 0;
    }

    if (activeBold.length > 0) {
      ctx.font = this.fontBold;
      for (let c = 0; c < activeBold.length; c++) {
        const color = activeBold[c];
        const bucket = batchBold.get(color);
        ctx.fillStyle = color;
        for (let i = 0; i < bucket.length; i++) {
          const idx = bucket[i];
          const x = idx % cols;
          const y = (idx - x) / cols;
          ctx.fillText(chars[idx], colPxX[x], rowPxY[y]);
        }
        bucket.length = 0;
      }
      activeBold.length = 0;
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, this.pixelW, this.pixelH);

    this.renderBackgrounds(ctx);

    if (this.renderMode === "atlas" && this.atlasSupported) {
      this.renderAtlas(ctx);
    } else {
      this.renderBatched(ctx);
    }

    this.lastStats.cols = this.cols;
    this.lastStats.rows = this.rows;
    this.lastStats.dpr = this.dpr;
    this.lastStats.maxDpr = this.maxDpr;
    this.lastStats.renderMode = this.renderMode;
    this.lastStats.drawnCells = this.usedCount;
    this.lastStats.bgCells = this.bgCount;
    this.lastStats.atlasGlyphs = this.atlasGlyphCount;
    this.lastStats.atlasPages = this.atlasPages.length;
  }

  getStats() {
    return { ...this.lastStats };
  }
}