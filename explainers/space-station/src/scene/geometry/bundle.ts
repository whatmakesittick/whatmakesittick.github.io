import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

const ROUNDNESS = 10;
const FOLDS = 4;
const FOLD_DEPTH = 0.016;
const LEAN = 0.07;
const PROBE = 0.02;
const SEED_STEP = 12.9898;

type Shape = (direction: Vector3) => Vector3;

export function bundleShape(size: Vector3, seed: number): Shape {
  const phase = (index: number): number => Math.sin((seed + index) * SEED_STEP) * Math.PI;
  const lean = [LEAN * Math.sin(phase(1)), LEAN * Math.sin(phase(2))];
  const depth = FOLD_DEPTH * Math.min(size.x, size.y, size.z);
  const folds = Array.from({ length: FOLDS }, (_, i) => ({
    along: new Vector3(phase(i + 3), phase(i + 7), phase(i + 11)).multiplyScalar(1.1 + i * 0.45),
    shift: phase(i + 15),
  }));
  return (direction) => {
    const { x, y, z } = direction;
    const reach =
      (Math.abs(x) ** ROUNDNESS + Math.abs(y) ** ROUNDNESS + Math.abs(z) ** ROUNDNESS) **
      (-1 / ROUNDNESS);
    const point = direction.clone().multiplyScalar(reach);
    const crease = folds.reduce(
      (sum, { along, shift }) => sum + 1 - 2 * Math.abs(Math.sin(point.dot(along) + shift)),
      0,
    );
    const outward = point.clone().normalize();
    return point
      .set(point.x * (1 + lean[0] * point.y), point.y, point.z * (1 + lean[1] * point.y))
      .multiply(size)
      .multiplyScalar(0.5)
      .addScaledVector(outward, crease * depth);
  };
}

const SIDES: readonly (readonly [out: Vector3, across: Vector3])[] = [
  [new Vector3(1, 0, 0), new Vector3(0, 1, 0)],
  [new Vector3(-1, 0, 0), new Vector3(0, 1, 0)],
  [new Vector3(0, 1, 0), new Vector3(0, 0, 1)],
  [new Vector3(0, -1, 0), new Vector3(0, 0, 1)],
  [new Vector3(0, 0, 1), new Vector3(1, 0, 0)],
  [new Vector3(0, 0, -1), new Vector3(1, 0, 0)],
];

export function bundleGeometry(size: Vector3, seed: number, steps: number): BufferGeometry {
  const shape = bundleShape(size, seed);
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (const [out, across] of SIDES) {
    const up = out.clone().cross(across);
    const at = (a: number, b: number): Vector3 =>
      shape(out.clone().addScaledVector(across, a).addScaledVector(up, b));
    const [wide, tall] = [size.dot(across), size.dot(up)].map(Math.abs);
    const start = position.length / 3;
    for (let i = 0; i <= steps; i += 1)
      for (let k = 0; k <= steps; k += 1) {
        const [a, b] = [(i / steps) * 2 - 1, (k / steps) * 2 - 1];
        const facing = at(a + PROBE, b)
          .sub(at(a - PROBE, b))
          .cross(at(a, b + PROBE).sub(at(a, b - PROBE)))
          .normalize();
        position.push(...at(a, b).toArray());
        normal.push(...facing.toArray());
        uv.push(((a + 1) / 2) * wide, ((b + 1) / 2) * tall);
        if (i === steps || k === steps) continue;
        const corner = start + i * (steps + 1) + k;
        const next = corner + steps + 1;
        index.push(corner, next, corner + 1, next, next + 1, corner + 1);
      }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}
