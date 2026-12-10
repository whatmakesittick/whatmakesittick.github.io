import type { Profile, ProfilePoint } from '../../geometry/revolve';
import type { Vec3 } from '../../geometry/meshBuilder';
import type { Outline, SlabSpec } from './slab';

export const ROUND_SIDES = 40;
export const SMALL_SIDES = 20;
export const PLEATS = 24;

const ARC_STEPS = 6;

function semicircle(centreY: number, radius: number, from: number, to: number): ProfilePoint[] {
  return Array.from({ length: ARC_STEPS + 1 }, (_, step) => {
    const angle = from + ((to - from) * step) / ARC_STEPS;
    return [radius * Math.cos(angle), centreY + radius * Math.sin(angle)] as const;
  });
}

const UP = Math.PI / 2;

export const WINDOW: Outline = [
  [-0.117, 0.088, 0.006],
  [-0.073, 0.088, 0.006],
  [-0.073, 0.272, 0.006],
  [-0.117, 0.272, 0.006],
];

export const HOUSING: SlabSpec = {
  outline: [
    [-0.13, 0.004, 0.008],
    [0.13, 0.004, 0.008],
    [0.13, 0.06, 0.01],
    [-0.03, 0.06, 0.012],
    [-0.03, 0.3, 0.012],
    [0.13, 0.3, 0.006],
    [0.13, 0.322, 0.006],
    [-0.13, 0.322, 0.006],
  ],
  halfWidth: 0.12,
  wall: 0.002,
  bevel: 0.008,
  windows: [WINDOW],
};

export const LID: SlabSpec = {
  outline: [
    [-0.131, 0.322, 0.004],
    [0.134, 0.322, 0.004],
    [0.134, 0.332, 0.005],
    [0.118, 0.34, 0.01],
    [-0.131, 0.34, 0.006],
  ],
  halfWidth: 0.121,
  wall: 0.002,
  bevel: 0.005,
};

export const TANK: SlabSpec = {
  outline: [
    [-0.1265, 0.0685, 0.003],
    [-0.0635, 0.0685, 0.003],
    [-0.0635, 0.2915, 0.003],
    [-0.1265, 0.2915, 0.003],
  ],
  halfWidth: 0.0815,
  wall: 0.0015,
  bevel: 0.0018,
};

export const HANDLE: SlabSpec = {
  outline: [
    [0.121, 0.095, 0.004],
    [0.148, 0.1, 0.012],
    [0.158, 0.19, 0.014],
    [0.113, 0.2045, 0.004],
    [0.112, 0.19, 0.004],
    [0.142, 0.182, 0.006],
    [0.137, 0.112, 0.006],
    [0.12, 0.108, 0.004],
  ],
  halfWidth: 0.008,
  wall: 0.0015,
  bevel: 0.003,
};

export const SHELF = { x: [-0.128, -0.032], y: [0.0645, 0.0675], z: 0.118 } as const;
export const PANE_DEPTH = 0.0008;
export const MARK = {
  width: 0.012,
  height: 0.0012,
  depth: 0.0003,
  fullScale: 1.6,
  ml: [250, 500, 750, 1000, 1250],
} as const;

export const HOT_PLATE: Profile = [
  [0, 0.0585],
  [0.0605, 0.0585],
  [0.0648, 0.0605],
  [0.065, 0.0625],
  [0.0638, 0.064],
  [0, 0.064],
];

export const PLATE_RIB: Profile = [
  [0.05, 0.053],
  [0.058, 0.053],
  [0.058, 0.0586],
  [0.05, 0.0586],
];

export const PLATE_RIM: Profile = [
  [0.0652, 0.0598],
  [0.0695, 0.0598],
  [0.0695, 0.061],
  [0.068, 0.0618],
  [0.0652, 0.0618],
];

export const HEATER_LEG = 0.05;
export const BORE_Y = 0.042;
export const HEATER_BORE_RADIUS = 0.004;

export const HEATER_SECTION: Profile = [
  [0, 0.037],
  [0.0075, 0.037],
  [0.008, 0.0375],
  [0.008, 0.0525],
  [0.0075, 0.053],
  [0, 0.053],
];

export const HEATER_BORE: Profile = semicircle(BORE_Y, HEATER_BORE_RADIUS, UP, -UP);
export const HEATER_ELEMENT_Y = 0.0495;
export const HEATER_ELEMENT: Profile = semicircle(HEATER_ELEMENT_Y, 0.00225, UP, -UP);
export const HEATER_WATER: Profile = semicircle(BORE_Y, 0.0037, -UP, UP);

export const VALVE_X = -0.08;
export const VALVE_BODY: Profile = [
  [0, 0.016],
  [0.0042, 0.016],
  [0.005, 0.0168],
  [0.005, 0.0435],
  [0.0042, 0.0445],
  [0.0018, 0.0445],
  [0.0018, 0.0395],
  [0.0032, 0.0375],
  [0.0032, 0.0195],
  [0, 0.0195],
];
export const VALVE_WATER: Profile = [
  [0, 0.0197],
  [0.0031, 0.0197],
  [0.0031, 0.0375],
  [0.0017, 0.0395],
  [0.0017, 0.0695],
  [0, 0.0695],
];
export const VALVE_PIPE = { bottom: 0.0445, top: 0.0695, outer: 0.0032, inner: 0.0018 } as const;
export const VALVE_NIPPLE = { radius: 0.003, y: 0.023, z: [-0.011, -0.003] } as const;
export const BALL = { radius: 0.0026, restY: 0.0222, seatY: 0.0368 } as const;

export const INLET_HOSE: readonly Vec3[] = [
  [0.0, BORE_Y, -0.05],
  [-0.015, 0.04, -0.05],
  [-0.05, 0.028, -0.044],
  [-0.075, 0.023, -0.03],
  [-0.08, 0.023, -0.019],
  [-0.08, 0.023, -0.011],
];
export const HOSE = { outer: 0.0045, water: 0.0028 } as const;

export const RISER_PATH: readonly Vec3[] = [
  [-0.005, BORE_Y, 0],
  [-0.05, BORE_Y, 0],
  [-0.05, 0.312, 0],
  [0.05, 0.312, 0],
  [0.05, 0.3045, 0],
];
export const RISER_LINK: readonly Vec3[] = [
  [0, BORE_Y, 0.05],
  [0.003, BORE_Y, 0.05],
  [0.003, BORE_Y, 0],
  [-0.005, BORE_Y, 0],
];
export const RISER = { outer: 0.0055, inner: 0.004, water: 0.0038, bend: 0.012 } as const;

export const THERMOSTAT_X = -0.012;
export const THERMOSTAT_CUP: Profile = [
  [0, 0.0476],
  [0.0105, 0.0476],
  [0.0105, 0.0484],
  [0.0068, 0.0484],
  [0.0068, 0.0528],
  [0.0058, 0.0548],
  [0, 0.0548],
  [0, 0.0538],
  [0.0052, 0.0538],
  [0.0058, 0.0525],
  [0.0058, 0.0487],
  [0, 0.0487],
];
export const THERMOSTAT_DISC: Profile = [
  [0, 0.0512],
  [0.0052, 0.0505],
  [0.0052, 0.0509],
  [0, 0.0516],
];

export const BASKET_X = 0.05;
export const BASKET: Profile = [
  [0.0042, 0.1985],
  [0.0068, 0.1985],
  [0.0068, 0.2065],
  [0.043, 0.2065],
  [0.0448, 0.2075],
  [0.0772, 0.2875],
  [0.08, 0.288],
  [0.08, 0.294],
  [0.0752, 0.294],
  [0.0748, 0.29],
  [0.0425, 0.21],
  [0.0042, 0.21],
];
export const BASKET_HOLDER: Profile = [
  [0.072, 0.294],
  [0.078, 0.294],
  [0.078, 0.3005],
  [0.072, 0.3005],
];
export const DRIP_STOP: Profile = [
  [0, 0.1935],
  [0.0058, 0.1935],
  [0.0058, 0.1955],
  [0.0014, 0.1955],
  [0.0014, 0.205],
  [0, 0.205],
];
export const PAPER: Profile = [
  [0, 0.2101],
  [0.0418, 0.2101],
  [0.0732, 0.2885],
  [0.0726, 0.2885],
  [0.0413, 0.2107],
  [0, 0.2107],
];
export const GROUNDS_BED: Profile = [
  [0, 0.2108],
  [0.041, 0.2108],
  [0.0528, 0.24],
  [0, 0.24],
];
export const POOL: Profile = [
  [0, 0.2401],
  [0.0527, 0.2401],
  [0.0566, 0.2502],
  [0, 0.2502],
];
export const BED_TOP_Y = 0.24;
export const BED_DOME = {
  bottom: GROUNDS_BED[0][1],
  top: BED_TOP_Y,
  radius: GROUNDS_BED[2][0],
  edge: 0.0015,
  crown: 0.0065,
} as const;

export const SHOWERHEAD: Profile = [
  [0.0035, 0.296],
  [0.028, 0.296],
  [0.03, 0.298],
  [0.03, 0.303],
  [0.028, 0.305],
  [0.0058, 0.305],
  [0.0058, 0.3035],
  [0.0275, 0.3035],
  [0.0275, 0.2975],
  [0.0035, 0.2975],
];
export const SHOWER_HOLES: readonly (readonly [dx: number, dz: number])[] = [
  [0, 0],
  [-0.012, -0.003],
  [0.012, -0.003],
  [-0.022, -0.006],
  [0.022, -0.006],
  [0, -0.013],
  [-0.014, -0.017],
  [0.014, -0.017],
];
export const SHOWER_FACE_Y = 0.2955;

export const CARAFE_GLASS: Profile = [
  [0, 0.064],
  [0.056, 0.064],
  [0.065, 0.0665],
  [0.0715, 0.0725],
  [0.075, 0.085],
  [0.075, 0.113],
  [0.0718, 0.14],
  [0.0648, 0.163],
  [0.0602, 0.178],
  [0.0596, 0.2015],
  [0.0576, 0.2015],
  [0.0582, 0.178],
  [0.0628, 0.163],
  [0.0698, 0.14],
  [0.073, 0.113],
  [0.073, 0.085],
  [0.0697, 0.0735],
  [0.0638, 0.0683],
  [0.056, 0.0662],
  [0, 0.0662],
];
export const CARAFE_WALL: Profile = CARAFE_GLASS.slice(10, 19).reverse();
export const CARAFE_COFFEE: Profile = [
  [0, 0.0664],
  [0.0558, 0.0664],
  [0.0635, 0.0685],
  [0.0694, 0.0737],
  [0.0727, 0.085],
  [0.0727, 0.113],
  [0.0695, 0.14],
  [0.0625, 0.163],
  [0.0579, 0.178],
  [0.0573, 0.199],
  [0, 0.199],
];
export const CARAFE_COLLAR: Profile = [
  [0.0612, 0.1755],
  [0.0655, 0.1755],
  [0.0668, 0.179],
  [0.0668, 0.2025],
  [0.065, 0.2045],
  [0.0598, 0.2045],
  [0.0598, 0.2015],
  [0.0604, 0.178],
];
export const CARAFE_LID: Profile = [
  [0.0092, 0.1985],
  [0.0118, 0.1985],
  [0.0165, 0.2015],
  [0.0598, 0.2015],
  [0.0598, 0.2032],
  [0.0505, 0.2046],
  [0.0165, 0.2042],
  [0.0108, 0.2002],
];
export const STREAM = { topY: 0.1935, radius: 0.0018 } as const;

export const SWITCH = {
  bezel: { x: [0.13, 0.1325], y: [0.022, 0.044], z: [-0.085, -0.065] },
  rocker: { x: [0.1315, 0.136], y: [0.025, 0.041], z: [-0.082, -0.068] },
  lamp: { x: [0.13, 0.1335], y: [0.03, 0.036], z: [-0.058, -0.052] },
  tiltDeg: 8,
} as const;
export const TRIM = { x: [0.1295, 0.1315], y: [0.306, 0.314], z: 0.112 } as const;
export const RIBS = { x: [0.005, 0.105], y: [0.016, 0.042], z: 0.05, count: 5, radius: 0.0012 };
export const SEAM = { y: 0.05, radius: 0.0011 } as const;
export const SIDE_WINDOW = { half: 0.013, frame: 0.002, proud: 0.0014, headroom: 0.025 } as const;
export const FEET = { radius: 0.009, height: 0.0045, x: 0.105, z: 0.095 } as const;
