export class EnemyManager {
  constructor() {
    this.list = [];
    this.spawnTimer = 0;
    this.spawnInterval = 0.65; // uusi vihollinen 0.65 sekunnin välein (tiheämpi spawn)
  }

  reset() {
    this.list = [];
    this.spawnTimer = 0;
  }

  spawnOnEdge(cols, rows) {
    const maxX = Math.max(2, cols - 2);
    const maxY = Math.max(2, rows - 2);

    // Valitaan satunnainen reuna: 0 = ylä, 1 = oikea, 2 = ala, 3 = vasen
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

    this.list.push({
      x,
      y,
      speed: 5.5 + Math.random() * 2.0, // solua / sekunti
      hp: 1,
      ch: "e",
      color: "#ff6b6b",
    });
  }

  update(dt, playerX, playerY, cols, rows) {
    this.spawnTimer += dt;
    if (this.spawnTimer >= this.spawnInterval) {
      this.spawnTimer = 0;
      this.spawnOnEdge(cols, rows);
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
  }

  draw(grid) {
    for (const enemy of this.list) {
      // Prioriteetti 6: näkyy liikejäljen (prio 2) päällä, mutta pelaajan (@, prio 10) alla
      grid.setCell(enemy.x, enemy.y, enemy.ch, enemy.color, 6);
    }
  }
}