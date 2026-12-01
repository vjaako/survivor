import {
  BUILD_PROFILES,
  runHeadlessBatch,
  runRegressionSuite,
  formatDeathsByStage,
} from "../src/bot.js";

function parseArgs(argv) {
  const args = {
    seeds: 100,
    seedStart: 1,
    mode: "core",
    build: null,
    meta: null,
    skill: null,
    cols: 50,
    rows: 34,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = argv[i + 1];
    if (a === "--help" || a === "-h") {
      args.help = true;
    } else if (a === "--seeds" && next) {
      args.seeds = Math.max(1, Math.min(500, Number(next) || 100));
      i++;
    } else if (a === "--seed-start" && next) {
      args.seedStart = Math.max(1, Number(next) || 1);
      i++;
    } else if (a === "--mode" && next) {
      args.mode = next;
      i++;
    } else if (a === "--build" && next) {
      args.build = next;
      i++;
    } else if (a === "--meta" && next) {
      args.meta = next;
      i++;
    } else if (a === "--skill" && next) {
      args.skill = next;
      i++;
    } else if (a === "--cols" && next) {
      args.cols = Math.max(20, Number(next) || 50);
      i++;
    } else if (a === "--rows" && next) {
      args.rows = Math.max(12, Number(next) || 34);
      i++;
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));

if (args.help) {
  console.log(`SURVIVOR // REGRESSIOTESTIAJURI (v0.6b)
Käyttö:
  node scripts/regress.mjs                          # Täysi 100 siemenen ydinsarja (core, 8 skenaariota)
  node scripts/regress.mjs --mode quick             # 100 siementä × 4 kpl 0-meta-buildia
  node scripts/regress.mjs --mode full              # Laaja sarja (sis. low/mid/max molemmille taidoille)
  node scripts/regress.mjs --seeds 25               # Nopea 25 siemenen iteraatiotesti
  node scripts/regress.mjs --meta none --skill human_optimal --build pulse_orbit --seeds 100

Buildit: ${Object.keys(BUILD_PROFILES).join(", ")}
Taidot:  human_optimal, average
Metat:   none, low, mid, high, max (tai 0..5)`);
  process.exit(0);
}

const singleScenario = Boolean(args.build || args.meta || args.skill);

console.log(
  `=== SURVIVOR REGRESSIOTESTI // ${args.seeds} siementä (${args.seedStart}..${args.seedStart + args.seeds - 1}) | ruudukko ${args.cols}x${args.rows} ===`
);

if (singleScenario) {
  const report = runHeadlessBatch({
    runs: args.seeds,
    seedStart: args.seedStart,
    meta: args.meta || "none",
    skill: args.skill || "human_optimal",
    build: args.build || "adaptive",
    cols: args.cols,
    rows: args.rows,
    verbose: false,
  });
  console.table([report.summary]);
  console.log("Kuolemahistogrammi (taitoseinät):", formatDeathsByStage(report.deathsByStage));
  if (report.deathsByStage.totalDeaths > 0) {
    console.table(
      report.deathsByStage.stages
        .filter((s) => s.deaths > 0)
        .map((s) => ({
          vaihe: `V${s.stage}`,
          id: s.id,
          tyyppi: s.type,
          kuolemat: s.deaths,
          osuus: `${Math.round((s.deaths / report.count) * 100)}%`,
        }))
    );
  }
  process.exit(0);
}

const suite = runRegressionSuite({
  seeds: args.seeds,
  seedStart: args.seedStart,
  mode: args.mode,
  cols: args.cols,
  rows: args.rows,
  onScenarioComplete(entry, idx, total) {
    const s = entry.summary;
    console.log(
      `[${idx}/${total}] ${s.profiili.padEnd(18)} | ${s.taito.padEnd(13)} | ${s.build.padEnd(15)} | läpäisy ${s["läpäisy%"].padEnd(14)} | ka.vaihe ${s.kaVaihe.padEnd(7)} | ${s.kaKrediitit.padEnd(6)} | kuolemat: ${entry.deathsText} (${s.suoritusMs})`
    );
  },
});

console.log("\n=== YHTEENVETO ===");
console.table(suite.summaries);

console.log("=== KRITEERITARKISTUS (VAIHE 6B) ===");
console.table(suite.checks);

console.log(
  `Kokonaiskesto: ${(suite.totalMs / 1000).toFixed(1)} s (${args.seeds * suite.scenarios.length} determinististä ajoa).`
);