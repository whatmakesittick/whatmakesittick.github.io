import type { ScenePoint } from '../../../model/frame';
import { toScene } from '../../../model/frame';
import { BIG_RADIATOR, sideSign } from '../../../model/layout';
import type { Side } from '../../../model/layout';
import { exchangerPorts } from './places';

const PUMP_END = {
  x: 0.065,
  z: 11.8,
  fromRadiators: -0.127,
  bypass: -0.3,
  toModules: -0.473,
} as const;
const OUTBOARD = 12.35;
const DECK = { supply: { x: -0.4, y: 1.72 }, back: { x: 0.5, y: 1.6 } } as const;
const DROP_Z = 1.25;
const NECK_X = 5.86;
const RIDGE = { supply: 0.22, back: 0.46, y: -2.3 } as const;
const [HINGE_X, HINGE_Y] = toScene(BIG_RADIATOR.axis);

const mirror = (side: Side, [x, y, z]: ScenePoint): ScenePoint => [x, y, sideSign(side) * z];

function aroundNeck(side: Side, from: ScenePoint, port: ScenePoint, reach: number): ScenePoint[] {
  const [x, y, z] = port;
  const below = y < exchangerPorts(side).ammoniaIn[1] - 0.4;
  const outer = z - reach;
  return below
    ? [
        [NECK_X, from[1], from[2]],
        [NECK_X, (from[1] + y) / 2 + 0.25, outer],
        [NECK_X, y - 0.12, outer],
        [x, y - 0.12, z],
        port,
      ]
    : [[NECK_X, from[1], from[2]], [NECK_X, y + 0.22, z + 0.12], [x, y + 0.16, z], port];
}

export interface AmmoniaRoutes {
  readonly supply: readonly ScenePoint[];
  readonly back: readonly ScenePoint[];
  readonly bypass: readonly ScenePoint[];
  readonly toPanels: readonly ScenePoint[];
  readonly fromPanels: readonly ScenePoint[];
}

export function ammoniaRoutes(side: Side): AmmoniaRoutes {
  const ports = exchangerPorts(side);
  const at = (x: number, y: number, z: number): ScenePoint => mirror(side, [x, y, z]);
  const { x: endX, z: endZ, fromRadiators, bypass, toModules } = PUMP_END;
  const joint: ScenePoint = [HINGE_X, HINGE_Y, BIG_RADIATOR.packY];
  const ridge = (offset: number, x: number): ScenePoint => [x, RIDGE.y, sideSign(side) * offset];
  const node = at(DECK.back.x, DECK.back.y, OUTBOARD);
  return {
    supply: [
      at(endX, toModules, endZ),
      at(endX, toModules, OUTBOARD),
      at(DECK.supply.x, DECK.supply.y, OUTBOARD),
      at(DECK.supply.x, DECK.supply.y, DROP_Z),
      at(1.32, DECK.supply.y, DROP_Z - 0.2),
      at(1.32, RIDGE.y + 0.15, RIDGE.supply + 0.1),
      ridge(RIDGE.supply, 1.7),
      ...aroundNeck(side, ridge(RIDGE.supply, NECK_X), ports.ammoniaIn, 0.12),
    ],
    back: [
      ...aroundNeck(side, ridge(RIDGE.back, NECK_X), ports.ammoniaOut, 0.3).reverse(),
      ridge(RIDGE.back, 1.9),
      at(1.5, RIDGE.y + 0.15, RIDGE.back + 0.1),
      at(1.5, DECK.back.y, DROP_Z + 0.1),
      at(DECK.back.x, DECK.back.y, DROP_Z + 0.35),
      node,
    ],
    bypass: [node, at(endX + 0.12, bypass, OUTBOARD), at(endX, bypass, endZ)],
    toPanels: [
      node,
      at(DECK.back.x, DECK.back.y, joint[2] - 0.6),
      at(-1.1, 0.5, joint[2] - 0.3),
      at(HINGE_X, HINGE_Y + 0.7, joint[2] - 0.3),
    ],
    fromPanels: [
      at(HINGE_X, HINGE_Y + 0.7, joint[2] + 0.3),
      at(-0.8, 0.3, joint[2] + 0.2),
      at(-0.35, fromRadiators + 0.25, joint[2] - 0.6),
      at(endX, fromRadiators, OUTBOARD + 0.2),
      at(endX, fromRadiators, endZ),
    ],
  };
}

export function lowestBend(side: Side): ScenePoint {
  return ammoniaRoutes(side).back.reduce((low, point) => (point[1] <= low[1] ? point : low));
}

const { length, width, gap, panels, perSide, root } = BIG_RADIATOR;
const PITCH = length / panels;
const PANEL_RISE = Math.tan(0.075) * PITCH;
const FEED = { x: -0.25, y: 0.62 } as const;
const LIFT = 0.07;
const EDGE = width / 2 - 0.12;
const CROSSINGS = [0.2, 0.5, 0.8] as const;

const surface = (along: number): number => {
  const panel = along / PITCH;
  const whole = Math.floor(panel);
  const share = panel - whole;
  return LIFT + PANEL_RISE * (whole % 2 === 0 ? share : 1 - share);
};

export interface PanelRoute {
  readonly points: readonly ScenePoint[];
  readonly tone: readonly [number, number];
  readonly start: number;
  readonly fine: boolean;
}

export function panelRoutes(side: Side): PanelRoute[] {
  const sign = sideSign(side);
  const routes: PanelRoute[] = [];
  for (let i = 0; i < perSide; i += 1) {
    const middle = sign * (i - 1) * (width + gap);
    const at = (along: number, across: number): ScenePoint => [
      -root - along,
      surface(along),
      middle + across,
    ];
    const edge = (across: number): ScenePoint[] =>
      Array.from({ length: panels + 1 }, (_, k) => at(Math.min(k * PITCH, length - 0.2), across));
    routes.push({
      points: [[FEED.x, FEED.y, -sign * 0.3], [FEED.x, FEED.y, middle - EDGE], ...edge(-EDGE)],
      tone: [1, 1],
      start: 0,
      fine: false,
    });
    for (let k = 0; k < panels; k += 1)
      for (const share of CROSSINGS) {
        const along = (k + share) * PITCH;
        routes.push({
          points: [at(along, -EDGE), at(along, 0), at(along, EDGE)],
          tone: [1, 0],
          start: along,
          fine: true,
        });
      }
    routes.push({
      points: [
        ...edge(EDGE).reverse(),
        [FEED.x - 0.2, FEED.y, middle + EDGE],
        [FEED.x - 0.2, FEED.y, sign * 0.3],
      ],
      tone: [0, 0],
      start: 0,
      fine: false,
    });
  }
  return routes;
}
