import {
  BUILD_PROFILES,
  runHeadlessBatch,
  runRegressionSuite,
  runAfkProbeSuite,
  formatDeathsByStage,
  formatStageMetricsTable,
  formatBossMetricsTable,
  formatAfkProbeTable,
} from "../src/bot.js";

function parseArgs(argv) {
  const args = {
    seeds: 100,
    seedStart: 1,
    mode: "core",
    build: null,
    meta: null,
    skill: null,
    afkSeeds: null,
    noAfk: false,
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
    } else if (a === "--afk-seeds" && next) {
      args.afkSeeds = Math.max(1, Math.min(200, Number(next) || 20));
      i++;
    } else if (a === "--no-afk") {
      args.noAfk = true;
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
  console.log(`SURVIVOR // REGRESSIOTESTIAJURI (v0.7.6 — Tasapainokierros 3)
Käyttö:
  node scripts/regress.mjs                          # Täysi 100s ydinsarja + 20s AFK-luotain (6/6 kriteeriä)
  node scripts/regress.mjs --seeds 25 --afk-seeds 20 # Nopea iteraatiotesti + AFK-luotain
  node scripts/regress.mjs --mode afk --seeds 20    # Pelkkä vaihekohtainen 20 s AFK-luotain (V1-V11, 0-meta & max)
  node scripts/regress.mjs --mode quick             # superhuman 0-meta + 4 kpl täysi-meta-buildia
  node scripts/regress.mjs --mode full              # Laaja sarja + AFK-luotain
  node scripts/regress.mjs --no-afk                 # Ohita AFK-luotain
  node scripts/regress.mjs --meta none --skill afk --seeds 25

Buildit: ${Object.keys(BUILD_PROFILES).join(", ")}
Taidot:  human_optimal, superhuman, average, afk
Metat:   none, low, mid, high, max (tai 0..5)`);
  process.exit(0);
}

const normMode = String(args.mode || "core").toLowerCase().trim();

if (normMode === "afk") {
  const afkSeeds = args.afkSeeds ?? Math.min(args.seeds, 20);
  console.log(
    `=== SURVIVOR 20 s AFK-LUOTAIN // ${afkSeeds} siementä / vaihe (${args.seedStart}..${args.seedStart + afkSeeds - 1}) | ruudukko ${args.cols}x${args.rows} ===`
  );
  const probe = runAfkProbeSuite({
    seeds: afkSeeds,
    seedStart: args.seedStart,
    metas: ["none", "max"],
    build: args.build || "adaptive",
    cols: args.cols,
    rows: args.rows,
    onCellComplete(c, idx, total) {
      const tag = c.stageType === "boss" ? `V${c.stage}(POMO)` : `V${c.stage}`;
      const med = c.medianSec !== null ? `${c.medianSec.toFixed(1)}s` : "-";
      const max = c.maxSec !== null ? `${c.maxSec.toFixed(1)}s` : "-";
      console.log(
        `[${idx}/${total}] ${c.metaLabel.padEnd(10)} | ${tag.padEnd(9)} | saav ${String(c.reached).padStart(2)}/${c.tested} | med ${med.padEnd(6)} | max ${max.padEnd(6)} | >20s: ${c.survived20s}/${c.reached} | ${c.pass ? "PASS" : "FAIL"}`
      );
    },
  });
  console.log("\n=== 20 s AFK-LUOTAIN YHTEENVETO ===");
  console.table(formatAfkProbeTable(probe));
  console.log(
    `Tulos: ${probe.passedCells}/${probe.totalCells} solua PASS (${probe.allPass ? "PASS" : "FAIL"}), kesto ${(probe.totalMs / 1000).toFixed(1)} s.`
  );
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
  console.log("\n=== VAIHEKOHTAINEN VIHOLLISTIHEYS & PAINE ===");
  console.table(formatStageMetricsTable(report.stageMetrics));
  const bossRows = formatBossMetricsTable([report]);
  if (bossRows.length > 0) {
    console.log("=== POMOJEN KESTÄVYYS (TTK & OSUMAT) ===");
    console.table(bossRows);
  }
  process.exit(0);
}

const includeAfk = !args.noAfk && (normMode === "core" || normMode === "full");
const afkSeeds = args.afkSeeds ?? Math.min(args.seeds, 20);

const suite = runRegressionSuite({
  seeds: args.seeds,
  seedStart: args.seedStart,
  mode: normMode,
  runAfkProbe: includeAfk,
  afkSeeds,
  cols: args.cols,
  rows: args.rows,
  onScenarioComplete(entry, idx, total) {
    const s = entry.summary;
    console.log(
      `[${idx}/${total}] ${s.profiili.padEnd(18)} | ${s.taito.padEnd(13)} | ${s.build.padEnd(15)} | läpäisy ${s["läpäisy%"].padEnd(14)} | ka.vaihe ${s.kaVaihe.padEnd(7)} | ${s.kaKrediitit.padEnd(6)} | kuolemat: ${entry.deathsText} (${s.suoritusMs})`
    );
  },
  onAfkCellComplete(c, idx, total) {
    const tag = c.stageType === "boss" ? `V${c.stage}(POMO)` : `V${c.stage}`;
    const med = c.medianSec !== null ? `${c.medianSec.toFixed(1)}s` : "-";
    const max = c.maxSec !== null ? `${c.maxSec.toFixed(1)}s` : "-";
    console.log(
      `[AFK ${idx}/${total}] ${c.metaLabel.padEnd(10)} | ${tag.padEnd(9)} | med ${med.padEnd(6)} | max ${max.padEnd(6)} | >20s: ${c.survived20s}/${c.reached} | ${c.pass ? "PASS" : "FAIL"}`
    );
  },
});

console.log("\n=== YHTEENVETO ===");
console.table(suite.summaries);

const stageRef =
  suite.scenarios.find((s) => s.id === "opt_max_adaptive") ||
  suite.scenarios.find((s) => s.id === "super_0meta_adaptive");

if (stageRef) {
  console.log(`=== VAIHEKOHTAINEN VIHOLLISTIHEYS & PAINE (${stageRef.id}) ===`);
  console.table(formatStageMetricsTable(stageRef.stageMetrics));
}

const bossScenarios = suite.scenarios.filter((s) =>
  [
    "super_0meta_adaptive",
    "opt_max_adaptive",
    "opt_max_pulse_orbit",
    "opt_max_lightning_lance",
    "opt_max_shockwave_acid",
  ].includes(s.id)
);
const bossRows = formatBossMetricsTable(bossScenarios);
if (bossRows.length > 0) {
  console.log("=== POMOJEN KESTÄVYYS (TTK & OSUMAT) ===");
  console.table(bossRows);
}

if (suite.afkProbe) {
  console.log("=== 20 s AFK-LUOTAIN (V1–V11, 0-meta & täysi-meta) ===");
  console.table(formatAfkProbeTable(suite.afkProbe));
}

console.log("=== KRITEERITARKISTUS (VAIHE 7.6 — TASAPAINOKIERROS 3) ===");
console.table(suite.checks);

console.log(
  `Kokonaiskesto: ${(suite.totalMs / 1000).toFixed(1)} s.`
);