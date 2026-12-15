import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { BOARD } from '../../../model';
import { box, roundedBox } from './geometry';
import type { Vec3 } from './geometry';
import type { BoardKit } from './kit';

const [WIDTH, HEIGHT, DEPTH] = BOARD.battery.size;
const BASE = BOARD.deck.top;
const TRAY = { height: 0.008, margin: 0.01 };
const GAP = 0.006;
const PACK_TOP = BASE + HEIGHT - 0.012;
const PACK_BOTTOM = BASE + TRAY.height;
const PACK = [WIDTH / 2 - GAP, PACK_TOP - PACK_BOTTOM, DEPTH / 2 - GAP] as const;
const PACK_X = PACK[0] / 2 + GAP / 2;
const PACK_Z = PACK[2] / 2 + GAP / 2;
const LABEL = { width: 0.082, height: 0.12, depth: 0.1, thickness: 0.002, y: BASE + 0.15 };
const POST = { xs: [-0.098, 0, 0.098], width: 0.042, height: 0.1, depth: 0.03 };
const RAIL = { width: 0.016, height: 0.07 };
const PLUG = { size: [0.024, 0.018, 0.04] as const, offset: 0.024 };
const LEAD = { radius: 0.0048, segments: 20, radial: 6 };
const DECK_X = 0.165;
const SIDE_LEADS = [
  { z: 0.018, red: true },
  { z: 0.052, red: false },
] as const;

const PACK_SPOTS: readonly (readonly [number, number])[] = [1, -1].flatMap((sx) =>
  [1, -1].map((sz) => [sx * PACK_X, sz * PACK_Z] as const),
);

function packs(): BufferGeometry[] {
  return PACK_SPOTS.map(([x, z]) => roundedBox(PACK, [x, (PACK_TOP + PACK_BOTTOM) / 2, z], 0.008));
}

function labels(): BufferGeometry[] {
  return PACK_SPOTS.flatMap(([x, z]) => [
    box(
      [LABEL.width, LABEL.height, LABEL.thickness],
      [x, LABEL.y, z + Math.sign(z) * (PACK[2] / 2 + LABEL.thickness / 2 - 0.0005)],
    ),
    box(
      [LABEL.thickness, LABEL.height, LABEL.depth],
      [x + Math.sign(x) * (PACK[0] / 2 + LABEL.thickness / 2 - 0.0005), LABEL.y, z],
    ),
  ]);
}

function cradle(): BufferGeometry[] {
  const faceZ = DEPTH / 2 + POST.depth / 2 - 0.012;
  const posts = [1, -1].flatMap((sz) =>
    POST.xs.map((x) =>
      roundedBox(
        [POST.width, POST.height, POST.depth],
        [x, PACK_BOTTOM + POST.height / 2, sz * faceZ],
        0.006,
      ),
    ),
  );
  const rails = [1, -1].map((sx) =>
    roundedBox(
      [RAIL.width, RAIL.height, DEPTH],
      [sx * (WIDTH / 2 + RAIL.width / 2 - 0.004), PACK_BOTTOM + RAIL.height / 2, 0],
      0.005,
    ),
  );
  return [...posts, ...rails];
}

function plugs(): BufferGeometry[] {
  const onTop = PACK_SPOTS.map(([x, z]) =>
    roundedBox(PLUG.size, [x - Math.sign(x) * PLUG.offset, PACK_TOP + 0.008, z], 0.003),
  );
  const onDeck = [1, -1].map((sx) =>
    roundedBox(PLUG.size, [sx * DECK_X, BASE + PLUG.size[1] / 2, 0.035], 0.003),
  );
  return [...onTop, ...onDeck];
}

function tube(points: readonly Vec3[]): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
  return new TubeGeometry(curve, LEAD.segments, LEAD.radius, LEAD.radial);
}

function sideLead(sx: number, z: number): BufferGeometry {
  const top = PACK_TOP + 0.012;
  return tube([
    [sx * (PACK_X - PLUG.offset), top, z * 0.6],
    [sx * (PACK_X + 0.03), top + 0.012, z],
    [sx * (WIDTH / 2 + 0.016), top - 0.05, z + 0.01],
    [sx * (WIDTH / 2 + 0.022), BASE + 0.11, z + 0.006],
    [sx * DECK_X, BASE + 0.016, 0.035],
  ]);
}

function topLead(sz: number): BufferGeometry {
  const top = PACK_TOP + 0.016;
  return tube([
    [PACK_X - PLUG.offset, top, sz * PACK_Z],
    [PACK_X * 0.4, top + 0.03, sz * (PACK_Z + 0.01)],
    [-PACK_X * 0.4, top + 0.026, sz * (PACK_Z - 0.012)],
    [-(PACK_X - PLUG.offset), top, sz * PACK_Z],
  ]);
}

export const BATTERY_TOP = PACK_TOP + 0.012;
export const BATTERY_FACE_Z = DEPTH / 2;

export function buildBattery(kit: BoardKit): void {
  const { pack, label, cradle: white, tray, leadRed, leadBlack } = kit.finishes;
  kit.add('battery', pack, ...packs());
  kit.add('battery', label, ...labels());
  kit.add('battery', white, ...cradle());
  kit.add(
    'battery',
    tray,
    roundedBox(
      [WIDTH + TRAY.margin, TRAY.height, DEPTH + TRAY.margin],
      [0, BASE + TRAY.height / 2, 0],
      0.003,
    ),
    ...plugs(),
  );
  [1, -1].forEach((sx) =>
    SIDE_LEADS.forEach(({ z, red }) =>
      kit.add('battery', red ? leadRed : leadBlack, sideLead(sx, z)),
    ),
  );
  kit.add('battery', leadRed, topLead(1));
  kit.add('battery', leadBlack, topLead(-1));
}
