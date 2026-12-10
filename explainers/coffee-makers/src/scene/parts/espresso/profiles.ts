import type { Vec3 } from '../../geometry/meshBuilder';
import type { Profile, ProfilePoint } from '../../geometry/revolve';

export type Band = readonly [inner: number, outer: number];
export type Span = readonly [bottom: number, top: number];

function pairs(values: readonly number[]): ProfilePoint[] {
  return values.flatMap((x, index) => (index % 2 ? [] : [[x, values[index + 1]] as const]));
}

export function flat(values: readonly number[]): Vec3[] {
  return pairs(values).map(([x, y]): Vec3 => [x, y, 0]);
}

export const ROUND_SIDES = 40;
export const SMALL_SIDES = 20;
export const BAND_SIDES = 24;
export const COIL_SIDES = 16;

export const BOILER_OUTSIDE = pairs([
  0, 0.2015, 0.046, 0.2015, 0.047, 0.2025, 0.047, 0.2065, 0.045, 0.208, 0.045, 0.2565, 0.0415, 0.26,
  0, 0.26,
]);

export const BOILER_CAVITY = pairs([
  0, 0.242, 0.034, 0.242, 0.036, 0.24, 0.036, 0.216, 0.034, 0.214, 0, 0.214,
]);

export const BOILER_WATER = pairs([
  0, 0.2152, 0.0333, 0.2152, 0.0348, 0.2167, 0.0348, 0.2393, 0.0333, 0.2408, 0, 0.2408,
]);

export const BOILER_BOSS = pairs([0.0043, 0.2595, 0.0068, 0.2595, 0.0068, 0.2655, 0.0043, 0.2655]);

export const THERMOSTAT = pairs([
  0, 0.2595, 0.0085, 0.2595, 0.0085, 0.2665, 0.0072, 0.268, 0, 0.268,
]);

export const BOILER_FITTINGS = { boss: [-0.075], thermostats: [-0.098, -0.035] } as const;

export const HEATER_LOOP = flat([-0.1, 0.2215, -0.034, 0.2215, -0.034, 0.2345, -0.1, 0.2345]);

export const GROUP_COLLAR = pairs([
  0.0305, 0.172, 0.0336, 0.172, 0.0336, 0.1635, 0.0352, 0.1635, 0.0358, 0.1648, 0.0358, 0.1985,
  0.0345, 0.2005, 0.0305, 0.2005,
]);

export const GROUP_BLOCK = pairs([
  0, 0.1772, 0.0265, 0.1772, 0.0265, 0.172, 0.0304, 0.172, 0.0304, 0.2005, 0, 0.2005, 0, 0.1975,
  0.0262, 0.1975, 0.0262, 0.1812, 0, 0.1812,
]);

export const GASKET = pairs([0.0287, 0.168, 0.0334, 0.168, 0.0334, 0.172, 0.0287, 0.172]);

export const SCREEN_Y: Span = [0.1672, 0.168];

export const SCREEN_BANDS: readonly Band[] = pairs([
  0, 0.0042, 0.005, 0.008, 0.0088, 0.0118, 0.0126, 0.0156, 0.0164, 0.0194, 0.0202, 0.0232, 0.024,
  0.0286,
]);

export const SCREEN_SCREW = pairs([
  0, 0.1663, 0.003, 0.1663, 0.0036, 0.1667, 0.0036, 0.1673, 0, 0.1673,
]);

export const BASKET_WALL = pairs([
  0.029, 0.1412, 0.0298, 0.1412, 0.0298, 0.1663, 0.0335, 0.1663, 0.0335, 0.168, 0.029, 0.168,
]);

export const BASKET_FLOOR_Y: Span = [0.1412, 0.142];

export const BASKET_BANDS: readonly Band[] = pairs([
  0, 0.0036, 0.0044, 0.0074, 0.0082, 0.0112, 0.012, 0.015, 0.0158, 0.0188, 0.0196, 0.0226, 0.0234,
  0.0298,
]);

export const PORTAFILTER = pairs([
  0.0036, 0.1255, 0.009, 0.1255, 0.024, 0.1292, 0.0312, 0.1335, 0.0332, 0.139, 0.0332, 0.1663,
  0.0302, 0.1663, 0.0302, 0.1408, 0.0255, 0.1392, 0.0036, 0.1362,
]);

export const SPOUT_NOZZLE = pairs([0.0021, 0.1145, 0.0034, 0.1145, 0.0039, 0.123, 0.0021, 0.123]);

export const SPOUT_BAR = { radius: 0.0042, length: 0.022, y: 0.1235, nozzleZ: 0.011 } as const;

export const HANDLE_PROFILE = pairs([
  0, 0, 0.0072, 0, 0.0078, 0.01, 0.0094, 0.03, 0.0108, 0.09, 0.0122, 0.148, 0.0118, 0.162, 0.009,
  0.1685, 0, 0.17,
]);

export const HANDLE_ROOT = { x: -0.101, y: 0.151 } as const;

export const PUCK_Y: Span = [0.142, 0.156];

export const PUCK = pairs([0, 0.1421, 0.0289, 0.1421, 0.0289, 0.156, 0, 0.156]);

export const HEADSPACE_WATER = pairs([0, 0.1561, 0.0282, 0.1561, 0.0282, 0.1664, 0, 0.1664]);

export const CAVITY_WATER = pairs([0, 0.1681, 0.0257, 0.1681, 0.0257, 0.1764, 0, 0.1764]);

export const CUP_SHELL = pairs([
  0, 0.0368, 0.0155, 0.0368, 0.0172, 0.035, 0.0198, 0.035, 0.0205, 0.0362, 0.0228, 0.0405, 0.0268,
  0.0485, 0.0302, 0.06, 0.0321, 0.0745, 0.0327, 0.0885, 0.0318, 0.09, 0.0304, 0.09, 0.0298, 0.0885,
  0.0292, 0.075, 0.0273, 0.0615, 0.0238, 0.0515, 0.0185, 0.0455, 0.0105, 0.0428, 0, 0.0423,
]);

export const CUP_WALL = pairs([
  0.0105, 0.0425, 0.0185, 0.0455, 0.0238, 0.0515, 0.0273, 0.0615, 0.0292, 0.075, 0.0298, 0.0885,
]);

export const CUP_FLOOR_Y = 0.0425;

export const CUP_COFFEE = pairs([
  0, 0.0425, 0.0104, 0.043, 0.0184, 0.0457, 0.0236, 0.0517, 0.0271, 0.0617, 0.029, 0.0752, 0.0296,
  0.0884, 0, 0.0884,
]);

export const CUP_HANDLE = flat([
  0.0295, 0.0795, 0.0435, 0.081, 0.0475, 0.0705, 0.0445, 0.0585, 0.0265, 0.0545,
]);

export const CUP_HANDLE_TURN = (Math.PI * 3) / 4;

export const PUMP_TUBE = pairs([
  0.0032, 0.02, 0.0048, 0.02, 0.0048, 0.03, 0.0058, 0.031, 0.0058, 0.133, 0.0048, 0.133, 0.0048,
  0.142, 0.0032, 0.142,
]);

export const PUMP_CAN = pairs([
  0.0058, 0.044, 0.0262, 0.044, 0.0275, 0.0455, 0.0275, 0.1015, 0.0262, 0.103, 0.0058, 0.103,
  0.0058, 0.1012, 0.0257, 0.1012, 0.0257, 0.0458, 0.0058, 0.0458,
]);

export const PUMP_HEAD = pairs([
  0.0058, 0.103, 0.0125, 0.103, 0.0125, 0.131, 0.0105, 0.133, 0.0058, 0.133,
]);

export interface CoilSpec {
  readonly radii: Band;
  readonly span: Span;
  readonly turns: number;
  readonly gap: number;
}

export const PUMP_COIL: CoilSpec = {
  radii: [0.0095, 0.0238],
  span: [0.048, 0.099],
  turns: 9,
  gap: 0.0016,
};

export const PISTON = pairs([0, 0.054, 0.0027, 0.054, 0.0027, 0.0875, 0.0019, 0.0885, 0, 0.0885]);

export const PUMP_WATER = pairs([0, 0.0201, 0.0031, 0.0201, 0.0031, 0.1419, 0, 0.1419]);

export const OPV_BODY = pairs([
  0.0032, 0.155, 0.0088, 0.155, 0.0099, 0.1565, 0.0099, 0.184, 0.0088, 0.185, 0.0058, 0.185, 0.0058,
  0.1945, 0.0032, 0.1945,
]);

export const OPV_NUT = pairs([0.0058, 0.1852, 0.0108, 0.1852, 0.0108, 0.1905, 0.0058, 0.1905]);

export const VALVE_BODY = pairs([0.0035, 0.204, 0.0095, 0.204, 0.0095, 0.2265, 0.0035, 0.2265]);

export const VALVE_FRAME: readonly Profile[] = [
  pairs([0.0048, 0.2265, 0.0125, 0.2265, 0.0125, 0.2285, 0.0048, 0.2285]),
  pairs([0.0048, 0.2645, 0.0125, 0.2645, 0.0125, 0.2675, 0.0048, 0.2675]),
  pairs([0.0035, 0.2265, 0.0048, 0.2265, 0.0048, 0.27, 0, 0.27, 0, 0.2685, 0.0035, 0.2685]),
];

export const VALVE_COIL: CoilSpec = {
  radii: [0.0049, 0.0118],
  span: [0.2286, 0.2644],
  turns: 6,
  gap: 0.0014,
};

export const PLUNGER = pairs([0, 0.2085, 0.0029, 0.2085, 0.0029, 0.255, 0.0022, 0.257, 0, 0.257]);
