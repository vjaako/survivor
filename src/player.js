import { PLAYER_CONFIG, VERSE_SURGE_CONFIG, PALETTE } from "./config.js";

const SURGE_ORBIT_X = new Int8Array([1, 1, 0, -1, -1, -1, 0, 1]);
const SURGE_ORBIT_Y = new Int8Array([0, 1, 1, 1, 0, -1, -1, -1]);

export class Player {
  constructor(x, y) {
    this.baseMaxHp = PLAYER_CONFIG.maxHp;
    this.maxHp = this.baseMaxHp;
    this.hp = this.maxHp;
    this.invulnDuration = PLAYER_CONFIG.invulnDuration;
    this.invulnTimer = 0;
    this.hurtFlashTimer = 0;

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
    this.terrainSpeedMult = 1;
    this.terrainFrictionMult = 1;
    this.terrainAccelMult = 1;
    this.terrainFlowX = 0;
    this.terrainFlowY = 0;
    this.maxSpeed = this.baseMaxSpeed;
    this.accel = PLAYER_CONFIG.accel;
    this.friction = PLAYER_CONFIG.friction;

    this.basePickupRadius = PLAYER_CONFIG.pickupRadius;
    this.passivePickupMult = 1;
    this.tempPickupMult = 1;
    this.pickupRadius = this.basePickupRadius;
    this.collectRadius = PLAYER_CONFIG.collectRadius;
    this.damageMultiplier = 1;

    this.lastMoveDirX = 1;
    this.lastMoveDirY = 0;

    this.trail = [];
    this._trailPool = [];
    this.trailDist = 0;

    this.surgeCooldown = 0;
    this.surgeMaxCooldown = VERSE_SURGE_CONFIG.cooldown;
    this.surgeReadyFlash = 0;
    this.animTime = 0;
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
    this.hurtFlashTimer = 0;

    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.baseMaxSpeed = PLAYER_CONFIG.maxSpeed;
    this.passiveSpeedMult = 1;
    this.tempSpeedMult = 1;
    this.terrainSpeedMult = 1;
    this.terrainFrictionMult = 1;
    this.terrainAccelMult = 1;
    this.terrainFlowX = 0;
    this.terrainFlowY = 0;
    this.recalcSpeed();
    this.basePickupRadius = PLAYER_CONFIG.pickupRadius;
    this.passivePickupMult = 1;
    this.tempPickupMult = 1;
    this.recalcPickup();
    this.damageMultiplier = 1;

    this.lastMoveDirX = 1;
    this.lastMoveDirY = 0;

    while (this.trail.length > 0) {
      this._trailPool.push(this.trail.pop());
    }
    this.trailDist = 0;

    this.surgeCooldown = 0;
    this.surgeMaxCooldown = VERSE_SURGE_CONFIG.cooldown;
    this.surgeReadyFlash = 0;
    this.animTime = 0;
  }

  _pushTrail(x, y, life, isDash = false) {
    let pt = this._trailPool.pop();
    if (pt) {
      pt.x = x;
      pt.y = y;
      pt.life = life;
      pt.isDash = isDash;
    } else {
      pt = { x, y, life, isDash };
    }
    this.trail.push(pt);
  }

  setSurgeMaxCooldown(cooldown = VERSE_SURGE_CONFIG.cooldown) {
    const next = Math.max(1.0, Number(cooldown) || VERSE_SURGE_CONFIG.cooldown);
    this.surgeMaxCooldown = next;
    if (this.surgeCooldown > next) {
      this.surgeCooldown = next;
    }
  }

  canTriggerSurge() {
    return this.hp > 0 && this.surgeCooldown <= 0;
  }

  triggerSurgeCooldown(cooldown = null) {
    const next =
      cooldown !== null && cooldown !== undefined
        ? Math.max(1.0, Number(cooldown) || VERSE_SURGE_CONFIG.cooldown)
        : this.surgeMaxCooldown || VERSE_SURGE_CONFIG.cooldown;
    this.surgeMaxCooldown = next;
    this.surgeCooldown = next;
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
    this.maxSpeed =
      this.baseMaxSpeed * this.passiveSpeedMult * this.tempSpeedMult * this.terrainSpeedMult;
  }

  setTerrainModifiers({
    speedMult = 1,
    frictionMult = 1,
    accelMult = 1,
    flowX = 0,
    flowY = 0,
  } = {}) {
    const nextSpd = Math.max(0.2, speedMult);
    const changed = nextSpd !== this.terrainSpeedMult;
    this.terrainSpeedMult = nextSpd;
    this.terrainFrictionMult = Math.max(0.05, frictionMult);
    this.terrainAccelMult = Math.max(0.1, accelMult);
    this.terrainFlowX = flowX;
    this.terrainFlowY = flowY;
    if (changed) {
      this.recalcSpeed();
    }
  }

  recalcPickup() {
    this.pickupRadius = this.basePickupRadius * this.passivePickupMult * this.tempPickupMult;
  }

  setTempSpeedMultiplier(mult = 1) {
    this.tempSpeedMult = Math.max(0.1, mult);
    this.recalcSpeed();
  }

  setTempPickupMultiplier(mult = 1) {
    this.tempPickupMult = Math.max(0.1, mult);
    this.recalcPickup();
  }

  dash(dirX, dirY, distance = 5.0) {
    const len = Math.hypot(dirX, dirY);
    const nx = len > 0.001 ? dirX / len : this.lastMoveDirX;
    const ny = len > 0.001 ? dirY / len : this.lastMoveDirY;
    const dist = Math.max(0, Number(distance) || 0);
    if (dist <= 0) return { x: this.x, y: this.y };

    const steps = 5;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      this._pushTrail(
        this.x + nx * dist * t,
        this.y + ny * dist * t,
        0.75 - t * 0.2,
        true
      );
    }
    this.x += nx * dist;
    this.y += ny * dist;
    this.vx = nx * this.maxSpeed;
    this.vy = ny * this.maxSpeed;
    this.lastMoveDirX = nx;
    this.lastMoveDirY = ny;
    return { x: this.x, y: this.y };
  }

  applyModifiers({ speedMult = 1, pickupMult = 1, maxHpBonus = 0, damageMult = 1 }) {
    const newMaxHp = Math.max(1, this.baseMaxHp + maxHpBonus);
    if (newMaxHp > this.maxHp) {
      // Max HP -päivitys parantaa välittömästi lisätyn määrän verran
      this.hp = Math.min(newMaxHp, this.hp + (newMaxHp - this.maxHp));
    }
    this.maxHp = newMaxHp;
    this.hp = Math.min(this.hp, this.maxHp);

    this.passiveSpeedMult = Math.max(0.1, speedMult);
    this.recalcSpeed();
    this.passivePickupMult = Math.max(0.1, pickupMult);
    this.recalcPickup();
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
    this.hurtFlashTimer = this.invulnDuration;
    return true;
  }

  update(dt, inputX, inputY) {
    this.animTime += dt;
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }
    if (this.hurtFlashTimer > 0) {
      this.hurtFlashTimer = Math.max(0, this.hurtFlashTimer - dt);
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
      this.lastMoveDirX = dirX;
      this.lastMoveDirY = dirY;

      const effAccel = this.accel * this.terrainAccelMult;
      this.vx += dirX * effAccel * dt;
      this.vy += dirY * effAccel * dt;

      const speed = Math.hypot(this.vx, this.vy);
      if (speed > this.maxSpeed) {
        this.vx = (this.vx / speed) * this.maxSpeed;
        this.vy = (this.vy / speed) * this.maxSpeed;
      }
    } else {
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > 0) {
        const effFriction = this.friction * this.terrainFrictionMult;
        const drop = Math.min(speed, effFriction * dt);
        const factor = (speed - drop) / speed;
        this.vx *= factor;
        this.vy *= factor;
      }
    }

    const prevX = this.x;
    const prevY = this.y;

    this.x += (this.vx + this.terrainFlowX) * dt;
    this.y += (this.vy + this.terrainFlowY) * dt;

    const moved = Math.hypot(this.x - prevX, this.y - prevY);
    this.trailDist += moved;

    // Lisää jälkipiste maailmaan noin 0.65 solun välein
    if (this.trailDist >= 0.65) {
      this.trailDist = 0;
      this._pushTrail(prevX, prevY, 0.85, false);
    }

    for (let i = this.trail.length - 1; i >= 0; i--) {
      const pt = this.trail[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.trail.splice(i, 1);
        if (this._trailPool.length < 48) {
          this._trailPool.push(pt);
        }
      }
    }
  }

  draw(grid, camX, camY) {
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);

    for (let i = 0; i < this.trail.length; i++) {
      const t = this.trail[i];
      let ch = "·";
      let color = PALETTE.playerTrail[2];
      if (t.isDash) {
        if (t.life > 0.58) {
          ch = "▓";
          color = PALETTE.weaponIce;
        } else if (t.life > 0.4) {
          ch = "▒";
          color = PALETTE.playerTrail[0];
        } else if (t.life > 0.2) {
          ch = "░";
          color = PALETTE.playerTrail[1];
        }
      } else if (t.life > 0.55) {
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

    // Hienovarainen Verse Surge -valmiusaura (prio 2–5, ei koskaan peitä vihollisia tai ammuksia)
    if (this.hp > 0) {
      if (this.surgeReadyFlash > 0) {
        const flashHot = this.surgeReadyFlash > 0.22;
        const flashCol = flashHot ? PALETTE.goldBright : PALETTE.weaponIce;
        grid.setCell(centerX - 1, centerY, flashHot ? "[" : "✦", flashCol, 5);
        grid.setCell(centerX + 1, centerY, flashHot ? "]" : "✦", flashCol, 5);
      } else if (this.surgeCooldown <= 0) {
        const step = Math.floor(this.animTime * 4) & 7;
        const opp = (step + 4) & 7;
        const moteCh = (step & 1) === 0 ? "·" : "◦";
        const moteCol = (step & 1) === 0 ? PALETTE.playerTrail[0] : PALETTE.playerTrail[1];
        grid.setCell(centerX + SURGE_ORBIT_X[step], centerY + SURGE_ORBIT_Y[step], moteCh, moteCol, 2);
        grid.setCell(centerX + SURGE_ORBIT_X[opp], centerY + SURGE_ORBIT_Y[opp], "·", PALETTE.playerTrail[1], 2);
      }
    }

    let playerColor = this.baseColor || PALETTE.player;
    let playerBg = PALETTE.playerBg;
    if (this.hurtFlashTimer > 0) {
      const hurtBlink = Math.floor(this.hurtFlashTimer * 18) % 2 === 0;
      playerColor = hurtBlink ? PALETTE.hitFlash : PALETTE.playerHurtFlash;
      playerBg = hurtBlink ? PALETTE.playerHurtBg : PALETTE.playerBg;
    } else if (this.invulnTimer > 0) {
      const safeBlink = Math.floor(this.invulnTimer * 18) % 2 === 0;
      playerColor = safeBlink ? PALETTE.hitFlash : PALETTE.weaponIce;
      playerBg = PALETTE.playerBg;
    } else if (this.surgeReadyFlash > 0.26) {
      playerColor = PALETTE.goldBright;
    } else if (this.hp === 1 && Math.floor(this.animTime * 6) % 4 === 0) {
      playerColor = PALETTE.dangerWarning;
      playerBg = PALETTE.playerHurtBg;
    }
    // Pelaaja (@ tai varustettu kosmeettinen merkki) piirretään aina ruudun keskipisteeseen
    grid.setCell(centerX, centerY, this.glyph || "@", playerColor, 10, playerBg, true);
  }
}