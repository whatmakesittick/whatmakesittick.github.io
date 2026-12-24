import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import type { ScenePoint } from '../../../model/frame';
import { TRUSS } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import type { Bin } from '../../geometry/bin';
import { between, clutter, faceSize, handrail, onFace, pick } from '../fittings';
import type { Face } from '../fittings';
import { TONES } from '../moduleLooks';
import { wrapped } from './bins';
import type { Bins } from './bins';

const PALLET = { x: 4.4, y: 4.4, thick: 0.17, bays: 5 } as const;
const GRID = 0.03;
const PLATE = 0.06;
const FIN_STEP = 0.11;

function rack(bin: Bin, [x0, y0, z]: ScenePoint, cell: number, count: number): void {
  const reach = count * cell;
  for (let i = 0; i <= count; i += 1) {
    bin.box(LOOKS.rackBrown, [x0 + i * cell, y0 + reach / 2, z], [0.09, reach, GRID]);
    bin.box(LOOKS.rackBrown, [x0 + reach / 2, y0 + i * cell, z], [reach, 0.09, GRID]);
  }
  for (let i = 0; i < count; i += 1) {
    for (let k = 0; k < count; k += 1) {
      const x = x0 + i * cell;
      const y = y0 + k * cell;
      bin.strut(LOOKS.rackBrown, [x, y, z], [x + cell, y + cell, z], 0.028, { sides: 4 });
      bin.strut(LOOKS.rackBrown, [x + cell, y, z], [x, y + cell, z], 0.028, { sides: 4 });
      bin.box(LOOKS.machined, [x, y, z], [0.17, 0.17, GRID * 2]);
    }
  }
}

interface Berth {
  readonly bins: Bins;
  readonly random: Random;
  readonly face: Face;
  readonly along: number;
  readonly across: number;
  readonly long: number;
  readonly wide: number;
}

type Spare = (berth: Berth) => void;

const at = ({ face, along, across, long, wide }: Berth, a: number, b: number, lift: number) =>
  onFace(face, along + a * long, across + b * wide, PLATE + lift);

function plate(berth: Berth): void {
  const { bins, face, long, wide } = berth;
  bins.metal.box(LOOKS.greyPaint, at(berth, 0, 0, -PLATE / 2), faceSize(face, long, wide, PLATE), {
    shade: 0.72,
  });
  handrail(bins.fine, at(berth, -0.36, 0.47, 0), at(berth, 0.36, 0.47, 0), face.out);
  for (const a of [-0.44, 0.44])
    bins.fine.box(LOOKS.machined, at(berth, a, -0.42, 0.05), faceSize(face, 0.12, 0.12, 0.12));
}

const parcel: Spare = (berth) => {
  const { bins, random, face, long, wide } = berth;
  const thick = between(random, 0.55, 1.1);
  const size = faceSize(face, long * between(random, 0.72, 0.94), wide * 0.84, thick);
  wrapped(
    bins,
    random,
    pick(random, [LOOKS.warmWhite, LOOKS.ivory]),
    at(berth, 0, 0, thick / 2),
    size,
    0.12,
  );
  const lid = between(random, 0.18, 0.34);
  if (random() < 0.6)
    wrapped(
      bins,
      random,
      LOOKS.ivory,
      at(berth, between(random, -0.16, 0.16), 0, thick + lid * 0.4),
      faceSize(face, long * 0.4, wide * between(random, 0.35, 0.6), lid),
    );
};

const DOME = [
  [0, 0],
  [0.05, 0.5],
  [0.16, 0.86],
  [0.3, 1],
] as const;

const tank: Spare = (berth) => {
  const { bins, random, long, wide } = berth;
  const radius = Math.min(wide * 0.44, 0.52);
  const reach = long * 0.94;
  bins.cloth.revolve(
    LOOKS.warmWhite,
    at(berth, -0.47, 0, radius + 0.08),
    at(berth, 0.47, 0, radius + 0.08),
    [
      ...DOME.map(([along, share]) => [along, share * radius] as const),
      ...DOME.map(([along, share]) => [reach - along, share * radius] as const).reverse(),
    ],
    bins.rich ? 20 : 12,
    { shade: between(random, 0.86, 1), uv: [2, 1] },
  );
  for (const a of [-0.24, 0.24])
    bins.metal.strut(
      LOOKS.rackBrown,
      at(berth, a, 0, radius + 0.08),
      at(berth, a + 0.045, 0, radius + 0.08),
      radius + 0.02,
      { sides: bins.rich ? 20 : 12 },
    );
};

const finned: Spare = (berth) => {
  const { bins, random, face, long, wide } = berth;
  const thick = between(random, 0.35, 0.55);
  bins.metal.box(
    pick(random, [LOOKS.greyPaint, LOOKS.aluminium]),
    at(berth, 0, 0, thick / 2),
    faceSize(face, long * 0.86, wide * 0.8, thick),
    { shade: between(random, 0.72, 0.95) },
  );
  const fins = Math.floor((long * 0.84) / FIN_STEP);
  for (let i = 0; i <= fins; i += 1)
    bins.fine.box(
      LOOKS.machined,
      at(berth, (i / fins - 0.5) * 0.84, 0, thick + 0.07),
      faceSize(face, 0.02, wide * 0.76, 0.14),
    );
};

const dish: Spare = (berth) => {
  const { bins, random, face, wide } = berth;
  wrapped(bins, random, LOOKS.ivory, at(berth, 0, 0, 0.2), faceSize(face, 0.7, 0.7, 0.4));
  bins.metal.revolve(
    LOOKS.warmWhite,
    at(berth, 0, 0, 0.42),
    at(berth, 0, 0, 1),
    [
      [0, 0.05],
      [0.05, wide * 0.24],
      [0.16, wide * 0.42],
      [0.24, wide * 0.5],
      [0.18, wide * 0.42],
      [0.08, wide * 0.24],
      [0.04, 0.05],
    ],
    bins.rich ? 28 : 14,
  );
  bins.metal.strut(TONES.ringGrey, at(berth, 0, 0, 0.42), at(berth, 0, 0, 0.86), 0.05, {
    sides: 8,
  });
};

const LOADS: readonly (readonly Spare[])[] = [
  [parcel, tank, tank, finned],
  [parcel, parcel, dish, parcel],
  [finned, parcel, tank, parcel],
  [parcel, dish, parcel, finned],
];

const BERTHS = [
  { along: 0.62, across: -1.1, long: 1.75, wide: 1.8 },
  { along: 2.62, across: -1.18, long: 1.9, wide: 1.5 },
  { along: 0.66, across: 1.02, long: 1.9, wide: 1.6 },
  { along: 2.66, across: 1.1, long: 1.7, wide: 1.9 },
] as const;

export function pallet(bins: Bins, z: number, up: 1 | -1): void {
  const load = (z > 0 ? 0 : 1) + (up > 0 ? 0 : 2);
  const random = seededRandom(LOADS_SEED + load);
  const middle = up * (TRUSS.halfHeight + 0.5 + PALLET.y / 2);
  const left = -PALLET.x / 2;
  for (const dz of [-PALLET.thick, PALLET.thick])
    rack(bins.metal, [left, middle - PALLET.y / 2, z + dz], PALLET.x / PALLET.bays, PALLET.bays);
  for (const x of [-0.8, 0.8])
    bins.metal.strut(
      LOOKS.aluminium,
      [x, up * TRUSS.halfHeight, z],
      [x * 1.6, up * (TRUSS.halfHeight + 0.6), z],
      0.09,
    );
  for (const out of [-1, 1] as const) {
    const face: Face = {
      origin: [left + 0.5, middle, z + out * PALLET.thick],
      along: [1, 0, 0],
      across: [0, 1, 0],
      out: [0, 0, out],
    };
    const loads = LOADS[(load + (out > 0 ? 0 : 1)) % LOADS.length];
    BERTHS.forEach((berth, i) => {
      const placed = { bins, random, face, ...berth };
      plate(placed);
      loads[i](placed);
    });
    clutter(bins.fine, random, face, 3.4, 4, 20);
  }
}

const LOADS_SEED = 409;
