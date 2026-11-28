export class EnemyManager {
  constructor() {
    this.list = [];
    this.spawnTimer = 0;
    this.spawnInterval = 0.65; // uusi vihollinen 0.65 sekunnin välein (tiheämpi spawn)

    // Spawn-rajat, laajempi muistialue ja hajautuksen asetukset (ruudukon soluina)
    this.maxEnemies = 180;          // yläraja aktiiviselle ja muistissa olevalle joukolle
    this.separationRadius = 1.65;    // kuinka lähellä toista vihollista tönäisy alkaa
    this.separationStrength = 11.0;  // pehmeän tönäisyn voimakkuus (solua / s)
    this.minSpawnPlayerDist = 6.0;   // vähimmäisetäisyys pelaajaan spawnatessa
    this.minSpawnEnemyDist = 1.6;    // vähimmäisetäisyys muihin vihollisiin spawnatessa
    this.spawnPadding = 5.0;         // kuinka kauas ruudun reunan ulkopuolelle viholliset syntyvät
    this.activeRadius = 75.0;        // etäisyys soluina, jolla viholliset päivittyvät ja "muistetaan"
    this.despawnRadius = 95.0;       // jos jää todella kauas (esim. poispäin juostessa), siivotaan muistista
  }

  reset() {
    this.list = [];
    this.spawnTimer = 0;
  }

  canSpawnAt(x, y, playerX, playerY) {
    if (Math.hypot(x - playerX, y - playerY) < this.minSpawnPlayerDist) {
      return false;
    }
    for (const enemy of this.list) {
      if (Math.hypot(x - enemy.x, y - enemy.y) < this.minSpawnEnemyDist) {
        return false;
      }
    }
    return true;
  }

  spawnAroundPlayer(cols, rows, playerX, playerY) {
    if (this.list.length >= this.maxEnemies) {
      return false;
    }

    const halfW = Math.max(8, cols / 2) + this.spawnPadding;
    const halfH = Math.max(8, rows / 2) + this.spawnPadding;

    // Kokeillaan enintään 8 paikkaa näkymän ulkopuolella pelaajan ympärillä
    const attempts = 8;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const edge = Math.floor(Math.random() * 4);
      let x = playerX;
      let y = playerY;

      if (edge === 0) {
        // Yläpuoli
        x = playerX + (Math.random() * 2 - 1) * halfW;
        y = playerY - halfH;
      } else if (edge === 1) {
        // Oikea puoli
        x = playerX + halfW;
        y = playerY + (Math.random() * 2 - 1) * halfH;
      } else if (edge === 2) {
        // Alapuoli
        x = playerX + (Math.random() * 2 - 1) * halfW;
        y = playerY + halfH;
      } else {
        // Vasen puoli
        x = playerX - halfW;
        y = playerY + (Math.random() * 2 - 1) * halfH;
      }

      if (attempt < attempts - 1 && !this.canSpawnAt(x, y, playerX, playerY)) {
        continue;
      }

      this.list.push({
        x,
        y,
        speed: 5.5 + Math.random() * 2.0, // solua / sekunti
        hp: 1,
        ch: "e",
        color: "#ff6b6b",
      });
      return true;
    }

    return false;
  }

  pruneDistantEnemies(playerX, playerY) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      const dist = Math.hypot(e.x - playerX, e.y - playerY);
      if (dist > this.despawnRadius) {
        this.list.splice(i, 1);
      }
    }
  }

  applySeparation(dt, playerX, playerY) {
    const count = this.list.length;
    if (count < 2) return;

    const r = this.separationRadius;
    // Kevyt ruudukkolohko (cell size ~ r): vertaillaan vain läheisiä lohkoja
    const bucketSize = Math.max(1.0, r);
    const buckets = new Map();
    const activeIndices = [];

    for (let i = 0; i < count; i++) {
      const e = this.list[i];
      // Päivitetään erottelu laajalla muistialueella (activeRadius), jotta taakse jäänyt parvi pysyy järjestyksessä
      if (Math.hypot(e.x - playerX, e.y - playerY) > this.activeRadius) {
        continue;
      }
      activeIndices.push(i);
      const bx = Math.floor(e.x / bucketSize);
      const by = Math.floor(e.y / bucketSize);
      const key = `${bx},${by}`;
      let arr = buckets.get(key);
      if (!arr) {
        arr = [];
        buckets.set(key, arr);
      }
      arr.push(i);
    }

    const pushX = new Float32Array(count);
    const pushY = new Float32Array(count);

    for (const i of activeIndices) {
      const a = this.list[i];
      const bx = Math.floor(a.x / bucketSize);
      const by = Math.floor(a.y / bucketSize);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const neighborIndices = buckets.get(`${bx + ox},${by + oy}`);
          if (!neighborIndices) continue;

          for (const j of neighborIndices) {
            if (j <= i) continue;
            const b = this.list[j];

            let dx = a.x - b.x;
            let dy = a.y - b.y;
            let dist = Math.hypot(dx, dy);

            if (dist < r) {
              // Jos kaksi vihollista on täsmälleen samassa pisteessä, annetaan pieni määrätön suunta
              if (dist < 0.0001) {
                const angle = ((i * 2.39996) % (Math.PI * 2));
                dx = Math.cos(angle);
                dy = Math.sin(angle);
                dist = 0.0001;
              }

              // Mitä lähempänä toisiaan, sitä pehmeämmin ne tönäisevät toisiaan poispäin
              const overlap = (r - dist) / r;
              const nx = dx / dist;
              const ny = dy / dist;
              const force = overlap * this.separationStrength * dt;

              pushX[i] += nx * force;
              pushY[i] += ny * force;
              pushX[j] -= nx * force;
              pushY[j] -= ny * force;
            }
          }
        }
      }
    }

    for (const i of activeIndices) {
      const e = this.list[i];
      e.x += pushX[i];
      e.y += pushY[i];
    }
  }

  update(dt, playerX, playerY, cols, rows) {
    this.spawnTimer += dt;
    if (this.spawnTimer >= this.spawnInterval) {
      this.spawnTimer = 0;
      this.spawnAroundPlayer(cols, rows, playerX, playerY);
    }

    for (const enemy of this.list) {
      const dx = playerX - enemy.x;
      const dy = playerY - enemy.y;
      const dist = Math.hypot(dx, dy);

      if (dist > this.activeRadius) {
        continue;
      }

      if (dist > 0.001) {
        // Jaetaan dx ja dy etäisyydellä (dist), jotta liikenopeus on vakio joka suuntaan
        enemy.x += (dx / dist) * enemy.speed * dt;
        enemy.y += (dy / dist) * enemy.speed * dt;
      }
    }

    // Pehmeä tönäisy etenemisen jälkeen, jotta parvi levittäytyy luontevasti
    this.applySeparation(dt, playerX, playerY);

    // Siivotaan vain äärimmäisen kauas jääneet viholliset, jotta muisti pysyy vakaana
    this.pruneDistantEnemies(playerX, playerY);
  }

  draw(grid, camX, camY) {
    const centerX = Math.floor(grid.cols / 2);
    const centerY = Math.floor(grid.rows / 2);

    for (const enemy of this.list) {
      const sx = centerX + (enemy.x - camX);
      const sy = centerY + (enemy.y - camY);
      // Prioriteetti 6: näkyy liikejäljen (prio 2) päällä, mutta pelaajan (@, prio 10) alla
      grid.setCell(sx, sy, enemy.ch, enemy.color, 6);
    }
  }
}