import type { ScenePoint } from '../../../model/frame';
import type { Side } from '../../../model/layout';
import { EXCHANGERS } from '../../../model/site';
import { ROW_Y } from '../cut';

export const inHarmony = (x: number, y: number, z: number): ScenePoint => [x, y + ROW_Y, z];

const END = EXCHANGERS.port.size[1] / 2;
const PAIR = 0.13;
const PLUG = 0.07;

export interface ExchangerPorts {
  readonly ammoniaIn: ScenePoint;
  readonly ammoniaOut: ScenePoint;
  readonly waterIn: ScenePoint;
  readonly waterOut: ScenePoint;
}

export function exchangerPorts(side: Side): ExchangerPorts {
  const [x, y, z] = EXCHANGERS[side].centre;
  return {
    ammoniaIn: [x, y + END + PLUG, z - PAIR],
    waterOut: [x, y + END + PLUG, z + PAIR],
    ammoniaOut: [x, y - END - PLUG, z - PAIR],
    waterIn: [x, y - END - PLUG, z + PAIR],
  };
}

export const PIPE = { water: 0.02, hose: 0.026, ammonia: 0.026, drawn: 0.006, bend: 0.09 } as const;

const INNER_WALL_X = 6.88;
const HOSE_X = 7.34;

export interface WaterPair<T> {
  readonly cold: T;
  readonly warm: T;
}

export const WALL_PORTS: Readonly<Record<Side, WaterPair<ScenePoint>>> = {
  port: { cold: inHarmony(INNER_WALL_X, 1.36, -1.2), warm: inHarmony(INNER_WALL_X, 0.36, -1.72) },
  starboard: {
    cold: inHarmony(INNER_WALL_X, 1.76, -0.4),
    warm: inHarmony(INNER_WALL_X, 1.36, -0.77),
  },
};

export const HOSE_ROOTS: WaterPair<ScenePoint> = {
  cold: inHarmony(HOSE_X, 1.3, -1.12),
  warm: inHarmony(HOSE_X, 1.12, -1.36),
};

export const RACK = { from: 7.36, to: 8.34, back: -1.94 } as const;
export const PUMP_RACK = { from: 8.4, to: 8.98 } as const;
export const COLD_PLATE = {
  from: 7.45,
  to: 8.25,
  top: 0.62,
  bottom: -0.22,
  z: -1.77,
  thick: 0.03,
} as const;
export const WATER_PUMP = { x: 8.7, z: -1.64, bottom: 0.02, top: 0.56, radius: 0.105 } as const;

const PLATE_Z = COLD_PLATE.z - COLD_PLATE.thick - PIPE.water;
const PASSES = 6;

function plateRoute(): ScenePoint[] {
  const { from, to, top, bottom } = COLD_PLATE;
  const margin = 0.07;
  const step = (top - bottom - margin * 2) / (PASSES - 1);
  return Array.from({ length: PASSES }, (_, i) => {
    const y = top - margin - i * step;
    const ends = [from + margin, to - margin];
    if (i % 2 === 1) ends.reverse();
    return ends.map((x) => inHarmony(x, y, PLATE_Z));
  }).flat();
}

const plate = plateRoute();
const plateEnd = plate[plate.length - 1];
const { x: PUMP_X, z: PUMP_Z } = WATER_PUMP;

export const WATER = {
  toPlate: [
    HOSE_ROOTS.cold,
    inHarmony(plate[0][0], 1.3, -1.12),
    inHarmony(plate[0][0], 1.02, -1.56),
    plate[0],
  ],
  plate,
  toPump: [
    plateEnd,
    [plateEnd[0], plateEnd[1] - 0.12, plateEnd[2]],
    inHarmony(PUMP_X, plateEnd[1] - ROW_Y - 0.12, PUMP_Z),
    inHarmony(PUMP_X, WATER_PUMP.bottom, PUMP_Z),
  ],
  fromPump: [
    inHarmony(PUMP_X, WATER_PUMP.top, PUMP_Z),
    inHarmony(PUMP_X, 0.86, PUMP_Z),
    inHarmony(PUMP_X, 1.12, -1.36),
    HOSE_ROOTS.warm,
  ],
} as const satisfies Record<string, readonly ScenePoint[]>;

const OVERHEAD = { wall: 7, y: 1.46, z: 1.16, warmY: 1.3, warmZ: 1.24 } as const;
const [, COLD_Y, COLD_Z] = WALL_PORTS.starboard.cold;
const [, WARM_Y, WARM_Z] = WALL_PORTS.starboard.warm;
const INTO_RACK = { cold: 7.8, warm: 8.5, y: 0.9, z: 1.3 } as const;

export const NEIGHBOUR_RACK_LINES: WaterPair<readonly ScenePoint[]> = {
  cold: [
    WALL_PORTS.starboard.cold,
    [OVERHEAD.wall, COLD_Y, COLD_Z],
    inHarmony(OVERHEAD.wall, OVERHEAD.y, OVERHEAD.z),
    inHarmony(INTO_RACK.cold, OVERHEAD.y, OVERHEAD.z),
    inHarmony(INTO_RACK.cold, INTO_RACK.y, INTO_RACK.z),
  ],
  warm: [
    inHarmony(INTO_RACK.warm, INTO_RACK.y, INTO_RACK.z),
    inHarmony(INTO_RACK.warm, OVERHEAD.warmY, OVERHEAD.warmZ),
    inHarmony(OVERHEAD.wall, OVERHEAD.warmY, OVERHEAD.warmZ),
    [OVERHEAD.wall, WARM_Y, WARM_Z],
    WALL_PORTS.starboard.warm,
  ],
};

export const THROUGH_WALL: Readonly<Record<Side, WaterPair<readonly ScenePoint[]>>> = {
  port: {
    cold: throughWall('port', 'cold', [inHarmony(6.15, 1.36, -1.72), inHarmony(6.15, 1.36, -1.2)]),
    warm: throughWall('port', 'warm', [inHarmony(6.15, 0.36, -1.72)]),
  },
  starboard: {
    cold: throughWall('starboard', 'cold', [
      inHarmony(6.15, 2.3, -0.77),
      inHarmony(6.15, 2.3, -0.4),
      inHarmony(6.15, 1.76, -0.4),
    ]),
    warm: throughWall('starboard', 'warm', [inHarmony(6.15, 1.36, -0.77)]),
  },
};

function throughWall(
  side: Side,
  end: 'cold' | 'warm',
  bends: readonly ScenePoint[],
): readonly ScenePoint[] {
  const ports = exchangerPorts(side);
  return [end === 'cold' ? ports.waterOut : ports.waterIn, ...bends, WALL_PORTS[side][end]];
}
