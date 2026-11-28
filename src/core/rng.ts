/** Générateur déterministe (Mulberry32) : même graine + canal => même suite. */
export type RngNext = () => number;

export interface RNG {
  next(): number;
  range(min: number, max: number): number;
  int(minInclusive: number, maxExclusive: number): number;
  pick<T>(arr: readonly T[]): T;
  pickWeighted<T>(entries: ReadonlyArray<readonly [T, number]>): T;
  chance(p: number): boolean;
}

function mulberry32(seed: number): RngNext {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hache une chaîne en entier 32 bits pour initialiser Mulberry32. */
function hashString(str: string): number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Crée un RNG isolé par canal (terrain, routes, architecture…) pour ne pas les mélanger. */
export function createRng(seedStr: string, channel: string): RNG {
  const rand = mulberry32(hashString(`${seedStr}::${channel}`));
  const api: RNG = {
    next: rand,
    range(min, max) {
      return min + (max - min) * rand();
    },
    int(min, max) {
      return Math.floor(min + (max - min) * rand());
    },
    pick(arr) {
      return arr[Math.floor(rand() * arr.length)];
    },
    pickWeighted(entries) {
      let sum = 0;
      for (const [, w] of entries) sum += w;
      let r = rand() * sum;
      for (const [v, w] of entries) {
        r -= w;
        if (r <= 0) return v;
      }
      return entries[entries.length - 1][0];
    },
    chance(p) {
      return rand() < p;
    }
  };
  return api;
}

export function randomSeedString(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) {
    s += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return s;
}
