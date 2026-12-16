import { BoxGeometry, CapsuleGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { anchorAt } from '@core/scene/parts';
import type { Steps } from '@core/scene/pacing';
import { FULL_TURN, smoothstep } from '@core/math';
import { BOOSTER } from '../../../model/layout';
import { BOOSTER_STEPS } from '../../../model/booster';
import { BOOSTER_ENGINE_SETS } from '../../../model/engines';
import { BELL_EXIT_Y } from '../../constants';
import { BOOSTER_ENGINE_POINTS } from '../../geometry/engines';
import { Batch, namedGroup } from '../context';
import { tinted } from '../tower/members';
import type { PartContext } from '../context';
import { buildBay } from './bay';
import type { BaySpec, VehicleBody } from './bay';
import { facets, hash, lathe, onRing, slab, wrapUv } from './shapes';
import type { Slab } from './shapes';
import { MACHINED, PAD, finish, steel, toneMap } from './steel';
import type { SteelMaps } from './steel';

const R = BOOSTER.radius;
const SKIRT = 0.55;
const WALL_GAP = 0.08;
const SEGMENTS = 72;
const CATCH_S = 0;
const QUARTER = Math.PI / 2;
const VENT = { bottom: 69.4, top: 71.5, inner: 4.28, ribs: 40, half: 0.1 } as const;
const RIM = { inner: 4.32, depth: 0.5 } as const;
const DOME = { peak: 72, steps: 8 } as const;
const RACEWAY = {
  azimuths: [Math.PI - 0.13, Math.PI + 0.13],
  cover: { inner: R - 0.05, outer: R + 0.26, bottom: 2.4, top: 68.9, half: 0.3 },
  clamp: { inner: R - 0.05, outer: R + 0.34, half: 0.37, height: 0.14 },
  every: 3.6,
  round: 0.08,
} as const;
const FIN = {
  azimuths: [0, QUARTER, -QUARTER],
  root: 4.95,
  frame: 0.1,
  web: 0.07,
  pitch: 0.75,
  tones: { frame: '#a4a8ad', web: '#c4c8cc' },
  deep: 0.42,
  rows: 2,
  lip: { rows: 4, share: 0.06, wall: 0.62, middle: 0.5 },
} as const;
const FIN_BOTTOM = BOOSTER.finHinge - BOOSTER.finDepth / 2;
const POD = { radius: 0.75, length: 1.4, y: 64.6, out: 0.05, flat: 0.6, wide: 1.1 } as const;
const PAD_HEIGHT = 0.2;
const PAD_INSET = 0.09;
const { catchBlock } = BOOSTER;
const BLOCK: Slab = {
  inner: R - 0.1,
  outer: catchBlock.outer,
  bottom: BOOSTER.catchHeight + PAD_HEIGHT,
  top: FIN_BOTTOM,
  half: catchBlock.width / 2,
};
const PAD_SLAB: Slab = {
  inner: catchBlock.inner,
  outer: catchBlock.outer - PAD_INSET,
  bottom: BOOSTER.catchHeight,
  top: BOOSTER.catchHeight + PAD_HEIGHT + 0.02,
  half: catchBlock.width / 2 - PAD_INSET,
};
const ROUND = { block: 0.05 } as const;
const HEAT = { aft: 12, vent: 70.6, ventHalf: 3.4, ventLevel: 0.5, seed: 11 } as const;
const SOOT = { aft: 8, reach: 0.8, level: 0.8, bins: 28, seed: 31, vent: 0.45, rise: 1.6 } as const;
const DARK = { color: '#3a3c40', metalness: 0.8, roughness: 0.5, envMapIntensity: 0.7 } as const;
const FIN_FINISH = {
  color: '#ffffff',
  vertexColors: true,
  metalness: 0.62,
  roughness: 0.46,
  envMapIntensity: 1,
} as const;
const ANCHOR = { hull: Math.PI / 4, below: -1, padInset: 0.55 } as const;

const BAY: BaySpec = {
  part: 'boosterEngines',
  bell: {
    exit: BOOSTER.nozzleExitRadius,
    length: BOOSTER.bellLength,
    throat: 0.24,
    lift: BELL_EXIT_Y,
  },
  points: BOOSTER_ENGINE_POINTS,
  gimballed: BOOSTER_ENGINE_SETS.thirteen.length,
  burns: [
    { set: BOOSTER_ENGINE_SETS.three, off: CATCH_S },
    { set: BOOSTER_ENGINE_SETS.five, off: BOOSTER_STEPS.three },
    { set: BOOSTER_ENGINE_SETS.thirteen, off: BOOSTER_STEPS.five },
  ],
  plate: BOOSTER.bellLength + 1,
  skirt: SKIRT,
  rings: [1.72, 3.08],
  ribs: { count: 20, offset: Math.PI / 20, from: 3.24 },
};

function boosterHeat(_azimuth: number, y: number): number {
  const vent = HEAT.ventLevel * smoothstep(Math.abs(y - HEAT.vent), HEAT.ventHalf, 0);
  return Math.max(smoothstep(y, HEAT.aft, 0), vent);
}

function wobble(azimuth: number): number {
  const at = (azimuth / FULL_TURN) * SOOT.bins;
  const low = Math.floor(at);
  const share = smoothstep(at - low, 0, 1);
  const pick = (bin: number) => hash(SOOT.seed + (bin % SOOT.bins));
  return pick(low) * (1 - share) + pick(low + 1) * share;
}

function boosterSoot(azimuth: number, y: number): number {
  const reach = SOOT.aft * (1 - SOOT.reach / 2 + SOOT.reach * wobble(azimuth));
  const vent = SOOT.vent * smoothstep(y, VENT.bottom - SOOT.rise, VENT.bottom);
  return Math.max(SOOT.level * smoothstep(y, reach, 0), vent);
}

function hull(): BufferGeometry[] {
  const crown = facets(
    [
      [VENT.inner, VENT.top],
      [R, VENT.top],
      [R, BOOSTER.height],
      [RIM.inner, BOOSTER.height],
      [RIM.inner, BOOSTER.height - RIM.depth],
    ],
    SEGMENTS,
  );
  const wall = facets(
    [
      [R - WALL_GAP, SKIRT],
      [R, SKIRT],
      [R, VENT.bottom],
      [VENT.inner, VENT.bottom],
    ],
    SEGMENTS,
  );
  const ribs = Array.from({ length: VENT.ribs }, (_, index) =>
    slab(
      { inner: VENT.inner - 0.02, outer: R, bottom: VENT.bottom, top: VENT.top, half: VENT.half },
      (index * 2 * Math.PI) / VENT.ribs,
    ),
  );
  return [wall, crown, ...ribs, ...raceways(), ...FIN.azimuths.flatMap(finRoot)];
}

function raceways(): BufferGeometry[] {
  const { cover, clamp, every, round } = RACEWAY;
  const clamps = Math.floor((cover.top - cover.bottom) / every);
  return RACEWAY.azimuths.flatMap((azimuth) => [
    slab(cover, azimuth, round),
    ...Array.from({ length: clamps }, (_, index) => {
      const y = cover.bottom + every * (index + 1 / 2);
      return slab({ ...clamp, bottom: y, top: y + clamp.height }, azimuth);
    }),
  ]);
}

function finRoot(azimuth: number): BufferGeometry {
  const pod = new CapsuleGeometry(POD.radius, POD.length, 4, 16).scale(POD.flat, 1, POD.wide);
  return wrapUv(pod.translate(R + POD.out, POD.y, 0).rotateY(-azimuth));
}

function dome(): BufferGeometry {
  const steps = Array.from({ length: DOME.steps + 1 }, (_, step) => (step / DOME.steps) * QUARTER);
  const rise = DOME.peak - VENT.bottom;
  return lathe(
    steps.map((angle) => [VENT.inner * Math.cos(angle), VENT.bottom + rise * Math.sin(angle)]),
    SEGMENTS,
  );
}

function bar(length: number, x: number, z: number, turn: number, width: number, rows = 1) {
  const geometry = new BoxGeometry(length, BOOSTER.finDepth, width, 1, rows).rotateY(turn);
  return geometry.translate(x, BOOSTER.finHinge, z);
}

function lattice(): BufferGeometry[] {
  const inner = FIN.root;
  const outer = R + BOOSTER.finSpan;
  const half = BOOSTER.finWidth / 2;
  const span = outer - inner;
  const middle = (inner + outer) / 2;
  const rows = FIN.lip.rows;
  const frame = [
    bar(FIN.frame, inner + FIN.frame / 2, 0, 0, 2 * half, rows),
    bar(FIN.frame, outer - FIN.frame / 2, 0, 0, 2 * half, rows),
    bar(span, middle, half - FIN.frame / 2, 0, FIN.frame, rows),
    bar(span, middle, FIN.frame / 2 - half, 0, FIN.frame, rows),
  ];
  const low = inner + FIN.frame / 2;
  const high = outer - FIN.frame / 2;
  const edge = half - FIN.frame / 2;
  const step = FIN.pitch * Math.SQRT2;
  const webs: BufferGeometry[] = [];
  [1, -1].forEach((sign) => {
    for (let offset = low - edge + step / 2; offset < high + edge; offset += step) {
      const from = Math.max(-edge, sign > 0 ? low - offset : offset - high);
      const to = Math.min(edge, sign > 0 ? high - offset : offset - low);
      if (to - from < FIN.web) continue;
      const z = (from + to) / 2;
      const turn = sign > 0 ? -Math.PI / 4 : (-3 * Math.PI) / 4;
      webs.push(bar((to - from) * Math.SQRT2, offset + sign * z, z, turn, FIN.web, FIN.rows));
    }
  });
  return [
    ...frame.map((piece) => lipShade(tinted(piece, FIN.tones.frame))),
    ...webs.map((piece) => cellShade(tinted(piece, FIN.tones.web))),
  ];
}

function lipShade(geometry: BufferGeometry): BufferGeometry {
  const { share: lip, wall, middle } = FIN.lip;
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  for (let index = 0; index < position.count; index += 1) {
    const share = (position.getY(index) - FIN_BOTTOM) / BOOSTER.finDepth;
    const edge = Math.min(share, 1 - share);
    const inner = edge > lip / 2 && edge < 1 / 2 - lip;
    if (inner)
      position.setY(index, FIN_BOTTOM + BOOSTER.finDepth * (share < 1 / 2 ? lip : 1 - lip));
    const shade = edge < lip / 2 ? 1 : inner ? wall : middle;
    color.setXYZ(
      index,
      color.getX(index) * shade,
      color.getY(index) * shade,
      color.getZ(index) * shade,
    );
  }
  return geometry;
}

function cellShade(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  for (let index = 0; index < position.count; index += 1) {
    const share = (position.getY(index) - FIN_BOTTOM) / BOOSTER.finDepth;
    const shade = FIN.deep + (1 - FIN.deep) * Math.abs(2 * share - 1);
    color.setXYZ(
      index,
      color.getX(index) * shade,
      color.getY(index) * shade,
      color.getZ(index) * shade,
    );
  }
  return geometry;
}

function fins(): BufferGeometry[] {
  const shape = lattice();
  return FIN.azimuths.flatMap((azimuth) => shape.map((piece) => piece.clone().rotateY(-azimuth)));
}

function blocks(side: 'block' | 'pad'): BufferGeometry[] {
  return [QUARTER, -QUARTER].map((azimuth) =>
    side === 'block' ? slab(BLOCK, azimuth, ROUND.block) : slab(PAD_SLAB, azimuth),
  );
}

export function* buildBooster(context: PartContext, maps: SteelMaps): Steps<VehicleBody> {
  const root = namedGroup('booster');
  const batch = new Batch(context);
  const tone = toneMap(context, BOOSTER.height, boosterHeat, HEAT.seed, boosterSoot);
  yield;
  const hullSteel = steel(context, 'booster', maps, tone);
  hull().forEach((piece) => batch.addWith(hullSteel, piece));
  batch.addWith(finish(context, 'booster', DARK), dome());
  yield;
  const finMetal = finish(context, 'gridFins', FIN_FINISH);
  fins().forEach((piece) => batch.addWith(finMetal, piece));
  const machined = finish(context, 'boosterCatchPoints', MACHINED);
  blocks('block').forEach((piece) => batch.addWith(machined, piece));
  const pad = finish(context, 'boosterCatchPoints', PAD);
  blocks('pad').forEach((piece) => batch.addWith(pad, piece));
  yield;
  batch.flush(root);
  yield;
  const bay = yield* buildBay(context, BAY, R);
  root.add(bay.root);
  const at = (radius: number, azimuth: number, y: number) =>
    anchorAt(root, ...onRing(radius, azimuth, y).toArray());
  return {
    root,
    anchors: [
      ['booster', at(R, ANCHOR.hull, BOOSTER.height / 2)],
      ['gridFins', at(R + BOOSTER.finSpan, QUARTER, BOOSTER.finHinge)],
      ['boosterCatchPoints', at(catchBlock.outer - ANCHOR.padInset, QUARTER, BOOSTER.catchHeight)],
      ['boosterEngines', anchorAt(bay.root, 0, ANCHOR.below, 0)],
    ],
    set: (vehicle, time) => bay.set(vehicle.throttles, time),
    lit: () => bay.lit(),
  };
}
