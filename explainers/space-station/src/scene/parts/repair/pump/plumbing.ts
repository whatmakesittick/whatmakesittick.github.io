import { Vector3 } from 'three';
import { FULL_TURN } from '@core/math';
import { cutPipe } from '../../../geometry/repair/cutPipe';
import { pipe, rod, spot, turned, vec } from '../../../geometry/repair/solids';
import type { Point3 } from '../../../geometry/repair/solids';
import type { FlowLine } from '../../inside/flowMaterial';
import { roundedRoute, routeLength } from '../../inside/route';
import { FLUID_PORTS, PUMP } from '../dimensions';
import { at, bolt } from '../hardware';
import type { Parts } from '../looks';
import { TONE, WARMTH } from '../tones';

const HALF_TURN = FULL_TURN / 2;
const QUARTER = FULL_TURN / 4;
const LEVEL = 0.46;
const COLLAR = 0.011;
const BEND = 0.075;
const FLOW_SHARE = { cold: 0.15, bypass: 0.85 } as const;
const STREAM = 0.0235;
const PIPE = { main: 0.036, small: 0.021, thin: 0.0085, wall: 0.006 } as const;
const TONES = { cold: 0, warm: 1, mixed: 0.12 } as const;
const OPENING = HALF_TURN * 0.86;
const TOWARD_READER = new Vector3(-0.35, 1, -0.4).normalize();

export const VALVE_AT: Point3 = [0.05, LEVEL, -0.26];
export const VALVE_ROOM = 0.072;
export const PUMP_AT = { x: -0.5, z: -0.1, wheel: 0.5, spiral: 0.176 } as const;

const WALL = PUMP.panel.x - PUMP.panel.thickness / 2;
const [M1, M2, M3, M4] = FLUID_PORTS.map(({ at: [, , z] }) => z);
const [VALVE_X, , VALVE_Z] = VALVE_AT;
const OUT_Z = PUMP_AT.z + PUMP_AT.spiral;

const CORNERS = {
  cold: [
    [WALL, LEVEL, M1],
    [VALVE_X, LEVEL, M1],
    [VALVE_X, LEVEL, VALVE_Z - VALVE_ROOM],
  ],
  bypass: [
    [WALL, LEVEL, M2],
    [VALVE_X + VALVE_ROOM, LEVEL, VALVE_Z],
  ],
  suction: [
    [VALVE_X - VALVE_ROOM, LEVEL, VALVE_Z],
    [-0.2, LEVEL, VALVE_Z],
    [-0.3, 0.665, VALVE_Z],
    [PUMP_AT.x, 0.665, VALVE_Z],
    [PUMP_AT.x, 0.665, PUMP_AT.z],
    [PUMP_AT.x, 0.565, PUMP_AT.z],
  ],
  outlet: [
    [PUMP_AT.x + 0.14, PUMP_AT.wheel, OUT_Z],
    [0.5, PUMP_AT.wheel, OUT_Z],
    [0.61, PUMP_AT.wheel, M3],
    [WALL, PUMP_AT.wheel, M3],
  ],
} as const satisfies Record<string, readonly Point3[]>;

type LineName = keyof typeof CORNERS;

const routeOf = (name: LineName) => roundedRoute(CORNERS[name], BEND);

function collar(parts: Parts, route: readonly Vector3[], share: number, radius: number): void {
  const last = route.length - 1;
  const i = Math.min(Math.max(Math.round(share * last), 1), last - 1);
  const way = route[i + 1]
    .clone()
    .sub(route[i - 1])
    .normalize();
  const middle = route[i];
  const end = (side: number): Point3 => {
    const { x, y, z } = middle.clone().addScaledVector(way, side * COLLAR);
    return [x, y, z];
  };
  parts.add('metal', rod(end(-1), end(1), radius * 1.36, 24), TONE.dark);
  const reader = TOWARD_READER.clone().addScaledVector(way, -TOWARD_READER.dot(way)).normalize();
  const side = new Vector3().crossVectors(way, reader);
  [-1, 1].forEach((turn) => {
    const lug = middle.clone().addScaledVector(side, turn * radius * 1.45);
    bolt(parts, spot([lug.x, lug.y + 0.006, lug.z]), 0.0065);
  });
}

const HEAT: Readonly<Record<LineName, number>> = {
  cold: WARMTH.cold,
  bypass: WARMTH.warm,
  suction: WARMTH.mixed,
  outlet: WARMTH.mixed,
};

export function addPipes(parts: Parts): void {
  (Object.keys(CORNERS) as LineName[]).forEach((name) => {
    const radius = name === 'cold' ? PIPE.small : PIPE.main;
    const route = routeOf(name);
    const { shell, cutFaces } = cutPipe(route, {
      radius,
      wall: PIPE.wall,
      openToward: TOWARD_READER,
      opening: OPENING,
    });
    parts.warm(HEAT[name]);
    parts.add('metal', shell, TONE.pipe).add('paint', cutFaces, TONE.cut);
    parts.warm(WARMTH.machinery);
  });
  collar(parts, routeOf('cold'), 0.08, PIPE.small);
  collar(parts, routeOf('cold'), 0.94, PIPE.small);
  collar(
    parts,
    [vec(CORNERS.bypass[0]), new Vector3(0.36, LEVEL, -0.252), vec(CORNERS.bypass[1])],
    0.5,
    PIPE.main,
  );
  collar(parts, routeOf('suction'), 0.02, PIPE.main);
  collar(parts, routeOf('suction'), 0.96, PIPE.main);
  collar(parts, routeOf('outlet'), 0.1, PIPE.main);
  collar(parts, routeOf('outlet'), 0.92, PIPE.main);
  parts.warm(WARMTH.cold);
  const tank = pipe(
    [
      [WALL, LEVEL, M4],
      [0.67, LEVEL, M4 + 0.01],
      [0.65, 0.44, M4 + 0.08],
      [0.645, 0.42, 0.29],
      [0.62, 0.42, 0.345],
      [0.585, 0.42, 0.35],
    ],
    PIPE.thin,
  );
  parts.add('metal', tank, TONE.pipe);
  parts.warm(WARMTH.machinery);
  FLUID_PORTS.forEach(({ at: [, , z] }, i) => {
    const wide = [PIPE.small, PIPE.main, PIPE.main, PIPE.thin * 1.6][i];
    const y = i === 2 ? PUMP_AT.wheel : LEVEL;
    const seat = spot([WALL, y, z], 0, 0, QUARTER);
    parts.add(
      'metal',
      turned(
        [
          [0, wide * 1.9],
          [0.012, wide * 1.9],
          [0.012, wide * 1.35],
          [0.05, wide * 1.3],
          [0.05, wide],
        ],
        28,
      ),
      TONE.aluminium,
      seat,
    );
    for (let k = 0; k < 6; k += 1) {
      const angle = (k / 6) * FULL_TURN;
      bolt(
        parts,
        at(seat, [Math.sin(angle) * wide * 1.62, 0.012, Math.cos(angle) * wide * 1.62]),
        0.005,
      );
    }
  });
}

function spiral(): Vector3[] {
  const steps = 18;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = HALF_TURN + (i / steps) * HALF_TURN * 1.0;
    const reach = PUMP_AT.spiral * (0.94 + 0.06 * (i / steps));
    return new Vector3(
      PUMP_AT.x + Math.sin(angle) * reach,
      PUMP_AT.wheel,
      PUMP_AT.z + Math.cos(angle) * reach,
    );
  });
}

export function pumpFlow(): FlowLine[] {
  const node = vec(VALVE_AT);
  const width = (part: number) => STREAM * Math.sqrt(part);
  const cold = [...routeOf('cold'), node.clone()];
  const bypass = [...routeOf('bypass'), node.clone()];
  const out = [...spiral(), ...routeOf('outlet')];
  const suction = [node.clone(), ...routeOf('suction')];
  const meeting = routeLength(bypass);
  return [
    {
      route: cold,
      radius: width(FLOW_SHARE.cold),
      warmth: [TONES.cold, TONES.cold],
      start: meeting - routeLength(cold),
    },
    { route: bypass, radius: width(FLOW_SHARE.bypass), warmth: [TONES.warm, TONES.warm] },
    { route: suction, radius: STREAM, warmth: [TONES.mixed, TONES.mixed], start: meeting },
    {
      route: out,
      radius: STREAM,
      warmth: [TONES.mixed, TONES.mixed],
      start: meeting + routeLength(suction),
    },
  ];
}
