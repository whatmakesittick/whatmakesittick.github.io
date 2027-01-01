import { smoothstep } from '@core/math';
import { BufferAttribute, BufferGeometry } from 'three';

const { abs, cos, hypot, sign, sin } = Math;

const SWELLS = [
  { high: 2.2, x: 410, z: 530, at: 1.3 },
  { high: 1.3, x: -230, z: 310, at: 0.4 },
  { high: 0.5, x: 90, z: -120, at: 2.1 },
] as const;
const BLUFFS = { from: 3200, full: 9000, high: 34 } as const;
export const ROAD = { x: 168, sway: 26, length: 760, half: 3.1 } as const;

export function roadX(z: number): number {
  return ROAD.x + ROAD.sway * sin(z / ROAD.length);
}

export function landAt(x: number, z: number): number {
  const near = SWELLS.reduce(
    (sum, { high, x: across, z: along, at }) => sum + high * sin(x / across + z / along + at),
    0,
  );
  const far = smoothstep(hypot(x, z), BLUFFS.from, BLUFFS.full);
  const bluffs = sin(x / 2100 + 0.7) * cos(z / 1700 + 1.1) + 0.5 * sin(x / 870 - z / 990);
  return near + far * BLUFFS.high * (bluffs + 0.5);
}

const CELLS = 190;
const REACH_M = 160_000;
const EVEN_SHARE = 0.03;
const STEEP = 4.2;
const SLOPE_STEP = 8;

function spaced(share: number): number {
  const away = abs(share);
  return sign(share) * REACH_M * (EVEN_SHARE * away + (1 - EVEN_SHARE) * away ** STEEP);
}

export function landGeometry(): BufferGeometry {
  const side = CELLS + 1;
  const places = new Float32Array(side * side * 3);
  const normals = new Float32Array(side * side * 3);
  for (let row = 0; row < side; row += 1) {
    const z = spaced((row / CELLS) * 2 - 1);
    for (let column = 0; column < side; column += 1) {
      const x = spaced((column / CELLS) * 2 - 1);
      const at = (row * side + column) * 3;
      const slopeX = (landAt(x + SLOPE_STEP, z) - landAt(x - SLOPE_STEP, z)) / (2 * SLOPE_STEP);
      const slopeZ = (landAt(x, z + SLOPE_STEP) - landAt(x, z - SLOPE_STEP)) / (2 * SLOPE_STEP);
      const long = hypot(slopeX, 1, slopeZ);
      places.set([x, landAt(x, z), z], at);
      normals.set([-slopeX / long, 1 / long, -slopeZ / long], at);
    }
  }
  const faces = new Uint32Array(CELLS * CELLS * 6);
  for (let cell = 0; cell < CELLS * CELLS; cell += 1) {
    const corner = Math.floor(cell / CELLS) * side + (cell % CELLS);
    faces.set(
      [corner, corner + side, corner + 1, corner + 1, corner + side, corner + side + 1],
      cell * 6,
    );
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(places, 3))
    .setAttribute('normal', new BufferAttribute(normals, 3))
    .setIndex(new BufferAttribute(faces, 1));
}

export const LAND_GLSL = /* glsl */ `
float landAt(vec2 p) {
  float near = ${SWELLS.map(({ high, x, z, at }) => `${high.toFixed(3)} * sin(p.x / ${x.toFixed(1)} + p.y / ${z.toFixed(1)} + ${at.toFixed(2)})`).join(' + ')};
  float far = smoothstep(${BLUFFS.from.toFixed(1)}, ${BLUFFS.full.toFixed(1)}, length(p));
  float bluffs = sin(p.x / 2100. + .7) * cos(p.y / 1700. + 1.1) + .5 * sin(p.x / 870. - p.y / 990.);
  return near + far * ${BLUFFS.high.toFixed(1)} * (bluffs + .5);
}
float roadX(float z) { return ${ROAD.x.toFixed(1)} + ${ROAD.sway.toFixed(1)} * sin(z / ${ROAD.length.toFixed(1)}); }
`;
