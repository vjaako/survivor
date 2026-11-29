// Keskitetty säätö- ja väripalettitiedosto.
// Muokkaa numeroita täällä — muutokset tulevat heti voimaan selainpäivityksellä (F5).

export const PALETTE = {
  // Tausta, maasto & hillitty maahuti (matala kontrasti)
  bg: "#0d1117",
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

  // Vihollisen HP-haalistuminen 4 portaassa: >75%, 50–75%, 25–50%, <=25%
  enemyHpTiers: ["#ef4444", "#c93b3b", "#9e3333", "#732b2b"],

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

  // Aarre & valuutta (kulta = arvotavaraa / pysyvää edistystä)
  gold: "#facc15",
  goldBright: "#fbbf24",

  // Pelaajan aseet (jääminttu, puhdas valkoinen, salamakeltainen, plasma, lime — ei XP-sinistä eikä vaaranpunaista)
  weaponIce: "#99f6e4",
  weaponElectric: "#f8fafc",
  weaponSpark: "#fde047",
  weaponPlasma: "#c084fc",
  weaponAcid: "#a3e635",

  // Välitön osumavälähdys
  hitFlash: "#ffffff",
};

export const GRID_CONFIG = {
  targetCols: 50,
  aspectRatio: 17 / 11,
};

// Kosketusnäytön virtuaalijoystickin herkkyys:
// joystickRadiusPx ~ 24 px ≈ 0.5 cm säde (= ~1 cm halkaisijainen ympyrä kännykällä).
// Kun joystickFollow = true, keskipiste liukuu mukana säteen ylittyessä -> välitön 180° käännös.
export const INPUT_CONFIG = {
  joystickRadiusPx: 24,
  joystickDeadzonePx: 4,
  joystickFollow: true,
};

export const PLAYER_CONFIG = {
  maxSpeed: 15.0,          // liikkumisnopeus (solua / s)
  accel: 95.0,             // kiihdytys
  friction: 75.0,          // jarrutus
  maxHp: 5,                // aloitus-HP
  invulnDuration: 0.75,    // kuolemattomuusaika osuman jälkeen (s)
  reviveHp: 3,             // kuinka monta HP:ta Revive-nappi antaa
  reviveInvulnDuration: 2.0, // suoja-aika henkiinheräämisen jälkeen (s)
  revivePushRadius: 6.5,   // säde, jonka sisältä viholliset työnnetään pois Revivessä
  revivePushDistance: 5.5, // kuinka kauas lähimmät viholliset työnnetään
  pickupRadius: 5.5,       // magneetti-imun aloitussäde (solua)
  collectRadius: 1.05,     // etäisyys, jolla esine poimitaan (solua)
  contactRadius: 1.05,     // etäisyys, jolla vihollinen tekee vahinkoa (solua)
};

export const ENEMY_CONFIG = {
  spawnInterval: 2.0,      // uusi vihollinen X sekunnin välein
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
    speed: 2.5,          // perusnopeus (solua / s)
    speedVariance: 0.8,  // pieni satunnainen lisänopeus 0..0.8
    hp: 50,
    damage: 1,
    xpValue: 1,
    ch: "e",
    color: PALETTE.dangerRed,
    material: "flesh",
    size: 1,
  },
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
        // VAIN count: 1 -> 2 (sama ulkonäkö)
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
        // VAIN damage: 20 -> 35 (tehopäivitys -> uusi ulkonäkö ✦ + häntä)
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
        // VAIN fireRate: 0.8 -> 1.2 (tahtipäivitys -> sama ulkonäkö kuin Lv 3)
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
        // VAIN damage: 35 -> 55 (tehopäivitys -> plasmapulssi ✸ + aura)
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
        // VAIN count: 2 -> 3 (sama ulkonäkö)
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
        // VAIN damage: 18 -> 32 (tehopäivitys -> ◎ sähkövalkoinen)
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
        // VAIN speed: 2.6 -> 3.8 (nopeuspäivitys -> sama ulkonäkö kuin Lv 3)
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
        // VAIN area: 1.25 -> 1.95 (kokopäivitys -> happo-lime ◈ + aura)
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
        // VAIN count: 2 -> 3 (sama ulkonäkö)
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
        // VAIN damage: 25 -> 45 (tehopäivitys -> ┼ / ≈ sähkövalkoinen)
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
        // VAIN count: 3 -> 5 (sama ulkonäkö kuin Lv 3)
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
        // VAIN damage: 45 -> 75 (tehopäivitys -> ╬ / ═ plasma-valokaari + sivukipinät)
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
        // VAIN range: 6.5 -> 9.0 (kokopäivitys -> ▒ + sisä-·)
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
        // VAIN count: 1 -> 2 (sama ulkonäkö kuin Lv 2)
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
        // VAIN damage: 22 -> 42 (tehopäivitys -> ▓ sähkövalkoinen + sisä-░)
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
        // VAIN count: 2 -> 3 (sama ulkonäkö kuin Lv 4)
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
  // Pelkästään geometrisia kristallisymboleita (ei ·-pistettä), jotta XP erottuu aseista
  xpTiers: [
    { minValue: 8, ch: "◆", color: PALETTE.xpLarge },
    { minValue: 3, ch: "♦", color: PALETTE.xpMedium },
    { minValue: 1, ch: "▫", color: PALETTE.xpSmall },
  ],
  magnetSpeed: 22.0,       // alkunopeus kun esine alkaa imeytyä (solua / s)
  magnetAccel: 45.0,       // imeytymisen kiihtyvyys
  healDropChance: 0.004,   // pudotustodennäköisyys täydellä HP:lla (0.4 %)
  healLowHpChance: 0.012,  // pudotustodennäköisyys vajaalla HP:lla (1.2 %)
  healMinDropInterval: 25, // vähintään X sekuntia edellisestä parannuspudotuksesta (0 = ei rajaa)
  healAmount: 2,           // montako HP:ta "+" palauttaa
  maxPickups: 220,         // suojaraja muistille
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