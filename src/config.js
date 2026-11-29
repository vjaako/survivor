// Keskitetty säätö- ja väripalettitiedosto.
// Muokkaa numeroita täällä — muutokset tulevat heti voimaan selainpäivityksellä (F5).

export const PALETTE = {
  // Tausta, maasto & hillitty maahuti (matala kontrasti, prio 1)
  bg: "#0d1117",
  terrainDim: "#1a212e",
  terrain: "#262e3d",
  missDim: "#475569",

  // Pelaaja (@) ja liikejälki
  player: "#f8fafc",
  playerTrail: ["#94a3b8", "#64748b", "#475569"],
  playerHurtFlash: "#ef4444",

  // Viholliset & vaara (punainen/oranssi/karmiini = AINA vaara pelaajalle)
  dangerRed: "#ef4444",
  dangerOrange: "#f97316",
  dangerCrimson: "#e11d48",
  dangerWarning: "#ff3b30",
  enemyProjectile: "#ff3b30",
  enemyProjectileAlt: "#f97316",

  // 4-portainen HP-haalistuminen: >75%, 50–75%, 25–50%, <=25%
  enemyHpTiers: ["#ef4444", "#c93b3b", "#9e3333", "#732b2b"],
  runnerHpTiers: ["#f97316", "#d96116", "#ad4b14", "#7c3712"],
  tankHpTiers: ["#e11d48", "#be1e42", "#941d39", "#69192c"],
  shooterHpTiers: ["#fb7185", "#e11d48", "#be123c", "#881337"],
  bossHpTiers: ["#ff3b30", "#dc2626", "#b91c1c", "#7f1d1d"],

  // Materiaalireaktiot (kuolleen vihollisen himmenevät roiskeet)
  fleshSplatter: "#b91c1c",
  fleshDark: "#7f1d1d",

  // Parannus & terveys (vihreä = parantaa)
  heal: "#22c55e",
  healBright: "#4ade80",

  // XP-kristallit (syvä sininen / indigo + kristallimuodot ▫ ♦ ◆ — erottuvat aseista)
  xpSmall: "#3b82f6",
  xpMedium: "#60a5fa",
  xpLarge: "#818cf8",

  // Aarre & Pomoarkku (kulta = arvotavaraa / pysyvää edistystä)
  gold: "#facc15",
  goldBright: "#fef08a",

  // Pelaajan aseet (jääminttu, puhdas valkoinen, salamakeltainen, plasma, lime)
  weaponIce: "#99f6e4",
  weaponElectric: "#f8fafc",
  weaponSpark: "#fde047",
  weaponPlasma: "#c084fc",
  weaponAcid: "#a3e635",

  // Välitön osumavälähdys
  hitFlash: "#ffffff",
};

// Paikallisen tallennuksen avain ja versio (src/storage.js)
export const STORAGE_CONFIG = {
  key: "survivor_unicode_save_v1",
  schemaVersion: 1,
};

// Asetukset-ikkunan valmiit vaihtoehdot (tulevat heti voimaan ja tallentuvat)
export const SETTINGS_CONFIG = {
  zoomOptions: [
    { id: "far", label: "LOITONNETTU", detail: "50 sar.", cols: 50 },
    { id: "medium", label: "KESKITASO", detail: "38 sar.", cols: 38 },
    { id: "near", label: "LÄHENNETTY", detail: "28 sar.", cols: 28 },
  ],
  joystickOptions: [
    { id: "tight", label: "TIUKKA", detail: "16 px", radiusPx: 16, deadzonePx: 3 },
    { id: "normal", label: "NORMAALI", detail: "24 px", radiusPx: 24, deadzonePx: 4 },
    { id: "wide", label: "LEVEÄ", detail: "36 px", radiusPx: 36, deadzonePx: 6 },
  ],
  defaultZoomCols: 50,
  defaultJoystickRadiusPx: 24,
  defaultVolume: 1.0,
  volumeStep: 0.1,
};

export const GRID_CONFIG = {
  targetCols: 50,
  aspectRatio: 17 / 11,
};

// Deterministiset, himmeät maastomerkit äärettömän maailman vauhdin tajuun (prio 1)
export const TERRAIN_CONFIG = {
  enabled: true,
  density: 0.022,        // ~2.2 % ruuduista saa hienovaraisen maastomerkin
  sectorGridStep: 16,    // joka 16. solun risteyksessä hyvin himmeä + -koordinaattipiste (0 = pois)
  chars: [".", ",", "'", "`", ":"],
};

// Kosketusnäytön virtuaalijoystickin oletusherkkyys:
// joystickRadiusPx ~ 24 px ≈ 0.5 cm säde (= ~1 cm halkaisijainen ympyrä kännykällä).
export const INPUT_CONFIG = {
  joystickRadiusPx: 24,
  joystickDeadzonePx: 4,
  joystickFollow: true,
};

export const PLAYER_CONFIG = {
  maxSpeed: 15.0,            // liikkumisnopeus (solua / s)
  accel: 95.0,               // kiihdytys
  friction: 75.0,            // jarrutus
  maxHp: 5,                  // aloitus-HP
  invulnDuration: 0.75,      // kuolemattomuusaika osuman jälkeen (s)
  reviveHp: 3,               // kuinka monta HP:ta Revive-nappi antaa
  reviveInvulnDuration: 2.0, // suoja-aika henkiinheräämisen jälkeen (s)
  revivePushRadius: 7.5,     // säde, jonka sisältä viholliset ja ammukset työnnetään pois
  revivePushDistance: 6.5,   // kuinka kauas lähimmät viholliset työnnetään
  pickupRadius: 5.5,         // magneetti-imun aloitussäde (solua)
  collectRadius: 1.05,       // etäisyys, jolla esine poimitaan (solua)
  contactRadius: 1.05,       // perusetäisyys 1x1-vihollisen kosketusvahingolle (solua)
};

export const ENEMY_CONFIG = {
  spawnInterval: 1.6,        // varaoletus (aalto-ohjain src/waves.js ohjaa varsinaista rytmiä)
  maxEnemies: 180,           // maksimimäärä vihollisia muistissa
  maxEnemiesDuringBoss: 45,  // rajaa vihollismassaa pomotaistelun aikana, jotta pomo pysyy selkeänä
  maxEnemyProjectiles: 90,   // maksimimäärä vihollisammuksia kerralla
  separationRadius: 1.65,    // perusetäisyys 1x1-vihollisten erottelulle
  separationStrength: 11.0,
  minSpawnPlayerDist: 6.5,
  minSpawnEnemyDist: 1.6,
  spawnPadding: 5.0,
  activeRadius: 75.0,
  despawnRadius: 95.0,
  hitFlashDuration: 0.08,    // valkoisen osumavälähdyksen kesto (s)
};

export const ENEMY_TYPES = {
  swarmer: {
    id: "swarmer",
    name: "Parveilija",
    speed: 2.5,
    speedVariance: 0.8,
    hp: 50,
    damage: 1,
    xpValue: 1,
    ch: "e",
    color: PALETTE.dangerRed,
    hpTiers: PALETTE.enemyHpTiers,
    material: "flesh",
    size: 1,
    hitRadius: 0.55,
    knockbackResist: 0,
  },

  runner: {
    id: "runner",
    name: "Juoksija",
    speed: 5.2,
    speedVariance: 0.9,
    hp: 25,
    damage: 1,
    xpValue: 2,
    ch: "r",
    color: PALETTE.dangerOrange,
    hpTiers: PALETTE.runnerHpTiers,
    material: "flesh",
    size: 1,
    hitRadius: 0.55,
    knockbackResist: 0,
  },

  tank: {
    id: "tank",
    name: "Tankki",
    speed: 1.55,
    speedVariance: 0.25,
    hp: 240,
    damage: 2,
    xpValue: 6,
    glyphs: ["╔╗", "╚╝"],
    color: PALETTE.dangerCrimson,
    hpTiers: PALETTE.tankHpTiers,
    material: "armored",
    size: 2,
    hitRadius: 1.15,
    knockbackResist: 0.78,
  },

  shooter: {
    id: "shooter",
    name: "Ampuja",
    speed: 2.3,
    speedVariance: 0.4,
    hp: 45,
    damage: 1,
    xpValue: 3,
    ch: "s",
    windupCh: "S",
    color: PALETTE.shooterHpTiers[0],
    hpTiers: PALETTE.shooterHpTiers,
    material: "energy",
    size: 1,
    hitRadius: 0.55,
    knockbackResist: 0.1,
    preferredRange: 11.5,
    shootRange: 16.5,
    shootCooldown: 3.1,
    windupDuration: 0.5,
    projectileSpeed: 9.2,
    projectileRange: 22.0,
    projectileDamage: 1,
  },

  boss_warden: {
    id: "boss_warden",
    name: "RAUTAVARTIJA",
    isBoss: true,
    speed: 2.35,
    speedVariance: 0,
    hp: 950,
    damage: 2,
    xpValue: 25,
    glyphs: ["╔╦╗", "╠Ω╣", "╚╩╝"],
    windupGlyphs: ["╔╦╗", "╠╬╣", "╚╩╝"],
    color: PALETTE.dangerWarning,
    hpTiers: PALETTE.bossHpTiers,
    material: "armored",
    size: 3,
    hitRadius: 1.65,
    escortClearRadius: 3.4, // pitää tavalliset viholliset irti pomon ympäriltä, jotta pomo ei hautaudu
    knockbackResist: 0.92,
    attackCooldown: 4.0,
    radialWindup: 0.9,
    radialCount: 8,
    radialSpeed: 9.5,
    radialRange: 26.0,
    radialDamage: 1,
    chargeWindup: 0.85,
    chargeDuration: 0.65,
    chargeSpeed: 14.5,
    recoverDuration: 0.55,
  },
};

// Aalto-ohjaimen (src/waves.js) ajastukset ja spawn-painotukset.
// VINKKI TESTAAMISEEN: vaihda firstBossTime hetkeksi esim. 20 (sekuntia),
// jos haluat nähdä 3x3 Pomon ja Pomoarkun heti! Palauta 180 ennen julkaisua.
export const WAVE_CONFIG = {
  firstBossTime: 180,          // 3:00 — lukitun 10 min roadmapin ensimmäinen pomo
  bossRepeatInterval: 180,     // seuraavat pomot 6:00, 9:00 jne.
  bossWarningDuration: 3.5,    // varoitusbannerin kesto ennen pomon tuloa (s)
  bossHpScalePerSpawn: 1.45,   // myöhempien pomojen HP-kerroin
  bossType: "boss_warden",
  bossEscortCount: 4,          // kertalukuinen saattue pomon rinnalle (ei loputonta massaa)
  bossSpawnIntervalMult: 2.2,  // pidentää normaalia spawn-väliä pomotaistelun aikana
  bossBatchMax: 1,             // enintään 1 lisävihollinen kerrallaan pomotaistelun aikana
  phases: [
    {
      // 0:00 – 0:45: Parveilija-lämmittely
      startTime: 0,
      spawnInterval: 1.45,
      batchMin: 1,
      batchMax: 1,
      hpScale: 1.0,
      weights: { swarmer: 100 },
    },
    {
      // 0:45 – 1:30: Juoksijat tulevat mukaan
      startTime: 45,
      spawnInterval: 1.2,
      batchMin: 1,
      batchMax: 2,
      hpScale: 1.0,
      weights: { swarmer: 68, runner: 32 },
    },
    {
      // 1:30 – 2:15: 2x2 Tankit (armored) mukaan
      startTime: 90,
      spawnInterval: 1.05,
      batchMin: 1,
      batchMax: 2,
      hpScale: 1.05,
      weights: { swarmer: 54, runner: 30, tank: 16 },
    },
    {
      // 2:15 – 3:00: Ampujat (energy) täydentävät parven ennen pomoa
      startTime: 135,
      spawnInterval: 0.95,
      batchMin: 2,
      batchMax: 3,
      hpScale: 1.12,
      weights: { swarmer: 44, runner: 26, tank: 14, shooter: 16 },
    },
    {
      // 3:00+: Jatkuva aalto pomotaistelun ympärille ja jälkeen
      startTime: 180,
      spawnInterval: 0.9,
      batchMin: 1,
      batchMax: 2,
      hpScale: 1.25,
      weights: { swarmer: 42, runner: 28, tank: 14, shooter: 16 },
    },
  ],
};

export const CHEST_CONFIG = {
  healAmount: 2,             // montako HP:ta pomoarkku palauttaa avatessa
  collectExtraRadius: 0.6,   // arkku on helppo poimia päälle kävelemällä
  xpBurstCount: 5,           // montako isoa XP-kristallia pomo pudottaa ympärilleen
  xpBurstValue: 5,           // yhden pudotetun kristallin XP-arvo
};

// LUKITUT SÄÄNNÖT KAIKISSA ASEISSA:
// 1. Vain YKSI ominaisuus paranee per tasopäivitys (Lv 1 -> Lv 5).
// 2. Kun määrä (count) tai tahti (fireRate/speed) kasvaa -> ulkonäkö pysyy SAMANA.
// 3. Kun yksittäisen panoksen/iskun teho tai koko (damage/area/range/pierce) kasvaa -> ulkonäkö MUUTTUU.
export const WEAPONS = {
  pulse: {
    id: "pulse",
    name: "Pulssitykki",
    icon: "✦",
    maxLevel: 5,
    impactStyle: "pulse",
    levels: [
      {
        level: 1,
        damage: 20,
        fireRate: 0.8,
        range: 14,
        area: 1.1,
        count: 1,
        pierce: 0,
        speed: 28,
        knockback: 1.4,
        ch: "*",
        color: PALETTE.weaponIce,
        tailCh: null,
        tailColor: null,
        tailLength: 0,
        auraCh: null,
        auraColor: null,
        desc: "Automaattinen jäämintunvärinen pulssiammus lähimpään viholliseen.",
      },
      {
        level: 2,
        damage: 20,
        fireRate: 0.8,
        range: 14,
        area: 1.1,
        count: 2,
        pierce: 0,
        speed: 28,
        knockback: 1.4,
        ch: "*",
        color: PALETTE.weaponIce,
        tailCh: null,
        tailColor: null,
        tailLength: 0,
        auraCh: null,
        auraColor: null,
        desc: "+1 ammus (yhteensä 2 pulssia per laukaus).",
      },
      {
        level: 3,
        damage: 35,
        fireRate: 0.8,
        range: 14,
        area: 1.1,
        count: 2,
        pierce: 0,
        speed: 28,
        knockback: 1.4,
        ch: "✦",
        color: PALETTE.weaponElectric,
        tailCh: "·",
        tailColor: PALETTE.weaponIce,
        tailLength: 1,
        auraCh: null,
        auraColor: null,
        desc: "+75% vahinko (20 → 35) per ammus.",
      },
      {
        level: 4,
        damage: 35,
        fireRate: 1.2,
        range: 14,
        area: 1.1,
        count: 2,
        pierce: 0,
        speed: 28,
        knockback: 1.4,
        ch: "✦",
        color: PALETTE.weaponElectric,
        tailCh: "·",
        tailColor: PALETTE.weaponIce,
        tailLength: 1,
        auraCh: null,
        auraColor: null,
        desc: "+50% tulinopeus (0.8 → 1.2 laukausta/s).",
      },
      {
        level: 5,
        damage: 55,
        fireRate: 1.2,
        range: 14,
        area: 1.1,
        count: 2,
        pierce: 0,
        speed: 28,
        knockback: 1.4,
        ch: "✸",
        color: PALETTE.weaponPlasma,
        tailCh: "•",
        tailColor: PALETTE.weaponElectric,
        tailLength: 2,
        auraCh: "·",
        auraColor: PALETTE.weaponIce,
        desc: "MAX: +57% vahinko (35 → 55) — kaataa Parveilijan yhdellä osumalla.",
      },
    ],
  },

  orbit: {
    id: "orbit",
    name: "Kiertorata",
    icon: "◎",
    maxLevel: 5,
    impactStyle: "orbit",
    levels: [
      {
        level: 1,
        damage: 18,
        fireRate: 2.0,
        range: 4.4,
        area: 1.25,
        count: 2,
        pierce: 99,
        speed: 2.6,
        knockback: 1.8,
        ch: "◦",
        color: PALETTE.weaponIce,
        tailCh: "·",
        tailColor: PALETTE.weaponIce,
        tailLength: 2,
        auraCh: null,
        auraColor: null,
        desc: "2 energiakehää kiertää ympärilläsi ja pitää parven loitolla.",
      },
      {
        level: 2,
        damage: 18,
        fireRate: 2.0,
        range: 4.4,
        area: 1.25,
        count: 3,
        pierce: 99,
        speed: 2.6,
        knockback: 1.8,
        ch: "◦",
        color: PALETTE.weaponIce,
        tailCh: "·",
        tailColor: PALETTE.weaponIce,
        tailLength: 2,
        auraCh: null,
        auraColor: null,
        desc: "+1 kiertäjä (yhteensä 3 kehää).",
      },
      {
        level: 3,
        damage: 32,
        fireRate: 2.0,
        range: 4.4,
        area: 1.25,
        count: 3,
        pierce: 99,
        speed: 2.6,
        knockback: 1.8,
        ch: "◎",
        color: PALETTE.weaponElectric,
        tailCh: "∙",
        tailColor: PALETTE.weaponIce,
        tailLength: 2,
        auraCh: null,
        auraColor: null,
        desc: "+78% vahinko (18 → 32) per osuma.",
      },
      {
        level: 4,
        damage: 32,
        fireRate: 2.0,
        range: 4.4,
        area: 1.25,
        count: 3,
        pierce: 99,
        speed: 3.8,
        knockback: 1.8,
        ch: "◎",
        color: PALETTE.weaponElectric,
        tailCh: "∙",
        tailColor: PALETTE.weaponIce,
        tailLength: 2,
        auraCh: null,
        auraColor: null,
        desc: "+46% pyörimisnopeus kiertoradalle.",
      },
      {
        level: 5,
        damage: 32,
        fireRate: 2.0,
        range: 4.4,
        area: 1.95,
        count: 3,
        pierce: 99,
        speed: 3.8,
        knockback: 1.8,
        ch: "◈",
        color: PALETTE.weaponAcid,
        tailCh: "•",
        tailColor: PALETTE.weaponElectric,
        tailLength: 3,
        auraCh: "·",
        auraColor: PALETTE.weaponAcid,
        desc: "MAX: +56% osuma-alue (laaja happo-lime-energiakehä).",
      },
    ],
  },

  lightning: {
    id: "lightning",
    name: "Ketjusalama",
    icon: "↯",
    maxLevel: 5,
    impactStyle: "lightning",
    levels: [
      {
        level: 1,
        damage: 25,
        fireRate: 0.55,
        range: 14,
        area: 7.5,
        count: 2,
        pierce: 0,
        speed: 0.22,
        knockback: 0.7,
        ch: "×",
        arcCh: "~",
        color: PALETTE.weaponSpark,
        secondaryColor: PALETTE.weaponIce,
        thick: false,
        desc: "Iskee ketjusalaman, joka hyppii 2 viholliseen.",
      },
      {
        level: 2,
        damage: 25,
        fireRate: 0.55,
        range: 14,
        area: 7.5,
        count: 3,
        pierce: 0,
        speed: 0.22,
        knockback: 0.7,
        ch: "×",
        arcCh: "~",
        color: PALETTE.weaponSpark,
        secondaryColor: PALETTE.weaponIce,
        thick: false,
        desc: "+1 ketjuhyppy (yhteensä 3 kohdetta).",
      },
      {
        level: 3,
        damage: 45,
        fireRate: 0.55,
        range: 14,
        area: 7.5,
        count: 3,
        pierce: 0,
        speed: 0.25,
        knockback: 0.7,
        ch: "┼",
        arcCh: "≈",
        color: PALETTE.weaponElectric,
        secondaryColor: PALETTE.weaponSpark,
        thick: false,
        desc: "+80% vahinko (25 → 45) jokaiseen kohteeseen.",
      },
      {
        level: 4,
        damage: 45,
        fireRate: 0.55,
        range: 14,
        area: 7.5,
        count: 5,
        pierce: 0,
        speed: 0.25,
        knockback: 0.7,
        ch: "┼",
        arcCh: "≈",
        color: PALETTE.weaponElectric,
        secondaryColor: PALETTE.weaponSpark,
        thick: false,
        desc: "+2 ketjuhyppyä (yhteensä 5 kohdetta).",
      },
      {
        level: 5,
        damage: 75,
        fireRate: 0.55,
        range: 14,
        area: 7.5,
        count: 5,
        pierce: 0,
        speed: 0.28,
        knockback: 0.7,
        ch: "╬",
        arcCh: "═",
        color: PALETTE.weaponPlasma,
        secondaryColor: PALETTE.weaponSpark,
        thick: true,
        desc: "MAX: +67% vahinko (45 → 75) kipinöivällä plasmavalokaarella.",
      },
    ],
  },

  shockwave: {
    id: "shockwave",
    name: "Iskuaalto",
    icon: "░",
    maxLevel: 5,
    impactStyle: "shockwave",
    levels: [
      {
        level: 1,
        damage: 22,
        fireRate: 0.36,
        range: 6.5,
        area: 1.3,
        count: 1,
        pierce: 99,
        speed: 18,
        knockback: 3.4,
        ch: "░",
        color: PALETTE.weaponPlasma,
        innerCh: null,
        innerColor: null,
        desc: "360° laajeneva paineaalto, joka työntää ympäröivää parvea ulospäin.",
      },
      {
        level: 2,
        damage: 22,
        fireRate: 0.36,
        range: 9.0,
        area: 1.3,
        count: 1,
        pierce: 99,
        speed: 18,
        knockback: 3.4,
        ch: "▒",
        color: PALETTE.weaponPlasma,
        innerCh: "·",
        innerColor: PALETTE.weaponIce,
        desc: "+38% kantama (6.5 → 9.0 solun säde).",
      },
      {
        level: 3,
        damage: 22,
        fireRate: 0.36,
        range: 9.0,
        area: 1.3,
        count: 2,
        pierce: 99,
        speed: 18,
        knockback: 3.4,
        ch: "▒",
        color: PALETTE.weaponPlasma,
        innerCh: "·",
        innerColor: PALETTE.weaponIce,
        desc: "+1 peräkkäinen aalto (tuplapulssi).",
      },
      {
        level: 4,
        damage: 42,
        fireRate: 0.36,
        range: 9.0,
        area: 1.3,
        count: 2,
        pierce: 99,
        speed: 18,
        knockback: 3.4,
        ch: "▓",
        color: PALETTE.weaponElectric,
        innerCh: "░",
        innerColor: PALETTE.weaponPlasma,
        desc: "+91% vahinko (22 → 42) per aalto.",
      },
      {
        level: 5,
        damage: 42,
        fireRate: 0.36,
        range: 9.0,
        area: 1.3,
        count: 3,
        pierce: 99,
        speed: 18,
        knockback: 3.4,
        ch: "▓",
        color: PALETTE.weaponElectric,
        innerCh: "░",
        innerColor: PALETTE.weaponPlasma,
        desc: "MAX: +1 peräkkäinen aalto (3 peräkkäistä täysaaltoa).",
      },
    ],
  },
};

export const PASSIVES = {
  magnet: {
    id: "magnet",
    name: "Magneetti",
    icon: "◉",
    color: PALETTE.xpMedium,
    maxLevel: 5,
    stepValue: 0.35,
    desc: "+35% XP-kristallien ja esineiden magneettisäde.",
  },
  speed: {
    id: "speed",
    name: "Nopeus",
    icon: "»",
    color: PALETTE.weaponIce,
    maxLevel: 5,
    stepValue: 0.12,
    desc: "+12% liikkumisnopeus parven väistelyyn.",
  },
  might: {
    id: "might",
    name: "Vahinko",
    icon: "★",
    color: PALETTE.weaponSpark,
    maxLevel: 5,
    stepValue: 0.25,
    desc: "+25% lisävahinko kaikkiin hyökkäyksiin.",
  },
  vitality: {
    id: "vitality",
    name: "Max HP",
    icon: "+",
    color: PALETTE.healBright,
    maxLevel: 5,
    stepValue: 2,
    desc: "+2 maksimi-HP ja parantaa heti +2 HP.",
  },
};

export const PICKUP_CONFIG = {
  xpTiers: [
    { minValue: 8, ch: "◆", color: PALETTE.xpLarge },
    { minValue: 3, ch: "♦", color: PALETTE.xpMedium },
    { minValue: 1, ch: "▫", color: PALETTE.xpSmall },
  ],
  magnetSpeed: 22.0,
  magnetAccel: 45.0,
  healDropChance: 0.004,
  healLowHpChance: 0.012,
  healMinDropInterval: 25,
  healAmount: 2,
  maxPickups: 220,
  despawnRadius: 95.0,
};

export const XP_CONFIG = {
  baseXp: 5,
  xpPerLevel: 4,
  xpScale: 1.18,
};

export const PARTICLE_CONFIG = {
  maxParticles: 260,
  despawnRadius: 70.0,
};

export const AUDIO_CONFIG = {
  masterVolume: 0.22,
  defaultMuted: false,
};