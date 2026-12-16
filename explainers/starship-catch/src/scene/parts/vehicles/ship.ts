import {
  BufferGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Shape,
  Vector2,
} from 'three';
import type { Material, Object3D, Group } from 'three';
import { anchorAt } from '@core/scene/parts';
import type { Steps } from '@core/scene/pacing';
import { FULL_TURN, lerp, smoothstep, wrapAngle } from '@core/math';
import { SHIP } from '../../../model/layout';
import { SHIP_STEPS } from '../../../model/ship';
import { SHIP_ENGINE_SETS } from '../../../model/engines';
import { BELL_EXIT_Y } from '../../constants';
import { SHIP_ENGINE_POINTS, SHIP_VACUUM_POINTS } from '../../geometry/engines';
import { Batch, meshOf, merged, namedGroup } from '../context';
import type { PartContext } from '../context';
import { buildBay } from './bay';
import type { BaySpec, VehicleBody } from './bay';
import { alongAxis, facets, lathe, onRing, slab } from './shapes';
import type { Profile } from './shapes';
import { MACHINED, PAD, finish, steel, toneMap } from './steel';
import type { SteelMaps } from './steel';
import { tileMaterial } from './tiles';

type FlapRoot = typeof SHIP.forwardFlaps | typeof SHIP.aftFlaps;

interface FlapSpec {
  root: FlapRoot;
  offset: number;
  thickness: number;
  fairing: number;
  outline: readonly (readonly [span: number, length: number])[];
}

interface Flap {
  pivot: Object3D;
  stowed: number;
}

const R = SHIP.radius;
const QUARTER = Math.PI / 2;
const SKIRT = 0.5;
const WALL_GAP = 0.08;
const SEGMENTS = 44;
const CATCH_S = 0;
const NOSE = { base: 34.6, reach: 18.6, cap: 0.5, steps: 28, capSteps: 6 } as const;
const TILES = { lift: 0.05, margin: 0.2, band: 0.2 } as const;
const HEAT = { edge: 0.75, width: 0.6, aft: 6, aftLevel: 0.35, seed: 23 } as const;
const FLAP = {
  bevel: 0.14,
  bevelSegments: 3,
  tip: 0.5,
  wrap: 0.45,
  root: 0.3,
  knuckle: 0.16,
  knuckleLength: 0.55,
} as const;
const TRIANGLE = 3;
const SHELL_ATTRIBUTES = [
  ['position', 3],
  ['normal', 3],
  ['uv', 2],
] as const;
const KNUCKLES = [0.12, 0.5, 0.88] as const;
const SIDES = [1, -1] as const;
const FAIRING_SEGMENTS = { cap: 4, radial: 16 } as const;
const FAIRING = { inset: 0.32, wide: 1.7, flat: 0.85 } as const;
const PAD_HEIGHT = 0.12;
const FITTING_TOP = 40.32;
const FITTING_ROUND = 0.05;
const DOUBLER = { proud: 0.1, sink: 0.12, half: 0.75, below: 0.3, top: 40.42 } as const;
const ANCHOR = {
  hull: 0.75 * Math.PI,
  hullY: 22,
  shield: Math.PI / 6,
  shieldY: 20,
  below: -1,
} as const;
const FLAPS: readonly FlapSpec[] = [
  {
    root: SHIP.forwardFlaps,
    offset: 0.6,
    thickness: 0.3,
    fairing: 0.5,
    outline: [
      [0, 0],
      [1, 0],
      [1, 0.3],
      [0.36, 1],
      [0, 1],
    ],
  },
  {
    root: SHIP.aftFlaps,
    offset: 0.45,
    thickness: 0.42,
    fairing: 0.45,
    outline: [
      [0, 0],
      [1, 0],
      [1, 0.68],
      [0.46, 1],
      [0, 1],
    ],
  },
];
const BAY: BaySpec = {
  part: 'shipEngines',
  bell: { exit: SHIP.nozzleExitRadius, length: 1.75, throat: 0.26, lift: BELL_EXIT_Y },
  points: SHIP_ENGINE_POINTS,
  gimballed: SHIP_ENGINE_POINTS.length,
  burns: [
    { set: SHIP_ENGINE_SETS.one, off: CATCH_S },
    { set: SHIP_ENGINE_SETS.two, off: SHIP_STEPS.one },
    { set: SHIP_ENGINE_SETS.three, off: SHIP_STEPS.two },
  ],
  plate: 2.75,
  skirt: SKIRT,
  rings: [2.02],
  ribs: { count: 3, offset: 0, from: 2.18 },
  extra: {
    bell: { exit: SHIP.vacuumExitRadius, length: 2.9, throat: 0.26, lift: 0.35 },
    points: SHIP_VACUUM_POINTS,
  },
};

export function noseRadius(y: number): number {
  if (y <= NOSE.base) return R;
  const bend = (R * R + NOSE.reach * NOSE.reach) / (2 * R);
  const fromBase = y - NOSE.base;
  return Math.sqrt(Math.max(0, bend * bend - fromBase * fromBase)) + R - bend;
}

function hullProfile(lift: number): Profile {
  const shoulder = SHIP.height - NOSE.cap;
  const ogive = Array.from({ length: NOSE.steps + 1 }, (_, step) => {
    const y = NOSE.base + ((shoulder - NOSE.base) * step) / NOSE.steps;
    return [noseRadius(y) + lift, y] as const;
  });
  const edge = noseRadius(shoulder) + lift;
  const cap = Array.from({ length: NOSE.capSteps }, (_, step) => {
    const angle = ((step + 1) / NOSE.capSteps) * QUARTER;
    return [edge * Math.cos(angle), shoulder + (NOSE.cap + lift) * Math.sin(angle)] as const;
  });
  return [[R + lift, SKIRT], ...ogive, ...cap];
}

function shell(lift: number, from: number, span: number): BufferGeometry {
  const lip = facets(
    [
      [lift > 0 ? R : R - WALL_GAP, SKIRT],
      [R + lift, SKIRT],
    ],
    SEGMENTS,
    from,
    span,
  );
  return merged([lip, lathe(hullProfile(lift), SEGMENTS, from, span)]);
}

function shipHeat(azimuth: number, y: number): number {
  const beyond = Math.abs(wrapAngle(azimuth)) - QUARTER;
  const edge = beyond < 0 ? 0 : HEAT.edge * smoothstep(beyond, HEAT.width, 0);
  return Math.max(edge, HEAT.aftLevel * smoothstep(y, HEAT.aft, 0));
}

function hingeEnds(spec: FlapSpec, inset = 0) {
  const { bottom, top } = spec.root;
  const radius = (y: number) => noseRadius(y) + spec.offset - inset;
  return { bottom, top, low: radius(bottom), high: radius(top) };
}

function flapShape(spec: FlapSpec, length: number, flip: number): Shape {
  const points = spec.outline.map(
    ([span, along]) => new Vector2(span * spec.root.span, flip * along * length),
  );
  return new Shape(points);
}

function flapShell(spec: FlapSpec, length: number): BufferGeometry {
  const shell = new ExtrudeGeometry(flapShape(spec, length, 1), {
    depth: spec.thickness,
    bevelEnabled: true,
    bevelThickness: FLAP.bevel,
    bevelSize: FLAP.bevel,
    bevelOffset: -FLAP.bevel,
    bevelSegments: FLAP.bevelSegments,
    curveSegments: 1,
  }).translate(0, 0, -spec.thickness / 2);
  const position = shell.getAttribute('position');
  for (let index = 0; index < position.count; index += 1) {
    const taper = lerp(1, FLAP.tip, position.getX(index) / spec.root.span);
    position.setZ(index, position.getZ(index) * taper);
  }
  shell.computeVertexNormals();
  return shell;
}

function splitShell(shell: BufferGeometry): { steel: BufferGeometry; tiles: BufferGeometry } {
  const sources = SHELL_ATTRIBUTES.map(([name]) => shell.getAttribute(name));
  const [position, normal] = sources;
  const parts = [0, 1].map(() => SHELL_ATTRIBUTES.map((): number[] => []));
  for (let first = 0; first < position.count; first += TRIANGLE) {
    let facing = 0;
    let across = 0;
    for (let corner = first; corner < first + TRIANGLE; corner += 1) {
      facing += normal.getZ(corner) / TRIANGLE;
      across += position.getX(corner) / TRIANGLE;
    }
    const tiled = facing < FLAP.wrap && across > FLAP.root ? 1 : 0;
    sources.forEach((source, slot) => {
      for (let corner = first; corner < first + TRIANGLE; corner += 1) {
        for (let axis = 0; axis < source.itemSize; axis += 1) {
          parts[tiled][slot].push(source.getComponent(corner, axis));
        }
      }
    });
  }
  shell.dispose();
  const [steel, tiles] = parts.map((values) => {
    const geometry = new BufferGeometry();
    SHELL_ATTRIBUTES.forEach(([name, size], slot) =>
      geometry.setAttribute(name, new Float32BufferAttribute(values[slot], size)),
    );
    return geometry.rotateY(-QUARTER);
  });
  return { steel, tiles };
}

function flapBody(steel: BufferGeometry, length: number): BufferGeometry {
  const uv = steel.getAttribute('uv');
  for (let index = 0; index < uv.count; index += 1) {
    uv.setX(index, uv.getX(index) / (FULL_TURN * R));
  }
  const knuckles = KNUCKLES.map((share) =>
    new CylinderGeometry(FLAP.knuckle, FLAP.knuckle, FLAP.knuckleLength, 12).translate(
      0,
      share * length,
      0,
    ),
  );
  return merged([steel, ...knuckles]);
}

function fairings(lift = 0): BufferGeometry[] {
  return FLAPS.flatMap((spec) =>
    SIDES.map((side) => {
      const { bottom, top, low, high } = hingeEnds(spec, FAIRING.inset);
      const from = onRing(low, side * QUARTER, bottom + spec.fairing);
      const to = onRing(high, side * QUARTER, top - spec.fairing);
      const capsule = new CapsuleGeometry(
        spec.fairing + lift,
        from.distanceTo(to),
        FAIRING_SEGMENTS.cap,
        FAIRING_SEGMENTS.radial,
      ).scale(FAIRING.wide, 1, FAIRING.flat);
      return alongAxis(capsule, from, to);
    }),
  );
}

function buildFlap(
  spec: FlapSpec,
  side: number,
  steelMaterial: Material,
  tiles: Material,
  context: PartContext,
): Flap & { frame: Group } {
  const { bottom, top, low, high } = hingeEnds(spec);
  const length = Math.hypot(top - bottom, high - low);
  const frame = namedGroup('flap');
  frame.position.set(0, bottom, side * low);
  frame.rotation.x = side * Math.atan2(high - low, top - bottom);
  frame.scale.z = side;
  const shell = splitShell(flapShell(spec, length));
  const pivot = namedGroup(
    'flapPivot',
    meshOf(context, flapBody(shell.steel, length), steelMaterial),
    meshOf(context, shell.tiles, tiles),
  );
  frame.add(pivot);
  return { frame, pivot, stowed: Math.acos(spec.root.stowedReach / spec.root.span) };
}

function doublers(): BufferGeometry[] {
  const { proud, sink, half, below, top } = DOUBLER;
  const bottom = SHIP.catchHeight - below;
  return SIDES.map((side) =>
    slab(
      { inner: noseRadius(top) - sink, outer: noseRadius(bottom) + proud, bottom, top, half },
      side * QUARTER,
      FITTING_ROUND,
    ),
  );
}

function fittings(kind: 'block' | 'pad'): BufferGeometry[] {
  const { fitting, catchHeight } = SHIP;
  return SIDES.map((side) =>
    kind === 'block'
      ? slab(
          {
            inner: noseRadius(FITTING_TOP) - 0.15,
            outer: fitting.outer,
            bottom: catchHeight + PAD_HEIGHT,
            top: FITTING_TOP,
            half: fitting.width / 2,
          },
          side * QUARTER,
          FITTING_ROUND,
        )
      : slab(
          {
            inner: fitting.inner,
            outer: fitting.outer - 0.04,
            bottom: catchHeight,
            top: catchHeight + PAD_HEIGHT + 0.02,
            half: fitting.width / 2 - 0.04,
          },
          side * QUARTER,
        ),
  );
}

export function* buildShip(context: PartContext, maps: SteelMaps): Steps<VehicleBody> {
  const root = namedGroup('ship');
  const batch = new Batch(context);
  const tone = toneMap(context, SHIP.height, shipHeat, HEAT.seed);
  yield;
  const hullSteel = steel(context, 'ship', maps, tone);
  batch.addWith(hullSteel, shell(0, QUARTER - TILES.band, Math.PI + 2 * TILES.band));
  const shieldTiles = tileMaterial(context, 'heatShield', true);
  batch.addWith(
    shieldTiles,
    shell(TILES.lift, -QUARTER - TILES.margin, Math.PI + 2 * TILES.margin),
  );
  fairings(TILES.lift).forEach((piece) => batch.addWith(shieldTiles, piece));
  const machined = finish(context, 'shipCatchPoints', MACHINED);
  [...fittings('block'), ...doublers()].forEach((piece) => batch.addWith(machined, piece));
  const pad = finish(context, 'shipCatchPoints', PAD);
  fittings('pad').forEach((piece) => batch.addWith(pad, piece));
  const flapSteel = steel(context, 'shipFlaps', maps, null);
  fairings().forEach((piece) => batch.addWith(flapSteel, piece));
  yield;
  batch.flush(root);
  yield;
  const flapTile = tileMaterial(context, 'shipFlaps', false);
  const flaps = FLAPS.flatMap((spec) =>
    SIDES.map((side) => buildFlap(spec, side, flapSteel, flapTile, context)),
  );
  flaps.forEach(({ frame }) => root.add(frame));
  yield;
  const bay = yield* buildBay(context, BAY, R);
  root.add(bay.root);
  const forward = flaps[0];
  const forwardLength = SHIP.forwardFlaps.top - SHIP.forwardFlaps.bottom;
  const at = (radius: number, azimuth: number, y: number) =>
    anchorAt(root, ...onRing(radius, azimuth, y).toArray());
  return {
    root,
    anchors: [
      ['ship', at(R, ANCHOR.hull, ANCHOR.hullY)],
      ['heatShield', at(R + TILES.lift, ANCHOR.shield, ANCHOR.shieldY)],
      ['shipFlaps', anchorAt(forward.pivot, 0, forwardLength / 2, SHIP.forwardFlaps.span / 2)],
      ['shipCatchPoints', at(SHIP.fitting.outer - 0.45, QUARTER, SHIP.catchHeight)],
      ['shipEngines', anchorAt(bay.root, 0, ANCHOR.below, 0)],
    ],
    set(vehicle, time) {
      flaps.forEach(({ pivot, stowed }) => {
        pivot.rotation.y = -vehicle.flaps * stowed;
      });
      bay.set(vehicle.throttles, time);
    },
    lit: () => bay.lit(),
  };
}
