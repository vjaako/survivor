import { PALETTE, PARTICLE_CONFIG } from "./config.js";

export class ParticleManager {
  constructor() {
    this.list = [];
    this.waves = [];
    this.maxParticles = PARTICLE_CONFIG.maxParticles;
    this.despawnRadius = PARTICLE_CONFIG.despawnRadius;
    this.overwriteCursor = 0;
  }

  reset() {
    this.list = [];
    this.waves = [];
    this.overwriteCursor = 0;
  }

  addParticle(p) {
    const list = this.list;
    const len = list.length;
    if (len >= this.maxParticles) {
      const idx = this.overwriteCursor % len;
      this.overwriteCursor = idx + 1;
      const slot = list[idx];
      slot.x = p.x;
      slot.y = p.y;
      slot.vx = p.vx || 0;
      slot.vy = p.vy || 0;
      slot.drag = p.drag ?? 6.0;
      slot.life = p.life;
      slot.maxLife = p.life;
      slot.stages = p.stages;
      slot.prio = p.prio ?? 7;
      slot.settlePrio = p.settlePrio ?? null;
      return;
    }
    list.push({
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

  // Laajeneva tai supistuva Unicode-rengasaalto (EMP-purkaus, Magneettipulssi, Ylikellotus, Pulssikuilu)
  addWave(w) {
    if (this.waves.length >= 12) {
      this.waves.shift();
    }
    this.waves.push({
      x: w.x,
      y: w.y,
      radius: w.startRadius ?? 1.0,
      endRadius: w.endRadius ?? 18.0,
      speed: w.speed ?? 38.0,
      ch: w.ch || "▒",
      color: w.color || PALETTE.weaponElectric,
      innerCh: w.innerCh || null,
      innerColor: w.innerColor || null,
      prio: w.prio ?? 7,
      stepDensity: w.stepDensity ?? 2.0,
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

  // Supernovan tai EMP-pommin pyyhkimän vihollisammuksen haihtumiskipinä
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

  // Pomojen ja Rynnijän lataus-/telegrafointikipinät (vaaranoranssi/punainen/karmiini)
  spawnBossTelegraph(x, y, style = "default") {
    if (style === "charger") {
      const count = 4;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + 0.4;
        this.addParticle({
          x: x + Math.cos(angle) * 1.3,
          y: y + Math.sin(angle) * 1.3,
          vx: -Math.cos(angle) * 3.8,
          vy: -Math.sin(angle) * 3.8,
          drag: 6.0,
          life: 0.26,
          prio: 7,
          stages: [
            { ch: "!", color: PALETTE.dangerWarning },
            { ch: "·", color: PALETTE.dangerOrange },
          ],
        });
      }
      return;
    }

    if (style === "vortex") {
      const count = 10;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        this.addParticle({
          x: x + Math.cos(angle) * 2.8,
          y: y + Math.sin(angle) * 2.8,
          vx: -Math.cos(angle) * 5.2 - Math.sin(angle) * 2.0,
          vy: -Math.sin(angle) * 5.2 + Math.cos(angle) * 2.0,
          drag: 4.5,
          life: 0.38,
          prio: 7,
          stages: [
            { ch: i % 2 === 0 ? "¤" : "~", color: PALETTE.vortexHpTiers[0] },
            { ch: "·", color: PALETTE.dangerCrimson },
          ],
        });
      }
      return;
    }

    if (style === "colossus") {
      const count = 10;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        this.addParticle({
          x: x + Math.cos(angle) * 2.6,
          y: y + Math.sin(angle) * 2.6,
          vx: -Math.cos(angle) * 4.8,
          vy: -Math.sin(angle) * 4.8,
          drag: 4.5,
          life: 0.4,
          prio: 7,
          stages: [
            { ch: i % 2 === 0 ? "▓" : "!", color: PALETTE.colossusHpTiers[0] },
            { ch: "░", color: PALETTE.dangerOrange },
          ],
        });
      }
      return;
    }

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

  // Rynnijän (charger) lyhyt syöksykipinä
  spawnChargerTrail(x, y) {
    this.addParticle({
      x: x + (Math.random() - 0.5) * 0.5,
      y: y + (Math.random() - 0.5) * 0.5,
      life: 0.2,
      prio: 5,
      settlePrio: 1,
      stages: [
        { ch: ":", color: PALETTE.dangerOrange },
        { ch: "·", color: PALETTE.fleshDark },
      ],
    });
  }

  // Kaksikerroksinen jakautumispurkaus (splitter -> shardit)
  spawnSplitterBurst(x, y) {
    // Kerros 1: ytimen halkeamisvälähdys
    this.addParticle({
      x,
      y,
      life: 0.22,
      prio: 7,
      stages: [
        { ch: "╬", color: PALETTE.hitFlash },
        { ch: "×", color: PALETTE.splitterHpTiers[0] },
        { ch: "·", color: PALETTE.fleshDark },
      ],
    });

    // Kerros 2: ulospäin sinkoutuvat 2x2-kulmakappaleet ja roiskeet
    const corners = ["┌", "┐", "└", "┘", "v", "∙"];
    for (let i = 0; i < corners.length; i++) {
      const a = (i / corners.length) * Math.PI * 2 + 0.35;
      const spd = 5.5 + (i % 2) * 3.0;
      this.addParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        drag: 7.0,
        life: 0.28 + Math.random() * 0.1,
        prio: 7,
        settlePrio: 1,
        stages: [
          { ch: corners[i], color: PALETTE.hitFlash },
          { ch: corners[i], color: PALETTE.splitterHpTiers[0] },
          { ch: "·", color: PALETTE.fleshSplatter },
        ],
      });
    }
  }

  // Pulssikuilun (boss_vortex) kaksikerroksinen imu- ja energiapulssi
  spawnBossPullPulse(x, y, radius = 10.5) {
    // Kerros 1: supistuva karmiininpunainen energiarengas
    this.addWave({
      x,
      y,
      startRadius: radius,
      endRadius: 1.4,
      speed: -24.0,
      ch: "~",
      color: PALETTE.vortexHpTiers[0],
      innerCh: "·",
      innerColor: PALETTE.dangerCrimson,
      prio: 7,
      stepDensity: 1.4,
    });

    // Kerros 2: keskustaan kertyvät vaarakipinät
    const count = 10;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.addParticle({
        x: x + Math.cos(a) * 5.2,
        y: y + Math.sin(a) * 5.2,
        vx: -Math.cos(a) * 12.0,
        vy: -Math.sin(a) * 12.0,
        drag: 2.5,
        life: 0.36,
        prio: 7,
        stages: [
          { ch: i % 2 === 0 ? "¤" : "~", color: PALETTE.dangerWarning },
          { ch: "·", color: PALETTE.dangerOrange },
        ],
      });
    }
  }

  // Ydinkolossin (boss_colossus) paineaallon laukaisupurkaus (kaksikerroksinen)
  spawnBossShockwave(x, y) {
    // Kerros 1: raskas ytimen jysähdys
    this.addParticle({
      x,
      y,
      life: 0.3,
      prio: 7,
      stages: [
        { ch: "█", color: PALETTE.hitFlash },
        { ch: "▓", color: PALETTE.colossusHpTiers[0] },
        { ch: "░", color: PALETTE.dangerRed },
      ],
    });

    // Kerros 2: panssarikipinät ja painesirpaleet ulospäin
    const count = 12;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const spd = 7.0 + (i % 2) * 3.5;
      this.addParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        drag: 5.5,
        life: 0.32 + Math.random() * 0.1,
        prio: 7,
        settlePrio: 1,
        stages: [
          { ch: i % 2 === 0 ? "*" : "▒", color: PALETTE.hitFlash },
          { ch: "▒", color: PALETTE.dangerOrange },
          { ch: "·", color: PALETTE.fleshDark },
        ],
      });
    }
  }

  // Kaksikerroksiset kenttäesine-efektit (magnet_pulse | emp_bomb | overdrive | heal)
  spawnFieldItemEffect(x, y, itemId = "heal", extra = {}) {
    if (itemId === "magnet_pulse") {
      // Kerros 1: supistuva sininen magneettirengas ulkoa sisään
      this.addWave({
        x,
        y,
        startRadius: 11.5,
        endRadius: 0.8,
        speed: -28.0,
        ch: "♦",
        color: PALETTE.xpMedium,
        innerCh: "·",
        innerColor: PALETTE.xpLarge,
        prio: 7,
        stepDensity: 1.4,
      });

      // Kerros 2: kirkas keskipulssi + kertyvät kipinät
      this.addParticle({
        x,
        y,
        life: 0.26,
        prio: 7,
        stages: [
          { ch: "◉", color: PALETTE.hitFlash },
          { ch: "♦", color: PALETTE.xpLarge },
          { ch: "·", color: PALETTE.xpSmall },
        ],
      });
      const count = 10;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        this.addParticle({
          x: x + Math.cos(a) * 5.2,
          y: y + Math.sin(a) * 5.2,
          vx: -Math.cos(a) * 14.0,
          vy: -Math.sin(a) * 14.0,
          drag: 2.2,
          life: 0.34,
          prio: 7,
          stages: [
            { ch: i % 2 === 0 ? "♦" : "▫", color: PALETTE.hitFlash },
            { ch: "·", color: PALETTE.xpMedium },
          ],
        });
      }
      return;
    }

    if (itemId === "emp_bomb") {
      const maxR = Math.max(16, Math.min(34, extra.radius || 24));
      // Kerros 1: laajeneva sähkömagneettinen pulssirengas + sisempi plasmakaari
      this.addWave({
        x,
        y,
        startRadius: 1.2,
        endRadius: maxR,
        speed: 56.0,
        ch: "▒",
        color: PALETTE.weaponElectric,
        innerCh: "░",
        innerColor: PALETTE.weaponPlasma,
        prio: 7,
        stepDensity: 2.1,
      });
      this.addWave({
        x,
        y,
        startRadius: 1.0,
        endRadius: maxR * 0.85,
        speed: 44.0,
        ch: "~",
        color: PALETTE.weaponPlasma,
        innerCh: null,
        innerColor: null,
        prio: 5,
        stepDensity: 1.3,
      });

      // Kerros 2: ytimen sähköpurkauskipinät
      this.addParticle({
        x,
        y,
        life: 0.28,
        prio: 7,
        stages: [
          { ch: "Ø", color: PALETTE.hitFlash },
          { ch: "╬", color: PALETTE.weaponPlasma },
          { ch: "·", color: PALETTE.weaponIce },
        ],
      });
      const count = 14;
      const chars = ["~", "×", "✦", "/"];
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.2;
        const spd = 8.5 + (i % 2) * 5.0;
        this.addParticle({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          drag: 4.5,
          life: 0.36 + Math.random() * 0.12,
          prio: 7,
          stages: [
            { ch: chars[i % chars.length], color: PALETTE.hitFlash },
            { ch: "~", color: PALETTE.weaponPlasma },
            { ch: "·", color: PALETTE.weaponIce },
          ],
        });
      }
      return;
    }

    if (itemId === "overdrive") {
      // Kerros 1: nopea jääminttu-keltainen kiihdytysrengas
      this.addWave({
        x,
        y,
        startRadius: 1.0,
        endRadius: 6.8,
        speed: 28.0,
        ch: "»",
        color: PALETTE.weaponSpark,
        innerCh: "·",
        innerColor: PALETTE.weaponIce,
        prio: 7,
        stepDensity: 1.3,
      });

      // Kerros 2: kirkkaat vauhtikipinät
      const count = 12;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const spd = 6.5 + (i % 2) * 3.5;
        this.addParticle({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          drag: 5.5,
          life: 0.34,
          prio: 7,
          stages: [
            { ch: i % 2 === 0 ? "»" : "✦", color: PALETTE.hitFlash },
            { ch: "✦", color: PALETTE.weaponSpark },
            { ch: "·", color: PALETTE.weaponIce },
          ],
        });
      }
      return;
    }

    // Parannus (+): kaksikerroksinen vihreä parannuspurkaus
    this.addParticle({
      x,
      y,
      life: 0.24,
      prio: 7,
      stages: [
        { ch: "+", color: PALETTE.hitFlash },
        { ch: "+", color: PALETTE.healBright },
      ],
    });
    const count = 6;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.3;
      const spd = 4.2 + (i % 2) * 2.0;
      this.addParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        drag: 6.0,
        life: 0.3,
        prio: 7,
        stages: [
          { ch: i % 2 === 0 ? "+" : "✦", color: PALETTE.healBright },
          { ch: "·", color: PALETTE.heal },
        ],
      });
    }
  }

  // Kevyt vauhtikipinä pelaajan vanalle Ylikellotuksen aikana (prio 3)
  spawnOverdriveSpark(x, y) {
    const ox = (Math.random() - 0.5) * 1.4;
    const oy = (Math.random() - 0.5) * 1.4;
    this.addParticle({
      x: x + ox,
      y: y + oy,
      life: 0.22,
      prio: 3,
      stages: [
        { ch: "»", color: PALETTE.weaponSpark },
        { ch: "·", color: PALETTE.weaponIce },
      ],
    });
  }

  // Visuaalipalaute parannukselle, tasonnousulle, pomoarkulle ja evoluutiolle
  spawnPickupEffect(x, y, kind = "heal") {
    if (kind === "heal") {
      this.spawnFieldItemEffect(x, y, "heal");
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
    const waves = this.waves;
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.radius += w.speed * dt;
      const done = w.speed >= 0 ? w.radius >= w.endRadius : w.radius <= w.endRadius;
      if (done) {
        waves.splice(i, 1);
      }
    }

    const list = this.list;
    const despawnSq = this.despawnRadius * this.despawnRadius;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        const lastIdx = list.length - 1;
        if (i !== lastIdx) list[i] = list[lastIdx];
        list.pop();
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.drag > 0) {
        const damp = Math.max(0, 1 - p.drag * dt);
        p.vx *= damp;
        p.vy *= damp;
      }

      const dx = p.x - playerX;
      const dy = p.y - playerY;
      if (dx * dx + dy * dy > despawnSq) {
        const lastIdx = list.length - 1;
        if (i !== lastIdx) list[i] = list[lastIdx];
        list.pop();
      }
    }
  }

  draw(grid, camX, camY) {
    const cols = grid.cols;
    const rows = grid.rows;
    const centerX = Math.floor(cols / 2);
    const centerY = Math.floor(rows / 2);

    // 1. Laajenevat / supistuvat rengasaallot (viewport culling)
    for (let i = 0; i < this.waves.length; i++) {
      const w = this.waves[i];
      if (w.radius <= 0.4) continue;
      const wx0 = centerX + (w.x - camX);
      const wy0 = centerY + (w.y - camY);
      if (
        wx0 + w.radius < -2 ||
        wx0 - w.radius > cols + 2 ||
        wy0 + w.radius < -2 ||
        wy0 - w.radius > rows + 2
      ) {
        continue;
      }

      const steps = Math.max(16, Math.ceil(2 * Math.PI * w.radius * w.stepDensity));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        grid.setCell(wx0 + cosA * w.radius, wy0 + sinA * w.radius, w.ch, w.color, w.prio);

        if (w.innerCh && w.radius > 2.2 && s % 2 === 0) {
          const ir = w.radius - 1.15;
          grid.setCell(
            wx0 + cosA * ir,
            wy0 + sinA * ir,
            w.innerCh,
            w.innerColor,
            Math.max(3, w.prio - 2)
          );
        }
      }
    }

    // 2. Yksittäiset partikkelit (viewport culling)
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const sx = centerX + (p.x - camX);
      const sy = centerY + (p.y - camY);
      if (sx < -1 || sx >= cols + 1 || sy < -1 || sy >= rows + 1) continue;

      const progress = 1 - p.life / Math.max(0.001, p.maxLife);
      const stageIdx = Math.min(
        p.stages.length - 1,
        Math.max(0, Math.floor(progress * p.stages.length))
      );
      const stage = p.stages[stageIdx];
      const prio =
        p.settlePrio !== null && progress > 0.55 ? p.settlePrio : p.prio;

      grid.setCell(sx, sy, stage.ch, stage.color, prio);
    }
  }
}
