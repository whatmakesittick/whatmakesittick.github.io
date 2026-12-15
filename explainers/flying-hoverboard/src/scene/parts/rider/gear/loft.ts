import { BufferAttribute, BufferGeometry } from 'three';

export interface Ring {
  readonly y: number;
  readonly front: number;
  readonly back: number;
  readonly half: number;
  readonly round: number;
  readonly follow: number;
}

export const SEGMENTS = 36;
const AXES = 3;

function superellipse(angle: number, round: number): [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const power = 2 / round;
  return [Math.sign(c) * Math.abs(c) ** power, Math.sign(s) * Math.abs(s) ** power];
}

export function ringPoint(ring: Ring, angle: number, out: number[], at: number): void {
  const [c, s] = superellipse(angle, ring.round);
  out[at] = (ring.front + ring.back) / 2 + ((ring.front - ring.back) / 2) * c;
  out[at + 1] = ring.y;
  out[at + 2] = ring.half * s;
}

export function loftGeometry(rings: readonly Ring[], capBottom: boolean): BufferGeometry {
  const positions: number[] = [];
  rings.forEach((ring) => {
    for (let k = 0; k < SEGMENTS; k++) {
      ringPoint(ring, (k / SEGMENTS) * Math.PI * 2, positions, positions.length);
    }
  });
  const index: number[] = [];
  for (let r = 0; r < rings.length - 1; r++) {
    for (let k = 0; k < SEGMENTS; k++) {
      const a = r * SEGMENTS + k;
      const b = r * SEGMENTS + ((k + 1) % SEGMENTS);
      index.push(a, a + SEGMENTS, b, b, a + SEGMENTS, b + SEGMENTS);
    }
  }
  if (capBottom) {
    const centre = positions.length / AXES;
    const first = rings[0];
    positions.push((first.front + first.back) / 2, first.y, 0);
    for (let k = 0; k < SEGMENTS; k++) index.push(centre, k, (k + 1) % SEGMENTS);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), AXES));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
