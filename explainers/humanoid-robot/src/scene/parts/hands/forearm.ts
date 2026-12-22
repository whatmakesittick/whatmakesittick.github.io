import { CatmullRomCurve3, Color, Float32BufferAttribute, TubeGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';
import type { Point } from '../../../ids';
import type { BodyLabelId } from '../types';
import { lathe } from '../geometry/shapes';
import type { Profile } from '../geometry/shapes';
import type { ForearmActuator } from './layout';
import { FOREARM_ACTUATORS, GUIDE_PLATE_THICKNESS, GUIDE_PLATE_Y } from './layout';
import { arcShell, coverProfile } from './loft';
import { cylinder, merged, roundedBox } from '../geometry/shapes';

export interface ForearmGeometries {
  readonly aluminium: BufferGeometry;
  readonly anodised: BufferGeometry;
  readonly covers: BufferGeometry;
  readonly wristLinear: BufferGeometry;
  readonly wristRotary: BufferGeometry;
}

const FRAME_RADIUS = 0.0405;
const WRIST_RADIUS = 0.026;
const ELBOW_RING_Y = -0.02;
const MID_RING_Y = -0.16;
const WRIST_RING_Y = -0.238;
const RING_HALF = 0.0032;
const RAIL_RADIUS = 0.0024;
const COVER_OUTER = 0.0418;
const COVER_TOP = -0.026;
const ROTARY = { radius: 0.0105, top: -0.04, bottom: -0.184 };
const SHAFT_RADIUS = 0.0045;
const RING_SIDES = 40;
const ACTUATOR_SIDES = 14;
const RAIL_ANGLES = [0.3, 0.72, 1.28, 1.7].map((turn) => Math.PI * turn);
const SEAM = Math.PI * 0.022;
const COVER_SPANS = [
  [RAIL_ANGLES[3] - FULL_TURN + SEAM, RAIL_ANGLES[0] - SEAM],
  [RAIL_ANGLES[0] + SEAM, RAIL_ANGLES[1] - SEAM],
] as const;
const CRADLE_SPAN = [RAIL_ANGLES[1] + SEAM, RAIL_ANGLES[3] - SEAM] as const;
const COVER_THICKNESS = 0.0032;
const COVER_BEVEL = 0.0011;
const UPPER_COVER: Profile = [
  [COVER_OUTER, COVER_TOP],
  [COVER_OUTER, -0.154],
];
const LOWER_COVER: Profile = [
  [0.0415, -0.166],
  [0.0398, -0.19],
  [0.0372, -0.214],
];
const CRADLE: Profile = [
  [0.0472, COVER_TOP],
  [0.0472, -0.165],
  [0.0445, -0.19],
  [0.041, -0.214],
];
const LUG_X = 0.038;
const LUG_RADIUS = 0.021;
const LUG_THICKNESS = 0.007;

export const FOREARM_LABELS: readonly (readonly [BodyLabelId, Point])[] = [
  ['forearmActuators', [-COVER_OUTER, -0.09, 0.012]],
  ['wristActuator', [0, ROTARY.bottom + 0.02, 0]],
  ['cables', [0.012, GUIDE_PLATE_Y + 0.02, 0.014]],
];

function actuatorBody({ x, z, radius, top, bottom }: ForearmActuator): BufferGeometry {
  const band = bottom + (top - bottom) * 0.58;
  return lathe(
    [
      [0, bottom - 0.004],
      [radius * 0.5, bottom - 0.004],
      [radius * 0.55, bottom],
      [radius * 0.86, bottom + 0.0008],
      [radius, bottom + 0.003],
      [radius, band - 0.002],
      [radius * 0.9, band - 0.0012],
      [radius * 0.9, band + 0.0012],
      [radius, band + 0.002],
      [radius, top - 0.003],
      [radius * 0.82, top],
      [0, top],
    ],
    ACTUATOR_SIDES,
  ).translate(x, 0, z);
}

function ring(y: number, radius: number, half: number): Profile {
  const inner = radius - RING_HALF;
  const outer = radius + RING_HALF;
  return [
    [inner, y - half],
    [outer, y - half],
    [outer, y + half],
    [inner, y + half],
    [inner, y - half],
  ];
}

function rail(angle: number): BufferGeometry {
  const at = (radius: number, y: number) =>
    new Vector3(radius * Math.cos(angle), y, radius * Math.sin(angle));
  const curve = new CatmullRomCurve3([
    at(FRAME_RADIUS, ELBOW_RING_Y),
    at(FRAME_RADIUS, -0.09),
    at(FRAME_RADIUS, MID_RING_Y),
    at((FRAME_RADIUS + WRIST_RADIUS) / 2 + 0.002, -0.2),
    at(WRIST_RADIUS, WRIST_RING_Y),
  ]);
  return new TubeGeometry(curve, 18, RAIL_RADIUS, 6, false);
}

function frameLathes(): Profile[] {
  const plate = GUIDE_PLATE_THICKNESS / 2;
  const elbow = ELBOW_RING_Y;
  const wrist = WRIST_RING_Y;
  return [
    [
      [0, GUIDE_PLATE_Y - plate],
      [WRIST_RADIUS - 0.004, GUIDE_PLATE_Y - plate],
      [WRIST_RADIUS - 0.003, GUIDE_PLATE_Y + plate],
      [0, GUIDE_PLATE_Y + plate],
    ],
    [
      [0, elbow - 0.003],
      [FRAME_RADIUS - 0.002, elbow - 0.003],
      [FRAME_RADIUS - 0.002, elbow + 0.002],
      [0.016, elbow + 0.004],
      [0, elbow + 0.004],
    ],
    [
      [0.012, wrist - 0.008],
      [0.02, wrist - 0.008],
      [0.023, wrist - 0.005],
      [0.023, wrist + 0.004],
      [0.012, wrist + 0.004],
      [0.012, wrist - 0.008],
    ],
  ];
}

function centralRotary(): BufferGeometry {
  const { radius, top, bottom } = ROTARY;
  const ribs = [0.55, 0.4, 0.25].flatMap((share): [number, number][] => {
    const y = top + (bottom - top) * share;
    return [
      [radius, y - 0.003],
      [radius * 1.08, y - 0.002],
      [radius * 1.08, y + 0.002],
      [radius, y + 0.003],
    ];
  });
  return lathe(
    [
      [0, bottom],
      [radius * 0.8, bottom],
      [radius, bottom + 0.003],
      ...ribs,
      [radius, top - 0.003],
      [radius * 0.85, top],
      [0, top],
    ],
    20,
  );
}

function painted(parts: BufferGeometry[], hex: string): BufferGeometry[] {
  const rgb = new Color(hex).toArray();
  return parts.map((part) => {
    const count = part.getAttribute('position').count;
    const colors = new Float32Array(count * 3).map((_, i) => rgb[i % 3]);
    return part.setAttribute('color', new Float32BufferAttribute(colors, 3));
  });
}

export function forearmGeometries(dark: string, shell: string): ForearmGeometries {
  const wrist = FOREARM_ACTUATORS.filter(({ lever }) => lever !== undefined);
  const hand = FOREARM_ACTUATORS.filter(({ lever }) => lever === undefined);
  const profile = (outer: Profile) => coverProfile(outer, COVER_THICKNESS, COVER_BEVEL);
  const [upper, lower, cradle] = [UPPER_COVER, LOWER_COVER, CRADLE].map(profile);
  return {
    aluminium: merged([
      ...[
        ring(ELBOW_RING_Y, FRAME_RADIUS, 0.004),
        ring(MID_RING_Y, FRAME_RADIUS, 0.003),
        ring(WRIST_RING_Y, WRIST_RADIUS, 0.003),
      ].map((points) => lathe(points, RING_SIDES)),
      ...RAIL_ANGLES.map(rail),
      ...[-1, 1].flatMap((side) => [
        cylinder('x', LUG_RADIUS, LUG_THICKNESS, 24, [side * LUG_X, 0, 0]),
        roundedBox([LUG_THICKNESS, 0.024, 0.03], 0.002, [side * LUG_X, -0.014, 0]),
      ]),
      ...frameLathes().map((points) => lathe(points, RING_SIDES)),
      cylinder('y', SHAFT_RADIUS, ROTARY.bottom - WRIST_RING_Y + 0.008, 12, [
        0,
        (ROTARY.bottom + WRIST_RING_Y - 0.008) / 2,
        0,
      ]),
    ]),
    anodised: merged(hand.map(actuatorBody)),
    covers: merged([
      ...painted(
        COVER_SPANS.flatMap((span) => [...arcShell(upper, ...span), ...arcShell(lower, ...span)]),
        dark,
      ),
      ...painted(arcShell(cradle, ...CRADLE_SPAN), shell),
    ]),
    wristLinear: merged(wrist.map(actuatorBody)),
    wristRotary: merged([centralRotary()]),
  };
}
