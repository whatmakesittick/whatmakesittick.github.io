import type { BufferGeometry } from 'three';
import { TorusGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp } from '@core/math';
import type { Point } from '../../../ids';
import { Solid } from '../solid';
import type { Coat } from '../solid';
import { CAB, cabAlongZ, cabPoint } from './cab';
import { chassis } from './chassis';
import { HULL, alongX, alongZ, hullPoint, shoulderM } from './hull';
import { wheel } from './wheels';

const GLASS: Coat = { color: '#0c1114', gloss: 1 };
const CHROME: Coat = { color: '#979b9c', gloss: 0.9 };
const LENS: Coat = { color: '#d9dcd8', gloss: 0.95 };
const LENS_DARK: Coat = { color: '#adb2b0', gloss: 0.95 };
const AMBER: Coat = { color: '#8d4a17', gloss: 0.9 };
const TAIL: Coat = { color: '#8a1410', gloss: 0.9 };
const PLASTIC: Coat = { color: '#1c1d1f', gloss: 0.15 };
const BLACK: Coat = { color: '#070809' };
const PLATE: Coat = { color: '#c9c6b4', gloss: 0.3 };
const SIDES = [-1, 1] as const;
const HEART: Point = [0, 0.8, 0];
const CAB_HEART: Point = [0, 1.4, 0];
const WHEEL = { radius: 0.41, wide: 0.27, out: 0.845 } as const;
const BED = { from: -2.7, to: -1.13, halfM: 0.79, floorM: 0.76 } as const;
const PILLAR = [0.01, -0.09] as const;
const LIFT_M = 0.055;
const HOOD = { across: 20, along: 12, crownM: 0.05 } as const;

type Extent = readonly [from: number, to: number];

function spread([from, to]: Extent, steps: number): number[] {
  return Array.from({ length: steps + 1 }, (_, n) => lerp(from, to, n / steps));
}

function hullStations(): number[] {
  const arches = HULL.axles.flatMap((axle) =>
    spread([0, Math.PI], 16).map((turn) => axle + HULL.archM * Math.cos(turn)),
  );
  const side = [...spread([-2.6, 2], 46), ...arches, ...arches.map((z) => z + 0.0005)];
  const half = [
    ...spread([0, alongZ(2)], 22),
    ...side.map(alongZ),
    ...spread([alongZ(-2.6), HULL.longM], 12),
  ].sort((a, b) => a - b);
  return [...half.map((s) => -s).reverse(), ...half];
}

const ROWS = [0, 0.1, 0.22, 0.36, 0.5, 0.63, 0.74, 0.83, 0.9, 0.945, 0.975, 0.992, 1] as const;

function shell(solid: Solid, paint: Coat): void {
  const stations = hullStations();
  const rings = ROWS.map((share) =>
    stations.map((s) => hullPoint(s, lerp(HULL.lowestAt(s), shoulderM(s), share))),
  );
  solid.skin(rings, paint, { around: HEART });
}

function panel(solid: Solid, coat: Coat, along: Extent, up: Extent, offM: number, steps = 6): void {
  const rows = spread(up, 3).map((y) => spread(along, steps).map((s) => hullPoint(s, y, offM)));
  solid.skin(rows, coat, { around: HEART });
}

function hood(solid: Solid, paint: Coat): void {
  const corner = alongZ(2.42);
  const cowl = alongZ(CAB.cowlM);
  const topAt = (s: number) => hullPoint(s, shoulderM(s));
  const edge = (u: number) => topAt(u * corner);
  const back = (u: number): Point => {
    const [x, y, z] = topAt(cowl);
    return [u * x, y + 0.03 * (1 - u * u), z + 0.11 * (1 - u * u)];
  };
  const side = (v: number, u: -1 | 1) => topAt(u * lerp(cowl, corner, v));
  const at = (u: number, v: number): Point => {
    const share = (u + 1) / 2;
    const [west, east, south, north] = [side(v, -1), side(v, 1), back(u), edge(u)];
    const corners = [back(-1), back(1), edge(-1), edge(1)];
    const mixed = [0, 1, 2].map(
      (axis) =>
        lerp(west[axis], east[axis], share) +
        lerp(south[axis], north[axis], v) -
        lerp(
          lerp(corners[0][axis], corners[1][axis], share),
          lerp(corners[2][axis], corners[3][axis], share),
          v,
        ),
    );
    const bonnet = clamp((0.8 - Math.abs(u)) / 0.16, 0, 1);
    const crown = HOOD.crownM * (1 - u * u) + 0.016 * bonnet * bonnet * (3 - 2 * bonnet);
    return [
      mixed[0],
      mixed[1] + crown * Math.sin(Math.PI * clamp(0.12 + v * 0.88, 0, 1)) ** 0.7,
      mixed[2],
    ];
  };
  const rows = spread([0, 1], HOOD.along).map((v) =>
    spread([-1, 1], HOOD.across).map((u) => at(u, v)),
  );
  solid.skin(rows, paint, { around: HEART });
  SIDES.forEach((east) => {
    const cut = [0.795, 0.807].map((u) =>
      spread([0.02, 0.97], HOOD.along).map((v): Point => {
        const [x, y, z] = at(u * east, v);
        return [x, y + 0.004, z];
      }),
    );
    solid.skin(cut, BLACK, { around: HEART });
  });
}

function cab(solid: Solid, paint: Coat): void {
  const around = spread([-CAB.longest, CAB.longest], 72);
  const ring = (high: number, offM = 0) => around.map((p) => cabPoint(p, high, offM));
  const strip = (along: Extent, up: Extent, coat: Coat, offM: number, steps = 6) =>
    SIDES.forEach((east) =>
      solid.skin(
        spread(up, 6).map((high) =>
          spread(along, steps).map((p) => cabPoint(p * east, high, offM)),
        ),
        coat,
        { around: CAB_HEART },
      ),
    );
  solid.skin(
    spread([-0.04, 0.95], 6).map((high) => ring(high)),
    GLASS,
    { around: CAB_HEART },
  );
  const roof = CAB.roof.map(([share, upM]) =>
    ring(0.9, 0.014).map(([x, y, z]): Point => [
      x * share,
      y + upM,
      lerp(CAB.roofMiddleM, z, share),
    ]),
  );
  solid.skin(roof, paint, { around: [0, 1.2, CAB.roofMiddleM] });
  strip([2.55, 3.75], [-0.04, 0.93], paint, 0.012);
  strip([6.72, 9.05], [-0.04, 0.93], paint, 0.012, 10);
  SIDES.forEach((east) =>
    solid.skin(
      spread([0.04, 0.93], 6).map((high) =>
        spread(PILLAR, 2).map((z) => cabPoint(cabAlongZ(z, high) * east, high, 0.009)),
      ),
      BLACK,
      { around: CAB_HEART },
    ),
  );
  strip([3.7, 6.75], [-0.04, 0.05], paint, 0.012);
  strip([3.7, 6.75], [0.05, 0.085], BLACK, 0.014);
  strip([0, 2.6], [-0.04, 0.03], BLACK, 0.01);
  strip([9, CAB.longest], [-0.04, 0.16], paint, 0.012);
}

function bed(solid: Solid, paint: Coat): void {
  const long = BED.to - BED.from;
  const middle = (BED.to + BED.from) / 2;
  const top = HULL.railM;
  const deep = top - BED.floorM;
  solid.box([2 * BED.halfM, 0.03, long], [0, BED.floorM, middle], PLASTIC);
  spread([-0.6, 0.6], 6).forEach((x) =>
    solid.box([0.07, 0.02, long - 0.06], [x, BED.floorM + 0.02, middle], PLASTIC),
  );
  SIDES.forEach((east) => {
    solid.box(
      [0.03, deep, long],
      [east * (BED.halfM + 0.015), BED.floorM + deep / 2, middle],
      paint,
    );
    solid.box(
      [0.14, 0.022, long + 0.1],
      [east * (BED.halfM + 0.055), top + 0.002, middle],
      PLASTIC,
    );
    solid.box([0.2, 0.26, 0.86], [east * 0.7, BED.floorM + 0.13, HULL.axles[1]], paint);
  });
  solid.box([1.62, deep + 0.02, 0.06], [0, BED.floorM + deep / 2, BED.to + 0.02], paint);
  solid.box([1.62, deep, 0.05], [0, BED.floorM + deep / 2, BED.from + 0.01], paint);
  solid.box([1.64, 0.022, 0.11], [0, top + 0.002, BED.from - 0.03], PLASTIC);
}

function bumper(solid: Solid, s: number, halfM: number, heightM: number): void {
  const profile = [
    [-0.13, 0.01],
    [-0.12, 0.07],
    [-0.06, 0.1],
    [0.03, 0.105],
    [0.08, 0.085],
    [0.095, 0.01],
  ] as const;
  const rows = profile.map(([up, out]) =>
    spread([-halfM, halfM], 26).map((aside): Point => {
      const [x, , z] = hullPoint(s + aside, 0.8, out);
      return [x, heightM + up, z];
    }),
  );
  solid.skin(rows, CHROME, { around: [0, heightM, 0] });
}

function front(solid: Solid, paint: Coat): void {
  const lamp = [alongX(0.5), alongX(0.84)] as const;
  const corner = [lamp[1] + 0.01, lamp[1] + 0.12] as const;
  panel(solid, CHROME, [-lamp[0] + 0.01, lamp[0] - 0.01], [0.73, 1.045], 0.006, 12);
  panel(solid, BLACK, [-lamp[0] + 0.045, lamp[0] - 0.045], [0.765, 1.01], 0.012, 12);
  [0.814, 0.863, 0.912, 0.961].forEach((y) =>
    panel(solid, CHROME, [-lamp[0] + 0.05, lamp[0] - 0.05], [y - 0.007, y + 0.007], 0.022, 12),
  );
  panel(solid, CHROME, [-0.07, 0.07], [0.85, 0.925], 0.03, 2);
  SIDES.forEach((east) => {
    const span = ([from, to]: Extent): Extent => [from * east, to * east];
    panel(solid, BLACK, span([lamp[0], corner[1] + 0.012]), [0.755, 1.015], 0.004, 10);
    spread([lamp[0] + 0.015, lamp[1] - 0.02], 12)
      .slice(0, -1)
      .forEach((s, flute) =>
        panel(solid, flute % 2 ? LENS_DARK : LENS, span([s, s + 0.029]), [0.775, 0.998], 0.014, 1),
      );
    panel(solid, AMBER, span(corner), [0.775, 0.998], 0.012, 4);
  });
  panel(solid, paint, [-0.6, 0.6], [0.44, 0.5], 0.02, 10);
  solid.box([1.5, 0.12, 0.1], [0, 0.42, 2.6], PLASTIC);
  bumper(solid, 0, alongZ(2.3), 0.6);
  solid.box([0.32, 0.16, 0.012], [0, 0.6, hullPoint(0, 0.8, 0.118)[2]], PLATE);
}

function rear(solid: Solid): void {
  const back = HULL.longM;
  const cut = back - 0.77;
  SIDES.forEach((east) => {
    const span = ([from, to]: Extent): Extent => [from * east, to * east];
    panel(solid, TAIL, span([cut - 0.17, cut - 0.03]), [0.78, 1.1], 0.008, 6);
    panel(solid, LENS, span([cut - 0.16, cut - 0.035]), [0.86, 0.93], 0.012, 6);
    panel(solid, BLACK, span([cut - 0.012, cut]), [0.52, 1.17], 0.003, 1);
  });
  solid.box([0.24, 0.07, 0.02], [0, 1.02, -2.81], PLASTIC);
  const bumperRows = [
    [0.5, 0.02],
    [0.52, 0.1],
    [0.66, 0.11],
    [0.68, 0.02],
  ] as const;
  const rows = bumperRows.map(([y, out]) =>
    spread([-1.0, 1.0], 20).map((aside): Point => {
      const s = back - Math.abs(aside);
      const [x, , z] = hullPoint(s * (Math.sign(aside) || 1), 0.8, out);
      return [x, y, z];
    }),
  );
  solid.skin(rows, CHROME, { around: [0, 0.59, 0] });
  solid.box([0.32, 0.15, 0.012], [0, 0.6, -2.925], PLATE);
}

function sides(solid: Solid, paint: Coat): void {
  const seam = (z: number, up: Extent, wide = 0.012) =>
    SIDES.forEach((east) =>
      panel(solid, BLACK, [east * alongZ(z), east * alongZ(z + wide)], up, 0.003, 1),
    );
  seam(1.0, [0.46, 1.16]);
  seam(-0.05, [0.46, 1.16]);
  seam(-1.1, [0.4, 1.185], 0.026);
  SIDES.forEach((east) => {
    const run = (from: number, to: number): Extent => [east * alongZ(from), east * alongZ(to)];
    panel(solid, BLACK, run(1.01, -0.04), [0.458, 0.47], 0.003, 16);
    panel(solid, PLASTIC, run(1.14, -1.12), [0.6, 0.655], 0.013, 20);
    panel(solid, PLASTIC, run(1.14, -1.12), [0.375, 0.42], 0.006, 20);
    panel(solid, CHROME, run(0.17, 0), [0.985, 1.018], 0.026, 3);
    panel(solid, BLACK, run(0.2, -0.03), [0.965, 1.035], 0.004, 3);
    mirror(solid, east);
    HULL.axles.forEach((z) => {
      solid.add(
        new TorusGeometry(HULL.archM, 0.024, 6, 22, Math.PI),
        paint,
        [east * 0.972, HULL.archUpM, z],
        [0, Math.PI / 2, 0],
      );
    });
  });
}

function mirror(solid: Solid, east: 1 | -1): void {
  const turn = east * 0.16;
  solid.box([0.14, 0.03, 0.05], [east * 0.95, 1.215, 0.83], PLASTIC, [0, turn, 0]);
  const rows = spread([0, 1], 4).map((share) => {
    const deep = [0.05, 0.085, 0.09, 0.07, 0.01][Math.round(share * 4)];
    const grown = [0.9, 1, 0.98, 0.86, 0.6][Math.round(share * 4)];
    return spread([0, 2 * Math.PI], 16).map((angle): Point => {
      const pull = (value: number) => Math.sign(value) * Math.abs(value) ** 0.45;
      const [x, y] = [0.105 * grown * pull(Math.cos(angle)), 0.085 * grown * pull(Math.sin(angle))];
      const z = lerp(-0.05, 0.07, share) + deep * 0.01;
      return [
        east * 1.08 + x * Math.cos(turn) + z * Math.sin(turn),
        1.27 + y,
        0.83 - x * Math.sin(turn) + z * Math.cos(turn),
      ];
    });
  });
  solid.skin(rows, PLASTIC, { around: [east * 1.08, 1.27, 0.83] });
  solid.box([0.19, 0.15, 0.012], [east * 1.075, 1.27, 0.785], GLASS, [0, turn, 0]);
}

export function pickup(color: string): BufferGeometry {
  const paint: Coat = { color, gloss: 0.78 };
  const solid = new Solid();
  solid.box([1.3, 0.62, 5], [0, 0.68, 0.05], BLACK);
  solid.box([1.62, 0.12, 2], [0, 0.42, 0], BLACK);
  chassis(solid);
  shell(solid, paint);
  hood(solid, paint);
  cab(solid, paint);
  bed(solid, paint);
  sides(solid, paint);
  front(solid, paint);
  rear(solid);
  const wheels = new Solid();
  SIDES.forEach((east) =>
    HULL.axles.forEach((z) => wheel(wheels, [east * WHEEL.out, z], WHEEL.radius, WHEEL.wide)),
  );
  return mergeGeometries([solid.build().translate(0, LIFT_M, 0), wheels.build()]);
}
