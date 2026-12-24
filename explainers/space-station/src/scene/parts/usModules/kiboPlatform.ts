import { toScene } from '../../../model/frame';
import { KIBO_PLATFORM } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import { pose } from '../../geometry/bin';
import type { Look } from '../../geometry/bin';
import { between, handrail, pick } from '../fittings';
import { moved } from '../moduleKit';
import type { Kit } from '../moduleKit';
import { TONES } from '../moduleLooks';

const [FORWARD, ACROSS, TALL] = KIBO_PLATFORM.size;
const HALF_X = FORWARD / 2 - 0.9;
const HALF_Z = ACROSS / 2 - 0.5;
const TOP = TALL / 2;
const PORT = 0.24;

interface Payload {
  readonly long: number;
  readonly wide: number;
  readonly high: number;
  readonly drop: number;
}

type Experiment = (kit: Kit, size: Payload) => void;

const top = ({ high, drop }: Payload): number => high / 2 - drop;

function body(kit: Kit, size: Payload, look: Look = LOOKS.warmWhite): void {
  const { long, wide, high, drop } = size;
  kit.bins.cloth.box(look, [PORT + long / 2, -drop, 0], [long, high, wide], {
    soft: 0.045,
    uv: [0.45, 0.45],
    uvOffset: [kit.random(), kit.random()],
    shade: between(kit.random, 0.84, 1.02),
  });
}

const GRAPPLE_RADIUS = 0.12;

function grapple(kit: Kit, x: number, y: number, z: number): void {
  const { metal } = kit.bins;
  metal.strut(LOOKS.machined, [x, y, z], [x, y + 0.05, z], GRAPPLE_RADIUS, {
    sides: 14,
    capped: true,
    endRadius: GRAPPLE_RADIUS * 0.8,
  });
  metal.strut(LOOKS.machined, [x, y, z], [x, y + 0.16, z], GRAPPLE_RADIUS * 0.3, {
    sides: 8,
    capped: true,
  });
}

function straps(kit: Kit, { long, wide, high, drop }: Payload): void {
  for (const share of [0.36, 0.68])
    kit.bins.metal.box(
      LOOKS.rackBrown,
      [PORT + long * share, -drop, 0],
      [0.06, high + 0.03, wide + 0.03],
      { shade: 0.75 },
    );
}

const strapped: Experiment = (kit, size) => {
  body(kit, size);
  straps(kit, size);
  for (const share of [0.16, 0.86]) grapple(kit, PORT + size.long * share, top(size), 0);
};

const windowed: Experiment = (kit, size) => {
  body(kit, size, LOOKS.ivory);
  const { metal } = kit.bins;
  const y = top(size);
  const x = PORT + size.long * 0.6;
  metal.box(LOOKS.greyPaint, [x, y + 0.015, 0], [0.86, 0.05, 0.42], { soft: 0.02 });
  metal.box(TONES.recess, [x, y + 0.03, 0], [0.74, 0.05, 0.3], { soft: 0.02 });
  grapple(kit, PORT + size.long * 0.16, y, 0.1);
};

const panelled: Experiment = (kit, size) => {
  const flat = { ...size, wide: size.wide * 1.2, high: size.high * 0.7 };
  body(kit, flat);
  const { metal } = kit.bins;
  const y = top(flat);
  metal.box(TONES.discBlue, [PORT + flat.long * 0.34, y + 0.01, 0], [0.62, 0.05, flat.wide * 0.62]);
  metal.box(TONES.recess, [PORT + flat.long * 0.78, y + 0.01, 0.08], [0.36, 0.05, 0.4]);
  metal.box(LOOKS.machined, [PORT + flat.long, y - 0.2, 0], [0.05, 0.3, flat.wide * 0.8]);
};

const telescope: Experiment = (kit, size) => {
  const low = { ...size, high: size.high * 0.62, drop: size.drop + 0.12 };
  body(kit, low, LOOKS.greyPaint);
  const { metal } = kit.bins;
  const y = top(low);
  const disc = (look: Look, x: number, radius: number, lift: number): void => {
    metal.strut(look, [x, y, 0], [x, y + lift, 0], radius, { sides: 24, capped: true });
  };
  disc(LOOKS.warmWhite, PORT + low.long * 0.22, 0.33, 0.24);
  disc(LOOKS.machined, PORT + low.long * 0.74, 0.36, 0.3);
  disc(TONES.glassBlue, PORT + low.long * 0.74, 0.3, 0.31);
};

const stacked: Experiment = (kit, size) => {
  const base = { ...size, high: size.high * 0.66 };
  body(kit, base, LOOKS.ivory);
  straps(kit, base);
  const { metal } = kit.bins;
  const y = top(base) + 0.27;
  const x = PORT + size.long * 0.42;
  metal.box(LOOKS.greyPaint, [x, y, 0], [size.long * 0.6, 0.42, size.wide * 0.86], { shade: 0.95 });
  for (let i = 0; i < 3; i += 1)
    for (const side of [-1, 1])
      metal.box(
        i === 1 ? TONES.rust : LOOKS.goldBar,
        [x + (i - 1) * 0.26, y, side * size.wide * 0.43],
        [0.21, 0.27, 0.02],
      );
  grapple(kit, x, y + 0.21, 0);
};

const drum: Experiment = (kit, size) => {
  const { cloth, metal } = kit.bins;
  const x = PORT + 0.62;
  cloth.strut(LOOKS.warmWhite, [x, -0.62, 0], [x, 0.34, 0], 0.6, {
    sides: 26,
    endRadius: 0.55,
    uv: [3, 1],
    shade: 0.95,
  });
  metal.strut(LOOKS.machined, [x, 0.34, 0], [x, 0.4, 0], 0.62, { sides: 26, capped: true });
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI * 2;
    metal.box(
      LOOKS.machined,
      [x + Math.cos(angle) * 0.58, 0.3, Math.sin(angle) * 0.58],
      [0.12, 0.34, 0.16],
    );
  }
  metal.box(TONES.adapter, [PORT + size.long * 0.1, -0.2, 0], [0.3, 0.5, 0.5]);
};

const openFrame: Experiment = (kit, size) => {
  const short = { ...size, long: size.long * 0.52, high: size.high * 0.7 };
  body(kit, short, LOOKS.greyPaint);
  const { metal } = kit.bins;
  metal.box(
    TONES.recess,
    [PORT + short.long * 0.55, top(short) + 0.005, 0],
    [short.long * 0.6, 0.03, short.wide * 0.66],
  );
  for (let i = 0; i < 4; i += 1)
    metal.box(
      LOOKS.tan,
      [PORT + short.long * (0.34 + i * 0.14), top(short) + 0.02, 0],
      [0.03, 0.04, short.wide * 0.66],
    );
};

const PORTS: readonly (readonly [x: number, z: number, turn: number, Experiment])[] = [
  [HALF_X, -1.75, 0, windowed],
  [HALF_X, -0.6, 0, telescope],
  [HALF_X, 0.6, 0, openFrame],
  [HALF_X, 1.75, 0, strapped],
  [-HALF_X, -1.75, Math.PI, strapped],
  [-HALF_X, -0.6, Math.PI, stacked],
  [-HALF_X, 1.75, Math.PI, drum],
  [-0.75, -HALF_Z, Math.PI / 2, panelled],
  [0.75, -HALF_Z, Math.PI / 2, windowed],
];

function experiments(kit: Kit): void {
  const { random } = kit;
  for (const [x, z, turn, build] of PORTS) {
    const place = moved(kit, pose([x, 0, z], [0, turn, 0]));
    const size: Payload = {
      long: between(random, 1.55, 1.9),
      wide: between(random, 0.76, 0.92),
      high: between(random, 0.82, 1.08),
      drop: between(random, -0.05, 0.12),
    };
    place.bins.metal.box(TONES.ringGrey, [0.08, 0, 0], [0.3, 0.66, 0.66]);
    place.bins.metal.box(TONES.adapter, [0.2, 0, 0], [0.12, 0.5, 0.5]);
    build(place, size);
    const edge = size.wide * 0.4;
    const y = Math.min(top(size), size.high * 0.4) - size.high * 0.72;
    handrail(place.bins.fine, [0.6, y, edge + 0.06], [1.4, y, edge + 0.06], [0, 0, 1]);
  }
}

const HOLES: readonly (readonly [number, number])[] = [
  [-1.15, -1.85],
  [-0.1, -1.95],
  [1.15, -1.7],
  [0.5, -1.05],
  [-1.2, -0.75],
  [1.2, -0.55],
  [-0.35, 0.05],
  [1.15, 0.55],
  [-1.2, 0.6],
  [0.4, 1.0],
  [-0.65, 1.7],
  [1.1, 1.75],
];
const PADS: readonly (readonly [number, number])[] = [
  [-0.55, -1.2],
  [0.5, -0.25],
  [-0.4, 0.85],
  [0.35, 1.72],
];

function deck(kit: Kit, side: 1 | -1): void {
  const { metal, cloth, fine } = kit.bins;
  const y = side * TOP;
  cloth.box(LOOKS.greyPaint, [0, y, 0], [HALF_X * 1.94, 0.06, HALF_Z * 1.95], {
    soft: 0.025,
    uv: [0.45, 0.45],
    shade: 1.12,
  });
  for (const [x, z] of HOLES)
    metal.strut(TONES.shutter, [x, y, z], [x, y + side * 0.06, z], 0.15, {
      sides: 14,
      capped: true,
    });
  for (const [x, z] of PADS) {
    cloth.box(LOOKS.warmWhite, [x, y + side * 0.05, z], [0.62, 0.06, 0.52], { soft: 0.025 });
    for (let i = 0; i < 6; i += 1)
      fine.box(
        LOOKS.tan,
        [x - 0.2 + 0.2 * (i % 3), y + side * 0.085, z + (i < 3 ? -0.13 : 0.13)],
        [0.09, 0.012, 0.05],
      );
  }
  for (const x of [-0.9, 0.2, 1])
    handrail(fine, [x, y + side * 0.03, -2.2], [x + 0.5, y + side * 0.03, -2.2], [0, side, 0]);
  for (const z of [-0.2, 1.1])
    handrail(fine, [1.45, y + side * 0.03, z], [1.45, y + side * 0.03, z + 0.7], [0, side, 0]);
}

function lookout(kit: Kit, x: number, z: number): void {
  const { metal } = kit.bins;
  metal.strut(LOOKS.aluminium, [x, TOP, z], [x, TOP + 0.95, z], 0.045, { sides: 8 });
  metal.box(LOOKS.warmWhite, [x, TOP + 1.05, z], [0.28, 0.22, 0.32], { soft: 0.03 });
  metal.strut(LOOKS.goldBar, [x - 0.1, TOP + 1.2, z], [x - 0.1, TOP + 1.26, z], 0.24, {
    sides: 16,
    capped: true,
    shade: 1.15,
  });
}

export function kiboPlatform(kit: Kit): void {
  const place = moved(kit, pose(toScene(KIBO_PLATFORM.centre)));
  const { metal, fine } = place.bins;
  metal.box(LOOKS.greyPaint, [0, 0, 0], [HALF_X * 2, TALL, HALF_Z * 2], { shade: 0.95 });
  metal.box(LOOKS.aluminium, [0, 0, HALF_Z + 0.35], [1.4, TALL * 0.7, 0.9]);
  for (const side of [1, -1] as const) deck(place, side);
  experiments(place);
  for (const x of [-1.45, 1.45]) lookout(place, x, HALF_Z - 0.1);
  if (!kit.rich) return;
  for (const x of [-1, 1])
    for (let i = 0; i < 5; i += 1)
      fine.box(
        pick(kit.random, [LOOKS.aluminium, LOOKS.warmWhite, TONES.adapter]),
        [x * (HALF_X + 0.05), between(kit.random, -0.6, 0.6), between(kit.random, -2, 2)],
        [0.12, 0.2, 0.3],
      );
  fine.cable(
    LOOKS.cable,
    [
      [0.4, 0.3, HALF_Z + 0.8],
      [0.9, TOP + 0.05, HALF_Z],
      [0.75, TOP + 0.05, 1.2],
      [0.85, TOP + 0.04, 0.1],
    ],
    0.02,
  );
}
