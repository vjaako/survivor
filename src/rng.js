// Deterministinen Mulberry32-satunnaislukugeneraattori toistettaviin 100+ siemenen regressiotesteihin.
// Ei riipu selaimesta eikä localStoragesta (toimii identtisesti Nodessa ja selaimessa).

export function seedToUint32(seed = 1) {
  if (typeof seed === "number" && Number.isFinite(seed)) {
    return Math.floor(seed) >>> 0;
  }
  const str = String(seed ?? "1");
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed = 1) {
  const initialSeed = seedToUint32(seed);
  let state = initialSeed;

  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  next.seed = initialSeed;
  next.next = next;
  next.range = (min, max) => min + next() * (max - min);
  next.int = (min, max) => min + Math.floor(next() * (max - min + 1));
  next.chance = (prob) => next() < prob;
  next.fork = (salt = "fork") => createRng(`${initialSeed}:${salt}`);

  return next;
}

// Ajaa funktion annetun PRNG:n alaisuudessa siten, ettei yksikään simulaatiomoduuli vuoda Math.random()-kutsuja.
export function withRng(rng, fn) {
  if (typeof rng !== "function" || Math.random === rng) {
    return fn();
  }
  const prev = Math.random;
  Math.random = rng;
  try {
    return fn();
  } finally {
    Math.random = prev;
  }
}

export function withSeededRandom(seed, fn) {
  const rng = createRng(seed);
  return withRng(rng, () => fn(rng));
}