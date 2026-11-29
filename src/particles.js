import { PALETTE, PARTICLE_CONFIG } from "./config.js";

export class ParticleManager {
  constructor() {
    this.list = [];
    this.maxParticles = PARTICLE_CONFIG.maxParticles;
    this.despawnRadius = PARTICLE_CONFIG.despawnRadius;
  }

  reset() {
    this.list = [];
  }

  addParticle(p) {
    if (this.list.length >= this.maxParticles) {
      this.list.shift();
    }
    this.list.push({
      x: p.x,
      y: p.y,
      vx: p.vx || 0,
      vy: p.vy || 0,
      drag: p.drag ?? 6.0,
      life: p.life,
      maxLife: p.life,
      stages: p.stages,
      prio: p.prio ?? 7,
      settlePrio: p.settlePrio ?? null,
    });
  }

  // KERROS 1A: Kirkas, asekohtainen osumapurkaus viholliseen (perusaseet + evoluutiot)
  spawnWeaponImpact(x, y, impactStyle = "pulse", powerScale = 1, colorOverride = null) {
    const scale = Math.max(0.8, Math.min(2.2, powerScale));

    if (impactStyle === "pulse") {
      const mainColor = colorOverride || PALETTE.weaponIce;
      const count = Math.round(2 + scale * 1.4);
      this.addParticle({
        x,
        y,
        life: 0.11,
        prio: 7,
        stages: [
          { ch: "×", color: PALETTE.hitFlash },
          { ch: "·", color: mainColor },
        ],
      });
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 4 + Math.random() * (5.5 * scale);
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 9.0,
          life: 0.14 + Math.random() * 0.1,
          prio: 7,
          stages: [
            { ch: i === 0 ? "✦" : "·", color: PALETTE.hitFlash },
            { ch: "·", color: mainColor },
          ],
        });
      }
      return;
    }

    if (impactStyle === "overload") {
      const count = Math.round(3 + scale * 1.5);
      this.addParticle({
        x,
        y,
        life: 0.13,
        prio: 7,
        stages: [
          { ch: "‡", color: PALETTE.hitFlash },
          { ch: "✦", color: PALETTE.gold },
        ],
      });
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 5 + Math.random() * (6.5 * scale);
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 8.5,
          life: 0.16 + Math.random() * 0.1,
          prio: 7,
          stages: [
            { ch: i % 2 === 0 ? "✦" : "·", color: PALETTE.hitFlash },
            { ch: "·", color: PALETTE.goldBright },
            { ch: "·", color: PALETTE.gold },
          ],
        });
      }
      return;
    }

    if (impactStyle === "orbit") {
      const mainColor = colorOverride || PALETTE.weaponElectric;
      const slashChars = ["/", "\\", "*"];
      const count = Math.round(2 + scale);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 5 + Math.random() * 6;
        const ch = slashChars[i % slashChars.length];
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 10.0,
          life: 0.13 + Math.random() * 0.08,
          prio: 7,
          stages: [
            { ch, color: PALETTE.hitFlash },
            { ch: "·", color: mainColor },
          ],
        });
      }
      return;
    }

    if (impactStyle === "plasma_ring") {
      const slashChars = ["⊗", "/", "\\", "✦"];
      const count = Math.round(3 + scale);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 5.5 + Math.random() * 6.5;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 9.0,
          life: 0.15 + Math.random() * 0.09,
          prio: 7,
          stages: [
            { ch: slashChars[i % slashChars.length], color: PALETTE.hitFlash },
            { ch: "·", color: PALETTE.gold },
            { ch: "·", color: PALETTE.weaponPlasma },
          ],
        });
      }
      return;
    }

    if (impactStyle === "lightning") {
      const mainColor = colorOverride || PALETTE.weaponSpark;
      const arcChars = ["/", "\\", "~", "×"];
      const count = Math.round(3 + scale * 1.4);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 4.5 + Math.random() * (6.5 * scale);
        const ch = arcChars[i % arcChars.length];
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 8.5,
          life: 0.16 + Math.random() * 0.1,
          prio: 7,
          stages: [
            { ch, color: PALETTE.hitFlash },
            { ch: "~", color: mainColor },
            { ch: "·", color: PALETTE.weaponIce },
          ],
        });
      }
      return;
    }

    if (impactStyle === "thunderstorm") {
      const arcChars = ["╫", "×", "~", "/"];
      const count = Math.round(4 + scale * 1.5);
      this.addParticle({
        x,
        y,
        life: 0.16,
        prio: 7,
        stages: [
          { ch: "╫", color: PALETTE.hitFlash },
          { ch: "✦", color: PALETTE.goldBright },
          { ch: "·", color: PALETTE.gold },
        ],
      });
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 5.5 + Math.random() * (7.0 * scale);
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 7.5,
          life: 0.18 + Math.random() * 0.1,
          prio: 7,
          stages: [
            { ch: arcChars[i % arcChars.length], color: PALETTE.hitFlash },
            { ch: "~", color: PALETTE.goldBright },
            { ch: "·", color: PALETTE.weaponSpark },
          ],
        });
      }
      return;
    }

    if (impactStyle === "shockwave") {
      const mainColor = colorOverride || PALETTE.weaponPlasma;
      const count = Math.round(2 + scale);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 3.5 + Math.random() * 4.5;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 7.5,
          life: 0.18 + Math.random() * 0.08,
          prio: 7,
          stages: [
            { ch: "▒", color: PALETTE.hitFlash },
            { ch: "░", color: mainColor },
            { ch: "·", color: PALETTE.weaponIce },
          ],
        });
      }
      return;
    }

    if (impactStyle === "supernova") {
      const count = Math.round(3 + scale * 1.3);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 4.5 + Math.random() * 6.0;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 6.5,
          life: 0.2 + Math.random() * 0.09,
          prio: 7,
          stages: [
            { ch: i === 0 ? "✦" : "▓", color: PALETTE.hitFlash },
            { ch: "▒", color: PALETTE.gold },
            { ch: "·", color: PALETTE.weaponPlasma },
          ],
        });
      }
      return;
    }

    if (impactStyle === "lance") {
      const mainColor = colorOverride || PALETTE.weaponIce;
      const count = Math.round(3 + scale * 1.2);
      this.addParticle({
        x,
        y,
        life: 0.12,
        prio: 7,
        stages: [
          { ch: "╪", color: PALETTE.hitFlash },
          { ch: "×", color: mainColor },
        ],
      });
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 5.5 + Math.random() * (6.0 * scale);
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 9.5,
          life: 0.14 + Math.random() * 0.09,
          prio: 7,
          stages: [
            { ch: i % 2 === 0 ? "═" : "·", color: PALETTE.hitFlash },
            { ch: "·", color: mainColor },
          ],
        });
      }
      return;
    }

    if (impactStyle === "annihilator") {
      const count = Math.round(4 + scale * 1.3);
      this.addParticle({
        x,
        y,
        life: 0.15,
        prio: 7,
        stages: [
          { ch: "╬", color: PALETTE.hitFlash },
          { ch: "✦", color: PALETTE.goldBright },
        ],
      });
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 6.5 + Math.random() * (6.5 * scale);
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 8.5,
          life: 0.16 + Math.random() * 0.1,
          prio: 7,
          stages: [
            { ch: i % 2 === 0 ? "═" : "✦", color: PALETTE.hitFlash },
            { ch: "·", color: PALETTE.gold },
            { ch: "·", color: PALETTE.weaponPlasma },
          ],
        });
      }
      return;
    }

    if (impactStyle === "acid") {
      const mainColor = colorOverride || PALETTE.weaponAcid;
      const count = Math.round(2 + scale * 0.9);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 2.5 + Math.random() * 3.5;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 7.5,
          life: 0.18 + Math.random() * 0.09,
          prio: 7,
          settlePrio: 2,
          stages: [
            { ch: i === 0 ? "¤" : "°", color: PALETTE.hitFlash },
            { ch: "°", color: mainColor },
            { ch: "·", color: PALETTE.weaponAcidDim },
          ],
        });
      }
      return;
    }

    if (impactStyle === "corrosion_storm") {
      const count = Math.round(3 + scale);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 3.0 + Math.random() * 4.5;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 7.0,
          life: 0.22 + Math.random() * 0.1,
          prio: 7,
          settlePrio: 2,
          stages: [
            { ch: i === 0 ? "§" : "°", color: PALETTE.goldBright },
            { ch: "°", color: PALETTE.weaponAcid },
            { ch: "·", color: PALETTE.goldDim },
          ],
        });
      }
    }
  }

  // Supernovan pyyhkimän vihollisammuksen haihtumiskipinä
  spawnProjectileClear(x, y) {
    this.addParticle({
      x,
      y,
      life: 0.16,
      prio: 7,
      stages: [
        { ch: "×", color: PALETTE.hitFlash },
        { ch: "✦", color: PALETTE.goldBright },
        { ch: "·", color: PALETTE.gold },
      ],
    });
  }

  // KERROS 1B: Hillitty maahuti / maksimikantaman haihtuminen (matala kontrasti, prio 1)
  spawnWeaponMiss(x, y, impactStyle = "pulse") {
    const ch =
      impactStyle === "shockwave" || impactStyle === "supernova"
        ? ","
        : impactStyle === "acid" || impactStyle === "corrosion_storm"
          ? ":"
          : "·";
    this.addParticle({
      x,
      y,
      life: 0.18,
      prio: 1,
      stages: [
        { ch, color: PALETTE.missDim },
        { ch: "·", color: PALETTE.terrain },
      ],
    });
    if (
      impactStyle === "pulse" ||
      impactStyle === "overload" ||
      impactStyle === "lance" ||
      impactStyle === "annihilator"
    ) {
      const angle = Math.random() * Math.PI * 2;
      this.addParticle({
        x,
        y,
        vx: Math.cos(angle) * 2.2,
        vy: Math.sin(angle) * 2.2,
        drag: 10.0,
        life: 0.15,
        prio: 1,
        stages: [{ ch: "˙", color: PALETTE.terrain }],
      });
    }
  }

  // KERROS 2A: Vihollisen materiaalireaktio osumassa (flesh | armored | energy)
  spawnMaterialHit(x, y, material = "flesh") {
    if (material === "armored") {
      const sparks = ["*", "´", "`"];
      for (let i = 0; i < 3; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 7 + Math.random() * 6;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 9.0,
          life: 0.18 + Math.random() * 0.08,
          prio: 7,
          stages: [
            { ch: sparks[i % sparks.length], color: PALETTE.hitFlash },
            { ch: "·", color: PALETTE.weaponSpark },
          ],
        });
      }
      return;
    }

    if (material === "energy") {
      for (let i = 0; i < 2; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 4.5 + Math.random() * 4;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 7.0,
          life: 0.2,
          prio: 7,
          stages: [
            { ch: "~", color: PALETTE.weaponElectric },
            { ch: "·", color: PALETTE.weaponPlasma },
          ],
        });
      }
      return;
    }

    const angle = Math.random() * Math.PI * 2;
    this.addParticle({
      x,
      y,
      vx: Math.cos(angle) * 3.8,
      vy: Math.sin(angle) * 3.8,
      drag: 9.5,
      life: 0.18,
      prio: 7,
      settlePrio: 1,
      stages: [
        { ch: "∙", color: PALETTE.fleshSplatter },
        { ch: "·", color: PALETTE.fleshDark },
      ],
    });
  }

  // KERROS 2B: Vihollisen materiaalireaktio kuollessa (flesh | armored | energy)
  spawnMaterialDeath(x, y, material = "flesh", size = 1) {
    const mult = Math.max(1, Math.min(3, size));

    if (material === "armored") {
      this.addParticle({
        x,
        y,
        life: 0.34,
        prio: 7,
        stages: [
          { ch: "▓", color: PALETTE.hitFlash },
          { ch: "▒", color: PALETTE.gold },
          { ch: "░", color: PALETTE.missDim },
        ],
      });
      const count = 6 * mult;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 6 + Math.random() * 8;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 6.5,
          life: 0.28 + Math.random() * 0.16,
          prio: 7,
          settlePrio: 1,
          stages: [
            { ch: "*", color: PALETTE.hitFlash },
            { ch: "´", color: PALETTE.goldBright },
            { ch: "·", color: PALETTE.terrain },
          ],
        });
      }
      return;
    }

    if (material === "energy") {
      const count = 6 * mult;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.35;
        const spd = 5 + Math.random() * 7;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 5.5,
          life: 0.28 + Math.random() * 0.16,
          prio: 7,
          stages: [
            { ch: i % 2 === 0 ? "¤" : "✦", color: PALETTE.weaponElectric },
            { ch: "~", color: PALETTE.weaponPlasma },
            { ch: "·", color: PALETTE.xpMedium },
          ],
        });
      }
      return;
    }

    const count = 4 * mult;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 3.5 + Math.random() * 5.5;
      this.addParticle({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        drag: 8.0,
        life: 0.3 + Math.random() * 0.16,
        prio: 7,
        settlePrio: 1,
        stages: [
          { ch: i === 0 ? "x" : "∙", color: PALETTE.dangerRed },
          { ch: "∙", color: PALETTE.fleshSplatter },
          { ch: "·", color: PALETTE.fleshDark },
        ],
      });
    }
  }

  // Pomon lataus- ja syöksykipinät (vaaranoranssi/punainen)
  spawnBossTelegraph(x, y) {
    const count = 8;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      this.addParticle({
        x: x + Math.cos(angle) * 2.1,
        y: y + Math.sin(angle) * 2.1,
        vx: -Math.cos(angle) * 4.5,
        vy: -Math.sin(angle) * 4.5,
        drag: 5.0,
        life: 0.35,
        prio: 7,
        stages: [
          { ch: "!", color: PALETTE.dangerWarning },
          { ch: "·", color: PALETTE.dangerOrange },
        ],
      });
    }
  }

  spawnBossChargeTrail(x, y) {
    for (let i = 0; i < 2; i++) {
      const ox = (Math.random() - 0.5) * 2.0;
      const oy = (Math.random() - 0.5) * 2.0;
      this.addParticle({
        x: x + ox,
        y: y + oy,
        life: 0.25,
        prio: 5,
        settlePrio: 1,
        stages: [
          { ch: "▒", color: PALETTE.dangerOrange },
          { ch: "░", color: PALETTE.dangerRed },
          { ch: "·", color: PALETTE.fleshDark },
        ],
      });
    }
  }

  // Visuaalipalaute parannukselle, tasonnousulle, pomoarkulle ja evoluutiolle
  spawnPickupEffect(x, y, kind = "heal") {
    if (kind === "heal") {
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2 + 0.4;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * 4.5,
          vy: Math.sin(angle) * 4.5,
          drag: 6.5,
          life: 0.28,
          prio: 7,
          stages: [
            { ch: "+", color: PALETTE.healBright },
            { ch: "·", color: PALETTE.heal },
          ],
        });
      }
      return;
    }

    if (kind === "levelup") {
      const count = 10;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * 9.5,
          vy: Math.sin(angle) * 9.5,
          drag: 4.5,
          life: 0.4,
          prio: 7,
          stages: [
            { ch: "✦", color: PALETTE.hitFlash },
            { ch: "♦", color: PALETTE.xpMedium },
            { ch: "·", color: PALETTE.xpSmall },
          ],
        });
      }
      return;
    }

    if (kind === "chest") {
      const count = 14;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const spd = 7.5 + (i % 2) * 3.5;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 4.2,
          life: 0.5,
          prio: 7,
          stages: [
            { ch: "✦", color: PALETTE.hitFlash },
            { ch: "▣", color: PALETTE.goldBright },
            { ch: "·", color: PALETTE.gold },
          ],
        });
      }
      return;
    }

    if (kind === "evolution") {
      const count = 18;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const outer = i % 2 === 0;
        const spd = outer ? 13.0 : 7.5;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          drag: 3.6,
          life: 0.62,
          prio: 7,
          stages: [
            { ch: outer ? "★" : "✦", color: PALETTE.hitFlash },
            { ch: "✦", color: PALETTE.goldBright },
            { ch: "·", color: PALETTE.gold },
          ],
        });
      }
    }
  }

  update(dt, playerX, playerY) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.list.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.drag > 0) {
        const damp = Math.max(0, 1 - p.drag * dt);
        p.vx *= damp;
        p.vy *= damp;
      }

      if (Math.hypot(p.x - playerX, p.y - playerY) > this.despawnRadius) {
        this.list.splice(i, 1);
      }
    }
  }

  draw(grid, camX, camY) {
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);

    for (const p of this.list) {
      const progress = 1 - p.life / Math.max(0.001, p.maxLife);
      const stageIdx = Math.min(
        p.stages.length - 1,
        Math.max(0, Math.floor(progress * p.stages.length))
      );
      const stage = p.stages[stageIdx];
      const prio =
        p.settlePrio !== null && progress > 0.55 ? p.settlePrio : p.prio;

      const sx = centerX + (p.x - camX);
      const sy = centerY + (p.y - camY);
      grid.setCell(sx, sy, stage.ch, stage.color, prio);
    }
  }
}