/** Coque SILO : cylindre monumental autour de la ville (mode « shell »). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../core/rng';

const R = 66;
const WALL_TOP = 88;
const HOLE_R = 24;
const GAP_AZ = Math.PI / 4;
const GAP_HALF = 0.95;

function inGap(az: number): boolean {
  let d = az - GAP_AZ;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d) < GAP_HALF + 0.06;
}

interface QuadSink {
  pos: number[];
  pushQuad(a: number[], b: number[], c: number[], d: number[]): void;
}

function createQuadSink(): QuadSink {
  return {
    pos: [],
    pushQuad(a, b, c, d) {
      this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  };
}

function sinkToGeometry(sink: QuadSink): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(sink.pos, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildSpiralWalkway(deckMat: THREE.Material, railMat: THREE.Material): { deck: THREE.Mesh; rail: THREE.Mesh; lampSpots: THREE.Vector3[] } {
  const TURNS = 5;
  const RISE_PER_TURN = 11.5;
  const Y0 = 7;
  const W_IN = R - 0.7;
  const W_OUT = R - 3.4;
  const STEPS = 240;
  const TOTAL_RISE = TURNS * RISE_PER_TURN;
  const TOTAL_ARC = TURNS * Math.PI * 2;

  const deck = createQuadSink();
  const rail = createQuadSink();
  const lampSpots: THREE.Vector3[] = [];

  for (let i = 0; i < STEPS; i++) {
    const f0 = i / STEPS;
    const f1 = (i + 1) / STEPS;
    const a0 = GAP_AZ + f0 * TOTAL_ARC;
    const a1 = GAP_AZ + f1 * TOTAL_ARC;
    const y0 = Y0 + f0 * TOTAL_RISE;
    const y1 = Y0 + f1 * TOTAL_RISE;
    if (inGap(a0) || inGap(a1)) continue;

    const p = (az: number, rr: number, y: number): number[] => [Math.sin(az) * rr, y, Math.cos(az) * rr];
    deck.pushQuad(p(a0, W_IN, y0), p(a1, W_IN, y1), p(a1, W_OUT, y1), p(a0, W_OUT, y0));

    const RH = 1.05;
    rail.pushQuad(
      p(a0, W_OUT, y0),
      p(a1, W_OUT, y1),
      p(a1, W_OUT, y1 + RH),
      p(a0, W_OUT, y0 + RH)
    );

    if (i % 30 === 12) lampSpots.push(new THREE.Vector3(Math.sin(a0) * (W_OUT - 0.2), y0 + 1.15, Math.cos(a0) * (W_OUT - 0.2)));
  }

  return {
    deck: new THREE.Mesh(sinkToGeometry(deck), deckMat),
    rail: new THREE.Mesh(sinkToGeometry(rail), railMat),
    lampSpots
  };
}

function buildNamePlate(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#171310';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#ff9d3b';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 108);
  ctx.fillStyle = '#ffc07a';
  ctx.font = '700 58px ui-monospace, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SILO · 18', 256, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.8,
    metalness: 0.15,
    emissive: new THREE.Color('#ff9d3b'),
    emissiveMap: tex,
    emissiveIntensity: 0.5
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(17, 4.25), mat);
  plate.userData.sectionSurface = true;
  return plate;
}

/** Construit la paroi, la spirale, les lampes et le plafond troué. */
export function buildSiloShell(): { group: THREE.Group } {
  const rng = createRng('silo-shell', 'massing');
  const group = new THREE.Group();
  const rngNext = () => rng.next();

  const concrete = new THREE.MeshStandardMaterial({
    color: '#282420',
    roughness: 0.95,
    metalness: 0.06,
    side: THREE.DoubleSide
  });
  const steel = new THREE.MeshStandardMaterial({
    color: '#1b1815',
    roughness: 0.55,
    metalness: 0.45,
    side: THREE.DoubleSide
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#241d12',
    emissive: new THREE.Color('#ff9d3b'),
    emissiveIntensity: 1.7
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: '#ffdca8',
    transparent: true,
    opacity: 0.055,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const dummy = new THREE.Object3D();

  const wallThetaStart = GAP_AZ + GAP_HALF;
  const wallThetaLen = Math.PI * 2 - GAP_HALF * 2;
  const wallGeo = new THREE.CylinderGeometry(R, R, WALL_TOP + 6, 56, 1, true, wallThetaStart, wallThetaLen);
  const wall = new THREE.Mesh(wallGeo, concrete);
  wall.userData.sectionSurface = true;
  wall.position.y = (WALL_TOP + 6) / 2 - 6;
  group.add(wall);

  for (let y = 4; y <= WALL_TOP - 2; y += 12) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(R - 0.4, 0.6, 6, 72), steel);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = y;
    group.add(rib);
  }

  for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
    const az = a;
    let d = az - GAP_AZ;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) < GAP_HALF + 0.08) continue;
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.5, WALL_TOP - 4, 1.1), steel);
    seam.position.set(Math.sin(az) * (R - 0.75), (WALL_TOP - 4) / 2 - 2, Math.cos(az) * (R - 0.75));
    seam.rotation.y = az;
    group.add(seam);
  }

  const pipeCount = 6;
  for (let i = 0; i < pipeCount; i++) {
    const az = rngNext() * Math.PI * 2;
    let d = az - GAP_AZ;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) < GAP_HALF + 0.25) continue;
    const pr = 1 + rngNext() * 1.3;
    const pr2 = pr + 1.6;
    const px = Math.sin(az) * (R - pr2);
    const pz = Math.cos(az) * (R - pr2);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, WALL_TOP + 2, 10), steel);
    pipe.position.set(px, (WALL_TOP + 2) / 2 - 4, pz);
    group.add(pipe);
    for (const cy of [18, 42, 66]) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(pr + 0.25, 0.28, 5, 14), steel);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(px, cy, pz);
      group.add(collar);
    }
  }

  for (const cy of [54, 71]) {
    const az = GAP_AZ + Math.PI * (rngNext() > 0.5 ? 0.62 : 1.38);
    const len = 17 + rngNext() * 9;
    const walk = new THREE.Mesh(new THREE.BoxGeometry(len, 0.45, 2.1), steel);
    walk.position.set(Math.sin(az) * (R - len / 2 - 1), cy, Math.cos(az) * (R - len / 2 - 1));
    walk.rotation.y = az;
    group.add(walk);
    const tipX = Math.sin(az) * (R - len - 1);
    const tipZ = Math.cos(az) * (R - len - 1);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.7), lampMat);
    lamp.position.set(tipX, cy + 0.6, tipZ);
    lamp.rotation.y = az;
    group.add(lamp);
  }

  const spiral = buildSpiralWalkway(
    new THREE.MeshStandardMaterial({ color: '#211d19', roughness: 0.9, metalness: 0.1, side: THREE.DoubleSide }),
    steel
  );
  group.add(spiral.deck, spiral.rail);
  if (spiral.lampSpots.length > 0) {
    const spotGeo = new THREE.BoxGeometry(0.7, 0.35, 0.5);
    const spots = new THREE.InstancedMesh(spotGeo, lampMat, spiral.lampSpots.length);
    spiral.lampSpots.forEach((p, i) => {
      dummy.position.copy(p);
      dummy.rotation.set(0, Math.atan2(p.x, p.z), 0);
      dummy.updateMatrix();
      spots.setMatrixAt(i, dummy.matrix);
    });
    group.add(spots);
  }

  const lampCount = 84;
  const lampGeo = mergeGeometries(
    Array.from({ length: 1 }, () => new THREE.BoxGeometry(0.9, 1.5, 0.32)),
    false
  ) ?? new THREE.BoxGeometry(0.9, 1.5, 0.32);
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, lampCount);
  let placed = 0;
  let guard = 0;
  while (placed < lampCount && guard++ < 800) {
    const az = rngNext() * Math.PI * 2;
    let d = az - GAP_AZ;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) < GAP_HALF + 0.15) continue;
    const y = 8 + rngNext() * (WALL_TOP - 16);
    dummy.position.set(Math.sin(az) * (R - 0.95), y, Math.cos(az) * (R - 0.95));
    dummy.rotation.set(0, az, 0);
    dummy.updateMatrix();
    lamps.setMatrixAt(placed++, dummy.matrix);
  }
  lamps.count = placed;
  group.add(lamps);

  const ceilGeo = new THREE.RingGeometry(HOLE_R, R + 2.5, 48, 1);
  const ceil = new THREE.Mesh(ceilGeo, concrete);
  ceil.userData.sectionSurface = true;
  ceil.rotation.x = -Math.PI / 2;
  ceil.position.y = WALL_TOP;
  group.add(ceil);

  const mouth = new THREE.Mesh(new THREE.TorusGeometry(HOLE_R + 0.6, 0.9, 6, 40), steel);
  mouth.rotation.x = Math.PI / 2;
  mouth.position.y = WALL_TOP;
  group.add(mouth);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 24, WALL_TOP - 16, 22, 1, true), glowMat);
  shaft.position.y = (WALL_TOP - 16) / 2 + 14;
  group.add(shaft);

  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(4.5, 10, WALL_TOP - 20, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#fff3d8',
      transparent: true,
      opacity: 0.09,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  core.position.y = (WALL_TOP - 20) / 2 + 16;
  group.add(core);

  for (let k = 0; k < 6; k++) {
    const ringR = HOLE_R * (0.78 - k * 0.09);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.32, 6, 36), lampMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = WALL_TOP - 9 - k * 9.5;
    group.add(ring);
    const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.22, 9.5, 0.22), steel);
    hanger.position.set(0, ring.position.y + 4.75, 0);
    if (k > 0) group.add(hanger);
  }

  const wellLight = new THREE.PointLight('#ffd9a0', 900, 240, 1.7);
  wellLight.position.set(0, 42, 0);
  group.add(wellLight);

  const plate = buildNamePlate();
  plate.position.set(Math.sin(GAP_AZ) * (R - 1.1), 74, Math.cos(GAP_AZ) * (R - 1.1));
  plate.rotation.y = GAP_AZ;
  group.add(plate);

  const skylight = new THREE.Mesh(
    new THREE.CircleGeometry(HOLE_R - 1.5, 24),
    new THREE.MeshBasicMaterial({ color: '#ffe9c4' })
  );
  skylight.rotation.x = Math.PI / 2;
  skylight.position.y = WALL_TOP - 0.6;
  group.add(skylight);

  return { group };
}
