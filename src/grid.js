export class GridBuffer {
  constructor(canvas, cellW = 11, cellH = 17) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.cellW = cellW;
    this.cellH = cellH;
    this.cols = 0;
    this.rows = 0;
    this.chars = [];
    this.colors = [];
    this.prios = [];
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.cols = Math.max(20, Math.floor(w / this.cellW));
    this.rows = Math.max(12, Math.floor(h / this.cellH));
    this.clear();
  }

  clear() {
    const size = this.cols * this.rows;
    this.chars = new Array(size).fill(" ");
    this.colors = new Array(size).fill("#0b0e14");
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

  render() {
    const ctx = this.ctx;
    ctx.fillStyle = "#0b0e14";
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

    ctx.font = `${this.cellH - 1}px monospace`;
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