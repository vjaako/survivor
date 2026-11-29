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

  // Materiaalireaktiot (kuolleen vihollisen himmenevät roiskeet)
  fleshSplatter: "#b91c1c",
  fleshDark: "#7f1d1d",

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
  spawnInterval: 2.00,     // uusi vihollinen X sekunnin välein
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
    speedVariance: 1.6,  // satunnainen lisänopeus 0..1.6
    hp: 50,              // 2 osumaa Lv 1 aseella -> 1 osuma Lv 3 tai Vahinko-passiivilla
    damage: 1,
    xpValue: 1,
    ch: "e",
    color: PALETTE.dangerRed,
    material: "flesh",
    size: 1,
  },
};

// LUKITTU VISUAALISÄÄNTÖ KAIKISSA ASEISSA:
// - Kun ammusten määrä (count) kasvaa -> yksittäisen panoksen ulkonäkö pysyy SAMANA.
// - Kun yksittäisen panoksen teho (damage/area/pierce) kasvaa -> ulkonäkö MUUTTUU.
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
        damage: 10,
        fireRate: 0.8,    // laukausta / s
        range: 14,        // kantama soluina
        area: 1.1,        // osumasäde soluina
        count: 1,         // ammusten määrä
        pierce: 0,        // lävistys
        speed: 28,        // nopeus (solua / s)
        knockback: 1.4,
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
        // MÄÄRÄPÄIVITYS (count 1 -> 2): panoksen ulkonäkö pysyy täysin samana!
        level: 2,
        damage: 10,
        fireRate: 0.8,
        range: 15,
        area: 1.1,
        count: 2,
        pierce: 0,
        speed: 29,
        knockback: 1.4,
        ch: "*",
        color: PALETTE.weaponIce,
        tailCh: null,
        tailColor: null,
        tailLength: 0,
        auraCh: null,
        auraColor: null,
        desc: "+1 ammus (2 rinnakkaista pulssia).",
      },
      {
        // TEHOPÄIVITYS (damage 10 -> 16, pierce 0 -> 1): ulkonäkö kirkastuu + jälkihäntä
        level: 3,
        damage: 16,
        fireRate: 1.9,
        range: 17,
        area: 1.3,
        count: 2,
        pierce: 1,
        speed: 33,
        knockback: 1.8,
        ch: "✦",
        color: PALETTE.weaponElectric,
        tailCh: "·",
        tailColor: PALETTE.weaponIce,
        tailLength: 1,
        auraCh: null,
        auraColor: null,
        desc: "Vahvempi sähkövalkoinen pulssi, lävistää +1 vihollisen (1-osuman tuho Parveilijaan).",
      },
      {
        // MÄÄRÄPÄIVITYS (count 2 -> 3): panoksen ulkonäkö pysyy samana kuin Lv 3!
        level: 4,
        damage: 16,
        fireRate: 2.15,
        range: 19,
        area: 1.3,
        count: 3,
        pierce: 1,
        speed: 35,
        knockback: 1.8,
        ch: "✦",
        color: PALETTE.weaponElectric,
        tailCh: "·",
        tailColor: PALETTE.weaponIce,
        tailLength: 1,
        auraCh: null,
        auraColor: null,
        desc: "+1 ammus (3 lävistävän pulssin viuhka) ja pidempi kantama.",
      },
      {
        // TEHOPÄIVITYS (damage 16 -> 28, pierce 1 -> 2, area 1.3 -> 1.85): plasmapulssi + aura
        level: 5,
        damage: 28,
        fireRate: 2.45,
        range: 21,
        area: 1.85,
        count: 3,
        pierce: 2,
        speed: 39,
        knockback: 2.4,
        ch: "✸",
        color: PALETTE.weaponPlasma,
        tailCh: "•",
        tailColor: PALETTE.weaponElectric,
        tailLength: 2,
        auraCh: "·",
        auraColor: PALETTE.weaponIce,
        desc: "MAX: Voimakas plasmapulssi, lävistää +2 vihollista ja suuri energia-aura.",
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
        damage: 9,
        fireRate: 2.2,    // osumatiheys samaan viholliseen (osumaa / s)
        range: 4.4,       // kiertoradan säde soluina
        area: 1.25,       // yksittäisen kiertäjän osumasäde
        count: 2,         // kiertäjien määrä
        pierce: 99,       // kulkee vihollisten läpi
        speed: 2.7,       // kulmanopeus (rad / s)
        knockback: 1.8,
        ch: "◦",
        color: PALETTE.weaponIce,
        tailCh: "·",
        tailColor: PALETTE.weaponIce,
        tailLength: 2,
        auraCh: null,
        auraColor: null,
        desc: "2 jääsinistä energiakehää kiertää ympärilläsi ja tönii parvea loitommalle.",
      },
      {
        // MÄÄRÄPÄIVITYS (count 2 -> 3): sama ulkonäkö kuin Lv 1
        level: 2,
        damage: 9,
        fireRate: 2.2,
        range: 4.5,
        area: 1.25,
        count: 3,
        pierce: 99,
        speed: 2.95,
        knockback: 1.8,
        ch: "◦",
        color: PALETTE.weaponIce,
        tailCh: "·",
        tailColor: PALETTE.weaponIce,
        tailLength: 2,
        auraCh: null,
        auraColor: null,
        desc: "+1 kiertäjä (3 kehää) ja hieman nopeampi pyöriminen.",
      },
      {
        // TEHOPÄIVITYS (damage 9 -> 16, area 1.25 -> 1.55): uusi symboli ◎ ja sähkövalkoinen väri
        level: 3,
        damage: 16,
        fireRate: 2.5,
        range: 4.8,
        area: 1.55,
        count: 3,
        pierce: 99,
        speed: 3.15,
        knockback: 2.3,
        ch: "◎",
        color: PALETTE.weaponElectric,
        tailCh: "∙",
        tailColor: PALETTE.weaponIce,
        tailLength: 2,
        auraCh: null,
        auraColor: null,
        desc: "Vahvistetut sähkövalkoiset kehät: +78% vahinko, laajempi osuma ja kovempi tönäisy.",
      },
      {
        // MÄÄRÄPÄIVITYS (count 3 -> 4): sama ulkonäkö kuin Lv 3
        level: 4,
        damage: 16,
        fireRate: 2.5,
        range: 5.0,
        area: 1.55,
        count: 4,
        pierce: 99,
        speed: 3.45,
        knockback: 2.3,
        ch: "◎",
        color: PALETTE.weaponElectric,
        tailCh: "∙",
        tailColor: PALETTE.weaponIce,
        tailLength: 2,
        auraCh: null,
        auraColor: null,
        desc: "+1 kiertäjä (4 suojaavaa kehää) ja nopeampi kierros.",
      },
      {
        // TEHOPÄIVITYS (damage 16 -> 26, area 1.55 -> 1.9): happo-lime ◈ + kipinäaura
        level: 5,
        damage: 26,
        fireRate: 2.9,
        range: 5.3,
        area: 1.9,
        count: 4,
        pierce: 99,
        speed: 3.8,
        knockback: 2.9,
        ch: "◈",
        color: PALETTE.weaponAcid,
        tailCh: "•",
        tailColor: PALETTE.weaponElectric,
        tailLength: 3,
        auraCh: "·",
        auraColor: PALETTE.weaponAcid,
        desc: "MAX: Ylikuormitetut happo-lime-terät, valtava vahinko ja suojaava kipinäaura.",
      },
    ],
  },

  lightning: {
    id: "lightning",
    name: "Ketjusalama",
    icon: "⚡",
    maxLevel: 5,
    impactStyle: "lightning",
    levels: [
      {
        level: 1,
        damage: 12,
        fireRate: 0.72,   // salamaniskua / s
        range: 14,        // ensimmäisen kohteen kantama
        area: 7.5,        // hyppy-etäisyys kohteesta seuraavaan
        count: 2,         // ketjun kohteiden määrä
        pierce: 0,
        speed: 0.22,      // näkyvän valokaaren kesto (s)
        knockback: 0.7,
        ch: "×",          // ruudukon osumamerkki (yksileveä)
        arcCh: "~",       // ruudukon kaarimerkki
        color: PALETTE.weaponSpark,
        secondaryColor: PALETTE.weaponIce,
        thick: false,
        desc: "Iskee salamakeltaisen ketjusalaman, joka hyppii 2 viholliseen.",
      },
      {
        // MÄÄRÄPÄIVITYS (count 2 -> 3 kohdetta): sama ulkonäkö kuin Lv 1
        level: 2,
        damage: 12,
        fireRate: 0.82,
        range: 15,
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
        desc: "+1 ketjuhyppy (3 kohdetta) ja hieman nopeampi lataus.",
      },
      {
        // TEHOPÄIVITYS (damage 12 -> 20, area 7.5 -> 9.5): uusi ulkonäkö ┼ / ≈ sähkövalkoinen
        level: 3,
        damage: 20,
        fireRate: 0.9,
        range: 16,
        area: 9.5,
        count: 3,
        pierce: 0,
        speed: 0.26,
        knockback: 1.1,
        ch: "┼",
        arcCh: "≈",
        color: PALETTE.weaponElectric,
        secondaryColor: PALETTE.weaponSpark,
        thick: false,
        desc: "Korkeajännitekaari: +67% vahinko ja pidempi hyppysäde vihollisten välillä.",
      },
      {
        // MÄÄRÄPÄIVITYS (count 3 -> 5 kohdetta): sama ulkonäkö kuin Lv 3
        level: 4,
        damage: 20,
        fireRate: 1.0,
        range: 17,
        area: 9.5,
        count: 5,
        pierce: 0,
        speed: 0.26,
        knockback: 1.1,
        ch: "┼",
        arcCh: "≈",
        color: PALETTE.weaponElectric,
        secondaryColor: PALETTE.weaponSpark,
        thick: false,
        desc: "+2 ketjuhyppyä (yhteensä 5 kohdetta) ja nopeampi iskuväli.",
      },
      {
        // TEHOPÄIVITYS (damage 20 -> 34, area 9.5 -> 12): plasma-valokaari ╬ / ═ + sivukipinät
        level: 5,
        damage: 34,
        fireRate: 1.15,
        range: 19,
        area: 12.0,
        count: 5,
        pierce: 0,
        speed: 0.3,
        knockback: 1.6,
        ch: "╬",
        arcCh: "═",
        color: PALETTE.weaponPlasma,
        secondaryColor: PALETTE.weaponSpark,
        thick: true,
        desc: "MAX: Kipinöivä plasmavalokaari, valtava vahinko ja 12 solun hyppysäde.",
      },
    ],
  },

  shockwave: {
    id: "shockwave",
    name: "Iskuaalto",
    icon: "◎",
    maxLevel: 5,
    impactStyle: "shockwave",
    levels: [
      {
        level: 1,
        damage: 11,
        fireRate: 0.42,   // aaltosarjaa / s
        range: 6.5,       // maksimisäde soluina
        area: 1.2,        // aaltorenkaan osumapaksuus
        count: 1,         // peräkkäisten renkaiden määrä
        pierce: 99,
        speed: 18,        // laajenemisnopeus (solua / s)
        knockback: 3.4,
        ch: "░",
        color: PALETTE.weaponPlasma,
        innerCh: null,
        innerColor: null,
        desc: "360° laajeneva paineaalto, joka työntää ympäröivää parvea ulospäin.",
      },
      {
        // TEHOPÄIVITYS (damage 11 -> 16, range 6.5 -> 8.0, area 1.2 -> 1.45): ░ -> ▒ + sisähehku
        level: 2,
        damage: 16,
        fireRate: 0.46,
        range: 8.0,
        area: 1.45,
        count: 1,
        pierce: 99,
        speed: 20,
        knockback: 4.2,
        ch: "▒",
        color: PALETTE.weaponPlasma,
        innerCh: "·",
        innerColor: PALETTE.weaponIce,
        desc: "Tiheämpi ja laajempi paineaalto: +45% vahinko, 8 solun säde ja kovempi työntö.",
      },
      {
        // MÄÄRÄPÄIVITYS (count 1 -> 2 peräkkäistä rengasta): sama ulkonäkö kuin Lv 2
        level: 3,
        damage: 16,
        fireRate: 0.5,
        range: 8.0,
        area: 1.45,
        count: 2,
        pierce: 99,
        speed: 20,
        knockback: 4.2,
        ch: "▒",
        color: PALETTE.weaponPlasma,
        innerCh: "·",
        innerColor: PALETTE.weaponIce,
        desc: "Tuplapulssi: lähettää 2 peräkkäistä iskuaaltoa jokaisella laukauksella.",
      },
      {
        // TEHOPÄIVITYS (damage 16 -> 24, range 8.0 -> 9.8, area 1.45 -> 1.8): ▓ sähkövalkoinen + sisä-░
        level: 4,
        damage: 24,
        fireRate: 0.54,
        range: 9.8,
        area: 1.8,
        count: 2,
        pierce: 99,
        speed: 22,
        knockback: 5.2,
        ch: "▓",
        color: PALETTE.weaponElectric,
        innerCh: "░",
        innerColor: PALETTE.weaponPlasma,
        desc: "Sähköistetty täysaalto: +50% vahinko, lähes 10 solun kantama ja jykevä työntö.",
      },
      {
        // MÄÄRÄPÄIVITYS (count 2 -> 3 peräkkäistä rengasta): sama ulkonäkö kuin Lv 4
        level: 5,
        damage: 24,
        fireRate: 0.62,
        range: 9.8,
        area: 1.8,
        count: 3,
        pierce: 99,
        speed: 23,
        knockback: 5.5,
        ch: "▓",
        color: PALETTE.weaponElectric,
        innerCh: "░",
        innerColor: PALETTE.weaponPlasma,
        desc: "MAX: Kolmoispulssi — 3 järeää iskuaaltoa peräkkäin tyhjentää koko lähialueen.",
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

export const PARTICLE_CONFIG = {
  maxParticles: 260,
  despawnRadius: 70.0,
};

export const AUDIO_CONFIG = {
  masterVolume: 0.22,
  defaultMuted: false,
};