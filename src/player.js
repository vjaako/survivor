import { PLAYER_CONFIG, VERSE_SURGE_CONFIG, PALETTE } from "./config.js";

export class Player {
  constructor(x, y) {
    this.baseMaxHp = PLAYER_CONFIG.maxHp;
    this.maxHp = this.baseMaxHp;
    this.hp = this.maxHp;
    this.invulnDuration = PLAYER_CONFIG.invulnDuration;
    this.invulnTimer = 0;

    // Pelaajan merkki ja väri (oletus @; Compendiumista voi varustaa avatun kosmeettisen merkin)
    this.glyph = "@";
    this.baseColor = PALETTE.player;

    // Maailmakoordinaatit soluina (ei kiinteää maailman reunaa)
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.baseMaxSpeed = PLAYER_CONFIG.maxSpeed;
    this.passiveSpeedMult = 1;
    this.tempSpeedMult = 1;
    this.maxSpeed = this.baseMaxSpeed;
    this.accel = PLAYER_CONFIG.accel;
    this.friction = PLAYER_CONFIG.friction;

    this.basePickupRadius = PLAYER_CONFIG.pickupRadius;
    this.pickupRadius = this.basePickupRadius;
    this.collectRadius = PLAYER_CONFIG.collectRadius;
    this.damageMultiplier = 1;

    this.trail = [];
    this.trailDist = 0;

    this.surgeCooldown = 0;
    this.surgeMaxCooldown = VERSE_SURGE_CONFIG.cooldown;
    this.surgeReadyFlash = 0;
  }

  setCosmetic(cosmetic = null) {
    if (cosmetic && typeof cosmetic.glyph === "string" && cosmetic.glyph.length > 0) {
      this.glyph = cosmetic.glyph[0];
      this.baseColor = cosmetic.color || PALETTE.player;
    } else {
      this.glyph = "@";
      this.baseColor = PALETTE.player;
    }
  }

  reset(x, y) {
    this.baseMaxHp = PLAYER_CONFIG.maxHp;
    this.maxHp = this.baseMaxHp;
    this.hp = this.maxHp;
    this.invulnTimer = 0;

    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.baseMaxSpeed = PLAYER_CONFIG.maxSpeed;
    this.passiveSpeedMult = 1;
    this.tempSpeedMult = 1;
    this.recalcSpeed();
    this.basePickupRadius = PLAYER_CONFIG.pickupRadius;
    this.pickupRadius = this.basePickupRadius;
    this.damageMultiplier = 1;

    this.trail = [];
    this.trailDist = 0;

    this.surgeCooldown = 0;
    this.surgeMaxCooldown = VERSE_SURGE_CONFIG.cooldown;
    this.surgeReadyFlash = 0;
  }

  canTriggerSurge() {
    return this.hp > 0 && this.surgeCooldown <= 0;
  }

  triggerSurgeCooldown() {
    this.surgeMaxCooldown = VERSE_SURGE_CONFIG.cooldown;
    this.surgeCooldown = this.surgeMaxCooldown;
    this.surgeReadyFlash = 0;
  }

  reduceSurgeCooldown(seconds) {
    if (this.surgeCooldown <= 0 || seconds <= 0) return false;
    this.surgeCooldown = Math.max(0, this.surgeCooldown - seconds);
    if (this.surgeCooldown <= 0) {
      this.surgeReadyFlash = 0.45;
      return true;
    }
    return false;
  }

  recalcSpeed() {
    this.maxSpeed = this.baseMaxSpeed * this.passiveSpeedMult * this.tempSpeedMult;
  }

  setTempSpeedMultiplier(mult = 1) {
    this.tempSpeedMult = Math.max(0.1, mult);
    this.recalcSpeed();
  }

  applyModifiers({ speedMult = 1, pickupMult = 1, maxHpBonus = 0, damageMult = 1 }) {
    const newMaxHp = this.baseMaxHp + maxHpBonus;
    if (newMaxHp > this.maxHp) {
      // Max HP -päivitys parantaa välittömästi lisätyn määrän verran
      this.hp = Math.min(newMaxHp, this.hp + (newMaxHp - this.maxHp));
    }
    this.maxHp = newMaxHp;
    this.hp = Math.min(this.hp, this.maxHp);

    this.passiveSpeedMult = Math.max(0.1, speedMult);
    this.recalcSpeed();
    this.pickupRadius = this.basePickupRadius * pickupMult;
    this.damageMultiplier = damageMult;
  }

  heal(amount = 1) {
    if (this.hp <= 0 || this.hp >= this.maxHp) return 0;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    return this.hp - before;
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
    if (this.surgeCooldown > 0) {
      this.surgeCooldown = Math.max(0, this.surgeCooldown - dt);
      if (this.surgeCooldown <= 0) {
        this.surgeReadyFlash = 0.45;
      }
    }
    if (this.surgeReadyFlash > 0) {
      this.surgeReadyFlash = Math.max(0, this.surgeReadyFlash - dt);
    }

    let dirX = inputX;
    let dirY = inputY;
    const len = Math.hypot(dirX, dirY);

    if (len > 0) {
      dirX /= len;
      dirY /= len;

      this.vx += dirX * this.accel * dt;
      this.vy += dirY * this.accel * dt;

      const speed = Math.hypot(this.vx, this.vy);
      if (speed > this.maxSpeed) {
        this.vx = (this.vx / speed) * this.maxSpeed;
        this.vy = (this.vy / speed) * this.maxSpeed;
      }
    } else {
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
      let color = PALETTE.playerTrail[2];
      if (t.life > 0.55) {
        ch = "•";
        color = PALETTE.playerTrail[0];
      } else if (t.life > 0.25) {
        ch = "∙";
        color = PALETTE.playerTrail[1];
      }
      const sx = centerX + (t.x - camX);
      const sy = centerY + (t.y - camY);
      grid.setCell(sx, sy, ch, color, 2);
    }

    let playerColor = this.baseColor || PALETTE.player;
    let playerBg = PALETTE.playerBg;
    if (this.invulnTimer > 0) {
      const hurtBlink = Math.floor(this.invulnTimer * 18) % 2 === 0;
      playerColor = hurtBlink ? PALETTE.hitFlash : PALETTE.playerHurtFlash;
      playerBg = hurtBlink ? PALETTE.playerHurtBg : PALETTE.playerBg;
    }
    // Pelaaja (@ tai varustettu kosmeettinen merkki) piirretään aina ruudun keskipisteeseen
    grid.setCell(centerX, centerY, this.glyph || "@", playerColor, 10, playerBg, true);
  }
}