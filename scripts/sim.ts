import { computeHeights } from '../src/world/terrain';
import { planRoads } from '../src/world/roadNetwork';
import { findLandBlocks, subdivide } from '../src/world/parcels';
import { zoneParcel } from '../src/world/districts';
import { createRng, randomSeedString } from '../src/core/rng';

const seed = process.argv[2] ?? randomSeedString();
console.log('seed', seed);

function phase(name: string, fn: () => void) {
  const t0 = Date.now();
  fn();
  console.log(name, 'ok', Date.now() - t0, 'ms');
}

let done = false;
setTimeout(() => {
  if (!done) console.log('HANG DETECTED');
}, 4000);

phase('terrain', () => {
  const h = computeHeights(createRng(seed, 'terrain'), 'terraces');
  globalThis.__h = h;
});

const heights: Int16Array = (globalThis as any).__h;

phase('roads', () => {
  const p = planRoads(heights, createRng(seed, 'roads'));
  globalThis.__p = p;
});

const plan = (globalThis as any).__p;

phase('blocks', () => {
  globalThis.__b = findLandBlocks(heights, plan.mask);
});

const blocks = (globalThis as any).__b;
console.log('blocks', blocks.length);

phase('parcels', () => {
  let n = 0;
  for (const b of blocks) {
    n += subdivide(b, 5, createRng(seed, 'parcels')).length;
    if (n > 100000) throw new Error('parcel explosion');
  }
  console.log('parcels total', n);
});

done = true;
console.log('ALL OK');
