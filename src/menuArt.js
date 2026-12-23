// Kaiverrettu Kalevala-Unicode-taustaruudukko paavalikkoon (v1.9d-3b).
// Piirtaa pelin omalla monospace-merkkikielella rauhallisen mytologisen kehyksen,
// 5 sinetin myota heraavat maamerkit seka reunoilla elavat aseparskeet.
// 0 CPU / 0 glyfiatlas-kuormaa taistelun aikana.

const FONT_STACK =
  '"JetBrains Mono", "Fira Code", "Cascadia Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const SEAL_PROPS = [
  {
    // Seal I — Forge / Meta Shop
    id: "meta",
    rows: ["╔═┬═╗", " ─┼─ ", " ╱ ╲ "],
    color: "#c9a45c",
    anchor: "bl",
  },
  {
    // Seal II — Deeds / Archive
    id: "compendium",
    rows: ["┌─┐", "│◇│", "│┼│", "└┴┘"],
    color: "#a88b62",
    anchor: "br",
  },
  {
    // Seal III — Singers / Kantele
    id: "singers",
    rows: [" ┌─┬─┐ ", "╱│││││╲", "─┴─┴─┴─"],
    color: "#d9c49e",
    anchor: "tl",
  },
  {
    // Seal IV — Volumes / Frost
    id: "books",
    rows: [" ╱╲ ", "╱◇◇╲", "╲──╱"],
    color: "#8ca692",
    anchor: "tr",
  },
  {
    // Seal V — Runic Seals / Sampo
    id: "seals",
    rows: [" ┌─┬─┐ ", "═┼─❖─┼═", " └─┴─┘ "],
    color: "#edd398",
    anchor: "tc",
  },
];

const ACTION_SPELLS = [
  { head: "✦", trail: "·", burst: "+", color: "#99f6e4" },
  { head: "×", trail: "~", burst: "✦", color: "#fde047" },
  { head: "◦", trail: "░", burst: "·", color: "#c084fc" },
  { head: "‡", trail: "·", burst: "✦", color: "#f3dc98" },
  { head: "¤", trail: "°", burst: "·", color: "#a3e635" },
];

export class MenuArtCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext("2d", { alpha: false }) : null;
    this.dpr = 1;
    this.maxDpr = 2;
    this.width = 0;
    this.height = 0;
    this.time = 0;

    this.cols = 36;
    this.rows = 40;
    this.cellW = 11;
    this.cellH = 17;
    this.font = `700 13px ${FONT_STACK}`;

    this.cells = [];
    this.landmarks = [];
    this._rngState = 1835;

    // 0-GC esivarattu 5 loitsukaaren pooli reunaparskeille
    this.streaks = [];
    for (let i = 0; i < 5; i++) {
      this.streaks.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        age: 0,
        life: 1,
        burstTimer: 0,
        burstDur: 0.34,
        spellIdx: i % ACTION_SPELLS.length,
        px1: 0,
        py1: 0,
        px2: 0,
        py2: 0,
      });
    }
    this.nextStreakTimer = 0.6;

    this.state = {
      unlockedSeals: 0,
      totalSeals: 5,
      sealStates: [false, false, false, false, false],
      nextSealRatio: 0,
      playerGlyph: "@",
      singerIcon: "♪",
      singerColor: "#99f6e4",
    };

    this.sealPulseTimer = 0;
    this.sealPulseDuration = 2.4;
    this.sealPulseColor = "#f3dc98";

    this.resize();
  }

  _rand() {
    this._rngState = (this._rngState * 1664525 + 1013904223) >>> 0;
    return this._rngState / 4294967296;
  }

  setMaxDpr(maxDpr = 2) {
    const clamped = Math.max(1, Math.min(2, Number(maxDpr) || 2));
    if (Math.abs(clamped - this.maxDpr) < 0.01) return;
    this.maxDpr = clamped;
    this.resize();
  }

  setState(next = {}) {
    let changed = false;
    if (typeof next.unlockedSeals === "number" && next.unlockedSeals !== this.state.unlockedSeals) {
      this.state.unlockedSeals = next.unlockedSeals;
      changed = true;
    }
    if (typeof next.totalSeals === "number") {
      this.state.totalSeals = Math.max(1, next.totalSeals);
    }
    if (Array.isArray(next.sealStates)) {
      const prev = this.state.sealStates;
      if (
        prev.length !== next.sealStates.length ||
        next.sealStates.some((v, idx) => Boolean(v) !== Boolean(prev[idx]))
      ) {
        this.state.sealStates = next.sealStates.slice();
        changed = true;
      }
    }
    if (typeof next.nextSealRatio === "number") {
      this.state.nextSealRatio = Math.max(0, Math.min(1, next.nextSealRatio));
    }
    if (typeof next.playerGlyph === "string" && next.playerGlyph) {
      this.state.playerGlyph = next.playerGlyph;
    }
    if (typeof next.singerIcon === "string" && next.singerIcon) {
      this.state.singerIcon = next.singerIcon;
    }
    if (typeof next.singerColor === "string" && next.singerColor) {
      this.state.singerColor = next.singerColor;
    }
    if (changed && this.width > 0) {
      this._buildLandmarks();
    }
  }

  triggerSealPulse(color = "#f3dc98") {
    this.sealPulseTimer = this.sealPulseDuration;
    this.sealPulseColor = color || "#f3dc98";
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    const w = Math.max(320, Math.floor(window.innerWidth || 390));
    const h = Math.max(480, Math.floor(window.innerHeight || 720));
    const dpr = Math.min(this.maxDpr, Math.max(1, window.devicePixelRatio || 1));

    if (w === this.width && h === this.height && Math.abs(dpr - this.dpr) < 0.01) {
      return;
    }

    this.width = w;
    this.height = h;
    this.dpr = dpr;

    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cellH = Math.max(15, Math.min(19, Math.round(h / 42)));
    const cellW = Math.max(9, Math.round((cellH * 11) / 17));
    this.cellH = cellH;
    this.cellW = cellW;
    this.cols = Math.ceil(w / cellW);
    this.rows = Math.ceil(h / cellH);
    const fontPx = Math.max(11, Math.round(cellH * 0.78));
    this.font = `700 ${fontPx}px ${FONT_STACK}`;

    this._buildTerrain();
    this._buildLandmarks();
  }

  _isInSafeCenter(col, row) {
    const px = (col + 0.5) * this.cellW;
    const py = (row + 0.5) * this.cellH;
    const halfW = Math.min(this.width * 0.42, 240);
    const topY = this.height * 0.19;
    const botY = this.height * 0.84;
    return Math.abs(px - this.width * 0.5) < halfW && py > topY && py < botY;
  }

  _buildTerrain() {
    this.cells.length = 0;
    this._rngState = 1835 + this.cols * 31 + this.rows * 17;

    const edgeGlyphs = ["·", ",", "'", "░", "│", "┤", "├", "╱", "╲"];
    const horizonGlyphs = ["░", "▒", "│", "w", "v", "·", "─", "┼"];
    const kanteleGlyphs = ["│", "·", "┆"];

    const sideMarginCols = Math.max(3, Math.floor((this.width - Math.min(this.width * 0.84, 480)) / (2 * this.cellW)));

    for (let r = 0; r < this.rows; r++) {
      const ny = r / Math.max(1, this.rows - 1);
      for (let c = 0; c < this.cols; c++) {
        const distSide = Math.min(c, this.cols - 1 - c);
        const inCenter = this._isInSafeCenter(c, r);
        const roll = this._rand();

        // Alahorisontti (hiilenmusta suomaa ja harju)
        const ridge = 0.86 + 0.04 * Math.sin(c * 0.27) + 0.025 * Math.cos(c * 0.61);
        if (ny >= ridge) {
          if (roll < 0.46) {
            const ch = horizonGlyphs[Math.floor(this._rand() * horizonGlyphs.length)];
            const tint = ny > 0.93 ? "#453728" : "#362b20";
            this.cells.push({
              c,
              r,
              ch,
              color: tint,
              alpha: 0.26 + this._rand() * 0.22,
              phase: this._rand() * Math.PI * 2,
              speed: 0.55 + this._rand() * 0.5,
            });
          }
          continue;
        }

        // Kanteleen pystysuorat pronssikielet reunoilla
        if (!inCenter && distSide <= sideMarginCols + 2) {
          const isStringCol = c % 4 === 1;
          if (isStringCol && roll < 0.34) {
            this.cells.push({
              c,
              r,
              ch: kanteleGlyphs[Math.floor(this._rand() * kanteleGlyphs.length)],
              color: "#4f4030",
              alpha: 0.2 + this._rand() * 0.16,
              phase: c * 0.7 + r * 0.18,
              speed: 0.9,
            });
            continue;
          }
          if (roll < 0.14) {
            const ch = edgeGlyphs[Math.floor(this._rand() * edgeGlyphs.length)];
            const tint = roll < 0.04 ? "#42523d" : "#403326";
            this.cells.push({
              c,
              r,
              ch,
              color: tint,
              alpha: 0.2 + this._rand() * 0.18,
              phase: this._rand() * Math.PI * 2,
              speed: 0.45 + this._rand() * 0.4,
            });
            continue;
          }
        }

        // Harva ylakruunun runoruudukko
        if (ny < 0.18 && roll < 0.085) {
          const ch = roll < 0.03 ? "◇" : roll < 0.06 ? "·" : "─";
          this.cells.push({
            c,
            r,
            ch,
            color: roll < 0.03 ? "#755d36" : "#403327",
            alpha: 0.24 + this._rand() * 0.14,
            phase: this._rand() * Math.PI * 2,
            speed: 0.65,
          });
        } else if (!inCenter && roll < 0.018) {
          this.cells.push({
            c,
            r,
            ch: "·",
            color: "#4a3c2e",
            alpha: 0.18,
            phase: this._rand() * Math.PI * 2,
            speed: 0.4,
          });
        }
      }
    }
  }

  _buildLandmarks() {
    this.landmarks.length = 0;
    const wide = this.width >= 640;
    const cols = this.cols;
    const rows = this.rows;
    const padX = wide ? Math.max(4, Math.floor(cols * 0.08)) : 2;
    const topR = wide ? Math.max(3, Math.floor(rows * 0.14)) : 2;
    const botR = wide ? Math.max(topR + 6, Math.floor(rows * 0.74)) : Math.max(topR + 6, rows - 7);

    for (let i = 0; i < SEAL_PROPS.length; i++) {
      const prop = SEAL_PROPS[i];
      const unlocked = Boolean(this.state.sealStates[i]);
      const propW = prop.rows[0].length;
      const propH = prop.rows.length;

      let ox = padX;
      let oy = topR;
      if (prop.anchor === "tl") {
        ox = padX;
        oy = topR;
      } else if (prop.anchor === "tr") {
        ox = Math.max(1, cols - padX - propW);
        oy = topR;
      } else if (prop.anchor === "bl") {
        ox = padX;
        oy = Math.min(rows - propH - 1, botR);
      } else if (prop.anchor === "br") {
        ox = Math.max(1, cols - padX - propW);
        oy = Math.min(rows - propH - 1, botR);
      } else if (prop.anchor === "tc") {
        ox = Math.floor((cols - propW) * 0.5);
        oy = 1;
      }

      for (let ry = 0; ry < propH; ry++) {
        const line = prop.rows[ry];
        for (let rx = 0; rx < line.length; rx++) {
          const ch = line[rx];
          if (ch === " ") continue;
          const isCenterGlyph = ch === "❖" || ch === "◇" || ch === "┼";
          this.landmarks.push({
            c: ox + rx,
            r: oy + ry,
            ch: unlocked ? ch : isCenterGlyph ? "◇" : "·",
            color: unlocked ? prop.color : "#4d3e30",
            alpha: unlocked ? (isCenterGlyph ? 0.56 : 0.34) : 0.16,
            phase: i * 1.3 + rx * 0.2,
          });
        }
      }
    }
  }

  _spawnStreak() {
    let slot = null;
    for (let i = 0; i < this.streaks.length; i++) {
      if (!this.streaks[i].active) {
        slot = this.streaks[i];
        break;
      }
    }
    if (!slot) return;

    const side = Math.floor(this._rand() * 3); // 0 = left flank, 1 = right flank, 2 = top/bottom edge
    const wide = this.width >= 640;
    const flankCols = wide
      ? Math.max(6, Math.floor((this.width * 0.5 - 245) / this.cellW))
      : Math.max(3, Math.floor(this.cols * 0.14));

    let sx = 1;
    let sy = 2;
    let vx = 0;
    let vy = 0;

    if (side === 0) {
      sx = 1 + this._rand() * Math.max(1, flankCols - 2);
      sy = 3 + this._rand() * Math.max(4, this.rows - 8);
      vx = (this._rand() - 0.35) * 4.5;
      vy = (this._rand() < 0.5 ? -1 : 1) * (6.5 + this._rand() * 6.0);
    } else if (side === 1) {
      sx = this.cols - 2 - this._rand() * Math.max(1, flankCols - 2);
      sy = 3 + this._rand() * Math.max(4, this.rows - 8);
      vx = (this._rand() - 0.65) * 4.5;
      vy = (this._rand() < 0.5 ? -1 : 1) * (6.5 + this._rand() * 6.0);
    } else {
      const topBand = this._rand() < 0.5;
      sx = 2 + this._rand() * Math.max(4, this.cols - 4);
      sy = topBand ? 1 + this._rand() * 3.5 : this.rows - 2 - this._rand() * 3.5;
      vx = (this._rand() < 0.5 ? -1 : 1) * (8.5 + this._rand() * 7.5);
      vy = (this._rand() - 0.5) * 2.4;
    }

    slot.active = true;
    slot.x = sx;
    slot.y = sy;
    slot.px1 = sx;
    slot.py1 = sy;
    slot.px2 = sx;
    slot.py2 = sy;
    slot.vx = vx;
    slot.vy = vy;
    slot.age = 0;
    slot.life = 0.55 + this._rand() * 0.55;
    slot.burstTimer = 0;
    slot.spellIdx = Math.floor(this._rand() * ACTION_SPELLS.length);
  }

  _updateStreaks(dt) {
    this.nextStreakTimer -= dt;
    if (this.nextStreakTimer <= 0) {
      this._spawnStreak();
      this.nextStreakTimer = 1.15 + this._rand() * 1.45;
    }

    for (let i = 0; i < this.streaks.length; i++) {
      const s = this.streaks[i];
      if (!s.active) continue;

      if (s.burstTimer > 0) {
        s.burstTimer -= dt;
        if (s.burstTimer <= 0) {
          s.active = false;
        }
        continue;
      }

      s.px2 = s.px1;
      s.py2 = s.py1;
      s.px1 = s.x;
      s.py1 = s.y;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.age += dt;

      const c = Math.round(s.x);
      const r = Math.round(s.y);
      const outOfBounds = c < 0 || c >= this.cols || r < 0 || r >= this.rows;
      if (s.age >= s.life || outOfBounds || this._isInSafeCenter(c, r)) {
        s.burstTimer = s.burstDur;
      }
    }
  }

  _drawCell(ctx, col, row, ch, color, alpha) {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows || alpha <= 0.01) return;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillText(ch, (col + 0.5) * this.cellW, (row + 0.5) * this.cellH);
  }

  render(dt = 0) {
    if (!this.canvas || !this.ctx) return;
    const safeDt = Math.max(0, Math.min(0.05, Number(dt) || 0));
    this.time += safeDt;
    if (this.sealPulseTimer > 0) {
      this.sealPulseTimer = Math.max(0, this.sealPulseTimer - safeDt);
    }
    this._updateStreaks(safeDt);

    const ctx = this.ctx;
    const t = this.time;

    ctx.globalAlpha = 1;
    ctx.fillStyle = "#100d0b";
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.font = this.font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // 1. Hitaasti hengittava Unicode-maasto ja kanteleen kielet
    for (let i = 0; i < this.cells.length; i++) {
      const cell = this.cells[i];
      const breath = 0.72 + 0.28 * Math.sin(t * cell.speed + cell.phase);
      this._drawCell(ctx, cell.c, cell.r, cell.ch, cell.color, cell.alpha * breath);
    }

    // 2. Viiden sinetin maamerkit (heraavat progressiivisesti)
    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      const breath = 0.8 + 0.2 * Math.sin(t * 0.9 + lm.phase);
      this._drawCell(ctx, lm.c, lm.r, lm.ch, lm.color, lm.alpha * breath);
    }

    // 3. Reunoilla elavat pelin aseiden variset Unicode-parskeet
    for (let i = 0; i < this.streaks.length; i++) {
      const s = this.streaks[i];
      if (!s.active) continue;
      const spell = ACTION_SPELLS[s.spellIdx];
      const cx = Math.round(s.x);
      const cy = Math.round(s.y);

      if (s.burstTimer > 0) {
        const p = s.burstTimer / s.burstDur;
        const a = p * 0.42;
        this._drawCell(ctx, cx, cy, spell.burst, spell.color, a);
        this._drawCell(ctx, cx - 1, cy, "·", spell.color, a * 0.65);
        this._drawCell(ctx, cx + 1, cy, "·", spell.color, a * 0.65);
        this._drawCell(ctx, cx, cy - 1, "·", spell.color, a * 0.65);
        this._drawCell(ctx, cx, cy + 1, "·", spell.color, a * 0.65);
      } else {
        const fade = Math.min(1, s.age * 5) * Math.min(1, (s.life - s.age) * 4);
        const a = 0.44 * fade;
        this._drawCell(ctx, cx, cy, spell.head, spell.color, a);
        this._drawCell(ctx, Math.round(s.px1), Math.round(s.py1), spell.trail, spell.color, a * 0.55);
        this._drawCell(ctx, Math.round(s.px2), Math.round(s.py2), "·", spell.color, a * 0.28);
      }
    }

    // 4. Sinetin murtumisen ruudukkopohjainen resonanssirengas
    if (this.sealPulseTimer > 0) {
      const p = 1 - this.sealPulseTimer / this.sealPulseDuration;
      const ease = 1 - (1 - p) * (1 - p);
      const maxR = Math.hypot(this.cols * 0.5, this.rows * 0.5);
      const rad = 2 + ease * maxR;
      const alpha = Math.max(0, (1 - p) * 0.65);
      const cc = this.cols * 0.5;
      const cr = this.rows * 0.42;
      const ringCh = p < 0.35 ? "○" : p < 0.7 ? "◌" : "·";
      const steps = 36;
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const gx = Math.round(cc + Math.cos(ang) * rad);
        const gy = Math.round(cr + Math.sin(ang) * rad * 0.65);
        this._drawCell(ctx, gx, gy, ringCh, this.sealPulseColor, alpha);
      }
    }

    ctx.globalAlpha = 1;
  }
}
