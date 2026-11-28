export class EnemyManager {
  constructor() {
    this.list = [];
    this.spawnTimer = 0;
    this.spawnInterval = 0.65; // uusi vihollinen 0.65 sekunnin välein (tiheämpi spawn)

    // Spawn-rajat ja hajautuksen asetukset (ruudukon soluina)
    this.maxEnemies = 140;       // yläraja, jotta ruutu ja suorituskyky pysyvät hallinnassa
    this.separationRadius = 1.65; // kuinka lähellä toista vihollista tönäisy alkaa
    this.separationStrength = 11.0; // pehmeän tönäisyn voimakkuus (solua / s)
    this.minSpawnPlayerDist = 6.0; // vähimmäisetäisyys pelaajaan spawnatessa
    this.minSpawnEnemyDist = 1.6;  // vähimmäisetäisyys muihin vihollisiin spawnatessa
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

  spawnOnEdge(cols, rows, playerX, playerY) {
    if (this.list.length >= this.maxEnemies) {
      return false;
    }

    const maxX = Math.max(2, cols - 2);
    const maxY = Math.max(2, rows - 2);

    // Kokeillaan enintään 8 reunapaikkaa, ettei valita aivan ahdasta kohtaa
    const attempts = 8;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const edge = Math.floor(Math.random() * 4);
      let x = 1;
      let y = 1;

      if (edge === 0) {
        x = Math.random() * (maxX - 1) + 1;
        y = 1;
      } else if (edge === 1) {
        x = maxX;
        y = Math.random() * (maxY - 1) + 1;
      } else if (edge === 2) {
        x = Math.random() * (maxX - 1) + 1;
        y = maxY;
      } else {
        x = 1;
        y = Math.random() * (maxY - 1) + 1;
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

  applySeparation(dt, cols, rows) {
    const count = this.list.length;
    if (count < 2) return;

    const r = this.separationRadius;
    // Kevyt ruudukkolohko (cell size ~ r): vertaillaan vain läheisiä lohkoja
    const bucketSize = Math.max(1.0, r);
    const buckets = new Map();

    for (let i = 0; i < count; i++) {
      const e = this.list[i];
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

    for (let i = 0; i < count; i++) {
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

    const minX = 1;
    const minY = 1;
    const maxX = Math.max(1, cols - 2);
    const maxY = Math.max(1, rows - 2);

    for (let i = 0; i < count; i++) {
      const e = this.list[i];
      e.x = Math.max(minX, Math.min(maxX, e.x + pushX[i]));
      e.y = Math.max(minY, Math.min(maxY, e.y + pushY[i]));
    }
  }

  update(dt, playerX, playerY, cols, rows) {
    this.spawnTimer += dt;
    if (this.spawnTimer >= this.spawnInterval) {
      this.spawnTimer = 0;
      this.spawnOnEdge(cols, rows, playerX, playerY);
    }

    for (const enemy of this.list) {
      const dx = playerX - enemy.x;
      const dy = playerY - enemy.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.001) {
        // Jaetaan dx ja dy etäisyydellä (dist), jotta liikenopeus on vakio joka suuntaan
        enemy.x += (dx / dist) * enemy.speed * dt;
        enemy.y += (dy / dist) * enemy.speed * dt;
      }
    }

    // Pehmeä tönäisy etenemisen jälkeen, jotta parvi levittäytyy luontevasti
    this.applySeparation(dt, cols, rows);
  }

  draw(grid) {
    for (const enemy of this.list) {
      // Prioriteetti 6: näkyy liikejäljen (prio 2) päällä, mutta pelaajan (@, prio 10) alla
      grid.setCell(enemy.x, enemy.y, enemy.ch, enemy.color, 6);
    }
  }
}