import { WEAPONS, EVOLUTIONS, REFORGES, PALETTE, IS_FULL_EDITION } from "./config.js";

const ICON_FROM_CONFIG_IDS = new Set([
  "lightning",
  "lance",
  "acid",
  "kantele_string",
  "mire_well",
  "forge_anvil",
  "soul_tether",
]);

const PLASMA_RING_CORES = ["⊗", "⊕", "◈", "✦"];

function isEditionAllowed(def) {
  return Boolean(def) && (!def.edition || def.edition !== "full" || IS_FULL_EDITION);
}

export class WeaponManager {
  constructor() {
    this.reset();
  }

  reset() {
    this.levels = {};
    this.evolutions = {};
    this.reforges = {};
    this._reforgeMergedStats = {};
    this.timers = {};
    for (const weaponId of Object.keys(WEAPONS)) {
      this.levels[weaponId] = weaponId === "pulse" ? 1 : 0;
      if (weaponId !== "orbit") {
        this.timers[weaponId] = 0;
      }
    }

    this.orbitAngle = 0;
    this.orbitRevAccum = 0;
    this.orbitHitCooldowns = new Map();
    this.orbitClearCooldowns = new Float32Array(8);
    this.orbitRespawn = new Float32Array(8);
    this.orbitCharges = new Int8Array(8);
    this.orbitSlotHitCd = new Float32Array(8);
    this.orbitTrails = [];

    this.projectiles = [];
    this.lightningArcs = [];
    this.shockwaves = [];
    this.pendingWaves = [];
    this.lanceBeams = [];
    this.acidPools = [];

    // v1.6a: 4 uutta asetta + evoluutiot
    this.kanteleAnchors = [];
    this.kanteleHitCooldowns = new Map();
    this.kanteleTriangleTimer = 0;
    this.prevPlayerX = null;
    this.prevPlayerY = null;
    this.playerMoveSpeed = 0;
    this.mireWells = [];
    this.forgeAnvils = [];
    this.anvilBolts = [];

    this.sampoWaves = [];
    this.tetherGroups = [];
    this.tetherPulses = [];
    this._pendingTetherShares = [];
    this._pendingOverkillHops = [];

    // 0-GC työpuskurit 60 Hz taistelusilmukkaan
    this._killedEnemies = [];
    this._echoKilledEnemies = [];
    this._enemyById = new Map();
    this._tetherTargetIds = [];
    this._tetherAlreadyLinked = new Set();
    this._tetherExcludedIds = new Set();

    this.animTime = 0;
    this.kills = 0;
    this.damageMultiplier = 1;
    this.tempDamageMultiplier = 1;
    this.fireRateMultiplier = 1;
    this.tempFireRateMultiplier = 1;
    this.areaMultiplier = 1;
    this.durationMultiplier = 1;
    this.velocityMultiplier = 1;
    this.armorBreakBonus = 0;
    this.critChance = 0;
    this.critMult = 1.75;
  }

  setWeaponLevel(weaponId, level) {
    const cfg = WEAPONS[weaponId];
    if (!cfg) return;
    const clamped = Math.max(0, Math.min(cfg.maxLevel, Math.floor(level)));
    const prev = this.levels[weaponId] || 0;
    this.levels[weaponId] = clamped;

    if (prev === 0 && clamped > 0 && weaponId in this.timers) {
      this.timers[weaponId] = 999;
    }
  }

  syncWeaponLevels(weaponLevels) {
    for (const weaponId of Object.keys(WEAPONS)) {
      this.setWeaponLevel(weaponId, weaponLevels[weaponId] || 0);
    }
  }

  syncEvolutions(evolutions = {}) {
    const next = {};
    for (const [baseWeaponId, evoId] of Object.entries(evolutions)) {
      const evo = EVOLUTIONS[evoId];
      if (evo && evo.baseWeaponId === baseWeaponId) {
        next[baseWeaponId] = evoId;
        if (!this.evolutions[baseWeaponId] && baseWeaponId in this.timers) {
          this.timers[baseWeaponId] = 999;
        }
      }
    }
    this.evolutions = next;
    this.syncReforges(this.reforges);
  }

  syncReforges(reforges = {}) {
    const next = {};
    const merged = {};
    for (const [baseWeaponId, reforgeId] of Object.entries(reforges || {})) {
      const ref = REFORGES[reforgeId];
      const evoId = this.evolutions[baseWeaponId];
      const evo = evoId ? EVOLUTIONS[evoId] : null;
      if (
        ref &&
        evo &&
        isEditionAllowed(ref) &&
        ref.baseWeaponId === baseWeaponId &&
        ref.evolutionId === evoId
      ) {
        next[baseWeaponId] = reforgeId;
        merged[baseWeaponId] = { ...evo.stats, ...ref.stats };
        if (this.reforges[baseWeaponId] !== reforgeId && baseWeaponId in this.timers) {
          this.timers[baseWeaponId] = 999;
        }
      }
    }
    this.reforges = next;
    this._reforgeMergedStats = merged;
  }

  setDamageMultiplier(mult) {
    this.damageMultiplier = Math.max(0.1, mult);
  }

  setModifiers({
    damageMult = 1,
    fireRateMult = 1,
    areaMult = 1,
    durationMult = 1,
    velocityMult = 1,
    armorBreakBonus = 0,
    critChance = 0,
    critMult = 1.75,
  } = {}) {
    this.damageMultiplier = Math.max(0.1, damageMult);
    this.fireRateMultiplier = Math.max(0.1, fireRateMult);
    this.areaMultiplier = Math.max(0.5, areaMult);
    this.durationMultiplier = Math.max(0.5, durationMult);
    this.velocityMultiplier = Math.max(0.5, velocityMult);
    this.armorBreakBonus = Math.max(0, armorBreakBonus);
    this.critChance = Math.max(0, Math.min(0.95, critChance));
    this.critMult = Math.max(1.25, critMult);
  }

  setTempFireRateMultiplier(mult = 1) {
    this.tempFireRateMultiplier = Math.max(0.1, mult);
  }

  setTempDamageMultiplier(mult = 1) {
    this.tempDamageMultiplier = Math.max(0.1, mult);
  }

  getEffectiveFireRateMult() {
    return this.fireRateMultiplier * this.tempFireRateMultiplier;
  }

  getEvolution(weaponId) {
    const evoId = this.evolutions[weaponId];
    return evoId ? EVOLUTIONS[evoId] || null : null;
  }

  getReforge(weaponId) {
    const refId = this.reforges[weaponId];
    if (!refId) return null;
    const ref = REFORGES[refId];
    if (!ref || !isEditionAllowed(ref)) return null;
    if (this.evolutions[weaponId] !== ref.evolutionId) return null;
    return ref;
  }

  getEffectiveWeapon(weaponId) {
    const evo = this.getEvolution(weaponId);
    if (evo && isEditionAllowed(evo)) {
      const reforge = this.getReforge(weaponId);
      if (reforge) {
        const mergedStats = this._reforgeMergedStats[weaponId] || evo.stats;
        return {
          stats: mergedStats,
          isEvolved: true,
          isReforged: true,
          impactStyle: reforge.id,
          baseImpactStyle: evo.impactStyle || evo.id,
          soundId: reforge.soundId || reforge.id,
          evo,
          reforge,
        };
      }
      return {
        stats: evo.stats,
        isEvolved: true,
        isReforged: false,
        impactStyle: evo.impactStyle || evo.id,
        baseImpactStyle: evo.impactStyle || evo.id,
        soundId: evo.soundId || evo.id,
        evo,
        reforge: null,
      };
    }

    const lv = this.levels[weaponId] || 0;
    if (lv <= 0) return null;
    const cfg = WEAPONS[weaponId];
    if (!cfg || !isEditionAllowed(cfg)) return null;

    return {
      stats: cfg.levels[lv - 1],
      isEvolved: false,
      isReforged: false,
      impactStyle: cfg.impactStyle || weaponId,
      baseImpactStyle: cfg.impactStyle || weaponId,
      soundId: cfg.soundId || weaponId,
      evo: null,
      reforge: null,
    };
  }

  getStats(weaponId) {
    return this.getEffectiveWeapon(weaponId)?.stats || null;
  }

  getDisplayIcon(cfg, stats) {
    if (ICON_FROM_CONFIG_IDS.has(cfg.id)) {
      return cfg.icon;
    }
    return stats.ch;
  }

  getActiveWeapons() {
    const active = [];
    for (const cfg of Object.values(WEAPONS)) {
      const evo = this.getEvolution(cfg.id);
      if (evo) {
        const reforge = this.getReforge(cfg.id);
        if (reforge) {
          active.push({
            id: reforge.id,
            baseWeaponId: cfg.id,
            evolutionId: evo.id,
            name: reforge.name,
            level: "❖",
            icon: reforge.icon,
            color: reforge.color || PALETTE.goldBright,
            evolved: true,
            reforged: true,
          });
          continue;
        }
        active.push({
          id: evo.id,
          baseWeaponId: cfg.id,
          name: evo.name,
          level: "★",
          icon: evo.icon,
          color: evo.color,
          evolved: true,
          reforged: false,
        });
        continue;
      }

      const lv = this.levels[cfg.id] || 0;
      if (lv > 0) {
        const stats = cfg.levels[lv - 1];
        active.push({
          id: cfg.id,
          baseWeaponId: cfg.id,
          name: cfg.name,
          level: lv,
          icon: this.getDisplayIcon(cfg, stats),
          color: stats.color,
          evolved: false,
        });
      }
    }
    return active;
  }

  findNearestEnemy(fromX, fromY, enemies, maxDist = Infinity, excludeIds = null) {
    let nearest = null;
    let bestDist = maxDist;
    let bestSafeSq =
      bestDist === Infinity ? Infinity : (bestDist + 1e-6) * (bestDist + 1e-6);

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (enemy.isSubmerged) continue;
      if (excludeIds && excludeIds.has(enemy.id)) continue;
      const dx = enemy.x - fromX;
      const dy = enemy.y - fromY;
      if (dx * dx + dy * dy > bestSafeSq) continue;

      const dist = Math.hypot(dx, dy);
      if (dist <= bestDist) {
        bestDist = dist;
        bestSafeSq = (bestDist + 1e-6) * (bestDist + 1e-6);
        nearest = enemy;
      }
    }
    return nearest;
  }

  applyHit(
    enemyIndex,
    damage,
    kbX,
    kbY,
    impactStyle,
    powerScale,
    colorOverride,
    enemyManager,
    particles,
    audio,
    killedEnemies,
    options = null
  ) {
    const enemy = enemyManager.list[enemyIndex];
    if (!enemy || enemy.isSubmerged) return null;

    const enemyId = enemy.id;
    const hitX = enemy.x;
    const hitY = enemy.y;
    const audioMat = enemy.material || "flesh";
    const vfxMat = enemy.vfxMaterial || audioMat;
    const size = enemy.size || 1;
    const isElite = Boolean(enemy.isElite);
    const isBoss = Boolean(enemy.isBoss);
    const isSharedEcho = Boolean(options?.isSharedEcho);

    let finalDamage = isSharedEcho ? damage : damage * this.tempDamageMultiplier;
    const isBrittle = enemy._brittleUntil > this.animTime && enemy._brittleMult > 1;
    if (isBrittle) {
      finalDamage *= enemy._brittleMult;
    }
    const isArmorBreak =
      this.armorBreakBonus > 0 &&
      !isSharedEcho &&
      (audioMat === "armored" || size >= 2 || isElite || isBoss);
    if (
      this.armorBreakBonus > 0 &&
      (audioMat === "armored" || size >= 2 || isElite || isBoss)
    ) {
      finalDamage *= 1 + this.armorBreakBonus;
    }

    let isCrit = false;
    if (this.critChance > 0 && !isSharedEcho && Math.random() < this.critChance) {
      finalDamage *= this.critMult;
      isCrit = true;
    }

    const kbScale = 1 + (this.velocityMultiplier - 1) * 0.65;
    const finalKbX = kbX * kbScale;
    const finalKbY = kbY * kbScale;

    const killed = enemyManager.damageEnemy(enemyIndex, finalDamage, finalKbX, finalKbY);

    const reforgeDef = REFORGES[impactStyle] || null;
    const evoDef = reforgeDef ? EVOLUTIONS[reforgeDef.evolutionId] : EVOLUTIONS[impactStyle];
    const compressedVfx = Boolean(reforgeDef?.vfx?.visualCompression);
    const particleStyle = reforgeDef ? (evoDef?.impactStyle || impactStyle) : impactStyle;

    if (particles) {
      const hitColor = isCrit ? PALETTE.goldBright : colorOverride;
      const baseScale = isCrit ? powerScale * 1.3 : powerScale;
      const hitScale = compressedVfx ? baseScale * 0.72 : baseScale;
      particles.spawnWeaponImpact(hitX, hitY, particleStyle, hitScale, hitColor);
      if (!compressedVfx || !isSharedEcho) {
        particles.spawnMaterialHit(hitX, hitY, vfxMat, finalKbX, finalKbY);
      }
    }

    if (this.tetherGroups.length > 0 && !isSharedEcho) {
      this._pendingTetherShares.push({
        sourceId: enemyId,
        damage: finalDamage,
        hitX,
        hitY,
      });
    }

    if (killed) {
      if (options?.bonusXpOnKill > 0) {
        killed.xpValue = (killed.xpValue || 1) + options.bonusXpOnKill;
      }
      this.kills += 1;
      killedEnemies.push(killed);

      if (this.tetherGroups.length > 0 && !options?.noOverkillHop) {
        const hpBefore = killed.lastHitHpBefore || 0;
        const applied = killed.lastHitApplied || finalDamage;
        const overkill = Math.max(0, applied - hpBefore);
        this._pendingOverkillHops.push({
          killedId: enemyId,
          overkill,
          hitX,
          hitY,
        });
      }

      if (particles) {
        const kbLen = Math.hypot(finalKbX, finalKbY);
        const dirX = kbLen > 0.001 ? finalKbX / kbLen : 0;
        const dirY = kbLen > 0.001 ? finalKbY / kbLen : 0;
        particles.spawnMaterialDeath(hitX, hitY, vfxMat, size, dirX, dirY, isElite);

        const wfx = reforgeDef?.vfx || evoDef?.vfx || WEAPONS[impactStyle]?.vfx || null;
        if (!killed.isBoss) {
          const hpBefore = killed.lastHitHpBefore || 0;
          const applied = killed.lastHitApplied || finalDamage;
          if (hpBefore > 0 && applied >= hpBefore * 2.0 && kbLen > 0.001) {
            particles.spawnOverkillSplatter(
              hitX,
              hitY,
              dirX,
              dirY,
              wfx?.ramp || "bismuth_prism",
              vfxMat
            );
          } else if ((reforgeDef || evoDef) && wfx?.killBurstPattern) {
            particles.spawnPattern(wfx.killBurstPattern, hitX, hitY, wfx.ramp || "bismuth_prism", {
              scale: compressedVfx ? 0.85 : 1.0,
              count: compressedVfx ? 2 : 4,
              dirX,
              dirY,
              prio: 5,
              bgPulse: false,
            });
          }
        }
      }
      audio?.playKill(audioMat);
    } else {
      audio?.playHit(audioMat);
    }

    if (audio && !isSharedEcho) {
      if (isCrit) {
        audio.playCritHit?.(Boolean(killed || isBoss || isElite || powerScale >= 1.8));
      } else if (
        (isArmorBreak && (audioMat === "armored" || isBoss || isElite || Boolean(killed))) ||
        (isBrittle && Boolean(killed))
      ) {
        audio.playArmorBreak?.();
      }
    }

    return killed;
  }

  // ---------- 1. PULSSITYKKI / YLIKUORMATYKKI ----------
  firePulse(fromX, fromY, target, effective, audio) {
    const { stats, impactStyle, soundId } = effective;
    const dx = target.x - fromX;
    const dy = target.y - fromY;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return;

    const baseAngle = Math.atan2(dy, dx);
    const count = stats.count;
    const spreadStep = effective.isEvolved ? 0.16 : 0.2;
    const tailLen = stats.tailLength || 0;

    for (let k = 0; k < count; k++) {
      const offset = (k - (count - 1) / 2) * spreadStep;
      const angle = baseAngle + offset;
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);

      const projSpeed = stats.speed * this.velocityMultiplier;
      this.projectiles.push({
        x: fromX,
        y: fromY,
        dirX,
        dirY,
        vx: dirX * projSpeed,
        vy: dirY * projSpeed,
        traveled: 0,
        maxRange: stats.range,
        damage: stats.damage * this.damageMultiplier,
        area: stats.area * this.areaMultiplier,
        pierceLeft: stats.pierce,
        knockback: stats.knockback,
        explodeRadius: stats.explodeRadius || 0,
        explodeDamage: (stats.explodeDamage || 0) * this.damageMultiplier,
        impactStyle,
        hitIds: new Set(),
        hadHit: false,
        powerScale: stats.damage / 12,
        ch: stats.ch,
        color: stats.color,
        tailCh: stats.tailCh,
        tailColor: stats.tailColor,
        tailLength: tailLen,
        auraCh: stats.auraCh,
        auraColor: stats.auraColor,
        histX: tailLen > 0 ? new Float32Array(tailLen) : null,
        histY: tailLen > 0 ? new Float32Array(tailLen) : null,
        histCount: 0,
        histHead: 0,
      });
    }

    audio?.playShoot(soundId);
  }

  updatePulse(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("pulse");
    const enemies = enemyManager.list;
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats } = effective;
      this.timers.pulse += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * rateMult);
      if (this.timers.pulse >= interval && enemies.length > 0) {
        const target = this.findNearestEnemy(playerX, playerY, enemies, stats.range + 6);
        if (target) {
          this.timers.pulse = 0;
          this.firePulse(playerX, playerY, target, effective, audio);
        }
      }
    }

    const projs = this.projectiles;
    for (let i = projs.length - 1; i >= 0; i--) {
      const b = projs[i];

      if (b.tailLength > 0 && b.histX) {
        b.histHead = (b.histHead + 1) % b.tailLength;
        b.histX[b.histHead] = b.x;
        b.histY[b.histHead] = b.y;
        if (b.histCount < b.tailLength) b.histCount += 1;
      }

      const stepX = b.vx * dt;
      const stepY = b.vy * dt;
      b.x += stepX;
      b.y += stepY;
      b.traveled += Math.hypot(stepX, stepY);

      if (b.traveled >= b.maxRange) {
        if (b.explodeRadius > 0) {
          this.spawnExpandedRing({
            x: b.x,
            y: b.y,
            maxRadius: b.explodeRadius * this.areaMultiplier,
            speed: 24,
            damage: b.explodeDamage,
            knockback: 2.2,
            impactStyle: b.impactStyle || "overload_nova",
            clearProjectiles: false,
            bonusXpOnKill: 0,
            ch: "✸",
            color: PALETTE.goldBright,
            innerCh: null,
            innerColor: null,
            bgColor: "#2b1f05",
          });
          audio?.playShoot("overload_nova_boom");
        } else if (!b.hadHit) {
          particles?.spawnWeaponMiss(b.x, b.y, b.impactStyle || "pulse");
        }
        projs.splice(i, 1);
        continue;
      }

      let spent = false;
      const bx = b.x;
      const by = b.y;
      const bArea = b.area;

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (enemy.isSubmerged || b.hitIds.has(enemy.id)) continue;

        const maxR = bArea + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const dx = enemy.x - bx;
        const dy = enemy.y - by;
        const maxRSafe = maxR + 1e-6;
        if (dx * dx + dy * dy > maxRSafe * maxRSafe) continue;

        if (Math.hypot(dx, dy) <= maxR) {
          b.hitIds.add(enemy.id);
          b.hadHit = true;

          this.applyHit(
            j,
            b.damage,
            b.dirX * b.knockback,
            b.dirY * b.knockback,
            b.impactStyle || "pulse",
            b.powerScale,
            b.color,
            enemyManager,
            particles,
            audio,
            killedEnemies
          );

          if (b.pierceLeft > 0) {
            b.pierceLeft -= 1;
          } else {
            spent = true;
            break;
          }
        }
      }

      if (spent) {
        if (b.explodeRadius > 0) {
          this.spawnExpandedRing({
            x: b.x,
            y: b.y,
            maxRadius: b.explodeRadius * this.areaMultiplier,
            speed: 24,
            damage: b.explodeDamage,
            knockback: 2.2,
            impactStyle: b.impactStyle || "overload_nova",
            clearProjectiles: false,
            bonusXpOnKill: 0,
            ch: "✸",
            color: PALETTE.goldBright,
            innerCh: null,
            innerColor: null,
            bgColor: "#2b1f05",
          });
          audio?.playShoot("overload_nova_boom");
        }
        projs.splice(i, 1);
      }
    }
  }

  // ---------- 2. KIERTORATA / PLASMAKEHÄ (poksahtavat suojapallot) ----------
  updateOrbit(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("orbit");
    if (!effective) {
      this.orbitTrails = [];
      return;
    }

    const { stats, impactStyle, soundId } = effective;
    const rateMult = this.getEffectiveFireRateMult();
    const maxCharges = Math.max(1, stats.orbCharges || 1);
    const respawnDur = (stats.respawnTime || 3.2) / Math.max(0.25, rateMult);

    for (let oi = 0; oi < this.orbitClearCooldowns.length; oi++) {
      if (this.orbitClearCooldowns[oi] > 0) {
        this.orbitClearCooldowns[oi] = Math.max(0, this.orbitClearCooldowns[oi] - dt);
      }
      if (this.orbitSlotHitCd[oi] > 0) {
        this.orbitSlotHitCd[oi] = Math.max(0, this.orbitSlotHitCd[oi] - dt);
      }
    }

    const orbitStep = stats.speed * rateMult * dt;
    this.orbitAngle = (this.orbitAngle + orbitStep) % (Math.PI * 2);

    if (stats.revPulseDamage > 0) {
      this.orbitRevAccum += orbitStep;
      if (this.orbitRevAccum >= Math.PI * 2) {
        this.orbitRevAccum -= Math.PI * 2;
        this.spawnExpandedRing({
          x: playerX,
          y: playerY,
          maxRadius: (stats.revPulseRadius || 7.0) * this.areaMultiplier,
          speed: 26,
          damage: stats.revPulseDamage * this.damageMultiplier,
          knockback: 2.8,
          impactStyle,
          clearProjectiles: stats.revPulseClearProjectiles !== false,
          bonusXpOnKill: 0,
          ch: "✦",
          color: PALETTE.goldBright,
          innerCh: null,
          innerColor: null,
          bgColor: null,
        });
        audio?.playShoot("plasma_ring_saw_pulse");
      }
    }

    const trailCap = (stats.tailLength || 0) + 1;
    while (this.orbitTrails.length < stats.count) {
      const idxNew = this.orbitTrails.length;
      this.orbitRespawn[idxNew % this.orbitRespawn.length] = 0;
      this.orbitCharges[idxNew % this.orbitCharges.length] = maxCharges;
      this.orbitSlotHitCd[idxNew % this.orbitSlotHitCd.length] = 0;
      this.orbitTrails.push({
        x: new Float32Array(trailCap),
        y: new Float32Array(trailCap),
        cap: trailCap,
        head: 0,
        count: 0,
      });
    }
    if (this.orbitTrails.length > stats.count) {
      this.orbitTrails.length = stats.count;
    }

    const burstArea = stats.area * this.areaMultiplier;
    const triggerRadius = Math.min(1.25, Math.max(0.95, burstArea * 0.52));
    const damage = stats.damage * this.damageMultiplier;
    const powerScale = stats.damage / 14;
    const enemies = enemyManager.list;
    const enemyProjs = enemyManager.projectiles;
    let anyBurst = false;

    for (let k = 0; k < stats.count; k++) {
      const slot = k % this.orbitRespawn.length;
      const angle = this.orbitAngle + (k / stats.count) * Math.PI * 2;
      const ox = playerX + Math.cos(angle) * stats.range;
      const oy = playerY + Math.sin(angle) * stats.range;

      let trail = this.orbitTrails[k];
      if (trail.cap !== trailCap) {
        trail = {
          x: new Float32Array(trailCap),
          y: new Float32Array(trailCap),
          cap: trailCap,
          head: 0,
          count: 0,
        };
        this.orbitTrails[k] = trail;
      }

      if (this.orbitRespawn[slot] > 0) {
        this.orbitRespawn[slot] -= dt;
        trail.count = 0;
        if (this.orbitRespawn[slot] <= 0) {
          this.orbitRespawn[slot] = 0;
          this.orbitCharges[slot] = maxCharges;
          this.orbitSlotHitCd[slot] = 0;
        }
        continue;
      }

      if (this.orbitCharges[slot] <= 0 || this.orbitCharges[slot] > maxCharges) {
        this.orbitCharges[slot] = maxCharges;
      }

      trail.head = (trail.head + 1) % trail.cap;
      trail.x[trail.head] = ox;
      trail.y[trail.head] = oy;
      if (trail.count < trail.cap) trail.count += 1;

      if (
        stats.clearProjectiles &&
        enemyProjs.length > 0 &&
        this.orbitClearCooldowns[slot] <= 0
      ) {
        const blockR =
          stats.projectileClearRadius != null
            ? stats.projectileClearRadius
            : Math.min(burstArea, 1.25);
        const blockSafeSq = (blockR + 1e-6) * (blockR + 1e-6);
        const clearCd = stats.projectileClearCooldown ?? 0.35;
        for (let pIdx = enemyProjs.length - 1; pIdx >= 0; pIdx--) {
          const p = enemyProjs[pIdx];
          const pdx = p.x - ox;
          const pdy = p.y - oy;
          if (pdx * pdx + pdy * pdy <= blockSafeSq && Math.hypot(pdx, pdy) <= blockR) {
            particles?.spawnProjectileClear(p.x, p.y);
            enemyProjs.splice(pIdx, 1);
            this.orbitClearCooldowns[slot] = clearCd;
            break;
          }
        }
      }

      if (this.orbitSlotHitCd[slot] > 0 || enemies.length === 0) continue;

      // Tarkista osuuko pallo lähiviholliseen -> poksahtaa suojakuplana
      let triggered = false;
      for (let j = 0; j < enemies.length; j++) {
        const enemy = enemies[j];
        if (enemy.isSubmerged) continue;
        const maxR = triggerRadius + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const edx = enemy.x - ox;
        const edy = enemy.y - oy;
        const maxRSafe = maxR + 1e-6;
        if (edx * edx + edy * edy <= maxRSafe * maxRSafe && Math.hypot(edx, edy) <= maxR) {
          triggered = true;
          break;
        }
      }

      if (!triggered) continue;

      anyBurst = true;
      for (let j = enemies.length - 1; j >= 0; j--) {
        if (j >= enemies.length) {
          j = enemies.length;
          continue;
        }
        const enemy = enemies[j];
        if (!enemy || enemy.isSubmerged) continue;

        const maxR = burstArea + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const edx = enemy.x - ox;
        const edy = enemy.y - oy;
        const maxRSafe = maxR + 1e-6;
        if (edx * edx + edy * edy > maxRSafe * maxRSafe) continue;

        if (Math.hypot(edx, edy) <= maxR) {
          const dx = enemy.x - playerX;
          const dy = enemy.y - playerY;
          const len = Math.max(0.001, Math.hypot(dx, dy));

          this.applyHit(
            j,
            damage,
            (dx / len) * stats.knockback,
            (dy / len) * stats.knockback,
            impactStyle,
            powerScale,
            stats.color,
            enemyManager,
            particles,
            audio,
            killedEnemies
          );
        }
      }

      particles?.spawnWeaponImpact(ox, oy, impactStyle, Math.min(2.0, powerScale * 0.75), stats.color);

      this.orbitCharges[slot] -= 1;
      if (this.orbitCharges[slot] <= 0) {
        this.orbitRespawn[slot] = respawnDur;
        trail.count = 0;
      } else {
        this.orbitSlotHitCd[slot] = 0.35;
      }
    }

    if (anyBurst) {
      audio?.playShoot(soundId);
    }
  }

  // ---------- 3. KETJUSALAMA / UKKOSMYRSKY ----------
  buildLightningSegment(x1, y1, x2, y2, stats) {
    const cells = [];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(0.001, Math.hypot(dx, dy));
    const steps = Math.max(2, Math.ceil(len * 1.15));
    const perpX = -dy / len;
    const perpY = dx / len;
    const diagChar = dx * dy >= 0 ? "\\" : "/";

    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const jitter = (Math.random() - 0.5) * 0.9;
      const px = x1 + dx * t + perpX * jitter;
      const py = y1 + dy * t + perpY * jitter;
      const ch = s % 2 === 0 ? stats.arcCh : diagChar;
      cells.push({ x: px, y: py, ch, color: stats.color });

      if (stats.thick && s % 2 === 1) {
        cells.push({
          x: px + perpX * 0.85,
          y: py + perpY * 0.85,
          ch: "~",
          color: stats.secondaryColor,
          prio: 5,
        });
      }
    }
    return cells;
  }

  fireLightning(playerX, playerY, effective, enemyManager, particles, audio, killedEnemies) {
    const { stats, impactStyle, soundId } = effective;
    const enemies = enemyManager.list;
    const first = this.findNearestEnemy(playerX, playerY, enemies, stats.range);
    if (!first) return false;

    const hopRange = stats.area * this.areaMultiplier;
    const chosen = [first];
    const visitedIds = new Set([first.id]);
    let current = first;

    for (let hop = 1; hop < stats.count; hop++) {
      const next = this.findNearestEnemy(current.x, current.y, enemies, hopRange, visitedIds);
      if (!next) break;
      chosen.push(next);
      visitedIds.add(next.id);
      current = next;
    }

    const segments = [];
    const nodes = [];
    let prevX = playerX;
    let prevY = playerY;

    for (let c = 0; c < chosen.length; c++) {
      const target = chosen[c];
      segments.push(...this.buildLightningSegment(prevX, prevY, target.x, target.y, stats));
      nodes.push({ x: target.x, y: target.y, ch: stats.ch, color: stats.color });

      if (stats.splashRadius > 0) {
        if (stats.compactSplash) {
          segments.push({ x: target.x, y: target.y, ch: stats.ch || "╬", color: stats.color, prio: 8 });
        } else {
          segments.push(
            { x: target.x + 1.4, y: target.y, ch: "✦", color: stats.secondaryColor, prio: 7 },
            { x: target.x - 1.4, y: target.y, ch: "✦", color: stats.secondaryColor, prio: 7 },
            { x: target.x, y: target.y + 1.4, ch: "✦", color: stats.secondaryColor, prio: 7 },
            { x: target.x, y: target.y - 1.4, ch: "✦", color: stats.secondaryColor, prio: 7 }
          );
        }
      }

      prevX = target.x;
      prevY = target.y;
    }

    this.lightningArcs.push({
      segments,
      nodes,
      secondaryColor: stats.secondaryColor,
      life: stats.speed,
      maxLife: stats.speed,
    });

    audio?.playShoot(soundId);

    const damage = stats.damage * this.damageMultiplier;
    const powerScale = stats.damage / 14;
    const splashRadius = stats.splashRadius ? stats.splashRadius * this.areaMultiplier : 0;
    const splashDamage = damage * (stats.splashDamageMult || 0.55);
    let executedAny = false;

    for (let c = 0; c < chosen.length; c++) {
      const target = chosen[c];
      const tx = target.x;
      const ty = target.y;
      const targetId = target.id;

      let idx = -1;
      for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
        if (enemies[eIdx].id === targetId) {
          idx = eIdx;
          break;
        }
      }
      if (idx !== -1) {
        const e = enemies[idx];
        const dx = e.x - playerX;
        const dy = e.y - playerY;
        const len = Math.max(0.001, Math.hypot(dx, dy));

        const killedMain = this.applyHit(
          idx,
          damage,
          (dx / len) * stats.knockback,
          (dy / len) * stats.knockback,
          impactStyle,
          powerScale,
          stats.color,
          enemyManager,
          particles,
          audio,
          killedEnemies
        );

        if (!killedMain && stats.executeThreshold > 0) {
          let exIdx = -1;
          for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
            if (enemies[eIdx].id === targetId) {
              exIdx = eIdx;
              break;
            }
          }
          if (exIdx !== -1) {
            const exTarget = enemies[exIdx];
            if (
              !exTarget.isBoss &&
              exTarget.hp > 0 &&
              exTarget.maxHp > 0 &&
              exTarget.hp / exTarget.maxHp <= stats.executeThreshold
            ) {
              this.applyHit(
                exIdx,
                exTarget.hp + 10,
                (dx / len) * stats.knockback,
                (dy / len) * stats.knockback,
                impactStyle,
                powerScale * 1.15,
                PALETTE.goldBright,
                enemyManager,
                particles,
                audio,
                killedEnemies
              );
              executedAny = true;
            }
          }
        }
      }

      if (splashRadius > 0) {
        for (let j = enemies.length - 1; j >= 0; j--) {
          const other = enemies[j];
          if (other.isSubmerged || other.id === targetId) continue;

          const maxR = splashRadius + Math.max(0, (other.hitRadius || 0.55) - 0.55);
          const sdx = other.x - tx;
          const sdy = other.y - ty;
          const maxRSafe = maxR + 1e-6;
          if (sdx * sdx + sdy * sdy > maxRSafe * maxRSafe) continue;

          const sdist = Math.hypot(sdx, sdy);
          if (sdist <= maxR) {
            const slen = Math.max(0.001, sdist);
            this.applyHit(
              j,
              splashDamage,
              (sdx / slen) * stats.knockback * 0.65,
              (sdy / slen) * stats.knockback * 0.65,
              impactStyle,
              powerScale * 0.75,
              stats.secondaryColor,
              enemyManager,
              particles,
              audio,
              killedEnemies
            );
          }
        }
      }
    }

    if (executedAny) {
      audio?.playShoot("thunderstorm_conduit_exec");
    }

    return {
      fired: true,
      refund: executedAny ? stats.executeCooldownRefund || 0 : 0,
    };
  }

  updateLightning(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("lightning");
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats } = effective;
      this.timers.lightning += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * rateMult);
      if (this.timers.lightning >= interval && enemyManager.list.length > 0) {
        const res = this.fireLightning(
          playerX,
          playerY,
          effective,
          enemyManager,
          particles,
          audio,
          killedEnemies
        );
        if (res) {
          const refund = typeof res === "object" ? res.refund || 0 : 0;
          this.timers.lightning = interval * Math.max(0, Math.min(0.6, refund));
        }
      }
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].life -= dt;
      if (this.lightningArcs[i].life <= 0) {
        this.lightningArcs.splice(i, 1);
      }
    }
  }

  // ---------- 4. ISKUAALTO / SUPERNOVA ----------
  spawnShockwaveRing(x, y, effective, audio) {
    const { stats, impactStyle, soundId } = effective;
    this.shockwaves.push({
      x,
      y,
      radius: 1.0,
      maxRadius: stats.range * this.areaMultiplier,
      speed: stats.speed,
      thickness: stats.area * this.areaMultiplier,
      damage: stats.damage * this.damageMultiplier,
      reboundDamage: (stats.reboundDamage || stats.damage) * this.damageMultiplier,
      reboundImplode: Boolean(stats.reboundImplode),
      phase: "out",
      compressed: Boolean(stats.compressed),
      knockback: stats.knockback,
      powerScale: stats.damage / 12,
      impactStyle,
      clearProjectiles: Boolean(stats.clearProjectiles),
      projClearsLeft: stats.maxProjClears ?? 6,
      hitIds: new Set(),
      hadHit: false,
      ch: stats.ch,
      color: stats.color,
      innerCh: stats.innerCh,
      innerColor: stats.innerColor,
    });
    audio?.playShoot(soundId);
  }

  updateShockwave(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("shockwave");
    const enemies = enemyManager.list;
    const enemyProjs = enemyManager.projectiles;
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats } = effective;
      this.timers.shockwave += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * rateMult);
      if (this.timers.shockwave >= interval && enemies.length > 0) {
        const detectRange = stats.range * this.areaMultiplier + 4.5;
        const nearby = this.findNearestEnemy(playerX, playerY, enemies, detectRange);
        if (nearby) {
          this.timers.shockwave = 0;
          this.spawnShockwaveRing(playerX, playerY, effective, audio);
          for (let w = 1; w < stats.count; w++) {
            this.pendingWaves.push({ delay: w * 0.17, effective });
          }
        }
      }
    }

    for (let i = this.pendingWaves.length - 1; i >= 0; i--) {
      this.pendingWaves[i].delay -= dt;
      if (this.pendingWaves[i].delay <= 0) {
        const queued = this.pendingWaves.splice(i, 1)[0];
        this.spawnShockwaveRing(playerX, playerY, queued.effective, audio);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const wave = this.shockwaves[i];
      if (wave.phase === "in") {
        wave.radius -= wave.speed * dt;
      } else {
        wave.radius += wave.speed * dt;
      }
      const wx = wave.x;
      const wy = wave.y;
      const wr = Math.max(0.5, wave.radius);
      const wt = wave.thickness;

      if (wave.clearProjectiles && enemyProjs.length > 0 && wave.projClearsLeft > 0) {
        const clearTol = Math.min(1.65, wt) + 0.35;
        const maxClearR = wr + clearTol + 1e-6;
        const minClearR = Math.max(0, wr - clearTol - 1e-6);
        const maxClearSq = maxClearR * maxClearR;
        const minClearSq = minClearR * minClearR;
        for (let pIdx = enemyProjs.length - 1; pIdx >= 0; pIdx--) {
          if (wave.projClearsLeft <= 0) break;
          const p = enemyProjs[pIdx];
          const pdx = p.x - wx;
          const pdy = p.y - wy;
          const pDistSq = pdx * pdx + pdy * pdy;
          if (pDistSq > maxClearSq || pDistSq < minClearSq) continue;
          if (Math.abs(Math.hypot(pdx, pdy) - wr) <= clearTol) {
            particles?.spawnProjectileClear(p.x, p.y);
            enemyProjs.splice(pIdx, 1);
            wave.projClearsLeft -= 1;
            wave.hadHit = true;
          }
        }
      }

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (enemy.isSubmerged || wave.hitIds.has(enemy.id)) continue;

        const tol = wt + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const maxR = wr + tol + 1e-6;
        const minR = Math.max(0, wr - tol - 1e-6);
        const dx = enemy.x - wx;
        const dy = enemy.y - wy;
        const distSq = dx * dx + dy * dy;
        if (distSq > maxR * maxR || distSq < minR * minR) continue;

        const dist = Math.hypot(dx, dy);
        if (Math.abs(dist - wr) <= tol) {
          wave.hitIds.add(enemy.id);
          wave.hadHit = true;

          const len = Math.max(0.001, dist);
          const kbDir = wave.phase === "in" ? -0.65 : 1;
          this.applyHit(
            j,
            wave.damage,
            (dx / len) * wave.knockback * kbDir,
            (dy / len) * wave.knockback * kbDir,
            wave.impactStyle || "shockwave",
            wave.powerScale,
            wave.color,
            enemyManager,
            particles,
            audio,
            killedEnemies
          );
        }
      }

      if (wave.phase === "in") {
        if (wave.radius <= 1.0) {
          this.shockwaves.splice(i, 1);
        }
      } else if (wr >= wave.maxRadius) {
        if (wave.reboundImplode) {
          wave.phase = "in";
          wave.radius = wave.maxRadius;
          wave.damage = wave.reboundDamage;
          wave.hitIds.clear();
          audio?.playShoot("supernova_echo_rebound");
          continue;
        }
        if (!wave.hadHit) {
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2 + Math.random() * 0.5;
            particles?.spawnWeaponMiss(
              wx + Math.cos(a) * wave.maxRadius,
              wy + Math.sin(a) * wave.maxRadius,
              wave.impactStyle || "shockwave"
            );
          }
        }
        this.shockwaves.splice(i, 1);
      }
    }
  }

  // ---------- 5. KISKOSÄDE / ANNIHILAATTORI ----------
  pickLanceChar(dirX, dirY, stats, stepIdx) {
    if (stats.coreCh && stepIdx % 3 === 0) return stats.coreCh;
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (ax >= ay * 1.6) return stats.ch;
    if (ay >= ax * 1.6) return stats.vertCh || "│";
    return dirX * dirY >= 0 ? "\\" : "/";
  }

  pickWideEdgeChar(dirX, dirY) {
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (ax >= ay * 1.6) return "─";
    if (ay >= ax * 1.6) return "│";
    return dirX * dirY >= 0 ? "\\" : "/";
  }

  fireLance(playerX, playerY, target, effective, enemyManager, particles, audio, killedEnemies) {
    const { stats, impactStyle, soundId } = effective;
    const dx = target.x - playerX;
    const dy = target.y - playerY;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return false;

    const dirX = dx / dist;
    const dirY = dy / dist;
    const perpX = -dirY;
    const perpY = dirX;

    const beamRange = stats.range * (1 + (this.areaMultiplier - 1) * 0.5);
    const beamHalfWidth = stats.area * this.areaMultiplier;
    const damage = stats.damage * this.damageMultiplier;
    const powerScale = stats.damage / 15;
    const enemies = enemyManager.list;

    const count = stats.count;
    const offsetStep = stats.wide ? 1.85 : 1.25;
    const enemyProjs = enemyManager.projectiles;
    const beamSpecs = [];

    if (stats.orthogonalCross) {
      const halfSpan = beamRange * 0.5;
      beamSpecs.push(
        {
          ox: playerX,
          oy: playerY,
          bDirX: dirX,
          bDirY: dirY,
          bPerpX: perpX,
          bPerpY: perpY,
          minAlong: 0.3,
        },
        {
          ox: target.x - perpX * halfSpan,
          oy: target.y - perpY * halfSpan,
          bDirX: perpX,
          bDirY: perpY,
          bPerpX: -dirX,
          bPerpY: -dirY,
          minAlong: 0,
        }
      );
    } else {
      for (let k = 0; k < count; k++) {
        const offset = (k - (count - 1) / 2) * offsetStep;
        beamSpecs.push({
          ox: playerX + perpX * offset,
          oy: playerY + perpY * offset,
          bDirX: dirX,
          bDirY: dirY,
          bPerpX: perpX,
          bPerpY: perpY,
          minAlong: 0.3,
        });
      }
    }

    for (let k = 0; k < beamSpecs.length; k++) {
      const spec = beamSpecs[k];
      const { ox, oy, bDirX, bDirY, bPerpX, bPerpY, minAlong } = spec;
      const edgeChar = stats.wide ? this.pickWideEdgeChar(bDirX, bDirY) : null;

      const hits = [];
      for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
        const enemy = enemies[eIdx];
        if (enemy.isSubmerged) continue;
        const rx = enemy.x - ox;
        const ry = enemy.y - oy;
        const along = rx * bDirX + ry * bDirY;
        if (along < minAlong || along > beamRange) continue;

        const perpDist = Math.abs(rx * bPerpX + ry * bPerpY);
        const extraR = Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        if (perpDist <= beamHalfWidth + extraR) {
          hits.push({ id: enemy.id, along });
        }
      }

      hits.sort((a, b) => a.along - b.along);
      const infinitePierce = (stats.pierce || 1) >= 99;
      const maxHits = Math.max(1, stats.pierce || 1);
      const selected = infinitePierce ? hits : hits.slice(0, maxHits);

      let visualLen = beamRange;
      if (!infinitePierce && hits.length >= maxHits && selected.length > 0) {
        visualLen = Math.min(beamRange, selected[selected.length - 1].along + 1.0);
      }

      if (stats.clearProjectiles && enemyProjs.length > 0) {
        const clearHalf = beamHalfWidth + 0.5;
        for (let pIdx = enemyProjs.length - 1; pIdx >= 0; pIdx--) {
          const p = enemyProjs[pIdx];
          const prx = p.x - ox;
          const pry = p.y - oy;
          const along = prx * bDirX + pry * bDirY;
          if (along < 0 || along > visualLen) continue;
          if (Math.abs(prx * bPerpX + pry * bPerpY) <= clearHalf) {
            particles?.spawnProjectileClear(p.x, p.y);
            enemyProjs.splice(pIdx, 1);
          }
        }
      }

      for (let h = 0; h < selected.length; h++) {
        const hitId = selected[h].id;
        let idx = -1;
        for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
          if (enemies[eIdx].id === hitId) {
            idx = eIdx;
            break;
          }
        }
        if (idx === -1) continue;
        this.applyHit(
          idx,
          damage,
          bDirX * stats.knockback,
          bDirY * stats.knockback,
          impactStyle,
          powerScale,
          stats.color,
          enemyManager,
          particles,
          audio,
          killedEnemies
        );
      }

      if (selected.length === 0) {
        particles?.spawnWeaponMiss(ox + bDirX * visualLen, oy + bDirY * visualLen, impactStyle);
      }

      const cells = [];
      const steps = Math.max(3, Math.ceil(visualLen * 1.15));
      for (let s = 1; s <= steps; s++) {
        const t = (s / steps) * visualLen;
        const px = ox + bDirX * t;
        const py = oy + bDirY * t;
        cells.push({
          x: px,
          y: py,
          ch: this.pickLanceChar(bDirX, bDirY, stats, s),
          color: stats.color,
          prio: 8,
        });

        if (stats.wide && edgeChar) {
          cells.push(
            { x: px + bPerpX * 0.85, y: py + bPerpY * 0.85, ch: edgeChar, color: stats.secondaryColor, prio: 7 },
            { x: px - bPerpX * 0.85, y: py - bPerpY * 0.85, ch: edgeChar, color: stats.secondaryColor, prio: 7 }
          );
        }

        if (stats.sparkCh && s % 2 === 0) {
          const side = s % 4 === 0 ? 1 : -1;
          const sparkOffset = stats.wide ? 1.45 : 0.9;
          cells.push({
            x: px + bPerpX * side * sparkOffset,
            y: py + bPerpY * side * sparkOffset,
            ch: stats.sparkCh,
            color: stats.secondaryColor,
            prio: 5,
          });
        }
      }

      this.lanceBeams.push({
        cells,
        secondaryColor: stats.secondaryColor,
        life: stats.speed,
        maxLife: stats.speed,
      });
    }

    audio?.playShoot(soundId);
    return true;
  }

  updateLance(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("lance");
    const enemies = enemyManager.list;
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats } = effective;
      this.timers.lance += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * rateMult);
      if (this.timers.lance >= interval && enemies.length > 0) {
        const detectRange = stats.range * (1 + (this.areaMultiplier - 1) * 0.5) + 4;
        const target = this.findNearestEnemy(playerX, playerY, enemies, detectRange);
        if (target) {
          const fired = this.fireLance(
            playerX,
            playerY,
            target,
            effective,
            enemyManager,
            particles,
            audio,
            killedEnemies
          );
          if (fired) {
            this.timers.lance = 0;
          }
        }
      }
    }

    for (let i = this.lanceBeams.length - 1; i >= 0; i--) {
      this.lanceBeams[i].life -= dt;
      if (this.lanceBeams[i].life <= 0) {
        this.lanceBeams.splice(i, 1);
      }
    }
  }

  // ---------- 6. HAPPOKENTTÄ / KORROOSIOMYRSKY ----------
  spawnAcidPool(x, y, effective) {
    const { stats, impactStyle } = effective;
    if (this.acidPools.length >= 18) {
      this.acidPools.shift();
    }
    const poolLife = stats.speed * this.durationMultiplier;
    this.acidPools.push({
      x,
      y,
      radius: stats.area * this.areaMultiplier,
      life: poolLife,
      maxLife: poolLife,
      tickTimer: 0,
      tickInterval: stats.tickInterval || 0.55,
      damage: stats.damage * this.damageMultiplier,
      slowFactor: stats.slowFactor || 0.3,
      brittleMult: stats.brittleMult || 1,
      eruptDamage: (stats.eruptDamage || 0) * this.damageMultiplier,
      eruptRadius: (stats.eruptRadius || 0) * this.areaMultiplier,
      hollowRender: Boolean(stats.hollowRender),
      knockback: stats.knockback || 0.2,
      powerScale: stats.damage / 10,
      impactStyle,
      ch: stats.ch,
      coreCh: stats.coreCh || "¤",
      edgeCh: stats.edgeCh,
      color: stats.color,
      edgeColor: stats.edgeColor,
      bubbleColor: stats.bubbleColor || stats.color,
    });
  }

  updateAcid(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("acid");
    const enemies = enemyManager.list;
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats, soundId } = effective;
      this.timers.acid += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * rateMult);
      if (this.timers.acid >= interval && enemies.length > 0) {
        const maxDist = stats.range + 4;
        const maxSafeSq = (maxDist + 1e-6) * (maxDist + 1e-6);
        const candidates = [];
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (e.isSubmerged) continue;
          const dx = e.x - playerX;
          const dy = e.y - playerY;
          if (dx * dx + dy * dy <= maxSafeSq && Math.hypot(dx, dy) <= maxDist) {
            candidates.push(e);
          }
        }

        if (candidates.length > 0) {
          this.timers.acid = 0;
          const chosenSpots = [];

          for (let k = 0; k < stats.count; k++) {
            let pick = null;
            if (k === 0) {
              pick = this.findNearestEnemy(playerX, playerY, candidates, maxDist);
            } else {
              const farCandidates = [];
              for (let c = 0; c < candidates.length; c++) {
                const e = candidates[c];
                let farEnough = true;
                for (let s = 0; s < chosenSpots.length; s++) {
                  const sdx = e.x - chosenSpots[s].x;
                  const sdy = e.y - chosenSpots[s].y;
                  if (sdx * sdx + sdy * sdy < 2.80001 * 2.80001 && Math.hypot(sdx, sdy) < 2.8) {
                    farEnough = false;
                    break;
                  }
                }
                if (farEnough) farCandidates.push(e);
              }
              const pool = farCandidates.length > 0 ? farCandidates : candidates;
              pick = pool[Math.floor(Math.random() * pool.length)];
            }

            if (pick) {
              const jitterX = k > 0 && candidates.length === 1 ? (Math.random() - 0.5) * 4.5 : 0;
              const jitterY = k > 0 && candidates.length === 1 ? (Math.random() - 0.5) * 4.5 : 0;
              const spot = { x: pick.x + jitterX, y: pick.y + jitterY };
              chosenSpots.push(spot);
              this.spawnAcidPool(spot.x, spot.y, effective);
            }
          }

          audio?.playShoot(soundId);
        }
      }
    }

    const pools = this.acidPools;
    for (let i = pools.length - 1; i >= 0; i--) {
      const pool = pools[i];
      pool.life -= dt;
      if (pool.life <= 0) {
        if (pool.eruptDamage > 0 && pool.eruptRadius > 0) {
          this.spawnExpandedRing({
            x: pool.x,
            y: pool.y,
            maxRadius: pool.eruptRadius,
            speed: 24,
            damage: pool.eruptDamage,
            knockback: 3.8,
            impactStyle: pool.impactStyle || "corrosion_storm_geyser",
            clearProjectiles: false,
            bonusXpOnKill: 0,
            ch: "¤",
            color: PALETTE.goldBright,
            innerCh: null,
            innerColor: null,
            bgColor: "#162908",
          });
          audio?.playShoot("corrosion_storm_geyser_erupt");
        }
        pools.splice(i, 1);
        continue;
      }

      const px = pool.x;
      const py = pool.y;
      const pr = pool.radius;
      const slowFactor = pool.slowFactor;

      for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
        const enemy = enemies[eIdx];
        if (enemy.isSubmerged) continue;
        const maxR = pr + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const dx = enemy.x - px;
        const dy = enemy.y - py;
        const maxRSafe = maxR + 1e-6;
        if (dx * dx + dy * dy <= maxRSafe * maxRSafe && Math.hypot(dx, dy) <= maxR) {
          enemyManager.applySlow(enemy, slowFactor, 0.45);
          if (pool.brittleMult > 1) {
            enemy._brittleUntil = this.animTime + 0.55;
            enemy._brittleMult = Math.max(enemy._brittleMult || 1, pool.brittleMult);
          }
        }
      }

      pool.tickTimer -= dt;
      if (pool.tickTimer <= 0) {
        pool.tickTimer += pool.tickInterval;
        for (let j = enemies.length - 1; j >= 0; j--) {
          const enemy = enemies[j];
          if (enemy.isSubmerged) continue;
          const maxR = pr + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
          const dx = enemy.x - px;
          const dy = enemy.y - py;
          const maxRSafe = maxR + 1e-6;
          if (dx * dx + dy * dy > maxRSafe * maxRSafe) continue;

          const dist = Math.hypot(dx, dy);
          if (dist <= maxR) {
            const len = Math.max(0.001, dist);
            this.applyHit(
              j,
              pool.damage,
              (dx / len) * pool.knockback,
              (dy / len) * pool.knockback,
              pool.impactStyle || "acid",
              pool.powerScale,
              pool.color,
              enemyManager,
              particles,
              audio,
              killedEnemies
            );
          }
        }
      }
    }
  }

  // ---------- 7. KANTELE STRING / PIKEBONE HARP ----------
  hitEnemiesAlongSegment(
    ax,
    ay,
    bx,
    by,
    halfWidth,
    damage,
    knockback,
    hitCooldown,
    impactStyle,
    powerScale,
    color,
    enemyManager,
    particles,
    audio,
    killedEnemies,
    budgetAnchor = null
  ) {
    const enemies = enemyManager.list;
    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq < 0.04) return false;

    const abLen = Math.sqrt(abLenSq);
    const perpX = -aby / abLen;
    const perpY = abx / abLen;
    let anyHit = false;

    for (let j = enemies.length - 1; j >= 0; j--) {
      if (budgetAnchor && budgetAnchor.hitsLeft <= 0) break;
      const enemy = enemies[j];
      if (enemy.isSubmerged || this.kanteleHitCooldowns.has(enemy.id)) continue;

      let t = ((enemy.x - ax) * abx + (enemy.y - ay) * aby) / abLenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;

      const cx = ax + abx * t;
      const cy = ay + aby * t;
      const dx = enemy.x - cx;
      const dy = enemy.y - cy;
      const maxR = halfWidth + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
      const maxRSafe = maxR + 1e-6;
      if (dx * dx + dy * dy > maxRSafe * maxRSafe) continue;

      if (Math.hypot(dx, dy) <= maxR) {
        const isBoss = Boolean(enemy.isBoss);
        this.kanteleHitCooldowns.set(enemy.id, hitCooldown);
        anyHit = true;
        if (budgetAnchor) {
          budgetAnchor.hitsLeft -= isBoss ? 2 : 1;
        }
        const side = dx * perpX + dy * perpY >= 0 ? 1 : -1;
        this.applyHit(
          j,
          damage,
          perpX * side * knockback,
          perpY * side * knockback,
          impactStyle,
          powerScale,
          color,
          enemyManager,
          particles,
          audio,
          killedEnemies
        );
      }
    }
    return anyHit;
  }

  updateKantele(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    if (this.kanteleHitCooldowns.size > 0) {
      for (const [id, cd] of this.kanteleHitCooldowns.entries()) {
        if (cd - dt <= 0) this.kanteleHitCooldowns.delete(id);
        else this.kanteleHitCooldowns.set(id, cd - dt);
      }
    }

    const effective = this.getEffectiveWeapon("kantele_string");
    if (!effective) {
      this.kanteleAnchors = [];
      return;
    }

    const { stats, isEvolved, impactStyle, soundId } = effective;
    const enemies = enemyManager.list;
    const rateMult = this.getEffectiveFireRateMult();
    const maxReach = stats.range * (1 + (this.areaMultiplier - 1) * 0.45);
    const castInterval = 1 / Math.max(0.08, (stats.castRate || 0.36) * rateMult);

    this.timers.kantele_string += dt;
    if (this.timers.kantele_string >= castInterval && enemies.length > 0) {
      const target = this.findNearestEnemy(playerX, playerY, enemies, maxReach + 4);
      if (target) {
        this.timers.kantele_string = 0;
        let dx = target.x - playerX;
        let dy = target.y - playerY;
        let dist = Math.hypot(dx, dy);
        if (dist < 0.001) {
          dx = 1;
          dy = 0;
          dist = 1;
        }
        let angle = Math.atan2(dy, dx);
        const clampedDist = Math.max(3.6, Math.min(maxReach * 0.78, dist));

        // Estetään kahden ankkurin kasautuminen samaan pisteeseen (muodostaa leveän kolmion)
        if (this.kanteleAnchors.length > 0) {
          const prev = this.kanteleAnchors[this.kanteleAnchors.length - 1];
          const px = playerX + Math.cos(angle) * clampedDist;
          const py = playerY + Math.sin(angle) * clampedDist;
          if (Math.hypot(px - prev.x, py - prev.y) < 4.0) {
            angle += 1.25;
          }
        }

        const anchorLife = stats.speed * this.durationMultiplier;
        const maxHits = stats.maxHits || stats.pierce || 8;
        if (this.kanteleAnchors.length >= stats.count) {
          this.kanteleAnchors.shift();
        }
        this.kanteleAnchors.push({
          x: playerX + Math.cos(angle) * clampedDist,
          y: playerY + Math.sin(angle) * clampedDist,
          life: anchorLife,
          maxLife: anchorLife,
          hitsLeft: maxHits,
          maxHits,
          ch: stats.ch,
          anchorCh: stats.anchorCh || "♪",
          color: stats.color,
          secondaryColor: stats.secondaryColor || stats.color,
          isEvolved,
          sparseWire: Boolean(stats.sparseWire),
        });
        audio?.playShoot(soundId);
      }
    }

    const snapDist = maxReach * 1.45;
    const snapSafeSq = (snapDist + 1e-6) * (snapDist + 1e-6);
    for (let i = this.kanteleAnchors.length - 1; i >= 0; i--) {
      const a = this.kanteleAnchors[i];
      a.life -= dt;
      const adx = a.x - playerX;
      const ady = a.y - playerY;
      const snapped =
        adx * adx + ady * ady > snapSafeSq && Math.hypot(adx, ady) > snapDist;
      if (a.life <= 0 || snapped) {
        if (snapped) {
          particles?.spawnWeaponMiss(a.x, a.y, impactStyle);
        }
        this.kanteleAnchors.splice(i, 1);
      }
    }

    if (this.kanteleAnchors.length === 0) return;

    const moveRatio = Math.min(1, this.playerMoveSpeed / 8.8);
    const tensionBonus =
      (stats.tensionBonus || 0.2) + Math.max(0, this.velocityMultiplier - 1) * 0.25;
    const tensionMult = 1 + moveRatio * tensionBonus;
    const damage = stats.damage * this.damageMultiplier * tensionMult;
    const hitCooldown = 1 / Math.max(0.25, stats.fireRate * rateMult);
    const halfWidth = stats.area * this.areaMultiplier;
    const powerScale = (stats.damage * tensionMult) / 14;
    let anyHit = false;

    const clearChordProjs = (ax, ay, bx, by, clearW) => {
      const enemyProjs = enemyManager.projectiles;
      if (!enemyProjs || enemyProjs.length === 0) return;
      const abx = bx - ax;
      const aby = by - ay;
      const abLenSq = abx * abx + aby * aby;
      if (abLenSq < 0.04) return;
      const clearSafeSq = (clearW + 1e-6) * (clearW + 1e-6);
      for (let pIdx = enemyProjs.length - 1; pIdx >= 0; pIdx--) {
        const p = enemyProjs[pIdx];
        let t = ((p.x - ax) * abx + (p.y - ay) * aby) / abLenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const dx = p.x - (ax + abx * t);
        const dy = p.y - (ay + aby * t);
        if (dx * dx + dy * dy <= clearSafeSq && Math.hypot(dx, dy) <= clearW) {
          particles?.spawnProjectileClear(p.x, p.y);
          enemyProjs.splice(pIdx, 1);
        }
      }
    };

    for (let i = 0; i < this.kanteleAnchors.length; i++) {
      const a = this.kanteleAnchors[i];
      if (a.hitsLeft === undefined) a.hitsLeft = stats.maxHits || stats.pierce || 8;
      a.tension = moveRatio;
      if (stats.clearProjectiles) {
        clearChordProjs(playerX, playerY, a.x, a.y, halfWidth + 0.35);
      }
      if (
        this.hitEnemiesAlongSegment(
          playerX,
          playerY,
          a.x,
          a.y,
          halfWidth,
          damage,
          stats.knockback,
          hitCooldown,
          impactStyle,
          powerScale,
          a.color,
          enemyManager,
          particles,
          audio,
          killedEnemies,
          a
        )
      ) {
        anyHit = true;
      }
    }

    // Pikebone Harp: 3-kielinen suljettu kolmio (ankkuri 0 <-> ankkuri 1 + kolmion sisäpulssi)
    if (isEvolved && this.kanteleAnchors.length >= 2) {
      const a0 = this.kanteleAnchors[0];
      const a1 = this.kanteleAnchors[1];
      if (a0.hitsLeft > 0 && a1.hitsLeft > 0) {
        const crossBudget = a0.hitsLeft >= a1.hitsLeft ? a0 : a1;
        if (stats.clearProjectiles) {
          clearChordProjs(a0.x, a0.y, a1.x, a1.y, halfWidth + 0.4);
        }
        if (
          this.hitEnemiesAlongSegment(
            a0.x,
            a0.y,
            a1.x,
            a1.y,
            halfWidth * 1.1,
            damage * 1.05,
            stats.knockback,
            hitCooldown,
            impactStyle,
            powerScale * 1.05,
            stats.color,
            enemyManager,
            particles,
            audio,
            killedEnemies,
            crossBudget
          )
        ) {
          anyHit = true;
        }

        if (a0.hitsLeft > 0 && a1.hitsLeft > 0 && (stats.trianglePulseDamage || 0) > 0) {
          this.kanteleTriangleTimer += dt;
          const triInterval = (stats.triangleTickInterval || 0.65) / Math.max(0.5, rateMult);
          if (this.kanteleTriangleTimer >= triInterval) {
            this.kanteleTriangleTimer = 0;
            const triDmg = (stats.trianglePulseDamage || 24) * this.damageMultiplier * tensionMult;
            const minX = Math.min(playerX, a0.x, a1.x) - 1;
            const maxX = Math.max(playerX, a0.x, a1.x) + 1;
            const minY = Math.min(playerY, a0.y, a1.y) - 1;
            const maxY = Math.max(playerY, a0.y, a1.y) + 1;
            let triHitAny = false;

            for (let j = enemies.length - 1; j >= 0; j--) {
              const e = enemies[j];
              if (e.isSubmerged) continue;
              if (e.x < minX || e.x > maxX || e.y < minY || e.y > maxY) continue;
              const s1 = (e.x - a1.x) * (a0.y - a1.y) - (a0.x - a1.x) * (e.y - a1.y);
              const s2 = (e.x - playerX) * (a1.y - playerY) - (a1.x - playerX) * (e.y - playerY);
              const s3 = (e.x - a0.x) * (playerY - a0.y) - (playerX - a0.x) * (e.y - a0.y);
              const hasNeg = s1 < 0 || s2 < 0 || s3 < 0;
              const hasPos = s1 > 0 || s2 > 0 || s3 > 0;
              if (!(hasNeg && hasPos)) {
                triHitAny = true;
                this.applyHit(
                  j,
                  triDmg,
                  0,
                  0,
                  impactStyle,
                  powerScale * 0.75,
                  stats.secondaryColor,
                  enemyManager,
                  particles,
                  audio,
                  killedEnemies
                );
              }
            }
            if (triHitAny) {
              const drainAnchor = a0.hitsLeft >= a1.hitsLeft ? a0 : a1;
              drainAnchor.hitsLeft -= 1;
            }
          }
        }
      }
    }

    // Kuluneet kielet napsahtavat poikki
    for (let i = this.kanteleAnchors.length - 1; i >= 0; i--) {
      const a = this.kanteleAnchors[i];
      if (a.hitsLeft <= 0) {
        particles?.spawnWeaponMiss(a.x, a.y, impactStyle);
        this.kanteleAnchors.splice(i, 1);
      }
    }


    if (anyHit) {
      const hitSfx =
        effective.reforge?.id === "pikebone_harp_whip"
          ? "pikebone_harp_whip"
          : effective.reforge?.id === "pikebone_harp_prism"
            ? "pikebone_harp_prism"
            : isEvolved
              ? "pikebone_strum"
              : "kantele_pluck";
      audio?.playShoot(hitSfx);
    }
  }

  // ---------- 8. MIRE WELL / ABYSSAL SINGULARITY ----------
  spawnMireWell(x, y, effective) {
    const { stats, isEvolved, impactStyle } = effective;
    if (this.mireWells.length >= 8) {
      this.mireWells.shift();
    }
    const wellLife = stats.speed * this.durationMultiplier;
    this.mireWells.push({
      x,
      y,
      radius: stats.area * this.areaMultiplier,
      life: wellLife,
      maxLife: wellLife,
      tickTimer: 0.15,
      tickInterval: stats.tickInterval || 0.5,
      damage: stats.damage * this.damageMultiplier,
      pullStrength: stats.pullStrength || 4.2,
      slowFactor: stats.slowFactor || 0.25,
      knockback: stats.knockback || 0.1,
      powerScale: stats.damage / 11,
      impactStyle,
      isEvolved,
      clearProjectiles: Boolean(stats.clearProjectiles),
      detonateDamage: stats.detonateDamage || 0,
      absorbDamagePerProj: stats.absorbDamagePerProj || 18,
      absorbDamageCap: stats.absorbDamageCap || 180,
      absorbedBonus: 0,
      absorbedCount: 0,
      maxAbsorbProjs:
        stats.maxAbsorbProjs ||
        (effective.reforge?.id === "abyssal_singularity_maw"
          ? 18
          : effective.reforge?.id === "abyssal_singularity_pulse"
            ? 10
            : 12),
      reforgeId: effective.reforge?.id || null,
      compressedWell: Boolean(stats.compressedWell),
      ch: stats.ch,
      coreCh: stats.coreCh || "◎",
      color: stats.color,
      edgeColor: stats.edgeColor || stats.color,
    });
  }

  spawnExpandedRing({
    x,
    y,
    maxRadius,
    speed,
    damage,
    knockback,
    impactStyle,
    clearProjectiles,
    bonusXpOnKill,
    ch,
    color,
    innerCh,
    innerColor,
    bgColor,
  }) {
    if (this.sampoWaves.length >= 12) {
      this.sampoWaves.shift();
    }
    this.sampoWaves.push({
      x,
      y,
      radius: 1.0,
      maxRadius,
      speed,
      thickness: 1.85,
      damage,
      knockback,
      impactStyle,
      clearProjectiles: Boolean(clearProjectiles),
      projClearsLeft: 6,
      bonusXpOnKill: bonusXpOnKill || 0,
      hitIds: new Set(),
      ch,
      color,
      innerCh,
      innerColor,
      bgColor,
    });
  }

  updateMireWell(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("mire_well");
    const enemies = enemyManager.list;
    const enemyProjs = enemyManager.projectiles;
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats, soundId } = effective;
      this.timers.mire_well += dt;
      const interval = 1 / Math.max(0.08, stats.fireRate * rateMult);
      if (this.timers.mire_well >= interval && enemies.length > 0) {
        const maxDist = stats.range + 4;
        const maxSafeSq = (maxDist + 1e-6) * (maxDist + 1e-6);
        const candidates = [];
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (e.isSubmerged) continue;
          const dx = e.x - playerX;
          const dy = e.y - playerY;
          if (dx * dx + dy * dy <= maxSafeSq && Math.hypot(dx, dy) <= maxDist) {
            candidates.push(e);
          }
        }
        if (candidates.length > 0) {
          this.timers.mire_well = 0;
          const chosen = [];
          for (let k = 0; k < stats.count; k++) {
            let pick = null;
            if (k === 0) {
              pick = this.findNearestEnemy(playerX, playerY, candidates, maxDist);
            } else {
              const far = candidates.filter((e) =>
                chosen.every((c) => Math.hypot(e.x - c.x, e.y - c.y) >= 4.0)
              );
              const pool = far.length > 0 ? far : candidates;
              pick = pool[Math.floor(Math.random() * pool.length)];
            }
            if (pick) {
              const spot = {
                x: pick.x + (k > 0 && candidates.length === 1 ? (Math.random() - 0.5) * 5.0 : 0),
                y: pick.y + (k > 0 && candidates.length === 1 ? (Math.random() - 0.5) * 5.0 : 0),
              };
              chosen.push(spot);
              this.spawnMireWell(spot.x, spot.y, effective);
            }
          }
          audio?.playShoot(soundId);
        }
      }
    }

    for (let i = this.mireWells.length - 1; i >= 0; i--) {
      const well = this.mireWells[i];
      well.life -= dt;

      if (well.life <= 0) {
        if (well.isEvolved && well.detonateDamage > 0) {
          this.spawnExpandedRing({
            x: well.x,
            y: well.y,
            maxRadius: well.radius * 1.45,
            speed: 25,
            damage: (well.detonateDamage + well.absorbedBonus) * this.damageMultiplier,
            knockback: 3.4,
            impactStyle: well.impactStyle,
            clearProjectiles: true,
            bonusXpOnKill: 0,
            ch: "▓",
            color: PALETTE.goldBright,
            innerCh: "▒",
            innerColor: PALETTE.weaponPlasma,

            bgColor: "#230b38",
          });
          const detSfx =
            well.reforgeId === "abyssal_singularity_maw"
              ? "abyssal_singularity_maw_detonate"
              : well.reforgeId === "abyssal_singularity_pulse"
                ? "abyssal_singularity_pulse_detonate"
                : "abyssal_detonate";
          audio?.playShoot(detSfx);
        }
        this.mireWells.splice(i, 1);
        continue;
      }

      const wx = well.x;
      const wy = well.y;
      const wr = well.radius;

      // Abyssal Singularity: syö vihollisammukset (kapasiteettikattoon asti) ja kasvattaa loppuräjähdystä
      if (
        well.clearProjectiles &&
        enemyProjs.length > 0 &&
        well.absorbedCount < well.maxAbsorbProjs
      ) {
        const eatSafeSq = (wr + 0.4 + 1e-6) * (wr + 0.4 + 1e-6);
        for (let pIdx = enemyProjs.length - 1; pIdx >= 0; pIdx--) {
          if (well.absorbedCount >= well.maxAbsorbProjs) break;
          const p = enemyProjs[pIdx];
          const pdx = p.x - wx;
          const pdy = p.y - wy;

          if (pdx * pdx + pdy * pdy <= eatSafeSq && Math.hypot(pdx, pdy) <= wr + 0.4) {
            particles?.spawnProjectileClear(p.x, p.y);
            enemyProjs.splice(pIdx, 1);
            well.absorbedCount += 1;
            well.absorbedBonus = Math.min(
              well.absorbDamageCap,
              well.absorbedBonus + well.absorbDamagePerProj
            );
            audio?.playShoot("abyssal_eat");
          }
        }
      }

      // Jatkuva veto & hidastus
      for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
        const enemy = enemies[eIdx];
        if (enemy.isSubmerged) continue;
        const maxR = wr + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const dx = enemy.x - wx;
        const dy = enemy.y - wy;
        const maxRSafe = maxR + 1e-6;
        if (dx * dx + dy * dy > maxRSafe * maxRSafe) continue;

        const dist = Math.hypot(dx, dy);
        if (dist <= maxR) {
          enemyManager.applySlow(enemy, well.slowFactor, 0.35);
          if (!enemy.isStationary && dist > 0.45) {
            const resist = Math.min(0.95, Math.max(enemy.knockbackResist || 0, enemy.pullResist || 0));
            const pullStep = well.pullStrength * (1 - resist) * dt;
            const move = Math.min(pullStep, dist - 0.35);
            enemy.x -= (dx / dist) * move;
            enemy.y -= (dy / dist) * move;
          }
        }
      }

      well.tickTimer -= dt;
      if (well.tickTimer <= 0) {
        well.tickTimer += well.tickInterval;
        for (let j = enemies.length - 1; j >= 0; j--) {
          const enemy = enemies[j];
          if (enemy.isSubmerged) continue;
          const maxR = wr + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
          const dx = enemy.x - wx;
          const dy = enemy.y - wy;
          const maxRSafe = maxR + 1e-6;
          if (dx * dx + dy * dy > maxRSafe * maxRSafe) continue;

          const dist = Math.hypot(dx, dy);
          if (dist <= maxR) {
            const len = Math.max(0.001, dist);
            this.applyHit(
              j,
              well.damage,
              -(dx / len) * well.knockback,
              -(dy / len) * well.knockback,
              well.impactStyle,
              well.powerScale,
              well.color,
              enemyManager,
              particles,
              audio,
              killedEnemies
            );
          }
        }
      }
    }
  }

  // ---------- 9. FORGE ANVIL / SAMPO MILL ----------
  updateForgeAnvil(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    const effective = this.getEffectiveWeapon("forge_anvil");
    const enemies = enemyManager.list;
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats, isEvolved, impactStyle, soundId } = effective;
      const castInterval = 1 / Math.max(0.06, (stats.castRate || 0.16) * rateMult);
      this.timers.forge_anvil += dt;

      if (this.timers.forge_anvil >= castInterval && enemies.length > 0) {
        this.timers.forge_anvil = 0;
        const nearest = this.findNearestEnemy(playerX, playerY, enemies, stats.range + 6);
        let ax = playerX + 2.4;
        let ay = playerY;
        if (nearest) {
          const dx = nearest.x - playerX;
          const dy = nearest.y - playerY;
          const len = Math.max(0.001, Math.hypot(dx, dy));
          ax = playerX + (dx / len) * 2.4;
          ay = playerY + (dy / len) * 2.4;
        }
        if (this.forgeAnvils.length >= stats.count) {
          this.forgeAnvils.shift();
        }
        const anvilLife = stats.speed * this.durationMultiplier;
        this.forgeAnvils.push({
          x: ax,
          y: ay,
          life: anvilLife,
          maxLife: anvilLife,
          fireTimer: 0.25,
          fireRate: stats.fireRate,
          range: stats.range,
          area: stats.area,
          damage: stats.damage,
          pierce: stats.pierce,
          boltSpeed: stats.boltSpeed || 28,
          empowerRadius: stats.empowerRadius || 6.5,
          stoked: false,
          isEvolved,
          reforgeId: effective.reforge?.id || null,
          absorbRadius: stats.absorbRadius || 0,
          pulseThreshold: stats.pulseThreshold || 6,
          pulseRadius: stats.pulseRadius || 8.5,
          pulseDamage: stats.pulseDamage || 145,
          bossHitCharge: stats.bossHitCharge || 0.25,
          pulseClearProjectiles: Boolean(stats.pulseClearProjectiles),
          compactStoke: Boolean(stats.compactStoke),
          bonusXpOnKill: stats.bonusXpOnKill || 0,
          charges: 0,
          knockback: stats.knockback,
          impactStyle,
          soundId,
          ch: stats.ch,
          boltCh: stats.boltCh || "◆",
          color: stats.color,
          secondaryColor: stats.secondaryColor || stats.color,
        });
        // Laskeutumistönäisy: luo hetkeksi hengähdystilan uuden alasimen ympärille
        const dropPushR = 4.0 * this.areaMultiplier;
        const dropPushMag = 3.4;
        for (let ei = 0; ei < enemies.length; ei++) {
          const enemy = enemies[ei];
          if (enemy.isStationary || enemy.isSubmerged) continue;
          const edx = enemy.x - ax;
          const edy = enemy.y - ay;
          const edist = Math.hypot(edx, edy);
          if (edist > dropPushR || edist < 0.001) continue;
          const resist = Math.min(0.95, enemy.knockbackResist || 0);
          const push = dropPushMag * (1 - resist) * (0.55 + 0.45 * (1 - edist / dropPushR));
          enemy.x += (edx / edist) * push;
          enemy.y += (edy / edist) * push;
        }
        particles?.spawnWeaponImpact(ax, ay, impactStyle, 1.35, stats.color);
        audio?.playShoot(soundId);
      }
    }

    for (let i = this.forgeAnvils.length - 1; i >= 0; i--) {
      const anvil = this.forgeAnvils[i];
      anvil.life -= dt;
      if (anvil.life <= 0) {
        this.forgeAnvils.splice(i, 1);
        continue;
      }

      const empR = anvil.empowerRadius * this.areaMultiplier;
      const pdx = playerX - anvil.x;
      const pdy = playerY - anvil.y;
      anvil.stoked = pdx * pdx + pdy * pdy <= (empR + 1e-6) * (empR + 1e-6) && Math.hypot(pdx, pdy) <= empR;

      const fireMult = rateMult * (anvil.stoked ? 1.5 : 1.0);
      const dmgMult = this.damageMultiplier * (anvil.stoked ? 1.35 : 1.0);
      const fireInterval = 1 / Math.max(0.2, anvil.fireRate * fireMult);

      anvil.fireTimer -= dt;
      if (anvil.fireTimer <= 0 && enemies.length > 0) {
        const target = this.findNearestEnemy(anvil.x, anvil.y, enemies, anvil.range);
        if (target) {
          anvil.fireTimer = fireInterval;
          const dx = target.x - anvil.x;
          const dy = target.y - anvil.y;
          const len = Math.max(0.001, Math.hypot(dx, dy));
          const dirX = dx / len;
          const dirY = dy / len;
          const spd = anvil.boltSpeed * this.velocityMultiplier;
          if (this.anvilBolts.length >= 40) {
            this.anvilBolts.shift();
          }
          this.anvilBolts.push({
            x: anvil.x,
            y: anvil.y,
            dirX,
            dirY,
            vx: dirX * spd,
            vy: dirY * spd,
            traveled: 0,
            maxRange: anvil.range + 2,
            damage: anvil.damage * dmgMult,
            area: anvil.area * this.areaMultiplier,
            splashRadius: anvil.area >= 2.0 ? anvil.area * this.areaMultiplier : 0,
            pierceLeft: anvil.pierce,
            knockback: anvil.knockback,
            impactStyle: anvil.impactStyle,
            bonusXpOnKill: anvil.bonusXpOnKill,
            sourceAnvil: anvil,

            hitIds: new Set(),
            ch: anvil.boltCh,
            color: anvil.stoked ? PALETTE.goldBright : anvil.color,
          });
          audio?.playShoot(
            anvil.isEvolved
              ? "sampo_strike"
              : anvil.stoked
                ? "forge_strike_stoked"
                : "forge_strike"
          );
        }
      }
    }

    // Alasimen vasarapultit
    for (let i = this.anvilBolts.length - 1; i >= 0; i--) {
      const b = this.anvilBolts[i];
      const stepX = b.vx * dt;
      const stepY = b.vy * dt;
      b.x += stepX;
      b.y += stepY;
      b.traveled += Math.hypot(stepX, stepY);

      if (b.traveled >= b.maxRange) {
        this.anvilBolts.splice(i, 1);
        continue;
      }


      let spent = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        if (j >= enemies.length) {
          j = enemies.length;
          continue;
        }
        const enemy = enemies[j];
        if (!enemy || enemy.isSubmerged || b.hitIds.has(enemy.id)) continue;

        const maxR = Math.min(1.6, b.area) + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const dx = enemy.x - b.x;
        const dy = enemy.y - b.y;
        const maxRSafe = maxR + 1e-6;
        if (dx * dx + dy * dy > maxRSafe * maxRSafe) continue;

        if (Math.hypot(dx, dy) <= maxR) {
          b.hitIds.add(enemy.id);
          const hitX = enemy.x;
          const hitY = enemy.y;
          const wasBoss = Boolean(enemy.isBoss);

          this.applyHit(
            j,
            b.damage,
            b.dirX * b.knockback,
            b.dirY * b.knockback,
            b.impactStyle,
            b.damage / 14,
            b.color,
            enemyManager,
            particles,
            audio,
            killedEnemies,
            b.bonusXpOnKill > 0 ? { bonusXpOnKill: b.bonusXpOnKill } : null
          );

          if (wasBoss && b.sourceAnvil?.isEvolved) {
            b.sourceAnvil.charges += b.sourceAnvil.bossHitCharge || 0.25;
          }

          // Lv 5 & Sampo Mill: kipinäräjähdys osumakohtaan
          if (b.splashRadius > 0) {
            const sr = b.splashRadius;
            const splashDmg = b.damage * 0.55;
            for (let sIdx = enemies.length - 1; sIdx >= 0; sIdx--) {
              if (sIdx >= enemies.length) {
                sIdx = enemies.length;
                continue;
              }
              const other = enemies[sIdx];
              if (!other || other.isSubmerged || b.hitIds.has(other.id)) continue;
              const sMaxR = sr + Math.max(0, (other.hitRadius || 0.55) - 0.55);
              const sdx = other.x - hitX;
              const sdy = other.y - hitY;
              const sSafe = sMaxR + 1e-6;
              if (sdx * sdx + sdy * sdy > sSafe * sSafe) continue;
              const sdist = Math.hypot(sdx, sdy);
              if (sdist <= sMaxR) {
                b.hitIds.add(other.id);
                const slen = Math.max(0.001, sdist);
                this.applyHit(
                  sIdx,
                  splashDmg,
                  (sdx / slen) * b.knockback * 0.6,
                  (sdy / slen) * b.knockback * 0.6,
                  b.impactStyle,
                  b.damage / 20,
                  b.color,
                  enemyManager,
                  particles,
                  audio,
                  killedEnemies,
                  b.bonusXpOnKill > 0 ? { bonusXpOnKill: b.bonusXpOnKill } : null
                );
              }
            }
          }

          if (b.pierceLeft > 0) {
            b.pierceLeft -= 1;
          } else {
            spent = true;
            break;
          }
        }
      }

      if (spent) {
        this.anvilBolts.splice(i, 1);
      }
    }
  }

  absorbSampoKills(killedEnemies, audio) {
    if (this.forgeAnvils.length === 0) return;

    for (let aIdx = 0; aIdx < this.forgeAnvils.length; aIdx++) {
      const anvil = this.forgeAnvils[aIdx];
      if (!anvil.isEvolved) continue;

      if (killedEnemies.length > 0 && anvil.absorbRadius > 0) {
        const ar = anvil.absorbRadius * this.areaMultiplier;
        const arSafeSq = (ar + 1e-6) * (ar + 1e-6);
        for (let k = 0; k < killedEnemies.length; k++) {
          const dead = killedEnemies[k];
          const dx = dead.x - anvil.x;
          const dy = dead.y - anvil.y;
          if (dx * dx + dy * dy <= arSafeSq && Math.hypot(dx, dy) <= ar) {
            anvil.charges += 1;
          }
        }
      }

      if (anvil.charges >= anvil.pulseThreshold) {
        anvil.charges -= anvil.pulseThreshold;
        this.spawnExpandedRing({
          x: anvil.x,
          y: anvil.y,
          maxRadius: anvil.pulseRadius * this.areaMultiplier,
          speed: 22,
          damage: anvil.pulseDamage * this.damageMultiplier,
          knockback: 3.6,
          impactStyle: anvil.impactStyle,
          clearProjectiles: Boolean(anvil.pulseClearProjectiles),
          bonusXpOnKill: anvil.bonusXpOnKill,
          ch: "▓",
          color: PALETTE.goldBright,
          innerCh: "░",

          innerColor: PALETTE.gold,
          bgColor: "#2b1f05",
        });
        const pulseSfx =
          anvil.reforgeId === "sampo_mill_monolith"
            ? "sampo_mill_monolith_pulse"
            : anvil.reforgeId === "sampo_mill_tithe"
              ? "sampo_mill_tithe_pulse"
              : "sampo_pulse";
        audio?.playShoot(pulseSfx);
      }
    }
  }

  updateSampoWaves(dt, enemyManager, particles, audio, killedEnemies) {
    const enemies = enemyManager.list;
    const enemyProjs = enemyManager.projectiles;

    for (let i = this.sampoWaves.length - 1; i >= 0; i--) {
      const wave = this.sampoWaves[i];
      wave.radius += wave.speed * dt;
      const wx = wave.x;
      const wy = wave.y;
      const wr = wave.radius;
      const wt = wave.thickness;

      if (wave.clearProjectiles && enemyProjs.length > 0 && wave.projClearsLeft > 0) {
        const clearTol = Math.min(1.65, wt) + 0.35;
        const maxClearR = wr + clearTol + 1e-6;
        const minClearR = Math.max(0, wr - clearTol - 1e-6);
        const maxClearSq = maxClearR * maxClearR;
        const minClearSq = minClearR * minClearR;
        for (let pIdx = enemyProjs.length - 1; pIdx >= 0; pIdx--) {
          if (wave.projClearsLeft <= 0) break;
          const p = enemyProjs[pIdx];
          const pdx = p.x - wx;
          const pdy = p.y - wy;
          const pDistSq = pdx * pdx + pdy * pdy;
          if (pDistSq > maxClearSq || pDistSq < minClearSq) continue;
          if (Math.abs(Math.hypot(pdx, pdy) - wr) <= clearTol) {
            particles?.spawnProjectileClear(p.x, p.y);
            enemyProjs.splice(pIdx, 1);
            wave.projClearsLeft -= 1;
          }
        }
      }

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (enemy.isSubmerged || wave.hitIds.has(enemy.id)) continue;

        const tol = wt + Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        const maxR = wr + tol + 1e-6;
        const minR = Math.max(0, wr - tol - 1e-6);
        const dx = enemy.x - wx;
        const dy = enemy.y - wy;
        const distSq = dx * dx + dy * dy;
        if (distSq > maxR * maxR || distSq < minR * minR) continue;

        const dist = Math.hypot(dx, dy);
        if (Math.abs(dist - wr) <= tol) {
          wave.hitIds.add(enemy.id);
          const len = Math.max(0.001, dist);
          this.applyHit(
            j,
            wave.damage,
            (dx / len) * wave.knockback,
            (dy / len) * wave.knockback,
            wave.impactStyle,
            wave.damage / 14,
            wave.color,
            enemyManager,
            particles,
            audio,
            killedEnemies,
            wave.bonusXpOnKill > 0 ? { bonusXpOnKill: wave.bonusXpOnKill } : null
          );
        }
      }

      if (wr >= wave.maxRadius) {
        this.sampoWaves.splice(i, 1);
      }
    }
  }


  // ---------- 10. SOUL TETHER / CHOIR OF TUONI ----------
  addTetherPulse(x1, y1, x2, y2, color, secondaryColor, ch = "~", life = 0.2) {
    if (this.tetherPulses.length >= 20) {
      this.tetherPulses.shift();
    }
    this.tetherPulses.push({
      x1,
      y1,
      x2,
      y2,
      color,
      secondaryColor,
      ch,
      life,
      maxLife: life,
    });
  }

  updateSoulTether(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies) {
    for (let i = this.tetherPulses.length - 1; i >= 0; i--) {
      this.tetherPulses[i].life -= dt;
      if (this.tetherPulses[i].life <= 0) {
        this.tetherPulses.splice(i, 1);
      }
    }

    const effective = this.getEffectiveWeapon("soul_tether");
    const enemies = enemyManager.list;
    const rateMult = this.getEffectiveFireRateMult();

    if (effective) {
      const { stats, isEvolved, impactStyle, soundId } = effective;
      this.timers.soul_tether += dt;
      const interval = 1 / Math.max(0.1, stats.fireRate * rateMult);


      if (this.timers.soul_tether >= interval && enemies.length > 0) {
        const alreadyLinked = this._tetherAlreadyLinked;
        alreadyLinked.clear();
        for (let g = 0; g < this.tetherGroups.length; g++) {
          for (const id of this.tetherGroups[g].ids) alreadyLinked.add(id);
        }

        const first = this.findNearestEnemy(playerX, playerY, enemies, stats.range, alreadyLinked);
        if (!first) {
          const existing = this.findNearestEnemy(playerX, playerY, enemies, stats.range);
          if (existing) {
            this.timers.soul_tether = 0;
            for (let g = 0; g < this.tetherGroups.length; g++) {
              if (this.tetherGroups[g].ids.has(existing.id)) {
                this.tetherGroups[g].life = this.tetherGroups[g].maxLife;
                break;
              }
            }
          }
        }
        if (first) {
          this.timers.soul_tether = 0;
          const hopRange = stats.area * this.areaMultiplier;
          const groupIds = new Set([first.id]);
          const excludedIds = this._tetherExcludedIds;
          excludedIds.clear();
          for (const id of alreadyLinked) excludedIds.add(id);
          excludedIds.add(first.id);
          const boundList = [first];
          let current = first;

          for (let c = 1; c < stats.count; c++) {
            const next = this.findNearestEnemy(current.x, current.y, enemies, hopRange, excludedIds);
            if (!next) break;
            groupIds.add(next.id);
            excludedIds.add(next.id);
            boundList.push(next);
            current = next;
          }

          if (this.tetherGroups.length >= (stats.maxGroups || 2)) {
            this.tetherGroups.shift();
          }
          const groupLife = stats.speed * this.durationMultiplier;
          this.tetherGroups.push({
            ids: groupIds,
            nodes: [],
            life: groupLife,
            maxLife: groupLife,
            tickTimer: 0.12,
            tickInterval: stats.tickInterval || 0.65,
            damage: stats.damage * this.damageMultiplier,
            shareRatio: stats.shareRatio || 0.4,
            knockback: stats.knockback || 0.4,
            impactStyle,
            isEvolved,
            overkillHopRange: stats.overkillHopRange || 9.5,
            overkillFloorDamage: stats.overkillFloorDamage || 55,
            overkillBlastRadius: (stats.overkillBlastRadius || 0) * this.areaMultiplier,
            overkillMaxPasses: stats.overkillMaxPasses || 2,
            compressedCord: Boolean(stats.compressedCord),
            ch: stats.ch,
            linkCh: stats.linkCh || "─",
            color: stats.color,
            secondaryColor: stats.secondaryColor || stats.color,
          });

          // Välitön visuaalinen sidontavälähdys uuden sieluketjun vihollisten välille
          for (let b = 0; b < boundList.length; b++) {
            const node = boundList[b];
            particles?.spawnPattern("cross_star", node.x, node.y, isEvolved ? "solar_gold" : "sakura_spark", {
              scale: 0.72,
              arms: 4,
              perArm: 1,
              prio: 5,
            });
            if (b > 0) {
              const prev = boundList[b - 1];
              this.addTetherPulse(
                prev.x,
                prev.y,
                node.x,
                node.y,
                isEvolved ? PALETTE.goldBright : PALETTE.weaponElectric,
                stats.color,
                isEvolved ? "═" : "~",
                0.24
              );
            }
          }
          audio?.playShoot(soundId);
        }
      }
    }

    if (this.tetherGroups.length === 0) return;

    const enemyById = this._enemyById;
    enemyById.clear();
    for (let i = 0; i < enemies.length; i++) {
      enemyById.set(enemies[i].id, enemies[i]);
    }

    for (let g = this.tetherGroups.length - 1; g >= 0; g--) {
      const group = this.tetherGroups[g];
      group.life -= dt;
      const nodes = group.nodes;
      let nodeCount = 0;

      for (const id of group.ids) {
        const e = enemyById.get(id);
        if (e) {
          if (nodeCount < nodes.length) {
            const node = nodes[nodeCount];
            node.id = e.id;
            node.x = e.x;
            node.y = e.y;
            node.size = e.size || 1;
          } else {
            nodes.push({ id: e.id, x: e.x, y: e.y, size: e.size || 1 });
          }
          nodeCount += 1;
        } else {
          group.ids.delete(id);
        }
      }
      nodes.length = nodeCount;

      if (group.life <= 0 || nodeCount === 0) {
        this.tetherGroups.splice(g, 1);
        continue;
      }

      group.tickTimer -= dt;
      if (group.tickTimer <= 0) {
        group.tickTimer += group.tickInterval;
        const targetIds = this._tetherTargetIds;
        targetIds.length = 0;
        for (const id of group.ids) targetIds.push(id);
        for (let t = 0; t < targetIds.length; t++) {
          const tid = targetIds[t];
          let idx = -1;
          for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
            if (enemies[eIdx].id === tid) {
              idx = eIdx;
              break;
            }
          }

          if (idx === -1) continue;
          let kbX = 0;
          let kbY = 0;
          if (group.knockback > 0) {
            const te = enemies[idx];
            const kdx = te.x - playerX;
            const kdy = te.y - playerY;
            const klen = Math.max(0.001, Math.hypot(kdx, kdy));
            kbX = (kdx / klen) * group.knockback;
            kbY = (kdy / klen) * group.knockback;
          }
          this.applyHit(
            idx,
            group.damage,
            kbX,
            kbY,
            group.impactStyle,
            group.damage / 15,
            group.color,
            enemyManager,
            particles,
            audio,
            killedEnemies,
            { isSharedEcho: true }
          );
        }
      }
    }
  }

  flushTetherEffects(enemyManager, particles, audio, killedEnemies) {
    if (
      this.tetherGroups.length === 0 ||
      (this._pendingTetherShares.length === 0 && this._pendingOverkillHops.length === 0)
    ) {
      this._pendingTetherShares.length = 0;
      this._pendingOverkillHops.length = 0;
      return;
    }

    const enemies = enemyManager.list;

    // 1. Vahingon jakaminen saman sieluketjun sisällä (max 1 kierros, ei rekursiota)
    const shares = this._pendingTetherShares.splice(0, this._pendingTetherShares.length);
    for (let s = 0; s < shares.length; s++) {
      const ev = shares[s];
      for (let g = 0; g < this.tetherGroups.length; g++) {
        const group = this.tetherGroups[g];
        if (!group.ids.has(ev.sourceId)) continue;
        const echoDmg = ev.damage * group.shareRatio;
        if (echoDmg < 1) continue;

        for (const peerId of group.ids) {
          if (peerId === ev.sourceId) continue;
          let idx = -1;
          for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
            if (enemies[eIdx].id === peerId) {
              idx = eIdx;
              break;
            }
          }

          if (idx === -1) continue;
          const peer = enemies[idx];
          this.addTetherPulse(
            ev.hitX,
            ev.hitY,
            peer.x,
            peer.y,
            group.isEvolved ? PALETTE.goldBright : PALETTE.weaponElectric,
            group.color,
            group.isEvolved ? "═" : "~",
            0.18
          );
          this.applyHit(
            idx,
            echoDmg,
            0,
            0,
            group.impactStyle,
            echoDmg / 18,
            group.secondaryColor,
            enemyManager,
            particles,
            audio,
            killedEnemies,
            { isSharedEcho: true }
          );
          audio?.playShoot("soul_echo");
        }
      }
    }

    // 2. Choir of Tuoni / Dirge Cascade: overkill-hyppy uuteen viholliseen
    let maxPasses = 2;
    for (let g = 0; g < this.tetherGroups.length; g++) {
      if ((this.tetherGroups[g].overkillMaxPasses || 2) > maxPasses) {
        maxPasses = this.tetherGroups[g].overkillMaxPasses;
      }
    }

    for (let pass = 0; pass < maxPasses && this._pendingOverkillHops.length > 0; pass++) {
      const hops = this._pendingOverkillHops.splice(0, this._pendingOverkillHops.length);
      for (let h = 0; h < hops.length; h++) {
        const hop = hops[h];
        for (let g = 0; g < this.tetherGroups.length; g++) {
          const group = this.tetherGroups[g];
          if (!group.isEvolved || !group.ids.has(hop.killedId)) continue;
          if (pass >= (group.overkillMaxPasses || 2)) continue;

          group.ids.delete(hop.killedId);
          const hopRange = group.overkillHopRange * this.areaMultiplier;
          const next = this.findNearestEnemy(hop.hitX, hop.hitY, enemies, hopRange, group.ids);
          if (!next) continue;

          const nx = next.x;
          const ny = next.y;
          const nextId = next.id;
          group.ids.add(nextId);
          group.life = Math.min(group.maxLife, group.life + 0.8);
          group.nodes.push({ id: nextId, x: nx, y: ny, size: next.size || 1 });
          audio?.playShoot("tuoni_hop");

          if (group.compressedCord) {
            this.addTetherPulse(hop.hitX, hop.hitY, nx, ny, PALETTE.goldBright, group.secondaryColor, "═", 0.18);
          } else {
            this.lightningArcs.push({
              segments: this.buildLightningSegment(hop.hitX, hop.hitY, nx, ny, {
                arcCh: "═",
                color: PALETTE.goldBright,
                secondaryColor: PALETTE.weaponPlasma,
                thick: false,
              }),
              nodes: [{ x: nx, y: ny, ch: "Ψ", color: PALETTE.goldBright }],
              secondaryColor: PALETTE.weaponPlasma,
              life: 0.2,
              maxLife: 0.2,
            });
          }

          const hopDmg = Math.max(
            group.overkillFloorDamage * this.damageMultiplier,
            hop.overkill
          );
          const stopHop = pass >= (group.overkillMaxPasses || 2) - 1;
          let idx = -1;
          for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
            if (enemies[eIdx].id === nextId) {
              idx = eIdx;
              break;
            }
          }
          if (idx !== -1) {
            this.applyHit(
              idx,
              hopDmg,
              0,
              0,
              group.impactStyle,
              hopDmg / 14,
              PALETTE.goldBright,
              enemyManager,
              particles,
              audio,
              killedEnemies,
              { isSharedEcho: true, noOverkillHop: stopHop }
            );
          }

          if (group.overkillBlastRadius > 0) {
            const br = group.overkillBlastRadius;
            const blastDmg = hopDmg * 0.6;
            audio?.playShoot("choir_of_tuoni_reaper_blast");
            for (let bIdx = enemies.length - 1; bIdx >= 0; bIdx--) {
              const other = enemies[bIdx];
              if (!other || other.id === nextId) continue;
              const maxR = br + Math.max(0, (other.hitRadius || 0.55) - 0.55);
              const bdx = other.x - nx;
              const bdy = other.y - ny;
              const bSafe = maxR + 1e-6;
              if (bdx * bdx + bdy * bdy > bSafe * bSafe) continue;
              if (Math.hypot(bdx, bdy) <= maxR) {
                this.applyHit(
                  bIdx,
                  blastDmg,
                  0,
                  0,
                  group.impactStyle,
                  blastDmg / 18,
                  group.secondaryColor,
                  enemyManager,
                  particles,
                  audio,
                  killedEnemies,
                  { isSharedEcho: true, noOverkillHop: true }
                );
              }
            }
          }
        }
      }
    }

    this._pendingTetherShares.length = 0;
    this._pendingOverkillHops.length = 0;
  }

  // ---------- v1.6b: ECHO MIRROR (◈) KLOONIN TULITUS & SILUETTI ----------
  getEchoMirrorCandidate() {
    const priority = ["pulse", "lance", "lightning", "forge_anvil", "shockwave"];
    let best = null;
    let bestScore = -1;

    for (let i = 0; i < priority.length; i++) {
      const wId = priority[i];
      const effective = this.getEffectiveWeapon(wId);
      if (!effective) continue;
      const score = effective.isReforged ? 12 : effective.isEvolved ? 10 : (this.levels[wId] || 0);
      if (score > bestScore) {
        bestScore = score;
        best = {
          weaponId: wId,
          effective,
          name: effective.isReforged
            ? effective.reforge.name
            : effective.isEvolved
              ? effective.evo.name
              : WEAPONS[wId].name,
        };
      }
    }
    return best;
  }

  fireEchoMirrorShot(echoX, echoY, candidate, enemyManager, particles, audio, killedEnemies, damageScale = 0.75) {
    if (!candidate) return false;
    const { weaponId, effective } = candidate;
    const { stats, impactStyle } = effective;
    const enemies = enemyManager.list;
    if (enemies.length === 0) return false;

    const frostBright = "#e0f2fe";
    const frostMid = "#38bdf8";

    if (weaponId === "pulse") {
      const target = this.findNearestEnemy(echoX, echoY, enemies, stats.range + 6);
      if (!target) return false;
      const dx = target.x - echoX;
      const dy = target.y - echoY;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.001) return false;

      const baseAngle = Math.atan2(dy, dx);
      const count = Math.min(2, Math.max(1, stats.count || 1));
      const spreadStep = 0.16;
      const tailLen = Math.max(1, stats.tailLength || 1);
      const projSpeed = stats.speed * this.velocityMultiplier;

      for (let k = 0; k < count; k++) {
        const offset = (k - (count - 1) / 2) * spreadStep;
        const angle = baseAngle + offset;
        const dirX = Math.cos(angle);
        const dirY = Math.sin(angle);
        this.projectiles.push({
          x: echoX,
          y: echoY,
          dirX,
          dirY,
          vx: dirX * projSpeed,
          vy: dirY * projSpeed,
          traveled: 0,
          maxRange: stats.range,
          damage: stats.damage * this.damageMultiplier * damageScale,
          area: stats.area * this.areaMultiplier,
          pierceLeft: stats.pierce,
          knockback: stats.knockback * 0.85,
          impactStyle,
          hitIds: new Set(),
          hadHit: false,
          powerScale: (stats.damage * damageScale) / 12,
          ch: stats.ch,
          color: frostBright,
          tailCh: "·",
          tailColor: frostMid,
          tailLength: tailLen,
          auraCh: null,
          auraColor: null,
          histX: new Float32Array(tailLen),
          histY: new Float32Array(tailLen),
          histCount: 0,
          histHead: 0,
        });
      }
      audio?.playEchoMirrorShot();
      return true;
    }

    if (weaponId === "lance") {
      const beamRange = stats.range * (1 + (this.areaMultiplier - 1) * 0.5);
      const target = this.findNearestEnemy(echoX, echoY, enemies, beamRange + 4);
      if (!target) return false;
      const dx = target.x - echoX;
      const dy = target.y - echoY;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.001) return false;

      const dirX = dx / dist;
      const dirY = dy / dist;
      const perpX = -dirY;
      const perpY = dirX;
      const beamHalfWidth = stats.area * this.areaMultiplier * 0.9;
      const damage = stats.damage * this.damageMultiplier * damageScale;
      const powerScale = (stats.damage * damageScale) / 15;

      const hits = [];
      for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
        const enemy = enemies[eIdx];
        if (enemy.isSubmerged) continue;
        const rx = enemy.x - echoX;
        const ry = enemy.y - echoY;
        const along = rx * dirX + ry * dirY;
        if (along < 0.3 || along > beamRange) continue;
        const perpDist = Math.abs(rx * perpX + ry * perpY);
        const extraR = Math.max(0, (enemy.hitRadius || 0.55) - 0.55);
        if (perpDist <= beamHalfWidth + extraR) {
          hits.push({ id: enemy.id, along });
        }
      }
      hits.sort((a, b) => a.along - b.along);
      const infinitePierce = (stats.pierce || 1) >= 99;
      const maxHits = Math.max(1, stats.pierce || 1);
      const selected = infinitePierce ? hits : hits.slice(0, maxHits);

      for (let h = 0; h < selected.length; h++) {
        const hitId = selected[h].id;
        let idx = -1;
        for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
          if (enemies[eIdx].id === hitId) {
            idx = eIdx;
            break;
          }
        }
        if (idx === -1) continue;
        this.applyHit(
          idx,
          damage,
          dirX * stats.knockback * 0.85,
          dirY * stats.knockback * 0.85,
          impactStyle,
          powerScale,
          frostBright,
          enemyManager,
          particles,
          audio,
          killedEnemies
        );
      }

      const cells = [];
      const steps = Math.max(3, Math.ceil(beamRange * 1.1));
      for (let s = 1; s <= steps; s++) {
        const t = (s / steps) * beamRange;
        cells.push({
          x: echoX + dirX * t,
          y: echoY + dirY * t,
          ch: this.pickLanceChar(dirX, dirY, stats, s),
          color: frostBright,
          prio: 7,
        });
      }
      this.lanceBeams.push({
        cells,
        secondaryColor: frostMid,
        life: stats.speed,
        maxLife: stats.speed,
      });
      audio?.playEchoMirrorShot();
      return true;
    }

    if (weaponId === "lightning") {
      const first = this.findNearestEnemy(echoX, echoY, enemies, stats.range);
      if (!first) return false;
      const hopRange = stats.area * this.areaMultiplier;
      const maxTargets = Math.min(4, Math.max(2, stats.count || 3));
      const chosen = [first];
      const visited = new Set([first.id]);
      let current = first;
      for (let hop = 1; hop < maxTargets; hop++) {
        const next = this.findNearestEnemy(current.x, current.y, enemies, hopRange, visited);
        if (!next) break;
        chosen.push(next);
        visited.add(next.id);
        current = next;
      }

      const echoArcStats = {
        arcCh: stats.arcCh || "~",
        color: frostBright,
        secondaryColor: frostMid,
        thick: false,
      };
      const segments = [];
      const nodes = [];
      let prevX = echoX;
      let prevY = echoY;
      for (let c = 0; c < chosen.length; c++) {
        const t = chosen[c];
        segments.push(...this.buildLightningSegment(prevX, prevY, t.x, t.y, echoArcStats));
        nodes.push({ x: t.x, y: t.y, ch: stats.ch || "×", color: frostBright });
        prevX = t.x;
        prevY = t.y;
      }
      this.lightningArcs.push({
        segments,
        nodes,
        secondaryColor: frostMid,
        life: stats.speed || 0.22,
        maxLife: stats.speed || 0.22,
      });

      const damage = stats.damage * this.damageMultiplier * damageScale;
      const powerScale = (stats.damage * damageScale) / 14;
      for (let c = 0; c < chosen.length; c++) {
        const targetId = chosen[c].id;
        let idx = -1;
        for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
          if (enemies[eIdx].id === targetId) {
            idx = eIdx;
            break;
          }
        }
        if (idx === -1) continue;
        const e = enemies[idx];
        const dx = e.x - echoX;
        const dy = e.y - echoY;
        const len = Math.max(0.001, Math.hypot(dx, dy));
        this.applyHit(
          idx,
          damage,
          (dx / len) * stats.knockback * 0.85,
          (dy / len) * stats.knockback * 0.85,
          impactStyle,
          powerScale,
          frostBright,
          enemyManager,
          particles,
          audio,
          killedEnemies
        );
      }
      audio?.playEchoMirrorShot();
      return true;
    }

    if (weaponId === "forge_anvil") {
      const target = this.findNearestEnemy(echoX, echoY, enemies, stats.range + 4);
      if (!target) return false;
      const dx = target.x - echoX;
      const dy = target.y - echoY;
      const len = Math.max(0.001, Math.hypot(dx, dy));
      const dirX = dx / len;
      const dirY = dy / len;
      const spd = (stats.boltSpeed || 28) * this.velocityMultiplier;
      if (this.anvilBolts.length >= 40) {
        this.anvilBolts.shift();
      }
      this.anvilBolts.push({
        x: echoX,
        y: echoY,
        dirX,
        dirY,
        vx: dirX * spd,
        vy: dirY * spd,
        traveled: 0,
        maxRange: stats.range + 2,
        damage: stats.damage * this.damageMultiplier * damageScale,
        area: stats.area * this.areaMultiplier,
        splashRadius: stats.area >= 2.0 ? stats.area * this.areaMultiplier * 0.8 : 0,
        pierceLeft: stats.pierce || 2,
        knockback: stats.knockback * 0.85,
        impactStyle,
        bonusXpOnKill: 0,
        sourceAnvil: null,
        hitIds: new Set(),
        ch: stats.boltCh || "◆",
        color: frostBright,
      });
      audio?.playEchoMirrorShot();
      return true;
    }

    if (weaponId === "shockwave") {
      const detectRange = stats.range * this.areaMultiplier * 0.85 + 4;
      const target = this.findNearestEnemy(echoX, echoY, enemies, detectRange);
      if (!target) return false;
      this.shockwaves.push({
        x: echoX,
        y: echoY,
        radius: 1.0,
        maxRadius: stats.range * this.areaMultiplier * 0.78,
        speed: stats.speed,
        thickness: stats.area * this.areaMultiplier,
        damage: stats.damage * this.damageMultiplier * damageScale,
        knockback: stats.knockback * 0.85,
        powerScale: (stats.damage * damageScale) / 12,
        impactStyle,
        clearProjectiles: false,
        hitIds: new Set(),
        hadHit: false,
        ch: "◌",
        color: frostBright,
        innerCh: "·",
        innerColor: frostMid,
      });
      audio?.playEchoMirrorShot();
      return true;
    }

    return false;
  }

  updateEchoMirror(dt, echoState, enemyManager, particles, audio, cfg = null) {
    const killedEnemies = this._echoKilledEnemies;
    killedEnemies.length = 0;
    if (!echoState || echoState.timer <= 0) return killedEnemies;

    const candidate = this.getEchoMirrorCandidate();
    if (!candidate) return killedEnemies;
    echoState.weaponName = candidate.name;

    const rateMult = this.getEffectiveFireRateMult() * (cfg?.fireRateMult || 0.85);
    const rawInterval = 1 / Math.max(0.2, (candidate.effective.stats.fireRate || 1.2) * rateMult);
    const interval = Math.max(0.26, Math.min(1.35, rawInterval));

    echoState.fireTimer = (echoState.fireTimer || 0) + dt;
    if (echoState.fireTimer >= interval && enemyManager.list.length > 0) {
      const fired = this.fireEchoMirrorShot(
        echoState.x,
        echoState.y,
        candidate,
        enemyManager,
        particles,
        audio,
        killedEnemies,
        cfg?.damageMult || 0.75
      );
      if (fired) {
        echoState.fireTimer = 0;
      }
    }

    if (this._pendingTetherShares.length > 0 || this._pendingOverkillHops.length > 0) {
      this.flushTetherEffects(enemyManager, particles, audio, killedEnemies);
    }
    if (killedEnemies.length > 0) {
      this.absorbSampoKills(killedEnemies, audio);
    }
    return killedEnemies;
  }

  drawEchoMirror(grid, camX, camY, echoState) {
    if (!echoState || echoState.timer <= 0) return;

    const cols = grid.cols;
    const rows = grid.rows;
    const centerX = Math.floor(cols / 2);
    const centerY = Math.floor(rows / 2);
    const sx = centerX + (echoState.x - camX);
    const sy = centerY + (echoState.y - camY);
    if (sx < -2 || sx >= cols + 2 || sy < -2 || sy >= rows + 2) return;

    // Viimeisen 2 s aikana hillitty vilkkuva varoitus kaiun haihtumisesta
    if (echoState.timer < 2.0 && Math.floor(this.animTime * 12) % 2 === 0) return;

    const pulse = Math.floor(this.animTime * 5) % 2 === 0;
    const coreColor = pulse ? "#e0f2fe" : "#38bdf8";
    const flankColor = pulse ? "#38bdf8" : "#0369a1";

    // Pelaajaturvallinen frost_prism-siluetti (ontto ◇ + kevyet ‹/›-kaikusulkeet, prio 7 < @ prio 10)
    grid.setCell(sx - 1, sy, pulse ? "‹" : "·", flankColor, 4);
    grid.setCell(sx + 1, sy, pulse ? "›" : "·", flankColor, 4);
    if (!pulse) {
      grid.setCell(sx, sy - 1, "·", coreColor, 3);
      grid.setCell(sx, sy + 1, "·", coreColor, 3);
    }
    grid.setCell(sx, sy, "◇", coreColor, 7, "#092036", pulse);
  }

  // ---------- PÄÄPÄIVITYS & PIIRTO ----------
  update(dt, playerX, playerY, enemyManager, particles, audio) {
    this.animTime += dt;
    if (this.prevPlayerX !== null && dt > 0.0001) {
      const instSpeed =
        Math.hypot(playerX - this.prevPlayerX, playerY - this.prevPlayerY) / dt;
      this.playerMoveSpeed =
        this.playerMoveSpeed * 0.72 + Math.min(20, instSpeed) * 0.28;
    }
    this.prevPlayerX = playerX;
    this.prevPlayerY = playerY;

    const killedEnemies = this._killedEnemies;
    killedEnemies.length = 0;

    this.updatePulse(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateOrbit(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateLightning(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateShockwave(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateLance(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateAcid(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);

    this.updateKantele(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateMireWell(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateForgeAnvil(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.updateSoulTether(dt, playerX, playerY, enemyManager, particles, audio, killedEnemies);
    this.flushTetherEffects(enemyManager, particles, audio, killedEnemies);
    this.updateSampoWaves(dt, enemyManager, particles, audio, killedEnemies);
    this.absorbSampoKills(killedEnemies, audio);

    return killedEnemies;
  }

  exportState() {
    const projectiles = this.projectiles.map((b) => {
      const { hitIds, histX, histY, ...rest } = b;
      return {
        ...rest,
        hitIds: Array.from(hitIds || []),
      };
    });

    const shockwaves = this.shockwaves.map((w) => {
      const { hitIds, ...rest } = w;
      return {
        ...rest,
        hitIds: Array.from(hitIds || []),
      };
    });

    const pendingWaves = this.pendingWaves.map((pw) => ({
      delay: pw.delay,
    }));

    const anvilBolts = this.anvilBolts.map((b) => {
      const { hitIds, sourceAnvil, ...rest } = b;
      const sourceAnvilIndex = sourceAnvil ? this.forgeAnvils.indexOf(sourceAnvil) : -1;
      return {
        ...rest,
        sourceAnvilIndex,
        hitIds: Array.from(hitIds || []),
      };
    });

    const sampoWaves = this.sampoWaves.map((w) => {
      const { hitIds, ...rest } = w;
      return {
        ...rest,
        hitIds: Array.from(hitIds || []),
      };
    });

    const tetherGroups = this.tetherGroups.map((g) => {
      const { ids, nodes, ...rest } = g;
      return {
        ...rest,
        ids: Array.from(ids || []),
        nodes: Array.isArray(nodes) ? nodes.map((n) => ({ ...n })) : [],
      };
    });

    return {
      timers: { ...this.timers },
      orbitAngle: this.orbitAngle,
      orbitRevAccum: this.orbitRevAccum || 0,
      orbitHitCooldowns: Array.from(this.orbitHitCooldowns.entries()),
      orbitClearCooldowns: Array.from(this.orbitClearCooldowns),
      orbitRespawn: Array.from(this.orbitRespawn),
      orbitCharges: Array.from(this.orbitCharges),
      orbitSlotHitCd: Array.from(this.orbitSlotHitCd),
      kills: this.kills,
      animTime: this.animTime,
      projectiles,
      shockwaves,
      pendingWaves,
      acidPools: this.acidPools.map((p) => ({ ...p })),
      kanteleAnchors: this.kanteleAnchors.map((a) => ({ ...a })),
      kanteleHitCooldowns: Array.from(this.kanteleHitCooldowns.entries()),
      kanteleTriangleTimer: this.kanteleTriangleTimer || 0,
      prevPlayerX: this.prevPlayerX,
      prevPlayerY: this.prevPlayerY,
      playerMoveSpeed: this.playerMoveSpeed || 0,
      mireWells: this.mireWells.map((w) => ({ ...w })),
      forgeAnvils: this.forgeAnvils.map((a) => ({ ...a })),
      anvilBolts,
      sampoWaves,
      tetherGroups,
    };
  }

  importState(swp) {
    if (!swp || typeof swp !== "object") return;

    if (swp.timers && typeof swp.timers === "object") {
      for (const k of Object.keys(this.timers)) {
        this.timers[k] = Number(swp.timers[k]) || 0;
      }
    }
    this.orbitAngle = Number(swp.orbitAngle) || 0;
    this.orbitRevAccum = Math.max(0, Number(swp.orbitRevAccum) || 0);
    this.orbitHitCooldowns = new Map(
      Array.isArray(swp.orbitHitCooldowns) ? swp.orbitHitCooldowns : []
    );

    this.orbitClearCooldowns.fill(0);
    if (Array.isArray(swp.orbitClearCooldowns)) {
      const n = Math.min(this.orbitClearCooldowns.length, swp.orbitClearCooldowns.length);
      for (let i = 0; i < n; i++) {
        this.orbitClearCooldowns[i] = Math.max(0, Number(swp.orbitClearCooldowns[i]) || 0);
      }
    }
    this.orbitRespawn.fill(0);
    if (Array.isArray(swp.orbitRespawn)) {
      const n = Math.min(this.orbitRespawn.length, swp.orbitRespawn.length);
      for (let i = 0; i < n; i++) {
        this.orbitRespawn[i] = Math.max(0, Number(swp.orbitRespawn[i]) || 0);
      }
    }
    this.orbitCharges.fill(0);
    if (Array.isArray(swp.orbitCharges)) {
      const n = Math.min(this.orbitCharges.length, swp.orbitCharges.length);
      for (let i = 0; i < n; i++) {
        this.orbitCharges[i] = Math.max(0, Math.floor(Number(swp.orbitCharges[i]) || 0));
      }
    }
    this.orbitSlotHitCd.fill(0);
    if (Array.isArray(swp.orbitSlotHitCd)) {
      const n = Math.min(this.orbitSlotHitCd.length, swp.orbitSlotHitCd.length);
      for (let i = 0; i < n; i++) {
        this.orbitSlotHitCd[i] = Math.max(0, Number(swp.orbitSlotHitCd[i]) || 0);
      }
    }

    // Esialustetaan orbitTrails oikeaan määrään, jottei updateOrbit() nollaa ladattuja orbit-lataustiloja
    this.orbitTrails = [];
    const orbitEff = this.getEffectiveWeapon("orbit");
    if (orbitEff) {
      const trailCap = (orbitEff.stats.tailLength || 0) + 1;
      const orbCount = orbitEff.stats.count || 0;
      for (let k = 0; k < orbCount; k++) {
        this.orbitTrails.push({
          x: new Float32Array(trailCap),
          y: new Float32Array(trailCap),
          cap: trailCap,
          head: 0,
          count: 0,
        });
      }
    }

    this.kills = Math.max(0, Math.floor(Number(swp.kills) || 0));
    this.animTime = Math.max(0, Number(swp.animTime) || 0);
    this.lightningArcs = [];
    this.lanceBeams = [];
    this.tetherPulses = [];
    this._pendingTetherShares.length = 0;
    this._pendingOverkillHops.length = 0;

    this.projectiles = Array.isArray(swp.projectiles)
      ? swp.projectiles.map((b) => {
          const tailLen = Math.max(0, Math.floor(Number(b.tailLength) || 0));
          return {
            ...b,
            hitIds: new Set(Array.isArray(b.hitIds) ? b.hitIds : []),
            histX: tailLen > 0 ? new Float32Array(tailLen) : null,
            histY: tailLen > 0 ? new Float32Array(tailLen) : null,
            histCount: 0,
            histHead: 0,
          };
        })
      : [];
    this.shockwaves = Array.isArray(swp.shockwaves)
      ? swp.shockwaves.map((w) => ({
          ...w,
          hitIds: new Set(Array.isArray(w.hitIds) ? w.hitIds : []),
        }))
      : [];
    const shockEff = this.getEffectiveWeapon("shockwave");
    this.pendingWaves =
      shockEff && Array.isArray(swp.pendingWaves)
        ? swp.pendingWaves.map((pw) => ({
            delay: Math.max(0, Number(pw.delay) || 0),
            effective: shockEff,
          }))
        : [];
    this.acidPools = Array.isArray(swp.acidPools)
      ? swp.acidPools.map((p) => ({ ...p }))
      : [];

    this.kanteleAnchors = Array.isArray(swp.kanteleAnchors)
      ? swp.kanteleAnchors.map((a) => ({ ...a }))
      : [];
    this.kanteleHitCooldowns = new Map(
      Array.isArray(swp.kanteleHitCooldowns) ? swp.kanteleHitCooldowns : []
    );
    this.kanteleTriangleTimer = Math.max(0, Number(swp.kanteleTriangleTimer) || 0);
    this.prevPlayerX =
      swp.prevPlayerX !== null &&
      swp.prevPlayerX !== undefined &&
      Number.isFinite(Number(swp.prevPlayerX))
        ? Number(swp.prevPlayerX)
        : null;
    this.prevPlayerY =
      swp.prevPlayerY !== null &&
      swp.prevPlayerY !== undefined &&
      Number.isFinite(Number(swp.prevPlayerY))
        ? Number(swp.prevPlayerY)
        : null;
    this.playerMoveSpeed = Math.max(0, Number(swp.playerMoveSpeed) || 0);

    this.mireWells = Array.isArray(swp.mireWells)
      ? swp.mireWells.map((w) => ({ ...w }))
      : [];

    this.forgeAnvils = Array.isArray(swp.forgeAnvils)
      ? swp.forgeAnvils.map((a) => ({ ...a }))
      : [];
    this.anvilBolts = Array.isArray(swp.anvilBolts)
      ? swp.anvilBolts.map((b) => {
          const { sourceAnvilIndex, hitIds, ...rest } = b;
          const idx = Number.isInteger(sourceAnvilIndex) ? sourceAnvilIndex : -1;
          return {
            ...rest,
            sourceAnvil: idx >= 0 && idx < this.forgeAnvils.length ? this.forgeAnvils[idx] : null,
            hitIds: new Set(Array.isArray(hitIds) ? hitIds : []),
          };
        })
      : [];
    this.sampoWaves = Array.isArray(swp.sampoWaves)
      ? swp.sampoWaves.map((w) => ({
          ...w,
          hitIds: new Set(Array.isArray(w.hitIds) ? w.hitIds : []),
        }))
      : [];

    this.tetherGroups = Array.isArray(swp.tetherGroups)
      ? swp.tetherGroups.map((g) => ({
          ...g,
          ids: new Set(Array.isArray(g.ids) ? g.ids : []),
          nodes: Array.isArray(g.nodes) ? g.nodes.map((n) => ({ ...n })) : [],
        }))
      : [];
  }

  _pickTetherChar(dx, dy, linkCh) {
    if (linkCh === "~") return "~";
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (linkCh === "═") {
      if (ax >= ay * 1.6) return "═";
      if (ay >= ax * 1.6) return "║";
      return dx * dy >= 0 ? "\\" : "/";
    }
    if (ax >= ay * 1.6) return "─";
    if (ay >= ax * 1.6) return "│";
    return dx * dy >= 0 ? "\\" : "/";
  }

  _drawTetherCord(grid, centerX, centerY, camX, camY, cols, rows, a, b, group, col, bgCol, phaseOffset) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.8 || dist > 26) return;
    const steps = group.compressedCord
      ? Math.max(2, Math.ceil(dist * 0.58))
      : Math.max(2, Math.ceil(dist * 1.15));
    const cordCh = this._pickTetherChar(dx, dy, group.linkCh);

    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sx = centerX + (a.x + dx * t - camX);
      const sy = centerY + (a.y + dy * t - camY);
      if (sx < -1 || sx >= cols + 1 || sy < -1 || sy >= rows + 1) continue;
      grid.setCell(sx, sy, cordCh, col, 5);
      if (!group.compressedCord && s % 2 === 0) {
        grid.setBg(sx, sy, bgCol, 1);
      }
    }

    if (group.compressedCord) return;

    const beadT = (this.animTime * 2.1 + phaseOffset) % 1;
    const bsx = centerX + (a.x + dx * beadT - camX);
    const bsy = centerY + (a.y + dy * beadT - camY);
    if (bsx >= -1 && bsx < cols + 1 && bsy >= -1 && bsy < rows + 1) {
      grid.setCell(
        bsx,
        bsy,
        group.isEvolved ? "Ψ" : group.ch,
        group.isEvolved ? PALETTE.goldBright : PALETTE.weaponElectric,
        7,
        null,
        true
      );
    }
  }

  _drawWireSegment(
    grid,
    centerX,
    centerY,
    camX,
    camY,
    cols,
    rows,
    x1,
    y1,
    x2,
    y2,
    wireCh,
    color,
    skipNearStart,
    sparse = false,
    hot = false,
    evolved = false
  ) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.6) return;
    const steps = sparse
      ? Math.max(2, Math.ceil(dist * 0.6))
      : Math.max(2, Math.ceil(dist * 1.15));
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    let segChar = wireCh;
    if (wireCh === "─" || wireCh === "═") {
      if (ay >= ax * 1.6) segChar = wireCh === "═" ? "║" : "│";
      else if (ax < ay * 1.6) segChar = dx * dy >= 0 ? "\\" : "/";
    }
    const vibPhase = Math.floor(this.animTime * (hot ? 16 : 9));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (skipNearStart && t * dist < 1.15) continue;
      const sx = centerX + (x1 + dx * t - camX);
      const sy = centerY + (y1 + dy * t - camY);
      if (sx < -1 || sx >= cols + 1 || sy < -1 || sy >= rows + 1) continue;
      const isNode = ((s - vibPhase) & 3) === 0;
      const drawCh = isNode ? (evolved ? "✦" : "~") : segChar;
      grid.setCell(sx, sy, drawCh, color, 7, null, isNode && (hot || evolved));
    }
  }

  draw(grid, camX, camY, playerX, playerY) {
    const cols = grid.cols;
    const rows = grid.rows;
    const centerX = Math.floor(cols / 2);
    const centerY = Math.floor(rows / 2);
    const bubblePhase = Math.floor(this.animTime * 6);

    // 0. Happokentät (viewport culling + distSq)
    for (let i = 0; i < this.acidPools.length; i++) {
      const pool = this.acidPools[i];
      const baseWx = Math.round(pool.x);
      const baseWy = Math.round(pool.y);
      const psx = centerX + (baseWx - camX);
      const psy = centerY + (baseWy - camY);
      const rCeil = Math.ceil(pool.radius);
      if (psx + rCeil < -1 || psx - rCeil > cols + 1 || psy + rCeil < -1 || psy - rCeil > rows + 1) {
        continue;
      }

      const rSq = pool.radius * pool.radius;
      const edgeInner = Math.max(0, pool.radius - 0.85);
      const edgeInnerSq = edgeInner * edgeInner;
      const fading = pool.life < 0.85;
      const eruptHot = pool.eruptDamage > 0 && pool.life < 0.48;
      const coreGlow = !fading && (bubblePhase + i) % 3 === 0;

      for (let oy = -rCeil; oy <= rCeil; oy++) {
        const sy = psy + oy;
        if (sy < -1 || sy >= rows + 1) continue;
        const wy = baseWy + oy;
        const oySq = oy * oy;

        for (let ox = -rCeil; ox <= rCeil; ox++) {
          const distSq = ox * ox + oySq;
          if (distSq > rSq) continue;

          const sx = psx + ox;
          if (sx < -1 || sx >= cols + 1) continue;

          const wx = baseWx + ox;
          const cellHash = Math.abs((wx * 31) ^ (wy * 17));
          if (fading && !eruptHot && (cellHash + bubblePhase) % 2 === 0) continue;

          if (distSq > edgeInnerSq) {
            if (eruptHot && (cellHash + bubblePhase) % 2 === 0) {
              grid.setCell(sx, sy, "▒", PALETTE.gold, 3);
            } else if (pool.edgeCh) {
              grid.setCell(sx, sy, fading ? "·" : pool.edgeCh, pool.edgeColor, 2);
            } else if ((cellHash + bubblePhase) % 2 === 0) {
              grid.setCell(sx, sy, fading ? "·" : pool.ch, pool.edgeColor, 2);
            }
            continue;
          }

          if (!fading) {
            const bgTint = pool.brittleMult > 1
              ? "#092036"
              : pool.impactStyle === "corrosion_storm" || pool.hollowRender
                ? "#1d2b08"
                : "#122407";
            grid.setBg(sx, sy, bgTint, 1);
          }
          if (pool.hollowRender) {
            if (distSq < 0.65) {
              grid.setCell(
                sx,
                sy,
                eruptHot && (bubblePhase & 1) === 0 ? "▓" : pool.coreCh,
                eruptHot ? PALETTE.goldBright : fading ? pool.edgeColor : pool.bubbleColor,
                3,
                null,
                !fading || eruptHot
              );
            }
            continue;
          }
          if (distSq < 0.5625) {
            grid.setCell(
              sx,
              sy,
              eruptHot && (bubblePhase & 1) === 0 ? "▓" : pool.coreCh,
              eruptHot ? PALETTE.goldBright : fading ? pool.edgeColor : pool.bubbleColor,
              eruptHot ? 3 : 2,
              null,
              coreGlow || eruptHot
            );
          } else if ((cellHash + bubblePhase) % 7 === 0) {
            grid.setCell(sx, sy, fading ? "░" : pool.coreCh, fading ? pool.edgeColor : pool.bubbleColor, 2);
          } else {
            grid.setCell(sx, sy, fading ? "░" : pool.ch, fading ? pool.edgeColor : pool.color, 2);
          }
        }
      }
    }

    // 0b. Mire Well / Abyssal Singularity -pyörteet (maataso prio 2, ydin prio 5)
    for (let i = 0; i < this.mireWells.length; i++) {
      const well = this.mireWells[i];
      const baseWx = Math.round(well.x);
      const baseWy = Math.round(well.y);
      const wsx = centerX + (baseWx - camX);
      const wsy = centerY + (baseWy - camY);
      const rCeil = Math.ceil(well.radius);
      if (wsx + rCeil < -1 || wsx - rCeil > cols + 1 || wsy + rCeil < -1 || wsy - rCeil > rows + 1) {
        continue;
      }

      const rSq = well.radius * well.radius;
      const fading = well.life < 0.7;
      const detHot = well.isEvolved && well.detonateDamage > 0 && well.life < 0.62;
      const swirlPhase = this.animTime * 4.2;

      for (let oy = -rCeil; oy <= rCeil; oy++) {
        const sy = wsy + oy;
        if (sy < -1 || sy >= rows + 1) continue;
        const oySq = oy * oy;
        for (let ox = -rCeil; ox <= rCeil; ox++) {
          const distSq = ox * ox + oySq;
          if (distSq > rSq) continue;
          const sx = wsx + ox;
          if (sx < -1 || sx >= cols + 1) continue;

          if (!fading) {
            grid.setBg(sx, sy, well.isEvolved ? "#1b1033" : "#10173b", 1);
          }

          if (distSq < 0.6) {
            const coreCh = detHot && (bubblePhase & 1) === 0 ? "▓" : well.coreCh;
            const coreCol = detHot ? PALETTE.goldBright : well.color;
            grid.setCell(sx, sy, coreCh, coreCol, 5, null, well.isEvolved || (bubblePhase % 3) === 0);
            continue;
          }

          const dist = Math.sqrt(distSq);
          if (well.compressedWell) {
            if (dist > well.radius - 0.95) {
              grid.setCell(
                sx,
                sy,
                detHot ? "▒" : well.ch,
                detHot ? PALETTE.gold : fading ? well.edgeColor : well.color,
                detHot ? 3 : 2
              );
            }
            continue;
          }

          const angle = Math.atan2(oy, ox);
          const spiral = Math.sin(angle * 3 - dist * 1.45 + swirlPhase);
          if (detHot && dist > well.radius - 0.9 && spiral > 0.1) {
            grid.setCell(sx, sy, "▒", PALETTE.gold, 3);
          } else if (spiral > 0.35) {
            grid.setCell(sx, sy, well.ch, fading ? well.edgeColor : well.color, 2);
          } else if (spiral > 0.08) {
            grid.setCell(sx, sy, "░", well.edgeColor, 2);
          } else if (dist > well.radius - 0.85 && Math.abs(spiral) < 0.25) {
            grid.setCell(sx, sy, "·", well.edgeColor, 2);
          }
        }
      }
    }

    // 1. Iskuaallot & Supernovat
    for (let i = 0; i < this.shockwaves.length; i++) {
      const wave = this.shockwaves[i];
      const wx0 = centerX + (wave.x - camX);
      const wy0 = centerY + (wave.y - camY);
      if (
        wx0 + wave.radius < -2 ||
        wx0 - wave.radius > cols + 2 ||
        wy0 + wave.radius < -2 ||
        wy0 - wave.radius > rows + 2
      ) {
        continue;
      }

      const steps = wave.compressed
        ? Math.max(20, Math.ceil(2 * Math.PI * wave.radius * 1.35))
        : Math.max(24, Math.ceil(2 * Math.PI * wave.radius * 2.1));
      const hotRing = wave.clearProjectiles || wave.phase === "in";
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const wgx = wx0 + cosA * wave.radius;
        const wgy = wy0 + sinA * wave.radius;
        grid.setCell(wgx, wgy, wave.ch, wave.color, 7, null, hotRing);
        if (s % 2 === 0) {
          grid.setBg(wgx, wgy, wave.clearProjectiles ? "#2b1f05" : "#230b38", 1);
        }

        if (wave.innerCh && wave.radius > 2.2 && s % 2 === 0) {
          const ir = wave.radius - 1.1;
          grid.setCell(wx0 + cosA * ir, wy0 + sinA * ir, wave.innerCh, wave.innerColor, 5);
        }
        if (!wave.compressed && wave.radius > 2.6 && s % 3 === 0) {
          const wr = wave.radius - 1.85;
          grid.setCell(
            wx0 + cosA * wr,
            wy0 + sinA * wr,
            "░",
            wave.innerColor || wave.color,
            3
          );
        }
      }
    }

    // 2. Ketjusalamat & Ukkosmyrskyt
    for (let i = 0; i < this.lightningArcs.length; i++) {
      const arc = this.lightningArcs[i];
      const ratio = arc.life / Math.max(0.01, arc.maxLife);
      const fading = ratio < 0.45;
      const tailFade = ratio < 0.22;
      for (let s = 0; s < arc.segments.length; s++) {
        const seg = arc.segments[s];
        const segPrio = seg.prio || 8;
        if (tailFade && (s & 1) === 1) {
          grid.setCell(centerX + (seg.x - camX), centerY + (seg.y - camY), "·", arc.secondaryColor, 5);
          continue;
        }
        grid.setCell(
          centerX + (seg.x - camX),
          centerY + (seg.y - camY),
          seg.ch,
          fading ? arc.secondaryColor : seg.color,
          segPrio,
          null,
          !fading && segPrio >= 7
        );
      }
      for (let n = 0; n < arc.nodes.length; n++) {
        const node = arc.nodes[n];
        grid.setCell(
          centerX + (node.x - camX),
          centerY + (node.y - camY),
          tailFade ? "░" : node.ch,
          fading ? arc.secondaryColor : node.color,
          8,
          null,
          !fading
        );
      }
    }

    // 3. Kiskosäteet & Annihilaattorit
    for (let i = 0; i < this.lanceBeams.length; i++) {
      const beam = this.lanceBeams[i];
      const ratio = beam.life / Math.max(0.01, beam.maxLife);
      const fading = ratio < 0.45;
      const tailFade = ratio < 0.22;
      for (let c = 0; c < beam.cells.length; c++) {
        const cell = beam.cells[c];
        const cPrio = cell.prio || 8;
        if (tailFade && cPrio >= 8 && (c & 1) === 1) {
          grid.setCell(centerX + (cell.x - camX), centerY + (cell.y - camY), "░", beam.secondaryColor, 5);
          continue;
        }
        grid.setCell(
          centerX + (cell.x - camX),
          centerY + (cell.y - camY),
          cell.ch,
          fading ? beam.secondaryColor : cell.color,
          cPrio,
          null,
          !fading && cPrio >= 8
        );
      }
    }

    // 4. Kiertorata & Plasmakehä (poksahtavat suojapallot)
    const orbitEffective = this.getEffectiveWeapon("orbit");
    if (orbitEffective) {
      const orbitStats = orbitEffective.stats;
      const orbitPulse = (bubblePhase & 1) === 0;
      const isPlasmaCrown = orbitEffective.isEvolved && !orbitEffective.isReforged;
      const spinPhase = isPlasmaCrown ? Math.floor(this.animTime * 14) : 0;
      for (let k = 0; k < orbitStats.count; k++) {
        const slot = k % this.orbitRespawn.length;
        const angle = this.orbitAngle + (k / orbitStats.count) * Math.PI * 2;
        const ox = playerX + Math.cos(angle) * orbitStats.range;
        const oy = playerY + Math.sin(angle) * orbitStats.range;
        const sx = centerX + (ox - camX);
        const sy = centerY + (oy - camY);

        const respawnLeft = this.orbitRespawn[slot];
        if (respawnLeft > 0) {
          if (respawnLeft <= 0.45) {
            grid.setCell(
              sx,
              sy,
              respawnLeft <= 0.18 ? "◦" : "·",
              orbitStats.tailColor || orbitStats.color,
              3
            );
          }
          continue;
        }

        const trail = this.orbitTrails[k];
        if (orbitStats.tailCh && trail && trail.count > 1) {
          for (let t = 1; t < trail.count; t++) {
            const idx = (trail.head - t + trail.cap) % trail.cap;
            const tailCh =
              t === trail.count - 1 && trail.count >= 3 ? "·" : orbitStats.tailCh;
            grid.setCell(
              centerX + (trail.x[idx] - camX),
              centerY + (trail.y[idx] - camY),
              tailCh,
              orbitStats.tailColor,
              5
            );
          }
        }

        if (isPlasmaCrown) {
          const orbSpin = (spinPhase + k) & 3;
          const pulseCycle = (this.animTime * 2.5 + k * 0.25) % 1;
          const surging = pulseCycle < 0.28;
          grid.setBg(sx, sy, surging ? "#230b38" : "#1b1033", 1);
          const coreCh = surging ? "✸" : PLASMA_RING_CORES[orbSpin];
          const coreCol = surging
            ? PALETTE.weaponElectric
            : (orbSpin & 1) === 0
              ? PALETTE.goldBright
              : PALETTE.weaponPlasma;
          grid.setCell(sx, sy, coreCh, coreCol, 8, null, true);
          continue;
        }

        if (orbitStats.auraCh) {
          const aCh = orbitPulse ? orbitStats.auraCh : "·";
          grid.setCell(sx - 1, sy, aCh, orbitStats.auraColor, 5);
          grid.setCell(sx + 1, sy, aCh, orbitStats.auraColor, 5);
        }

        grid.setCell(sx, sy, orbitStats.ch, orbitStats.color, 8, null, true);
      }
    }

    // 5. Pulssitykin & Ylikuormatykin ammukset (viewport culling)
    for (let i = 0; i < this.projectiles.length; i++) {
      const b = this.projectiles[i];
      const sx = centerX + (b.x - camX);
      const sy = centerY + (b.y - camY);
      if (sx < -4 || sx >= cols + 4 || sy < -4 || sy >= rows + 4) continue;

      if (b.tailCh && b.histCount > 0 && b.histX) {
        for (let t = 0; t < b.histCount; t++) {
          const idx = (b.histHead - t + b.tailLength) % b.tailLength;
          const tailCh = t === 0 ? b.tailCh : t === 1 ? "░" : "·";
          grid.setCell(
            centerX + (b.histX[idx] - camX),
            centerY + (b.histY[idx] - camY),
            tailCh,
            b.tailColor,
            5
          );
        }
      }

      if (b.auraCh) {
        grid.setCell(sx - 1, sy, b.auraCh, b.auraColor, 5);
        grid.setCell(sx + 1, sy, b.auraCh, b.auraColor, 5);
        if (b.area >= 1.8) {
          grid.setCell(sx, sy - 1, b.auraCh, b.auraColor, 5);
          grid.setCell(sx, sy + 1, b.auraCh, b.auraColor, 5);
        }
      }

      grid.setCell(sx, sy, b.ch, b.color, 8, null, true);
    }

    // 6. Sampo Mill & Abyssal Singularity -räjähdysrenkaat (prio 7)
    for (let i = 0; i < this.sampoWaves.length; i++) {
      const wave = this.sampoWaves[i];
      const wx0 = centerX + (wave.x - camX);
      const wy0 = centerY + (wave.y - camY);
      if (
        wx0 + wave.radius < -2 ||
        wx0 - wave.radius > cols + 2 ||
        wy0 + wave.radius < -2 ||
        wy0 - wave.radius > rows + 2
      ) {
        continue;
      }
      const steps = Math.max(24, Math.ceil(2 * Math.PI * wave.radius * 2.0));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const wgx = wx0 + cosA * wave.radius;
        const wgy = wy0 + sinA * wave.radius;
        grid.setCell(wgx, wgy, wave.ch, wave.color, 7, null, true);
        if (wave.bgColor && s % 2 === 0) {
          grid.setBg(wgx, wgy, wave.bgColor, 1);
        }
        if (wave.innerCh && wave.radius > 2.2 && s % 2 === 0) {
          const ir = wave.radius - 1.1;
          grid.setCell(wx0 + cosA * ir, wy0 + sinA * ir, wave.innerCh, wave.innerColor, 5);
        }
        if (wave.radius > 2.8 && s % 3 === 0) {
          const wr = wave.radius - 1.9;
          grid.setCell(wx0 + cosA * wr, wy0 + sinA * wr, "·", wave.innerColor || wave.color, 3);
        }
      }
    }


    // 7. Soul Tether / Choir of Tuoni -sieluketjut (suunnatut langat prio 5 + liikkuva helmi + kaikusäteet)
    for (let g = 0; g < this.tetherGroups.length; g++) {
      const group = this.tetherGroups[g];
      const nodes = group.nodes;
      if (nodes.length === 0) continue;
      const fading = group.life < 0.65;
      const col = fading ? group.secondaryColor : group.color;
      const bgCol = group.isEvolved ? "#2b1f05" : "#2b0b29";

      for (let n = 0; n < nodes.length; n++) {
        const node = nodes[n];
        const nsx = centerX + (node.x - camX);
        const nsy = centerY + (node.y - camY);
        if (nsx >= -2 && nsx < cols + 2 && nsy >= -2 && nsy < rows + 2) {
          grid.setBg(nsx, nsy, bgCol, 1);
          const markY = nsy - (node.size >= 3 ? 2 : 1);
          if (markY >= 0 && markY < rows) {
            grid.setCell(nsx, markY, group.ch, col, 5, null, !fading);
          }
        }
        if (n < nodes.length - 1) {
          this._drawTetherCord(
            grid,
            centerX,
            centerY,
            camX,
            camY,
            cols,
            rows,
            node,
            nodes[n + 1],
            group,
            col,
            bgCol,
            g * 0.41 + n * 0.33
          );
        }
      }

      // 3+ sidottua vihollista lähellä toisiaan -> sulje kehä kevyesti
      if (nodes.length >= 3) {
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (Math.hypot(last.x - first.x, last.y - first.y) <= 15) {
          this._drawTetherCord(
            grid,
            centerX,
            centerY,
            camX,
            camY,
            cols,
            rows,
            last,
            first,
            group,
            group.secondaryColor,
            bgCol,
            g * 0.41 + 0.77
          );
        }
      }
    }

    // 7b. Soul Tether / Choir of Tuoni -kaikusäteet (kun vahinko kaikuu ketjun läpi)
    for (let i = 0; i < this.tetherPulses.length; i++) {
      const p = this.tetherPulses[i];
      const dx = p.x2 - p.x1;
      const dy = p.y2 - p.y1;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.6 || dist > 28) continue;
      const hot = p.life > p.maxLife * 0.45;
      const col = hot ? p.color : p.secondaryColor;
      const steps = Math.max(2, Math.ceil(dist * 1.15));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const sx = centerX + (p.x1 + dx * t - camX);
        const sy = centerY + (p.y1 + dy * t - camY);
        if (sx < -1 || sx >= cols + 1 || sy < -1 || sy >= rows + 1) continue;
        grid.setCell(sx, sy, s % 3 === 0 ? "✦" : p.ch, col, 7, null, hot);
      }
    }

    // 8. Kantele String / Pikebone Harp -jännitelangat & ankkurit
    for (let i = 0; i < this.kanteleAnchors.length; i++) {
      const a = this.kanteleAnchors[i];
      const worn = a.hitsLeft !== undefined && a.hitsLeft <= 2;
      const hot = !worn && (a.tension || 0) > 0.45;
      const wireCol = worn
        ? a.secondaryColor
        : hot && !a.isEvolved
          ? PALETTE.weaponElectric
          : a.color;
      this._drawWireSegment(
        grid,
        centerX,
        centerY,
        camX,
        camY,
        cols,
        rows,
        playerX,
        playerY,
        a.x,
        a.y,
        a.ch,
        wireCol,
        true,
        a.sparseWire,
        hot,
        a.isEvolved
      );

      const sx = centerX + (a.x - camX);
      const sy = centerY + (a.y - camY);
      if (sx >= -2 && sx < cols + 2 && sy >= -2 && sy < rows + 2) {
        if (hot && (bubblePhase & 1) === 0) {
          grid.setCell(sx - 1, sy, "·", wireCol, 3);
          grid.setCell(sx + 1, sy, "·", wireCol, 3);
        }
        grid.setCell(sx, sy, a.anchorCh, a.color, 8, null, a.isEvolved || hot);
      }
    }

    if (
      this.kanteleAnchors.length >= 2 &&
      this.kanteleAnchors[0].isEvolved &&
      this.kanteleAnchors[1].isEvolved
    ) {
      const a0 = this.kanteleAnchors[0];
      const a1 = this.kanteleAnchors[1];
      this._drawWireSegment(
        grid,
        centerX,
        centerY,
        camX,
        camY,
        cols,
        rows,
        a0.x,
        a0.y,
        a1.x,
        a1.y,
        "═",
        PALETTE.goldBright,
        false,
        a0.sparseWire || a1.sparseWire,
        true,
        true
      );
      const cx = (playerX + a0.x + a1.x) / 3;
      const cy = (playerY + a0.y + a1.y) / 3;
      grid.setCell(
        centerX + (cx - camX),
        centerY + (cy - camY),
        bubblePhase % 2 === 0 ? "✦" : "·",
        PALETTE.gold,
        3
      );
    }

    // 9. Forge Anvil / Sampo Mill -alasimet & pultit
    for (let i = 0; i < this.forgeAnvils.length; i++) {
      const anvil = this.forgeAnvils[i];
      const sx = centerX + (anvil.x - camX);
      const sy = centerY + (anvil.y - camY);
      if (sx < -10 || sx >= cols + 10 || sy < -10 || sy >= rows + 10) continue;

      if (anvil.stoked) {
        const empR = anvil.empowerRadius * this.areaMultiplier;
        const dotCount = anvil.compactStoke ? 4 : 12;
        for (let k = 0; k < dotCount; k++) {
          const a = (k / dotCount) * Math.PI * 2 + this.animTime * 0.4;
          const glint = (k + bubblePhase) % 4 === 0;
          grid.setCell(
            sx + Math.cos(a) * empR,
            sy + Math.sin(a) * empR,
            anvil.compactStoke || glint ? "✦" : "·",
            glint ? PALETTE.gold : PALETTE.goldDim,
            3
          );
        }
        grid.setBg(sx, sy, "#291e06", 1);
      }

      if (anvil.isEvolved && anvil.charges >= 1) {
        const ready = anvil.charges >= anvil.pulseThreshold - 1;
        grid.setCell(sx, sy - 1, ready ? "✦" : "◦", PALETTE.goldBright, 7, null, ready);
      }

      grid.setCell(
        sx,
        sy,
        anvil.ch,
        anvil.stoked ? PALETTE.goldBright : anvil.color,
        8,
        null,
        anvil.stoked || anvil.isEvolved
      );
    }

    for (let i = 0; i < this.anvilBolts.length; i++) {
      const b = this.anvilBolts[i];
      const sx = centerX + (b.x - camX);
      const sy = centerY + (b.y - camY);
      if (sx < -2 || sx >= cols + 2 || sy < -2 || sy >= rows + 2) continue;
      if (b.dirX !== undefined) {
        grid.setCell(sx - b.dirX * 0.85, sy - b.dirY * 0.85, "·", PALETTE.gold, 4);
      }
      grid.setCell(sx, sy, b.ch, b.color, 8, null, true);
    }
  }
}