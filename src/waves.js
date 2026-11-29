import { WAVE_CONFIG, ENEMY_CONFIG, ENEMY_TYPES } from "./config.js";

export class WaveManager {
  constructor() {
    this.reset();
  }

  reset() {
    this.spawnTimer = 0.5;
    this.nextBossTime = WAVE_CONFIG.firstBossTime;
    this.bossCount = 0;
    this.warningTimer = 0;
    this.pendingBossSpawn = false;
  }

  getCurrentPhase(elapsedTime) {
    const phases = WAVE_CONFIG.phases;
    let active = phases[0];
    for (const p of phases) {
      if (elapsedTime >= p.startTime) {
        active = p;
      }
    }
    return active;
  }

  pickEnemyType(weights) {
    const entries = Object.entries(weights);
    let total = 0;
    for (const [, w] of entries) {
      total += w;
    }
    let roll = Math.random() * total;
    for (const [typeId, w] of entries) {
      roll -= w;
      if (roll <= 0) return typeId;
    }
    return entries[0][0];
  }

  spawnBossWithEscorts(enemyManager, cols, rows, playerX, playerY, hpScale) {
    const boss = enemyManager.spawnBoss(cols, rows, playerX, playerY, WAVE_CONFIG.bossType, hpScale);
    const escortCount = Math.max(0, WAVE_CONFIG.bossEscortCount || 0);

    for (let k = 0; k < escortCount; k++) {
      const angle = (k / Math.max(1, escortCount)) * Math.PI * 2 + 0.4;
      const dist = (boss.hitRadius || 1.65) + (boss.cfg?.escortClearRadius || 3.4) + 1.4;
      const ex = boss.x + Math.cos(angle) * dist;
      const ey = boss.y + Math.sin(angle) * dist;
      const typeId = k % 2 === 0 ? "swarmer" : "runner";
      const base = ENEMY_TYPES[typeId] || ENEMY_TYPES.swarmer;

      if (enemyManager.list.length < enemyManager.maxEnemies) {
        enemyManager.list.push(enemyManager.createEnemy(base, ex, ey, hpScale));
      }
    }
  }

  update(dt, elapsedTime, enemyManager, cols, rows, playerX, playerY, audio) {
    const phase = this.getCurrentPhase(elapsedTime);
    const activeBoss = enemyManager.getActiveBoss();

    // 1. Pomon saapumisvaroitus ja spawnaus
    if (!activeBoss && !this.pendingBossSpawn) {
      const warnAt = Math.max(0, this.nextBossTime - WAVE_CONFIG.bossWarningDuration);
      if (elapsedTime >= warnAt) {
        this.pendingBossSpawn = true;
        this.warningTimer = WAVE_CONFIG.bossWarningDuration;
        audio?.playBossWarning();
      }
    }

    if (this.pendingBossSpawn) {
      this.warningTimer -= dt;
      if (this.warningTimer <= 0) {
        this.pendingBossSpawn = false;
        this.warningTimer = 0;

        const hpScale = Math.pow(WAVE_CONFIG.bossHpScalePerSpawn, this.bossCount);
        this.spawnBossWithEscorts(enemyManager, cols, rows, playerX, playerY, hpScale);
        this.bossCount += 1;
        this.nextBossTime = elapsedTime + WAVE_CONFIG.bossRepeatInterval;
      }
    }

    // 2. Normaali aaltospawn (pomotaistelun aikana rauhoitettu ja rajattu)
    const bossCap = ENEMY_CONFIG.maxEnemiesDuringBoss ?? enemyManager.maxEnemies;
    const effectiveCap = activeBoss
      ? Math.min(enemyManager.maxEnemies, bossCap)
      : enemyManager.maxEnemies;

    if (enemyManager.list.length >= effectiveCap) {
      return;
    }

    const intervalMult = activeBoss ? (WAVE_CONFIG.bossSpawnIntervalMult || 2.2) : 1.0;
    const extraMinutes = Math.max(0, (elapsedTime - WAVE_CONFIG.firstBossTime) / 60);
    const dynamicHpScale = phase.hpScale * (1 + extraMinutes * 0.14);

    this.spawnTimer += dt;
    if (this.spawnTimer >= phase.spawnInterval * intervalMult) {
      this.spawnTimer = 0;
      const minB = phase.batchMin || 1;
      let maxB = phase.batchMax || minB;
      if (activeBoss && WAVE_CONFIG.bossBatchMax) {
        maxB = Math.min(maxB, WAVE_CONFIG.bossBatchMax);
      }
      const count = minB + Math.floor(Math.random() * (Math.max(minB, maxB) - minB + 1));

      for (let i = 0; i < count; i++) {
        if (enemyManager.list.length >= effectiveCap) break;
        const typeId = this.pickEnemyType(phase.weights);
        enemyManager.spawnAroundPlayer(
          cols,
          rows,
          playerX,
          playerY,
          typeId,
          dynamicHpScale,
          Boolean(activeBoss)
        );
      }
    }
  }

  getBannerState(enemyManager) {
    const bossCfg = ENEMY_TYPES[WAVE_CONFIG.bossType];
    const bossName = bossCfg ? bossCfg.name : "POMO";

    if (this.pendingBossSpawn && this.warningTimer > 0) {
      return {
        mode: "warning",
        bossName,
        timeLeft: this.warningTimer,
      };
    }

    const activeBoss = enemyManager.getActiveBoss();
    if (activeBoss) {
      return {
        mode: "boss",
        bossName: activeBoss.name || bossName,
        hp: Math.max(0, Math.ceil(activeBoss.hp)),
        maxHp: Math.max(1, Math.ceil(activeBoss.maxHp)),
      };
    }

    return null;
  }
}