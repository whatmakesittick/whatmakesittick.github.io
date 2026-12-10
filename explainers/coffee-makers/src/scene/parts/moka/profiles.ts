import type { Profile, ProfilePoint } from '../../geometry/revolve';

export const MOKA_SIDES = 8;
export const ROUND_SIDES = 40;

export const BURNER_BODY: Profile = [
  [0, 0],
  [0.086, 0],
  [0.09, 0.004],
  [0.09, 0.04],
  [0.084, 0.046],
  [0, 0.046],
];

export const BURNER_TRIM: Profile = [
  [0.0605, 0.046],
  [0.071, 0.046],
  [0.071, 0.0472],
  [0.0605, 0.0472],
];

export const BURNER_PLATE: Profile = [
  [0, 0.046],
  [0.06, 0.046],
  [0.06, 0.0492],
  [0.0585, 0.05],
  [0.0545, 0.05],
  [0.0535, 0.0493],
  [0.0475, 0.0493],
  [0.0465, 0.05],
  [0, 0.05],
];

export const BURNER_COIL: Profile = [
  [0.0475, 0.0492],
  [0.0535, 0.0492],
  [0.0533, 0.0497],
  [0.0477, 0.0497],
];

const BOILER_BASE_Y = 0.0503;

export const BOILER_OUTSIDE: Profile = [
  [0, BOILER_BASE_Y],
  [0.0418, BOILER_BASE_Y],
  [0.044, 0.0525],
  [0.0378, 0.111],
  [0.0378, 0.113],
  [0.0385, 0.1135],
  [0.0385, 0.118],
  [0.0352, 0.118],
];

export const BOILER_INSIDE: Profile = [
  [0.0352, 0.118],
  [0.0352, 0.1162],
  [0.031, 0.1162],
  [0.031, 0.1125],
  [0.0352, 0.106],
  [0.0412, 0.0555],
  [0.0398, 0.0535],
  [0, 0.0535],
];

export const BOILER_FLOOR_Y = 0.0536;
export const BASKET_FLOOR_Y = 0.0968;
export const BED_TOP_Y = 0.1178;
export const CHAMBER_FLOOR_Y = 0.1268;
export const COLUMN_FOOT_Y = 0.1236;
export const COLUMN_WINDOW: readonly [bottom: number, top: number] = [0.1625, 0.1675];
export const COLUMN_RADII = { outer: 0.0072, inner: 0.005, cap: 0.0086 } as const;

export const BOILER_WATER: Profile = [
  [0, BOILER_FLOOR_Y],
  [0.0396, BOILER_FLOOR_Y],
  [0.041, 0.0556],
  [0.0357, 0.1],
  [0.0044, 0.1],
  [0.0044, 0.057],
  [0, 0.057],
];

export const AIR_SPACE: Profile = [
  [0.0045, 0.054],
  [0.041, 0.054],
  [0.0357, 0.1],
  [0.0348, 0.108],
  [0.0306, 0.1123],
  [0.0268, 0.1123],
  [0.0268, 0.0985],
  [0.024, 0.0962],
  [0.0045, 0.0962],
];

export const FUNNEL: Profile = [
  [0.004, 0.057],
  [0.004, 0.0955],
  [0.0236, 0.0955],
  [0.0262, 0.098],
  [0.0262, 0.1162],
  [0.0309, 0.1162],
  [0.0309, 0.118],
  [0.025, 0.118],
  [0.025, 0.0985],
  [0.0232, 0.0968],
  [0.003, 0.0968],
  [0.003, 0.057],
];

export const TUBE_WATER: Profile = [
  [0, 0.057],
  [0.0029, 0.057],
  [0.0029, BASKET_FLOOR_Y],
  [0, BASKET_FLOOR_Y],
];

export const GROUNDS_BED: Profile = [
  [0, BASKET_FLOOR_Y + 0.0001],
  [0.0231, BASKET_FLOOR_Y + 0.0001],
  [0.0249, 0.0986],
  [0.0249, BED_TOP_Y],
  [0, BED_TOP_Y],
];

export const PLATE_Y: readonly [bottom: number, top: number] = [0.1178, 0.119];
export const PLATE_SOLID_BANDS: readonly (readonly [inner: number, outer: number])[] = [
  [0, 0.0034],
  [0.0046, 0.0074],
  [0.0086, 0.0114],
  [0.0126, 0.0154],
  [0.0166, 0.0194],
  [0.0206, 0.0285],
];

export const GASKET: Profile = [
  [0.025, 0.119],
  [0.0286, 0.119],
  [0.0286, 0.118],
  [0.0325, 0.118],
  [0.0325, 0.1222],
  [0.025, 0.1222],
];

export const CHAMBER_OUTSIDE: Profile = [
  [0.0332, 0.1135],
  [0.0396, 0.1135],
  [0.0396, 0.1265],
  [0.0388, 0.1275],
  [0.045, 0.1895],
  [0.0458, 0.1912],
  [0.0458, 0.192],
  [0.0432, 0.192],
];

export const CHAMBER_INSIDE: Profile = [
  [0.0432, 0.192],
  [0.0432, 0.19],
  [0.0368, 0.13],
  [0.0352, CHAMBER_FLOOR_Y],
  [COLUMN_RADII.outer, CHAMBER_FLOOR_Y],
  [0.0051, CHAMBER_FLOOR_Y],
  [0.0051, 0.1222],
  [0.0332, 0.1222],
  [0.0332, 0.1135],
];

export const CHAMBER_WALL: Profile = [
  [0.0351, CHAMBER_FLOOR_Y],
  [0.0366, 0.13],
  [0.043, 0.19],
];

export const TOP_COFFEE: Profile = [
  [COLUMN_RADII.outer + 0.0003, CHAMBER_FLOOR_Y + 0.0001],
  [0.0351, CHAMBER_FLOOR_Y + 0.0001],
  [0.0366, 0.13],
  [0.0413, 0.175],
  [COLUMN_RADII.outer + 0.0003, 0.175],
];

export const COLUMN_TUBE = (bottom: number, top: number): Profile => [
  [COLUMN_RADII.inner, bottom],
  [COLUMN_RADII.outer, bottom],
  [COLUMN_RADII.outer, top],
  [COLUMN_RADII.inner, top],
];

export const COLUMN_CAP: Profile = [
  [0, 0.1675],
  [COLUMN_RADII.outer, 0.1675],
  [COLUMN_RADII.cap, 0.1688],
  [COLUMN_RADII.cap, 0.1702],
  [0.006, 0.1714],
  [0, 0.1718],
];

export const COLUMN_COFFEE: Profile = [
  [0, COLUMN_FOOT_Y],
  [0.0048, COLUMN_FOOT_Y],
  [0.0048, COLUMN_WINDOW[1]],
  [0, COLUMN_WINDOW[1]],
];

export const COLUMN_FILM: Profile = [
  [COLUMN_RADII.outer + 0.0001, CHAMBER_FLOOR_Y],
  [COLUMN_RADII.outer + 0.0011, CHAMBER_FLOOR_Y],
  [COLUMN_RADII.outer + 0.0011, COLUMN_WINDOW[0]],
  [COLUMN_RADII.outer + 0.0001, COLUMN_WINDOW[0]],
];

export const LID: Profile = [
  [0, 0.1984],
  [0.044, 0.1924],
  [0.0462, 0.192],
  [0.0462, 0.1934],
  [0.011, 0.1993],
  [0, 0.2],
];

export const KNOB: Profile = [
  [0, 0.1995],
  [0.0068, 0.1995],
  [0.005, 0.2028],
  [0.0078, 0.2074],
  [0.0058, 0.21],
  [0, 0.21],
];

export const VALVE_BODY: Profile = [
  [0, -0.003],
  [0.006, -0.003],
  [0.006, 0.0035],
  [0.0036, 0.0045],
  [0.0036, 0.007],
  [0.0012, 0.0085],
  [0, 0.0085],
];

export const VALVE_SEAT: Profile = [
  [0.0022, -0.0012],
  [0.0042, -0.0012],
  [0.0042, 0.0005],
  [0.0022, 0.0005],
];

export const WAIST_SEAM: Profile = [
  [0.0379, 0.1128],
  [0.0389, 0.1128],
  [0.0389, 0.1138],
  [0.0379, 0.1138],
];

const THREAD = { inner: 0.0366, depth: 0.0009, line: 0.0004, bottom: 0.114, pitch: 0.001 } as const;
const THREAD_STEPS = Array.from({ length: 8 }, (_, index) => index);

function threadPoint(step: number, shift: number): ProfilePoint {
  return [
    THREAD.inner + (step % 2) * THREAD.depth + shift,
    THREAD.bottom + (step * THREAD.pitch) / 2,
  ];
}

export const WAIST_THREAD: Profile = [
  ...THREAD_STEPS.map((step) => threadPoint(step, 0)),
  ...[...THREAD_STEPS].reverse().map((step) => threadPoint(step, -THREAD.line)),
];

export const COIL_RING = { radius: 0.0505, y: 0.0502 } as const;
