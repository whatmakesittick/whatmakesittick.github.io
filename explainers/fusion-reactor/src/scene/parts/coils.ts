import { BoxGeometry, Group } from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';
import { HALF_SWEEP, RING_COILS, SOLENOID } from '../constants';
import type { RingCoil } from '../constants';
import type { Point } from '../geometry/profile';
import { cutFaces, revolve } from '../geometry/revolve';
import type { Quad } from '../geometry/revolve';
import { add, merged, repeat, slab } from './kit';
import type { Kit } from './kit';
import { magnetPlaces } from './magnets';
import { litByPlasma } from './plasmaLight';

const CASE = 0.03;
const TURN = 0.062;
const TURN_FILL = 0.84;
const WINDING_PITCH = 0.034;
const WINDING_DEPTH = 0.007;
const SEGMENTS = 48;
const CUT_PROUD = 0.002;
const STRAP = { proud: 0.022, halfWidth: 0.075 } as const;
const CUT_LEVEL = 0.8;
const CASE_LEVEL = 0.7;
const LIP = { width: 0.035, tall: 0.014 } as const;
const BOLT = 0.034;

export const rect = (
  [r0, r1]: readonly [number, number],
  [z0, z1]: readonly [number, number],
): Quad => [
  [r0, z0],
  [r1, z0],
  [r1, z1],
  [r0, z1],
];

const flip = ([low, high]: readonly [number, number]): readonly [number, number] => [-high, -low];

function boxRing(r: readonly [number, number], z: readonly [number, number], sweep: number) {
  const corners: Point[] = [
    [r[0], z[1]],
    [r[1], z[1]],
    [r[1], z[0]],
    [r[0], z[0]],
    [r[0], z[1]],
  ];
  const segments = sweep === FULL_TURN ? SEGMENTS * 2 : SEGMENTS;
  return corners
    .slice(1)
    .map((corner, index) =>
      revolve([corner, corners[index] ?? corner], { from: 0, to: sweep, segments }),
    );
}

function turns({ r, z }: RingCoil, margin: number): Quad[] {
  const wide = r[1] - r[0] - margin * 2;
  const tall = z[1] - z[0] - margin * 2;
  const columns = Math.max(2, Math.round(wide / TURN));
  const rows = Math.max(2, Math.round(tall / TURN));
  const cell = [wide / columns, tall / rows] as const;
  return Array.from({ length: columns * rows }, (_, index) => {
    const left = r[0] + margin + (index % columns) * cell[0];
    const low = z[0] + margin + Math.floor(index / columns) * cell[1];
    return rect([left, left + cell[0] * TURN_FILL], [low, low + cell[1] * TURN_FILL]);
  });
}

export function ringCoilParts(kit: Kit) {
  const all = RING_COILS.flatMap((coil) => [coil, { ...coil, z: flip(coil.z) }]);
  const cased = all.filter((coil) => coil.cased);
  const bare = all.filter((coil) => !coil.cased);
  const rings = (coils: readonly RingCoil[]) =>
    merged(coils.flatMap(({ r, z }) => boxRing(r, z, HALF_SWEEP)));
  const parts: [BufferGeometry, Parameters<Kit['finish']>[1]][] = [
    [rings(cased), 'coilSteel'],
    [rings(bare), 'copper'],
    [cutFaces(all.map(({ r, z }) => rect(r, z))), 'brass'],
    [
      cutFaces(
        cased.map(({ r, z }) => rect([r[0] + CASE, r[1] - CASE], [z[0] + CASE, z[1] - CASE])),
        CUT_PROUD,
      ),
      'filling',
    ],
    [
      cutFaces(
        all.flatMap((coil) => turns(coil, CASE * (coil.cased ? 1.4 : 0.4))),
        CUT_PROUD * 2,
      ),
      'copperCut',
    ],
  ];
  const drawn = parts.map(([geometry, name]) => {
    const material = kit.finish('ringCoils', name);
    const level = name === 'coilSteel' ? CASE_LEVEL : CUT_LEVEL;
    return [
      geometry,
      name === 'filling' ? material : litByPlasma(material, kit.light, { level }),
    ] as const;
  });
  const straps = merged(
    cased.map(({ r, z }) =>
      slab(
        [r[0] - STRAP.proud, r[1] + STRAP.proud],
        [z[0] - STRAP.proud, z[1] + STRAP.proud],
        [-STRAP.halfWidth, STRAP.halfWidth],
      ),
    ),
  );
  const bolts = merged(
    cased.flatMap(({ r, z }) =>
      [r[0] + LIP.width, r[1] - LIP.width].flatMap((spot) =>
        [z[0] - STRAP.proud, z[1] + STRAP.proud].map((level) =>
          new BoxGeometry(BOLT, BOLT, BOLT).translate(spot, level, 0),
        ),
      ),
    ),
  );
  const lips = merged(
    cased.flatMap(({ r, z }) =>
      [
        [r[0] - LIP.tall, r[0] + LIP.width] as const,
        [r[1] - LIP.width, r[1] + LIP.tall] as const,
      ].flatMap((span) => boxRing(span, [z[0] - LIP.tall, z[1] + LIP.tall], HALF_SWEEP)),
    ),
  );
  const strapSteel = litByPlasma(kit.finish('ringCoils', 'strapSteel'), kit.light, {
    level: CASE_LEVEL,
  });
  return (half: Group) => {
    drawn.forEach(([geometry, material]) => add(half, geometry, material));
    repeat(half, straps, strapSteel, magnetPlaces());
    repeat(half, bolts, kit.finish('ringCoils', 'brass'), magnetPlaces());
    add(half, lips, strapSteel);
  };
}

function wound([low, high]: readonly [number, number]): Point[] {
  const count = Math.round((high - low) / WINDING_PITCH);
  const pitch = (high - low) / count;
  const { inside, outside } = SOLENOID;
  const face = Array.from({ length: count }, (_, index): Point[] => {
    const start = low + index * pitch;
    return [
      [outside - WINDING_DEPTH, start],
      [outside, start + pitch * 0.25],
      [outside, start + pitch * 0.75],
    ];
  }).flat();
  return [[inside, low], ...face, [outside - WINDING_DEPTH, high], [inside, high]];
}

export function buildSolenoid(kit: Kit): Group {
  const group = new Group();
  const { spans, core, bore, inside, outside, top } = SOLENOID;
  const ring = { from: 0, to: FULL_TURN, segments: SEGMENTS };
  const both = [...spans, ...spans.map(flip)];
  const coils = both.map((span) => revolve(wound(span), ring));
  const edges = [0, ...spans.flatMap(([low, high]) => [low, high])];
  const plates = edges.slice(1).flatMap((_, index) => {
    if (index % 2 === 1) return [];
    const low = index === 0 ? -(spans[0]?.[0] ?? 0) : (edges[index] ?? 0);
    const plate = [low, edges[index + 1] ?? 0] as const;
    return index === 0 ? [plate] : [plate, flip(plate)];
  });
  const ends = [[1.91, 2.02], flip([1.91, 2.02])] as const;
  const steel = [
    ...[...plates, ...ends].flatMap((span) =>
      boxRing([inside, outside + 0.012], [span[0] + 0.008, span[1] - 0.008], FULL_TURN),
    ),
    ...boxRing([bore, core], [-top, top], FULL_TURN),
    ...boxRing([bore - 0.03, core + 0.12], [top - 0.09, top], FULL_TURN),
  ];
  const copper = litByPlasma(kit.finish('solenoid', 'copper'), kit.light, {
    level: 0.42,
    fade: 0,
    ownColor: 0.9,
  });
  add(group, merged(coils), copper);
  add(
    group,
    merged(steel),
    litByPlasma(kit.finish('solenoid', 'coreSteel'), kit.light, { level: 0.4, fade: 0 }),
  );
  return group;
}
