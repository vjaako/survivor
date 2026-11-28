export class Player {
  constructor(x, y) {
    this.maxHp = 5;
    this.hp = this.maxHp;
    this.invulnDuration = 0.75; // kuolemattomuusaika osuman jälkeen (sekuntia)
    this.invulnTimer = 0;

    // Maailmakoordinaatit soluina (ei kiinteää maailman reunaa)
    this.x = x;
    this.y = y;
    this.vx = 0;       // nykyinen nopeus X (solua / s)
    this.vy = 0;       // nykyinen nopeus Y (solua / s)
    this.maxSpeed = 16.0;
    this.accel = 95.0;    // kuinka nopeasti kiihdyttää
    this.friction = 75.0; // kuinka nopeasti jarruttaa, kun näppäin irrotetaan
    this.trail = [];
    this.trailDist = 0;
  }

  reset(x, y) {
    this.hp = this.maxHp;
    this.invulnTimer = 0;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.trail = [];
    this.trailDist = 0;
  }

  takeDamage(amount = 1) {
    if (this.invulnTimer > 0 || this.hp <= 0) {
      return false;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = this.invulnDuration;
    return true;
  }

  update(dt, inputX, inputY) {
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }

    let dirX = inputX;
    let dirY = inputY;
    const len = Math.hypot(dirX, dirY);

    if (len > 0) {
      dirX /= len;
      dirY /= len;

      // Kiihdytä kohti haluttua suuntaa (myös viistoon sulavasti)
      this.vx += dirX * this.accel * dt;
      this.vy += dirY * this.accel * dt;

      // Rajoita maksiminopeus
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > this.maxSpeed) {
        this.vx = (this.vx / speed) * this.maxSpeed;
        this.vy = (this.vy / speed) * this.maxSpeed;
      }
    } else {
      // Pysähdy pehmeästi, kun ohjausta ei ole
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > 0) {
        const drop = Math.min(speed, this.friction * dt);
        const factor = (speed - drop) / speed;
        this.vx *= factor;
        this.vy *= factor;
      }
    }

    const prevX = this.x;
    const prevY = this.y;

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const moved = Math.hypot(this.x - prevX, this.y - prevY);
    this.trailDist += moved;

    // Lisää jälkipiste maailmaan noin 0.65 solun välein
    if (this.trailDist >= 0.65) {
      this.trailDist = 0;
      this.trail.push({ x: prevX, y: prevY, life: 0.85 });
    }

    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) {
        this.trail.splice(i, 1);
      }
    }
  }

  draw(grid, camX, camY) {
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);

    for (const t of this.trail) {
      let ch = "·";
      let color = "#1a2b47";
      if (t.life > 0.55) {
        ch = "•";
        color = "#3b6ea5";
      } else if (t.life > 0.25) {
        ch = "∙";
        color = "#28476e";
      }
      const sx = centerX + (t.x - camX);
      const sy = centerY + (t.y - camY);
      grid.setCell(sx, sy, ch, color, 2);
    }

    let playerColor = "#58a6ff";
    if (this.invulnTimer > 0) {
      playerColor = Math.floor(this.invulnTimer * 18) % 2 === 0 ? "#ffffff" : "#ff9f43";
    }
    // Pelaaja (@) piirretään aina ruudun keskipisteeseen
    grid.setCell(centerX, centerY, "@", playerColor, 10);
  }
}