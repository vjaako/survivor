// Keskitetty säätö- ja väripalettitiedosto.
// Muokkaa numeroita täällä — muutokset tulevat heti voimaan selainpäivityksellä (F5).

export const PALETTE = {
  // Tausta & maasto (matala kontrasti)
  bg: "#0d1117",
  terrain: "#262e3d",

  // Pelaaja (@) ja liikejälki
  player: "#f8fafc",
  playerTrail: ["#94a3b8", "#64748b", "#475569"],
  playerHurtFlash: "#ef4444",

  // Viholliset & vaara (punainen/oranssi/karmiini = AINA vaara pelaajalle)
  dangerRed: "#ef4444",
  dangerOrange: "#f97316",
  dangerCrimson: "#e11d48",
  dangerWarning: "#ff3b30",

  // Parannus & terveys (vihreä = parantaa)
  heal: "#22c55e",
  healBright: "#4ade80",

  // XP-kristallit (sininen/syaani/indigo = XP)
  xpSmall: "#38bdf8",
  xpMedium: "#22d3ee",
  xpLarge: "#818cf8",

  // Aarre & valuutta (kulta = arvotavaraa / pysyvää edistystä)
  gold: "#facc15",
  goldBright: "#fbbf24",

  // Pelaajan aseet (korkeaenergia-sävyt — ei koskaan vaaranpunaista/oranssia)
  weaponIce: "#7dd3fc",
  weaponElectric: "#e0f2fe",
  weaponSpark: "#fef08a",
  weaponPlasma: "#c084fc",
  weaponAcid: "#a3e635",

  // Välitön osumavälähdys
  hitFlash: "#ffffff",
};

export const GRID_CONFIG = {
  targetCols: 50,
  aspectRatio: 17 / 11,
};

export const PLAYER_CONFIG = {
  maxSpeed: 15.0,       // liikkumisnopeus (solua / s)
  accel: 95.0,          // kiihdytys
  friction: 75.0,       // jarrutus
  maxHp: 5,             // aloitus-HP
  invulnDuration: 0.75, // kuolemattomuusaika osuman jälkeen (s)
  pickupRadius: 5.5,    // magneetti-imun aloitussäde (solua)
  collectRadius: 1.05,  // etäisyys, jolla esine poimitaan (solua)
  contactRadius: 1.05,  // etäisyys, jolla vihollinen tekee vahinkoa (solua)
};

export const ENEMY_CONFIG = {
  spawnInterval: 0.82,     // uusi vihollinen X sekunnin välein
  maxEnemies: 180,         // maksimimäärä muistissa
  separationRadius: 1.65,  // etäisyys, jolla viholliset alkavat tönäistä toisiaan
  separationStrength: 11.0,
  minSpawnPlayerDist: 6.0,
  minSpawnEnemyDist: 1.6,
  spawnPadding: 5.0,
  activeRadius: 75.0,
  despawnRadius: 95.0,
  hitFlashDuration: 0.08,  // valkoisen osumavälähdyksen kesto (s)
};

export const ENEMY_TYPES = {
  swarmer: {
    id: "swarmer",
    name: "Parveilija",
    speed: 5.2,          // perusnopeus (solua / s)
    speedVariance: 1.6,  // satunnainen lisänopeus 0..1.6
    hp: 15,              // 2 osumaa Lv 1 aseella -> 1 osuma Lv 3 tai Vahinko-passiivilla
    damage: 1,
    xpValue: 1,
    ch: "e",
    color: PALETTE.dangerRed,
    material: "flesh",
    size: 1,
  },
};

export const WEAPONS = {
  pulse: {
    id: "pulse",
    name: "Pulssitykki",
    icon: "✦",
    maxLevel: 5,
    impactStyle: "pulse",
    // Jokaisella tasolla kaikki 8 säädettävää parametria + visuaalinen ilme ruudukossa
    levels: [
      {
        level: 1,
        damage: 10,
        fireRate: 1.5,    // laukausta / sekunti (cooldown = 1 / fireRate)
        range: 14,        // kantama soluina
        area: 1.1,        // osumasäde soluina
        count: 1,         // ammusten määrä per laukaus
        pierce: 0,        // lävistettävien lisävihollisten määrä
        speed: 28,        // ammuksen nopeus (solua / s)
        knockback: 1.4,   // tönäisy soluina osuessa
        ch: "*",
        color: PALETTE.weaponIce,
        tailCh: null,
        tailColor: null,
        tailLength: 0,
        auraCh: null,
        auraColor: null,
        desc: "Automaattinen jääsininen pulssiammus lähimpään viholliseen.",
      },
      {
        level: 2,
        damage: 14,
        fireRate: 1.75,
        range: 16,
        area: 1.25,
        count: 2,
        pierce: 0,
        speed: 30,
        knockback: 1.6,
        ch: "✦",
        color: PALETTE.weaponElectric,
        tailCh: "·",
        tailColor: PALETTE.weaponIce,
        tailLength: 1,
        auraCh: null,
        auraColor: null,
        desc: "2 sähkövalkoista ammusta, +40% vahinko ja nopeampi tulinopeus.",
      },
      {
        level: 3,
        damage: 18,
        fireRate: 2.0,
        range: 18,
        area: 1.4,
        count: 2,
        pierce: 1,
        speed: 33,
        knockback: 1.8,
        ch: "✦",
        color: PALETTE.weaponSpark,
        tailCh: "∙",
        tailColor: PALETTE.weaponIce,
        tailLength: 1,
        auraCh: null,
        auraColor: null,
        desc: "Lävistää +1 vihollisen, salamakeltainen energia ja 1-osuman tuho Parveilijaan.",
      },
      {
        level: 4,
        damage: 24,
        fireRate: 2.25,
        range: 20,
        area: 1.65,
        count: 3,
        pierce: 1,
        speed: 36,
        knockback: 2.1,
        ch: "✶",
        color: PALETTE.weaponSpark,
        tailCh: "•",
        tailColor: PALETTE.weaponElectric,
        tailLength: 2,
        auraCh: "·",
        auraColor: PALETTE.weaponIce,
        desc: "3 ammuksen viuhka, laajempi osuma-alue sivukipinöillä ja vahvempi tönäisy.",
      },
      {
        level: 5,
        damage: 32,
        fireRate: 2.6,
        range: 22,
        area: 1.95,
        count: 4,
        pierce: 2,
        speed: 40,
        knockback: 2.5,
        ch: "✸",
        color: PALETTE.weaponPlasma,
        tailCh: "•",
        tailColor: PALETTE.weaponElectric,
        tailLength: 2,
        auraCh: "·",
        auraColor: PALETTE.weaponElectric,
        desc: "MAX: 4 lävistävää plasmapulssia, suuri osuma-aura ja hurja tulinopeus.",
      },
    ],
  },
};

export const PASSIVES = {
  magnet: {
    id: "magnet",
    name: "Magneetti",
    icon: "◎",
    color: PALETTE.xpMedium,
    maxLevel: 5,
    stepValue: 0.35, // +35% keräyssäde per taso
    desc: "+35% XP-kristallien ja esineiden magneettisäde.",
  },
  speed: {
    id: "speed",
    name: "Nopeus",
    icon: "»",
    color: PALETTE.weaponIce,
    maxLevel: 5,
    stepValue: 0.12, // +12% liikkumisnopeus per taso
    desc: "+12% liikkumisnopeus parven väistelyyn.",
  },
  might: {
    id: "might",
    name: "Vahinko",
    icon: "★",
    color: PALETTE.weaponSpark,
    maxLevel: 5,
    stepValue: 0.25, // +25% asevahinko per taso
    desc: "+25% lisävahinko kaikkiin hyökkäyksiin.",
  },
  vitality: {
    id: "vitality",
    name: "Max HP",
    icon: "+",
    color: PALETTE.healBright,
    maxLevel: 5,
    stepValue: 2, // +2 Max HP & välitön parannus +2 HP
    desc: "+2 maksimi-HP ja parantaa heti +2 HP.",
  },
};

export const PICKUP_CONFIG = {
  xpTiers: [
    { minValue: 8, ch: "◆", color: PALETTE.xpLarge },
    { minValue: 3, ch: "♦", color: PALETTE.xpMedium },
    { minValue: 1, ch: "·", color: PALETTE.xpSmall },
  ],
  magnetSpeed: 22.0,     // alkunopeus kun esine alkaa imeytyä (solua / s)
  magnetAccel: 45.0,     // imeytymisen kiihtyvyys
  healDropChance: 0.04,  // pudotustodennäköisyys kun HP on täysi (4%)
  healLowHpChance: 0.10, // pudotustodennäköisyys kun HP on vajaa (10%)
  healAmount: 2,         // montako HP:ta "+" palauttaa
  maxPickups: 220,       // suojaraja muistille (yhdistää ylimääräiset XP-kristallit)
  despawnRadius: 95.0,
};

export const XP_CONFIG = {
  baseXp: 5,      // Lv 1 -> Lv 2 vaatii 5 XP (nopea ensimmäinen tasonnousu)
  xpPerLevel: 4,
  xpScale: 1.18,
};