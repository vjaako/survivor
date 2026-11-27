export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.speed = 16.0; // solua sekunnissa
    this.trail = [];   // { x, y, life }
  }

  update(dt, inputX, inputY, cols, rows) {
    let dx = inputX;
    let dy = inputY;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      dx /= len;
      dy /= len;

      const prevX = this.x;
      const prevY = this.y;

      this.x = Math.max(1, Math.min(cols - 2, this.x + dx * this.speed * dt));
      this.y = Math.max(1, Math.min(rows - 2, this.y + dy * this.speed * dt));

      // Jätä jälki, kun pelaaja on liikkunut riittävästi
      if (Math.hypot(this.x - prevX, this.y - prevY) > 0.35) {
        this.trail.push({ x: prevX, y: prevY, life: 0.35 });
      }
    }

    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) {
        this.trail.splice(i, 1);
      }
    }
  }

  draw(grid) {
    for (const t of this.trail) {
      const ch = t.life > 0.17 ? "∙" : "·";
      const color = t.life > 0.17 ? "#2b4c7e" : "#1a2b47";
      grid.setCell(t.x, t.y, ch, color, 2);
    }
    grid.setCell(this.x, this.y, "@", "#58a6ff", 10);
  }
}