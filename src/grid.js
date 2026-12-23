import {
  BOSS_ARENA_CONFIG,
  GRID_CONFIG,
  PALETTE,
  TERRAIN_CONFIG,
  WORLD_BUILDING_CONFIG,
} from "./config.js";

const ATLAS_SIZE = 1024;

// Esilasketut yksikköympyrätaulukot pomoareenoille (0-GC hot-pathissa)
const ARENA_LUT64_COS = new Float32Array(64);
const ARENA_LUT64_SIN = new Float32Array(64);
for (let i = 0; i < 64; i++) {
  const a = (i / 64) * Math.PI * 2;
  ARENA_LUT64_COS[i] = Math.cos(a);
  ARENA_LUT64_SIN[i] = Math.sin(a);
}
const ARENA_LUT72_COS = new Float32Array(72);
const ARENA_LUT72_SIN = new Float32Array(72);
for (let i = 0; i < 72; i++) {
  const a = (i / 72) * Math.PI * 2;
  ARENA_LUT72_COS[i] = Math.cos(a);
  ARENA_LUT72_SIN[i] = Math.sin(a);
}
const ARENA_OCT_COS = new Float32Array(8);
const ARENA_OCT_SIN = new Float32Array(8);
for (let i = 0; i < 8; i++) {
  const a = ((i + 0.5) * Math.PI) / 4;
  ARENA_OCT_COS[i] = Math.cos(a);
  ARENA_OCT_SIN[i] = Math.sin(a);
}
const ARENA_PENT_COS = new Float32Array(5);
const ARENA_PENT_SIN = new Float32Array(5);
for (let i = 0; i < 5; i++) {
  const a = (i / 5) * Math.PI * 2 - Math.PI * 0.5;
  ARENA_PENT_COS[i] = Math.cos(a);
  ARENA_PENT_SIN[i] = Math.sin(a);
}
const ARENA_OCT_EDGE_CHARS = ["╱", "─", "╲", "│", "╱", "─", "╲", "│"];

function arenaTangentGlyph(cosA, sinA, doubleLine = false) {
  const absC = cosA < 0 ? -cosA : cosA;
  const absS = sinA < 0 ? -sinA : sinA;
  if (absS > absC * 1.8) return doubleLine ? "═" : "─";
  if (absC > absS * 1.8) return doubleLine ? "║" : "│";
  return cosA * sinA > 0 ? "╱" : "╲";
}
const MAX_ATLAS_PAGES = 8;
const FONT_STACK =
  '"JetBrains Mono", "Cascadia Mono", ui-monospace, "Roboto Mono", Consolas, monospace';

function hashCell(wx, wy) {
  let h = Math.imul(wx | 0, 374761393) ^ Math.imul(wy | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// 0-GC kokonaislukupohjainen 2D-arvokohina (saumaton negatiivisilla koordinaateilla)
function noise2DShift(wx, wy, shift, seed) {
  const mask = (1 << shift) - 1;
  const inv = 1 / (1 << shift);
  const ix = wx >> shift;
  const iy = wy >> shift;
  const fx = (wx & mask) * inv;
  const fy = (wy & mask) * inv;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const sx = ix + seed;
  const sy = iy - seed;
  const n00 = (hashCell(sx, sy) & 1023) * (1 / 1023);
  const n10 = (hashCell(sx + 1, sy) & 1023) * (1 / 1023);
  const n01 = (hashCell(sx, sy + 1) & 1023) * (1 / 1023);
  const n11 = (hashCell(sx + 1, sy + 1) & 1023) * (1 / 1023);
  const a = n00 + (n10 - n00) * u;
  const b = n01 + (n11 - n01) * u;
  return a + (b - a) * v;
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
    this.glowEnabled = true;
    this.glowBlurPx = 0;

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

    // Visuaaliset kameratehosteet (0-kuorma kun pois päältä, 0 vaikutusta simulaatioon)
    this.shakeX = 0;
    this.shakeY = 0;
    this.rimColor = null;
    this.rimAlpha = 0;

    // Offscreen-glyfiatlas (on-demand, 0 merkkijonoallokaatiota per solu)
    this.atlasSupported = typeof document !== "undefined";
    this.atlasPages = [];
    this.atlasNormal = new Map();
    this.atlasBold = new Map();
    this.atlasGlyphCount = 0;
    this.atlasSlotsPerRow = 1;
    this.atlasSlotsPerPage = 1;
    this.atlasNextSlot = 0;
    this._atlasKey = "";

    // Väribatchatun fillText-tilan uudelleenkäytettävät puskurit
    this.batchNormal = new Map();
    this.batchBold = new Map();
    this.activeNormalColors = [];
    this.activeBoldColors = [];

    this.lastStats = {
      cols: 0,
      rows: 0,
      minAxis: 0,
      dpr: 1,
      maxDpr: this.maxDpr,
      renderMode: this.renderMode,
      drawnCells: 0,
      bgCells: 0,
      atlasGlyphs: 0,
      atlasPages: 0,
      atlasMaxSlots: 0,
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

  setGlowEnabled(enabled) {
    const next = Boolean(enabled);
    if (next === this.glowEnabled) return next;
    this.glowEnabled = next;
    this.resize();
    return next;
  }

  setShake(offsetX = 0, offsetY = 0) {
    const maxPx = 6 * this.dpr;
    const ox = Math.round(offsetX * this.dpr);
    const oy = Math.round(offsetY * this.dpr);
    this.shakeX = Math.max(-maxPx, Math.min(maxPx, ox));
    this.shakeY = Math.max(-maxPx, Math.min(maxPx, oy));
  }

  setRimFlash(color = null, alpha = 0) {
    this.rimColor = color || null;
    this.rimAlpha = Math.max(0, Math.min(0.85, Number(alpha) || 0));
  }

  clearAtlas() {
    for (let i = 0; i < this.atlasPages.length; i++) {
      const c = this.atlasPages[i]?.canvas;
      if (c) {
        c.width = 0;
        c.height = 0;
      }
    }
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

    const safeTarget = Math.max(20, this.targetCols);
    const rawCellWFromCols = w / safeTarget;
    const rawCellWFromRows = h / (safeTarget * this.aspectRatio);
    const rawCellW = Math.min(rawCellWFromCols, rawCellWFromRows);
    const maxCellW = Math.max(24, 36 * (36 / safeTarget));
    this.cellW = Math.max(4.5, Math.min(maxCellW, rawCellW));
    this.cellH = Math.max(7, this.cellW * this.aspectRatio);

    this.cols = Math.max(20, Math.floor((w + 1e-6) / this.cellW));
    this.rows = Math.max(12, Math.floor((h + 1e-6) / this.cellH));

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

    const glowPadX = this.glowEnabled ? Math.max(4, Math.ceil(4.5 * dpr)) : 0;
    const glowPadY = this.glowEnabled ? Math.max(3, Math.ceil(3.5 * dpr)) : 0;
    this.glowBlurPx = this.glowEnabled ? Math.max(2, Math.round(4.2 * dpr)) : 0;
    this.padPxX = Math.max(2, Math.ceil(2 * dpr)) + glowPadX;
    this.padPxY = Math.max(1, Math.ceil(1.5 * dpr)) + glowPadY;
    this.slotW = Math.ceil(this.cellW * dpr) + this.padPxX * 2;
    this.slotH = Math.ceil(this.cellH * dpr) + this.padPxY * 2;

    const nextAtlasKey = `${this.fontPx}|${this.glowEnabled ? 1 : 0}|${this.glowBlurPx}|${this.slotW}|${this.slotH}`;
    if (nextAtlasKey !== this._atlasKey || this.atlasPages.length === 0) {
      this._atlasKey = nextAtlasKey;
      this.clearAtlas();
    }
    this.clear();
  }

  clear() {
    this.prios.fill(0);
    this.bgPrios.fill(0);
    this.usedCount = 0;
    this.bgCount = 0;
  }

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

  // Piirtää 9 Act-biomin maailmaan sidotun ympäristökehyksen, proppisiluetit & maastosäkeet (prio 1, ei bold, 0 GC)
  drawTerrain(camX, camY, terrainTint = null, actNum = 1) {
    if (!TERRAIN_CONFIG.enabled) return;

    const wbEnabled = Boolean(WORLD_BUILDING_CONFIG.enabled);
    const acts = WORLD_BUILDING_CONFIG.acts;
    const actCfg = wbEnabled && acts ? acts[actNum] || acts[1] : null;

    const cols = this.cols;
    const rows = this.rows;
    const centerX = cols >> 1;
    const centerY = rows >> 1;
    const effectiveHalfCols = Math.min(cols * 0.5, rows * this.aspectRatio * 0.42);
    const invHalfCols = 1 / Math.max(1, effectiveHalfCols);
    const invHalfRows = 2 / Math.max(1, rows);
    const startWx = Math.floor(camX - centerX) - 1;
    const endWx = startWx + cols + 2;
    const startWy = Math.floor(camY - centerY) - 1;
    const endWy = startWy + rows + 2;

    const step = TERRAIN_CONFIG.sectorGridStep || 0;
    const floorThreshold = Math.floor(
      Math.max(0, Math.min(1, TERRAIN_CONFIG.density)) * 10000
    );

    const pal = actCfg ? actCfg.colors : null;
    const dimColor = (pal && pal.dim) || (terrainTint && terrainTint.dim) || PALETTE.terrainDim;
    const mainColor = (pal && pal.main) || (terrainTint && terrainTint.main) || PALETTE.terrain;
    const brightColor = (pal && pal.bright) || (terrainTint && terrainTint.cross) || mainColor;
    const propColor = (pal && pal.prop) || brightColor;

    const chSet = actCfg ? actCfg.chars : null;
    const floorChars = (chSet && chSet.floor) || TERRAIN_CONFIG.chars;
    const edgeChars = (chSet && chSet.edge) || floorChars;
    const midChars = (chSet && chSet.mid) || edgeChars;
    const deepChars = (chSet && chSet.deep) || midChars;
    const floorLen = floorChars.length;
    const edgeLen = edgeChars.length;
    const midLen = midChars.length;
    const deepLen = deepChars.length;
    const seed = actCfg ? actCfg.seed : 101;
    const pattern = actCfg ? actCfg.pattern : null;

    const prios = this.prios;
    const chars = this.chars;
    const colors = this.colors;
    const bolds = this.bolds;
    const usedIndices = this.usedIndices;

    for (let wy = startWy; wy <= endWy; wy++) {
      const sy = centerY + (wy - camY);
      if (sy < 0 || sy >= rows) continue;

      const py = Math.floor(sy);
      const rowOffset = py * cols;
      const isGridY = step > 0 && wy % step === 0;
      const dy = (sy - centerY) * invHalfRows;
      const absDy = dy < 0 ? -dy : dy;
      const edgeY = absDy * 0.90;
      const dyEll = dy * 0.80;
      const dyEllSq = dyEll * dyEll;

      for (let wx = startWx; wx <= endWx; wx++) {
        const sx = centerX + (wx - camX);
        if (sx < 0 || sx >= cols) continue;

        const idx = rowOffset + Math.floor(sx);
        if (prios[idx] > 1) continue;

        let ch = null;
        let color = dimColor;

        if (isGridY && wx % step === 0) {
          ch = "+";
          color = dimColor;
        } else {
          const dx = (sx - centerX) * invHalfCols;
          const absDx = dx < 0 ? -dx : dx;
          const edgeX = absDx * 0.94;
          const dxEll = dx * 0.80;
          const ell = Math.sqrt(dxEll * dxEll + dyEllSq);
          const rawEdgeDist = edgeX > edgeY ? (edgeX > ell ? edgeX : ell) : (edgeY > ell ? edgeY : ell);
          const edgeDist = rawEdgeDist > 1.08 ? 1.08 : rawEdgeDist;

          const h = hashCell(wx, wy);

          if (actCfg && edgeDist >= 0.48) {
            let pVal;
            if (pattern === "ember_strata") {
              pVal =
                noise2DShift(wx >> 1, wy * 2, 3, seed) * 0.72 +
                noise2DShift(wx, wy, 2, seed + 19) * 0.28;
            } else if (pattern === "vault_cairn") {
              const bx = wx & ~3;
              const by = wy & ~1;
              pVal =
                noise2DShift(bx, by, 3, seed) * 0.78 +
                ((hashCell(bx >> 2, by >> 1) & 255) / 255) * 0.22;
            } else if (pattern === "frost_shelf") {
              pVal =
                noise2DShift(wx + wy, wy - (wx >> 1), 3, seed) * 0.7 +
                noise2DShift(wx, wy, 2, seed + 31) * 0.3;
            } else if (pattern === "mirror_loom") {
              const onWarp = ((wx % 5) + 5) % 5 === 0;
              const onWeft = ((wy % 4) + 4) % 4 === 0;
              pVal =
                noise2DShift(wx, wy, 3, seed) * 0.74 +
                (onWarp || onWeft ? 0.26 : 0.0);
            } else if (pattern === "forge_cavern") {
              pVal =
                noise2DShift(wx, wy, 3, seed) * 0.65 +
                noise2DShift(wx - wy, wy, 2, seed + 41) * 0.35;
            } else if (pattern === "tuoni_river") {
              pVal =
                noise2DShift(wx >> 1, wy, 3, seed) * 0.72 +
                noise2DShift(wx, wy * 2, 2, seed + 53) * 0.28;
            } else if (pattern === "jawbone_trench") {
              const ribBand = (((wx + (wy >> 1) * 3) % 7) + 7) % 7;
              pVal =
                noise2DShift(wx, wy, 3, seed) * 0.66 +
                (ribBand <= 1 ? 0.34 : 0.04);
            } else if (pattern === "sampo_sanctum") {
              const onGrid = (wx & 3) === 0 || (wy & 3) === 0;
              pVal =
                noise2DShift(wx & ~1, wy & ~1, 3, seed) * 0.72 +
                (onGrid ? 0.28 : 0.0);
            } else {
              pVal =
                noise2DShift(wx, wy, 3, seed) * 0.68 +
                noise2DShift(wx * 2, wy >> 1, 2, seed + 13) * 0.32;
            }

            const density = edgeDist + (pVal - 0.5) * 0.46;

            if (density >= 0.90) {
              if ((h & 15) < 13) {
                ch = deepChars[(h >>> 8) % deepLen];
                color = (h & 3) === 0 ? brightColor : mainColor;
                if (pattern === "mire_canopy" && (wx & 3) === 0 && (h & 7) < 4) {
                  ch = (h & 8) === 0 ? "║" : "│";
                  color = brightColor;
                } else if (pattern === "ember_strata" && (wy & 1) === 0 && (h & 7) < 5) {
                  ch = (h & 8) === 0 ? "═" : "≡";
                  color = brightColor;
                } else if (pattern === "forge_cavern" && (((wx - wy * 2) & 15) === 0)) {
                  ch = "═";
                  color = propColor;
                } else if (pattern === "mirror_loom" && ((wx % 5) + 5) % 5 === 0 && ((wy % 4) + 4) % 4 === 0) {
                  ch = "╬";
                  color = propColor;
                } else if (pattern === "sampo_sanctum" && (wx & 7) === 0 && (wy & 7) === 0) {
                  ch = "◇";
                  color = propColor;
                }
              }
            } else if (density >= 0.80) {
              if ((h & 15) < 11) {
                ch = midChars[(h >>> 8) % midLen];
                color = (h & 7) === 0 ? brightColor : mainColor;
                if (pattern === "ember_strata" && (wy & 1) === 1 && (h & 3) < 2) {
                  ch = null;
                } else if (pattern === "tuoni_river" && (wy & 1) === 0 && (h & 3) < 2) {
                  ch = (h & 4) === 0 ? "≈" : "~";
                  color = brightColor;
                } else if (pattern === "jawbone_trench" && (((wx + (wy >> 1) * 3) % 7) + 7) % 7 === 0) {
                  ch = "╱";
                  color = brightColor;
                }
              }
            } else if (density >= 0.72) {
              if ((h & 15) < 7) {
                ch = edgeChars[(h >>> 8) % edgeLen];
                color = dimColor;
              }
            } else if (h % 10000 < floorThreshold) {
              ch = floorChars[(h >>> 14) % floorLen];
              color = dimColor;
            }
          } else if (h % 10000 < floorThreshold) {
            ch = floorChars[(h >>> 14) % floorLen];
            color = dimColor;
          }
        }

        if (ch !== null) {
          if (prios[idx] === 0) {
            usedIndices[this.usedCount++] = idx;
          }
          chars[idx] = ch;
          colors[idx] = color;
          prios[idx] = 1;
          bolds[idx] = 0;
        }
      }
    }

    if (actCfg) {
      this.drawWorldBuilding(camX, camY, actCfg);
    }
  }

  // Deterministiset Act-kohtaiset maastopropit & kuiskatut säkeet (prio 1, ei bold, 0 GC)
  drawWorldBuilding(camX, camY, actCfg) {
    const props = actCfg.props;
    const verses = actCfg.verses;
    const propLen = props ? props.length : 0;
    const vsLen = verses ? verses.length : 0;
    if (propLen === 0 && vsLen === 0) return;

    const cs = WORLD_BUILDING_CONFIG.chunkSize || 22;
    const cols = this.cols;
    const rows = this.rows;
    const centerX = cols >> 1;
    const centerY = rows >> 1;
    const startCx = Math.floor((Math.floor(camX - centerX) - 1) / cs);
    const endCx = Math.floor((Math.floor(camX - centerX) + cols + 1) / cs);
    const startCy = Math.floor((Math.floor(camY - centerY) - 1) / cs);
    const endCy = Math.floor((Math.floor(camY - centerY) + rows + 1) / cs);

    const pal = actCfg.colors;
    const dimColor = pal.dim;
    const mainColor = pal.main;
    const brightColor = pal.bright;
    const propColor = pal.prop;
    const verseColor =
      (WORLD_BUILDING_CONFIG.verseColorsByBook &&
        WORLD_BUILDING_CONFIG.verseColorsByBook[actCfg.book]) ||
      brightColor;
    const flankCh = WORLD_BUILDING_CONFIG.verseFlankCh || "·";

    const propCut = Math.floor(
      Math.max(0, Math.min(1, WORLD_BUILDING_CONFIG.propChance || 0)) * 1000
    );
    const verseCut =
      propCut +
      Math.floor(
        Math.max(0, Math.min(1, WORLD_BUILDING_CONFIG.verseChance || 0)) * 1000
      );
    const seed = actCfg.seed || 101;
    const prios = this.prios;
    const chars = this.chars;
    const colors = this.colors;
    const bolds = this.bolds;
    const usedIndices = this.usedIndices;

    for (let cy = startCy; cy <= endCy; cy++) {
      for (let cx = startCx; cx <= endCx; cx++) {
        if (cx === 0 && cy === 0) continue;

        const h = hashCell(cx + seed * 97, cy - seed * 53);
        const roll = h % 1000;
        if (roll >= verseCut) continue;

        const h2 = hashCell((cx * 31) ^ seed, cy * 17 + seed * 13);

        if (roll < propCut && propLen > 0) {
          const prop = props[(h >>> 10) % propLen];
          const pRows = prop.rows;
          const pTones = prop.tones;
          const pH = pRows.length;
          const pW = pRows[0].length;
          const slackX = cs - pW - 4;
          const slackY = cs - pH - 4;
          const baseWx = cx * cs + 2 + (slackX > 1 ? h2 % slackX : 0);
          const baseWy = cy * cs + 2 + (slackY > 1 ? (h2 >>> 12) % slackY : 0);

          for (let r = 0; r < pH; r++) {
            const sy = centerY + (baseWy + r - camY);
            if (sy < 0 || sy >= rows) continue;
            const rowOffset = Math.floor(sy) * cols;
            const gRow = pRows[r];
            const tRow = pTones[r];
            const rLen = gRow.length;

            for (let c = 0; c < rLen; c++) {
              const sx = centerX + (baseWx + c - camX);
              if (sx < 0 || sx >= cols) continue;
              const idx = rowOffset + Math.floor(sx);
              const cur = prios[idx];
              if (cur > 1) continue;

              const ch = gRow[c];
              if (ch === " ") {
                if (cur === 1) chars[idx] = " ";
                continue;
              }
              const t = tRow[c];
              if (cur === 0) {
                usedIndices[this.usedCount++] = idx;
              }
              chars[idx] = ch;
              colors[idx] =
                t === "p"
                  ? propColor
                  : t === "b"
                    ? brightColor
                    : t === "d"
                      ? dimColor
                      : mainColor;
              prios[idx] = 1;
              bolds[idx] = 0;
            }
          }
        } else if (vsLen > 0) {
          const verse = verses[(h >>> 10) % vsLen];
          const vLen = verse.length;
          const totalW = vLen + 4;
          const slackX = cs - totalW - 1;
          const slackY = cs - 5;
          const baseWx = cx * cs + 1 + (slackX > 1 ? h2 % slackX : 0);
          const baseWy = cy * cs + 2 + (slackY > 1 ? (h2 >>> 12) % slackY : 0);

          const sy = centerY + (baseWy - camY);
          if (sy < 0 || sy >= rows) continue;
          const rowOffset = Math.floor(sy) * cols;

          for (let c = 0; c < totalW; c++) {
            const sx = centerX + (baseWx + c - camX);
            if (sx < 0 || sx >= cols) continue;
            const idx = rowOffset + Math.floor(sx);
            const cur = prios[idx];
            if (cur > 1) continue;

            let ch = " ";
            let col = verseColor;
            if (c === 0 || c === totalW - 1) {
              ch = flankCh;
              col = dimColor;
            } else if (c >= 2 && c < vLen + 2) {
              ch = verse[c - 2];
            }

            if (ch === " ") {
              if (cur === 1) chars[idx] = " ";
              continue;
            }
            if (cur === 0) {
              usedIndices[this.usedCount++] = idx;
            }
            chars[idx] = ch;
            colors[idx] = col;
            prios[idx] = 1;
            bolds[idx] = 0;
          }
        }
      }
    }
  }

  _setArenaCell(sx, sy, ch, color) {
    const x = Math.floor(sx);
    const y = Math.floor(sy);
    if (!(x >= 0 && x < this.cols && y >= 0 && y < this.rows)) return;
    const idx = y * this.cols + x;
    const cur = this.prios[idx];
    if (cur > 1) return;
    if (cur === 0) {
      this.usedIndices[this.usedCount++] = idx;
    }
    this.chars[idx] = ch;
    this.colors[idx] = color;
    this.prios[idx] = 1;
    this.bolds[idx] = 0;
  }

  _drawArenaLine(x0, y0, x1, y1, ch, color, visCut, degraded, seedOff) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const adx = dx < 0 ? -dx : dx;
    const ady = dy < 0 ? -dy : dy;
    const steps = Math.max(1, Math.ceil(adx > ady ? adx : ady));
    const drawCh = degraded ? "·" : ch;
    for (let s = 0; s <= steps; s++) {
      if (visCut < 16 && ((Math.imul(s + seedOff, 2654435761) >>> 28) >= visCut)) {
        continue;
      }
      const frac = s / steps;
      this._setArenaCell(x0 + dx * frac, y0 + dy * frac, drawCh, color);
    }
  }

  // Uniikit Unicode-pomoareenat (Pomot 1–9: prio 1, bold 0, bgColor null, 0 GC, 0 sim.rng)
  drawBossArena(camX, camY, arena) {
    if (!BOSS_ARENA_CONFIG.enabled || !arena || !arena.active || arena.alpha <= 0.01) {
      return;
    }
    const cfg = BOSS_ARENA_CONFIG.arenas[arena.key];
    if (!cfg) return;

    const actCfg = WORLD_BUILDING_CONFIG.acts && WORLD_BUILDING_CONFIG.acts[cfg.act];
    const pal = actCfg && actCfg.colors;
    const dimCol = (pal && pal.dim) || PALETTE.terrainDim;
    const mainCol = (pal && pal.main) || PALETTE.terrain;
    const brightCol = (pal && pal.bright) || mainCol;
    const propCol = (pal && pal.prop) || brightCol;

    const cols = this.cols;
    const rows = this.rows;
    const centerX = cols >> 1;
    const centerY = rows >> 1;
    const scx = centerX + (arena.ax - camX);
    const scy = centerY + (arena.ay - camY);

    const alpha = arena.alpha < 0 ? 0 : arena.alpha > 1 ? 1 : arena.alpha;
    const scale = arena.scale > 0.1 ? arena.scale : 0.35;
    const isDefeated = arena.mode === "defeated";
    const isWarning = arena.mode === "warning";
    const visCut = alpha >= 0.99 ? 16 : Math.max(1, Math.floor(alpha * 16));
    const degraded = isDefeated && alpha < 0.55;
    const edgeMain = degraded ? dimCol : isWarning ? dimCol : mainCol;
    const edgeBright = degraded ? dimCol : isWarning ? mainCol : brightCol;
    const edgeProp = degraded ? dimCol : isWarning ? brightCol : propCol;
    const t = arena.animTime || 0;
    const key = arena.key;

    // 1. Bog-Iron Warden — upotettu suoraudan kahdeksankulmainen kehälinna
    if (key === "warden") {
      const r = cfg.radius * scale;
      const pulse = Math.floor(t * 1.5) & 1;

      for (let e = 0; e < 8; e++) {
        const next = (e + 1) & 7;
        const x0 = scx + ARENA_OCT_COS[e] * r;
        const y0 = scy + ARENA_OCT_SIN[e] * r;
        const x1 = scx + ARENA_OCT_COS[next] * r;
        const y1 = scy + ARENA_OCT_SIN[next] * r;
        this._drawArenaLine(x0, y0, x1, y1, ARENA_OCT_EDGE_CHARS[e], edgeMain, visCut, degraded, e * 13 + 5);
        if (visCut >= 16 || ((Math.imul(e + 7, 2654435761) >>> 28) < visCut)) {
          const vCh = degraded ? "·" : (e & 1) === pulse ? "◇" : "┼";
          const vCol = (e & 1) === pulse ? edgeProp : edgeBright;
          this._setArenaCell(x0, y0, vCh, vCol);
        }
      }

      if (scale >= 0.65 && !degraded) {
        const ir = cfg.innerRadius * scale;
        for (let k = 0; k < 8; k++) {
          this._setArenaCell(scx + ARENA_OCT_COS[k] * ir, scy + ARENA_OCT_SIN[k] * ir, "·", dimCol);
        }
      }

      if (alpha >= 0.45 && !degraded) {
        this._setArenaCell(scx - 1, scy - 1, "┌", dimCol);
        this._setArenaCell(scx, scy - 1, "─", dimCol);
        this._setArenaCell(scx + 1, scy - 1, "┐", dimCol);
        this._setArenaCell(scx - 1, scy, "│", dimCol);
        this._setArenaCell(scx, scy, "◇", edgeMain);
        this._setArenaCell(scx + 1, scy, "│", dimCol);
        this._setArenaCell(scx - 1, scy + 1, "└", dimCol);
        this._setArenaCell(scx, scy + 1, "─", dimCol);
        this._setArenaCell(scx + 1, scy + 1, "┘", dimCol);
      }
      return;
    }

    // 2. Maw of Kurimus — 3 vastakkaisiin suuntiin lipuvaa pyörrekehää + 6 suuntapykälää
    if (key === "vortex") {
      const rOut = cfg.radius * scale;
      const rMid = cfg.midRadius * scale;
      const rIn = cfg.innerRadius * scale;

      const rotOut = t * 0.12;
      const cOut = Math.cos(rotOut);
      const sOut = Math.sin(rotOut);
      for (let i = 0; i < 72; i += 2) {
        if (visCut < 16 && ((Math.imul(i + 11, 2654435761) >>> 28) >= visCut)) continue;
        const bx = ARENA_LUT72_COS[i];
        const by = ARENA_LUT72_SIN[i];
        const rx = bx * cOut - by * sOut;
        const ry = bx * sOut + by * cOut;
        const isNotch = i % 12 === 0;
        const ch = degraded ? "·" : isNotch ? "◇" : arenaTangentGlyph(rx, ry, false);
        const col = isNotch ? edgeProp : i % 6 === 0 ? edgeBright : edgeMain;
        this._setArenaCell(scx + rx * rOut, scy + ry * rOut, ch, col);
      }

      if (!degraded) {
        const rotMid = -t * 0.18;
        const cMid = Math.cos(rotMid);
        const sMid = Math.sin(rotMid);
        for (let i = 0; i < 72; i += 3) {
          if (visCut < 16 && ((Math.imul(i + 31, 2654435761) >>> 28) >= visCut)) continue;
          const bx = ARENA_LUT72_COS[i];
          const by = ARENA_LUT72_SIN[i];
          const rx = bx * cMid - by * sMid;
          const ry = bx * sMid + by * cMid;
          const ch = i % 6 === 0 ? arenaTangentGlyph(rx, ry, false) : "·";
          this._setArenaCell(scx + rx * rMid, scy + ry * rMid, ch, i % 6 === 0 ? edgeMain : dimCol);
        }

        const rotIn = t * 0.28;
        const cIn = Math.cos(rotIn);
        const sIn = Math.sin(rotIn);
        for (let i = 0; i < 72; i += 4) {
          if (visCut < 16 && ((Math.imul(i + 53, 2654435761) >>> 28) >= visCut)) continue;
          const bx = ARENA_LUT72_COS[i];
          const by = ARENA_LUT72_SIN[i];
          const rx = bx * cIn - by * sIn;
          const ry = bx * sIn + by * cIn;
          const ch = i % 8 === 0 ? arenaTangentGlyph(rx, ry, false) : "·";
          this._setArenaCell(scx + rx * rIn, scy + ry * rIn, ch, dimCol);
        }
      }
      return;
    }

    // 3. Vault Colossus — viistokulmainen holvisali, 4 pylväsjalustaa, harva 6×4-lattiaruudutus
    if (key === "colossus") {
      const hw = cfg.halfW * scale;
      const hh = cfg.halfH * scale;
      const chm = cfg.chamfer * scale;

      this._drawArenaLine(scx - hw + chm, scy - hh, scx + hw - chm, scy - hh, "═", edgeMain, visCut, degraded, 3);
      this._drawArenaLine(scx - hw + chm, scy + hh, scx + hw - chm, scy + hh, "═", edgeMain, visCut, degraded, 7);
      this._drawArenaLine(scx - hw, scy - hh + chm, scx - hw, scy + hh - chm, "║", edgeMain, visCut, degraded, 11);
      this._drawArenaLine(scx + hw, scy - hh + chm, scx + hw, scy + hh - chm, "║", edgeMain, visCut, degraded, 17);

      this._drawArenaLine(scx - hw, scy - hh + chm, scx - hw + chm, scy - hh, "╱", edgeBright, visCut, degraded, 23);
      this._drawArenaLine(scx + hw - chm, scy - hh, scx + hw, scy - hh + chm, "╲", edgeBright, visCut, degraded, 29);
      this._drawArenaLine(scx - hw, scy + hh - chm, scx - hw + chm, scy + hh, "╲", edgeBright, visCut, degraded, 31);
      this._drawArenaLine(scx + hw - chm, scy + hh, scx + hw, scy + hh - chm, "╱", edgeBright, visCut, degraded, 37);

      if (!degraded) {
        this._setArenaCell(scx - hw + chm, scy - hh, "╔", edgeProp);
        this._setArenaCell(scx + hw - chm, scy - hh, "╗", edgeProp);
        this._setArenaCell(scx - hw + chm, scy + hh, "╚", edgeProp);
        this._setArenaCell(scx + hw - chm, scy + hh, "╝", edgeProp);
      }

      if (scale >= 0.72 && !degraded) {
        const pxOff = hw - 4.5;
        const pyOff = hh - 3.5;
        for (let sxSign = -1; sxSign <= 1; sxSign += 2) {
          for (let sySign = -1; sySign <= 1; sySign += 2) {
            const px = scx + sxSign * pxOff;
            const py = scy + sySign * pyOff;
            this._setArenaCell(px, py, "┌", dimCol);
            this._setArenaCell(px + 1, py, "┐", dimCol);
            this._setArenaCell(px, py + 1, "└", dimCol);
            this._setArenaCell(px + 1, py + 1, "┘", dimCol);
          }
        }

        const minWx = Math.ceil((arena.ax - hw + 3) / 6) * 6;
        const maxWx = arena.ax + hw - 3;
        const minWy = Math.ceil((arena.ay - hh + 2) / 4) * 4;
        const maxWy = arena.ay + hh - 2;
        for (let wy = minWy; wy <= maxWy; wy += 4) {
          const sy = centerY + (wy - camY);
          if (sy < 0 || sy >= rows) continue;
          for (let wx = minWx; wx <= maxWx; wx += 6) {
            const sx = centerX + (wx - camX);
            if (sx < 0 || sx >= cols) continue;
            this._setArenaCell(sx, sy, "+", dimCol);
          }
        }
      }
      return;
    }

    // 4. Iron Elk — laaja jäinen metsästysaukio sarvimaisin jääkiiloin
    if (key === "elk") {
      const rx = cfg.rx * scale;
      const ry = cfg.ry * scale;

      for (let i = 0; i < 64; i++) {
        if (visCut < 16 && ((Math.imul(i + 19, 2654435761) >>> 28) >= visCut)) continue;
        const c = ARENA_LUT64_COS[i];
        const s = ARENA_LUT64_SIN[i];
        if ((i & 7) === 0) {
          const ch = degraded ? "·" : "◇";
          this._setArenaCell(scx + c * (rx - 0.8), scy + s * (ry - 0.8), ch, edgeProp);
          this._setArenaCell(scx + c * rx, scy + s * ry, degraded ? "·" : arenaTangentGlyph(c, s, false), edgeBright);
        } else if ((i & 1) === 0) {
          const ch = degraded ? "·" : (i & 3) === 2 ? "≈" : arenaTangentGlyph(c, s, false);
          this._setArenaCell(scx + c * rx, scy + s * ry, ch, edgeMain);
        } else if (!degraded && (i & 3) === 3) {
          this._setArenaCell(scx + c * (rx + 0.9), scy + s * (ry + 0.9), "'", dimCol);
        }
      }
      return;
    }

    // 5. Frost Weaver — 5-puolainen kangaspuiden kehys + pisteittäinen loimi-kude
    if (key === "weaver") {
      const r = cfg.radius * scale;

      for (let i = 0; i < 64; i += 2) {
        if (visCut < 16 && ((Math.imul(i + 23, 2654435761) >>> 28) >= visCut)) continue;
        const c = ARENA_LUT64_COS[i];
        const s = ARENA_LUT64_SIN[i];
        const ch = degraded ? "·" : arenaTangentGlyph(c, s, false);
        this._setArenaCell(scx + c * r, scy + s * r, ch, (i & 7) === 0 ? edgeBright : edgeMain);
      }

      for (let k = 0; k < 5; k++) {
        if (visCut < 16 && ((Math.imul(k + 41, 2654435761) >>> 28) >= visCut)) continue;
        const c = ARENA_PENT_COS[k];
        const s = ARENA_PENT_SIN[k];
        this._setArenaCell(scx + c * r, scy + s * r, degraded ? "·" : "╬", edgeBright);
        if (!degraded) {
          this._setArenaCell(scx + c * (r - 1.2), scy + s * (r - 1.2), "◇", edgeProp);
        }
      }

      if (scale >= 0.7 && !degraded) {
        const innerR = r - 2.2;
        const innerRSq = innerR * innerR;
        const minWx = Math.ceil((arena.ax - innerR) / 6) * 6;
        const maxWx = arena.ax + innerR;
        const minWy = Math.ceil((arena.ay - innerR) / 5) * 5;
        const maxWy = arena.ay + innerR;
        for (let wy = minWy; wy <= maxWy; wy += 5) {
          const sy = centerY + (wy - camY);
          if (sy < 0 || sy >= rows) continue;
          const dy = wy - arena.ay;
          const dySq = dy * dy;
          for (let wx = minWx; wx <= maxWx; wx += 6) {
            const dx = wx - arena.ax;
            if (dx * dx + dySq > innerRSq) continue;
            const sx = centerX + (wx - camX);
            if (sx < 0 || sx >= cols) continue;
            this._setArenaCell(sx, sy, "┼", dimCol);
          }
        }
      }
      return;
    }

    // 6. Forge Twins — kaksoisalasimen ahjokehä + sisäinen 11.5-ketjurata
    if (key === "forge_twin") {
      const r = cfg.radius * scale;
      const ir = cfg.innerRadius * scale;

      const enrGlow = Boolean(arena.enraged) && !degraded && !isWarning && (Math.floor(t * 2.2) & 1) === 0;
      const rimCol = enrGlow ? edgeBright : edgeMain;

      for (let i = 0; i < 64; i++) {
        if (visCut < 16 && ((Math.imul(i + 29, 2654435761) >>> 28) >= visCut)) continue;
        const c = ARENA_LUT64_COS[i];
        const s = ARENA_LUT64_SIN[i];
        if ((i & 7) === 0) {
          this._setArenaCell(scx + c * r, scy + s * r, degraded ? "·" : "╬", edgeProp);
        } else if ((i & 1) === 0) {
          const ch = degraded ? "·" : arenaTangentGlyph(c, s, (i & 3) === 0);
          this._setArenaCell(scx + c * r, scy + s * r, ch, rimCol);
        }
      }

      // Vastakkaiset länsi- ja itä-ahjokaaret
      if (!degraded) {
        for (let side = -1; side <= 1; side += 2) {
          const ax = scx + side * r;
          this._setArenaCell(ax - 1, scy - 1, "╔", edgeBright);
          this._setArenaCell(ax, scy - 1, "═", edgeProp);
          this._setArenaCell(ax + 1, scy - 1, "╗", edgeBright);
          this._setArenaCell(ax - 1, scy + 1, "╚", edgeBright);
          this._setArenaCell(ax, scy + 1, "═", edgeProp);
          this._setArenaCell(ax + 1, scy + 1, "╝", edgeBright);
        }
      }

      if (scale >= 0.7 && !degraded) {
        for (let i = 0; i < 64; i += 2) {
          const c = ARENA_LUT64_COS[i];
          const s = ARENA_LUT64_SIN[i];
          const ch = (i & 7) === 0 ? arenaTangentGlyph(c, s, false) : "·";
          this._setArenaCell(scx + c * ir, scy + s * ir, ch, dimCol);
        }
      }
      return;
    }

    // 7. The Black Swan — jatkuva Tuoni-jokiuoma kahden tumman penkan välissä
    if (key === "swan") {
      const hh = cfg.halfH * scale;
      const topSy = scy - hh;
      const botSy = scy + hh;
      const startWx = Math.floor(camX - centerX) - 1;
      const endWx = startWx + cols + 2;

      for (let wx = startWx; wx <= endWx; wx++) {
        const sx = centerX + (wx - camX);
        if (sx < 0 || sx >= cols) continue;
        if (visCut < 16 && ((hashCell(wx, 739) & 15) >= visCut)) continue;
        const h = hashCell(wx, 743);
        const wOff = (hashCell(wx >> 2, 739) & 1) ? 0.5 : -0.5;
        const bCh = degraded ? "·" : (h & 3) === 0 ? "≈" : (h & 3) === 1 ? "~" : "─";
        const bCol = (h & 7) === 0 ? edgeBright : edgeMain;

        const ty = topSy + wOff;
        const by = botSy - wOff;
        this._setArenaCell(sx, ty, bCh, bCol);
        this._setArenaCell(sx, by, bCh, bCol);

        if (!degraded) {
          if ((h & 7) === 0) {
            const rCh = (h & 8) === 0 ? "┬" : "◇";
            this._setArenaCell(sx, ty - 1, rCh, edgeProp);
          } else if ((h & 15) === 3) {
            this._setArenaCell(sx, ty - 1, "╱", dimCol);
          }
          if (((h >>> 4) & 7) === 0) {
            const rCh = ((h >>> 4) & 8) === 0 ? "┴" : "◇";
            this._setArenaCell(sx, by + 1, rCh, edgeProp);
          } else if (((h >>> 4) & 15) === 5) {
            this._setArenaCell(sx, by + 1, "╲", dimCol);
          }
        }
      }
      return;
    }

    // 8. Abyssal Pike — leukaluuhauta kaarevine kylkiluineen ja hammaspykälineen
    if (key === "pike") {
      const rx = cfg.rx * scale;
      const ry = cfg.ry * scale;

      for (let i = 0; i < 64; i++) {
        if (visCut < 16 && ((Math.imul(i + 37, 2654435761) >>> 28) >= visCut)) continue;
        const c = ARENA_LUT64_COS[i];
        const s = ARENA_LUT64_SIN[i];
        const absS = s < 0 ? -s : s;
        if (absS > 0.28) {
          if ((i & 3) === 0) {
            const fangCh = degraded ? "·" : s < 0 ? "╥" : "v";
            this._setArenaCell(scx + c * (rx * 0.9), scy + s * (ry * 0.9), fangCh, edgeProp);
            this._setArenaCell(scx + c * rx, scy + s * ry, degraded ? "·" : arenaTangentGlyph(c, s, false), edgeBright);
          } else if ((i & 1) === 0) {
            const ribCh = degraded ? "·" : c * s >= 0 ? "╱" : "╲";
            this._setArenaCell(scx + c * rx, scy + s * ry, ribCh, edgeMain);
          }
        } else if ((i & 3) === 0 && !degraded) {
          this._setArenaCell(scx + c * rx, scy + s * ry, "·", dimCol);
        }
      }
      return;
    }

    // 9. The Broken Sampo — 3-vaiheinen murtunut myllypyörämandala
    if (key === "sampo") {
      const r = cfg.radius * scale;
      const ir = cfg.innerRadius * scale;
      const phase = arena.phase || 1;
      const goldAccent = degraded ? dimCol : isWarning ? mainCol : cfg.accentColor || PALETTE.goldDim;

      if (phase >= 3) {
        // Vaihe 3 (Final Verse): murtuva, hitaasti kiertävä ulkokehä 6 aukolla + kultapronssiset solmut
        const rot = t * 0.14;
        const cR = Math.cos(rot);
        const sR = Math.sin(rot);
        for (let i = 0; i < 72; i++) {
          const mod = i % 12;
          if (mod >= 7) continue;
          if (visCut < 16 && ((Math.imul(i + 47, 2654435761) >>> 28) >= visCut)) continue;
          const bx = ARENA_LUT72_COS[i];
          const by = ARENA_LUT72_SIN[i];
          const rx = bx * cR - by * sR;
          const ry = bx * sR + by * cR;
          if (mod === 3) {
            this._setArenaCell(scx + rx * r, scy + ry * r, degraded ? "·" : "❖", edgeProp);
          } else if (mod === 0 || mod === 6) {
            this._setArenaCell(scx + rx * r, scy + ry * r, degraded ? "·" : "◇", goldAccent);
          } else if ((i & 1) === 0) {
            this._setArenaCell(scx + rx * r, scy + ry * r, degraded ? "·" : arenaTangentGlyph(rx, ry, true), edgeMain);
          }
        }
        if (!degraded) {
          for (let i = 0; i < 72; i += 6) {
            const bx = ARENA_LUT72_COS[i];
            const by = ARENA_LUT72_SIN[i];
            const rx = bx * cR - by * sR;
            const ry = bx * sR + by * cR;
            const ch = i % 12 === 0 ? "❖" : "·";
            this._setArenaCell(scx + rx * ir, scy + ry * ir, ch, i % 12 === 0 ? goldAccent : dimCol);
          }
        }
      } else {
        // Vaihe 1 (Salt) & Vaihe 2 (Grain)
        const outerCol = phase === 1 ? edgeMain : dimCol;
        const outerNodeCol = phase === 1 ? edgeProp : edgeMain;
        for (let i = 0; i < 72; i += 2) {
          if (visCut < 16 && ((Math.imul(i + 43, 2654435761) >>> 28) >= visCut)) continue;
          const c = ARENA_LUT72_COS[i];
          const s = ARENA_LUT72_SIN[i];
          const isNode = i % 6 === 0;
          const ch = degraded ? "·" : isNode ? (i % 12 === 0 ? "❖" : "◇") : arenaTangentGlyph(c, s, phase === 1);
          this._setArenaCell(scx + c * r, scy + s * r, ch, isNode ? outerNodeCol : outerCol);
        }

        if (!degraded) {
          if (phase === 2) {
            for (let i = 0; i < 72; i += 2) {
              const c = ARENA_LUT72_COS[i];
              const s = ARENA_LUT72_SIN[i];
              const isSpoke = i % 12 === 0;
              this._setArenaCell(
                scx + c * ir,
                scy + s * ir,
                isSpoke ? "◇" : arenaTangentGlyph(c, s, false),
                isSpoke ? edgeProp : edgeBright
              );
              if (isSpoke) {
                this._drawArenaLine(
                  scx + c * (ir + 1.0),
                  scy + s * (ir + 1.0),
                  scx + c * (ir + 3.4),
                  scy + s * (ir + 3.4),
                  arenaTangentGlyph(-s, c, true),
                  edgeMain,
                  visCut,
                  false,
                  i + 61
                );
              }
            }
          } else {
            for (let i = 0; i < 72; i += 6) {
              this._setArenaCell(scx + ARENA_LUT72_COS[i] * ir, scy + ARENA_LUT72_SIN[i] * ir, "·", dimCol);
            }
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
    let entry = charMap ? charMap.get(ch) : undefined;
    if (entry !== undefined) return entry;

    const pageIdx = Math.floor(this.atlasNextSlot / this.atlasSlotsPerPage);
    if (pageIdx >= MAX_ATLAS_PAGES) {
      return null;
    }

    if (!charMap) {
      charMap = new Map();
      styleMap.set(color, charMap);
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

    pctx.save();
    pctx.beginPath();
    pctx.rect(sx, sy, this.slotW, this.slotH);
    pctx.clip();
    pctx.font = isBold ? this.fontBold : this.fontRegular;
    pctx.fillStyle = color;
    if (isBold && this.glowEnabled && this.glowBlurPx > 0) {
      pctx.shadowColor = color;
      pctx.shadowOffsetX = 0;
      pctx.shadowOffsetY = 0;
      pctx.globalAlpha = 0.72;
      pctx.shadowBlur = Math.round(this.glowBlurPx * 1.15);
      pctx.fillText(ch, sx + this.padPxX, sy + this.padPxY);
      pctx.globalAlpha = 0.9;
      pctx.shadowBlur = Math.max(1, Math.round(this.glowBlurPx * 0.45));
      pctx.fillText(ch, sx + this.padPxX, sy + this.padPxY);
      pctx.globalAlpha = 1;
      pctx.shadowBlur = 0;
      pctx.shadowColor = "transparent";
    }
    pctx.fillText(ch, sx + this.padPxX, sy + this.padPxY);
    pctx.restore();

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
    const atlasNormal = this.atlasNormal;
    const atlasBold = this.atlasBold;
    let fbBold = -1;
    let fbColor = "";
    let lastColor = "";
    let lastBold = -1;
    let lastCharMap = null;

    for (let k = 0; k < count; k++) {
      const idx = usedIndices[k];
      const ch = chars[idx];
      if (ch === " ") continue;
      const color = colors[idx];
      const bNum = bolds[idx];
      const isBold = bNum === 1;
      const x = idx % cols;
      const y = (idx - x) / cols;

      if (color !== lastColor || bNum !== lastBold) {
        lastColor = color;
        lastBold = bNum;
        lastCharMap = (isBold ? atlasBold : atlasNormal).get(color) || null;
      }

      let entry = lastCharMap ? lastCharMap.get(ch) : undefined;
      if (entry === undefined) {
        entry = this.getOrCreateAtlasEntry(ch, color, isBold);
        if (entry) {
          lastCharMap = (isBold ? atlasBold : atlasNormal).get(color) || null;
        }
      }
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
        if (fbBold !== bNum) {
          ctx.font = isBold ? this.fontBold : this.fontRegular;
          fbBold = bNum;
        }
        if (fbColor !== color) {
          ctx.fillStyle = color;
          fbColor = color;
        }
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
      if (chars[idx] === " ") continue;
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

  renderRimFlash(ctx) {
    if (!this.rimColor || this.rimAlpha <= 0.01) return;
    const borderPx = Math.max(2, Math.round(3 * this.dpr));
    ctx.save();
    ctx.strokeStyle = this.rimColor;
    ctx.globalAlpha = this.rimAlpha * 0.35;
    ctx.lineWidth = borderPx * 4;
    ctx.strokeRect(0, 0, this.pixelW, this.pixelH);
    ctx.globalAlpha = this.rimAlpha;
    ctx.lineWidth = Math.max(2, Math.round(1.5 * this.dpr)) * 2;
    ctx.strokeRect(0, 0, this.pixelW, this.pixelH);
    ctx.restore();
  }

  render() {
    const ctx = this.ctx;
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, this.pixelW, this.pixelH);

    const hasShake = this.shakeX !== 0 || this.shakeY !== 0;
    if (hasShake) {
      ctx.save();
      ctx.translate(this.shakeX, this.shakeY);
    }

    this.renderBackgrounds(ctx);

    if (this.renderMode === "atlas" && this.atlasSupported) {
      this.renderAtlas(ctx);
    } else {
      this.renderBatched(ctx);
    }

    if (hasShake) {
      ctx.restore();
    }

    this.renderRimFlash(ctx);

    this.lastStats.cols = this.cols;
    this.lastStats.rows = this.rows;
    this.lastStats.minAxis = Math.min(this.cols, this.rows);
    this.lastStats.dpr = this.dpr;
    this.lastStats.maxDpr = this.maxDpr;
    this.lastStats.renderMode = this.renderMode;
    this.lastStats.drawnCells = this.usedCount;
    this.lastStats.bgCells = this.bgCount;
    this.lastStats.atlasGlyphs = this.atlasGlyphCount;
    this.lastStats.atlasPages = this.atlasPages.length;
    this.lastStats.atlasMaxSlots = this.atlasSlotsPerPage * MAX_ATLAS_PAGES;
  }

  getStats() {
    return { ...this.lastStats };
  }
}