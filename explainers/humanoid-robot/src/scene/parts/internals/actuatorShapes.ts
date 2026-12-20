import { CylinderGeometry, IcosahedronGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { PART } from '../../../model/layout';
import type { Profile } from './shapes';
import {
  SHADE,
  block,
  boltRing,
  eye,
  grooves,
  lathe,
  merged,
  placed,
  prepared,
  rod,
} from './shapes';

export interface DrumSize {
  readonly radius: number;
  readonly length: number;
}

export interface LinearSize {
  readonly radius: number;
  readonly length: number;
  readonly rodRadius: number;
  readonly scale: number;
}

export const DRUM = {
  rotary110: { radius: 0.04, length: 0.04 },
  rotary180: { radius: 0.044, length: 0.046 },
} as const satisfies Record<string, DrumSize>;

export const LINEAR = {
  linear8000: {
    radius: PART.housingDiameter / 2,
    length: PART.housingLength,
    rodRadius: PART.rodDiameter / 2,
    scale: 1,
  },
  linear3900: { radius: 0.021, length: 0.13, rodRadius: 0.005, scale: 0.65 },
} as const satisfies Record<string, LinearSize>;

export const SECTION = {
  nutTop: -0.035,
  nutBottom: -0.158,
  nutBore: 0.0145,
  screwRadius: 0.0075,
  rollerRadius: 0.0035,
  rollerLength: 0.026,
  rollerCount: 8,
  headLength: 0.034,
} as const;

export const ROLLER_ORBIT = SECTION.screwRadius + SECTION.rollerRadius;

const DRUM_SEGMENTS = 30;
const HOUSING_SEGMENTS = 30;
const INNER_SEGMENTS = 32;
const ROTOR_POLES = 8;
const NUT_STRIPES = 6;
const GROOVE_PITCH = 0.0025;
const FIN_PITCH = 0.005;

export function drumGeometry({ radius: r, length: h }: DrumSize): BufferGeometry {
  const half = h / 2;
  const profile: Profile = [
    [0, -half - 0.004],
    [0.3 * r, -half - 0.004],
    [0.3 * r, -half],
    [r - 0.004, -half],
    [r, -half + 0.004],
    ...grooves(r, 0.0015, -half + 0.012, -half + 0.024, 0.004),
    [r, half - 0.006],
    [r - 0.005, half - 0.002],
    [0.8 * r, half - 0.002],
    [0.76 * r, half + 0.004],
    [0.42 * r, half + 0.004],
    [0.4 * r, half + 0.009],
    [0.2 * r, half + 0.009],
    [0.2 * r, half + 0.004],
    [0, half + 0.004],
  ];
  return merged([
    lathe(profile, DRUM_SEGMENTS),
    ...boltRing(8, 0.6 * r, [0, half + 0.005, 0], 'y', 0.003),
    ...boltRing(12, 0.89 * r, [0, half - 0.001, 0], 'y', 0.0028),
    block([0.012, 0.012, 0.022], [r * 0.55, -half - 0.003, r * 0.55], 0.003, SHADE.bolt),
  ]);
}

function housingProfile({ radius: r, length: l, rodRadius, scale: k }: LinearSize): Profile {
  const wall = 0.0045 * k;
  const hole = rodRadius + 0.0005;
  return [
    [hole + 0.003 * k, -l - 0.01 * k],
    [0.55 * r, -l - 0.008 * k],
    [0.9 * r, -l],
    [r, -l + 0.004 * k],
    [r, -0.078 * k],
    ...grooves(r, 0.0022 * k, -0.075 * k, -0.035 * k, FIN_PITCH * k),
    [r, -0.03 * k],
    [0.86 * r, -0.021 * k],
    [0.45 * r, -0.016 * k],
    [0, -0.016 * k],
    [0, -0.03 * k],
    [r - wall, -0.03 * k],
    [r - wall, -l + 0.006 * k],
    [hole, -l + 0.006 * k],
    [hole, -l - 0.01 * k],
  ];
}

export function housingGeometry(size: LinearSize): BufferGeometry {
  const k = size.scale;
  return merged([
    lathe(housingProfile(size), HOUSING_SEGMENTS),
    eye(0.014 * k, 0.006 * k, 0.018 * k, [0, 0, 0]),
    block([0.016 * k, 0.014 * k, 0.02 * k], [0, -0.01 * k, 0], 0.003 * k),
    block([0.012 * k, 0.02 * k, 0.016 * k], [size.radius + 0.004 * k, -0.05 * k, 0], 0.003 * k),
    ...boltRing(6, size.radius * 0.72, [0, -size.length - 0.004 * k, 0], 'y', 0.0024 * k),
  ]);
}

export function rodGeometry(size: LinearSize, length: number): BufferGeometry {
  const k = size.scale;
  const neckTop = 0.024 * k;
  return merged([
    eye(0.013 * k, 0.0055 * k, 0.012 * k, [0, 0, 0]),
    placed(prepared(new CylinderGeometry(0.0085 * k, 0.0085 * k, 0.012 * k, 6)), [0, 0.016 * k, 0]),
    rod(size.rodRadius, length - neckTop, [0, (length + neckTop) / 2, 0], 'y', 18),
  ]);
}

function shadeByAngle(geometry: BufferGeometry, sectors: number, dark: number): BufferGeometry {
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  for (let i = 0; i < position.count; i += 3) {
    const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
    const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
    const angle = Math.atan2(z, x) + Math.PI;
    const shade = Math.floor((angle / (Math.PI * 2)) * sectors) % 2 === 0 ? 1 : dark;
    for (let j = 0; j < 3; j += 1) color.setXYZ(i + j, shade, shade, shade);
  }
  return geometry;
}

function ring(inner: number, outer: number, top: number, bottom: number, shade?: number) {
  const profile: Profile = [
    [outer, bottom],
    [outer, top],
    [inner, top],
    [inner, bottom],
    [outer, bottom],
  ];
  return lathe(profile, INNER_SEGMENTS, shade);
}

export function statorGeometry(): BufferGeometry {
  return ring(0.0215, 0.0282, -0.05, -0.14);
}

export function windingGeometry(): BufferGeometry {
  const turn = (top: number) =>
    lathe(
      [
        [0.0265, top - 0.006],
        [0.0272, top - 0.003],
        [0.0265, top],
        [0.0222, top],
        [0.0216, top - 0.003],
        [0.0222, top - 0.006],
        [0.0265, top - 0.006],
      ],
      INNER_SEGMENTS,
    );
  return merged([turn(-0.044), turn(-0.14)]);
}

export function rotorGeometry(): BufferGeometry {
  return shadeByAngle(ring(0.0166, 0.0208, -0.051, -0.139), ROTOR_POLES, 0.45);
}

export function bearingGeometry(): BufferGeometry {
  const pair = (centre: number) => {
    const balls = Array.from({ length: 12 }, (_, i) => {
      const angle = (i / 12) * Math.PI * 2;
      const ball = prepared(new IcosahedronGeometry(0.0021, 1));
      return ball.translate(Math.cos(angle) * 0.0222, centre, Math.sin(angle) * 0.0222);
    });
    return [
      ring(0.0238, 0.0285, centre + 0.0035, centre - 0.0035),
      ring(0.0166, 0.0206, centre + 0.0035, centre - 0.0035),
      ...balls,
    ];
  };
  return merged([...pair(-0.036), ...pair(-0.153)]);
}

export function nutGeometry(): BufferGeometry {
  const { nutTop: top, nutBottom: bottom, nutBore: bore } = SECTION;
  const profile: Profile = [
    [0.0166, bottom],
    [0.0166, top],
    ...grooves(bore, -0.0011, top, bottom, GROOVE_PITCH),
    [0.0166, bottom],
  ];
  const keys = [0, 1, 2].map((i) => {
    const angle = (i / 3) * Math.PI * 2;
    const at: [number, number, number] = [
      Math.cos(angle) * 0.0156,
      top + 0.0015,
      Math.sin(angle) * 0.0156,
    ];
    return block([0.004, 0.003, 0.004], at, 0.0008, SHADE.pocket);
  });
  return merged([shadeByAngle(lathe(profile, INNER_SEGMENTS * 2), NUT_STRIPES, 0.62), ...keys]);
}

export function screwHeadGeometry(rodLength: number): BufferGeometry {
  const { screwRadius, headLength } = SECTION;
  const bottom = rodLength - headLength;
  const profile: Profile = [
    [0, bottom],
    [screwRadius - 0.0005, bottom],
    ...grooves(screwRadius, 0.001, bottom + 0.004, rodLength - 0.004, GROOVE_PITCH),
    [screwRadius - 0.0005, rodLength],
    [0, rodLength],
  ];
  const carrier = (y: number) => ring(0.008, 0.0135, y + 0.0015, y - 0.0015, SHADE.pocket);
  return merged([
    lathe(profile, INNER_SEGMENTS),
    carrier(bottom + 0.002),
    carrier(rodLength - 0.002),
  ]);
}

export function rollerGeometry(): BufferGeometry {
  const { rollerRadius: r, rollerLength: l } = SECTION;
  const half = l / 2;
  const profile: Profile = [
    [0, -half],
    [r * 0.7, -half],
    [r, -half + 0.002],
    ...grooves(r, 0.0007, -half + 0.004, half - 0.004, GROOVE_PITCH),
    [r, half - 0.002],
    [r * 0.7, half],
    [0, half],
  ];
  const teeth = (y: number) =>
    placed(prepared(new CylinderGeometry(r * 1.05, r * 1.05, 0.003, 9)), [0, y, 0]);
  const mark = block([0.0012, l * 0.7, 0.0016], [r, 0, 0], 0.0003, SHADE.dark);
  return merged([lathe(profile, 12), teeth(-half + 0.003), teeth(half - 0.003), mark]);
}
