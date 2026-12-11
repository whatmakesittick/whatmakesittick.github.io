import { BufferAttribute, BufferGeometry, CylinderGeometry } from 'three';
import { merged, slab } from './solids';

export const TOE_RADIUS = 0.17;
export const REED_THROAT = 0.125;
const BODY_SEGMENTS = 18;
const PATCH_COLUMNS = 10;
const PATCH_ROWS = 3;
const MOUTH_ARC = 0.8;
const CUT_UP = 0.2;
const LIP_HEIGHT = 0.55;
const PATCH_RADIUS = 0.508;
const FOOT_DIAMETERS = 3;
const FACE_Z = 0.468;

export function footGeometry(segments = BODY_SEGMENTS): BufferGeometry {
  return new CylinderGeometry(0.5, TOE_RADIUS, 1, segments, 1, true).translate(0, 0.5, 0);
}

export function bodyGeometry(segments = BODY_SEGMENTS): BufferGeometry {
  return new CylinderGeometry(0.5, 0.5, 1, segments, 1, true).translate(0, 0.5, 0);
}

export function flareGeometry(segments = BODY_SEGMENTS): BufferGeometry {
  return new CylinderGeometry(0.5, REED_THROAT, 1, segments, 1, true).translate(0, 0.5, 0);
}

export function rimGeometry(segments = BODY_SEGMENTS): BufferGeometry {
  const inner = new CylinderGeometry(0.47, 0.47, 0.001, segments, 1, true);
  const outer = new CylinderGeometry(0.52, 0.52, 0.001, segments, 1, true);
  return merged([inner, outer]).translate(0, 1, 0);
}

type Edge = (share: number) => number;

function radiusAt(y: number): number {
  if (y >= 0) return PATCH_RADIUS;
  return PATCH_RADIUS + (y / FOOT_DIAMETERS) * (0.5 - TOE_RADIUS);
}

function curvedPatch(lower: Edge, upper: Edge, lift = 0): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let column = 0; column <= PATCH_COLUMNS; column += 1) {
    const share = (column / PATCH_COLUMNS) * 2 - 1;
    const angle = share * MOUTH_ARC;
    for (let row = 0; row <= PATCH_ROWS; row += 1) {
      const y = lower(share) + (upper(share) - lower(share)) * (row / PATCH_ROWS);
      const radius = radiusAt(y) + lift;
      positions.push(radius * Math.sin(angle), y, radius * Math.cos(angle));
    }
  }
  const stride = PATCH_ROWS + 1;
  for (let column = 0; column < PATCH_COLUMNS; column += 1) {
    for (let row = 0; row < PATCH_ROWS; row += 1) {
      const a = column * stride + row;
      indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const uvs = new Float32Array((positions.length / 3) * 2);
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  return geometry;
}

const arch: Edge = (share) => 1 - Math.abs(share) ** 1.4;

export function mouthSlotGeometry(): BufferGeometry {
  return curvedPatch(
    () => 0,
    () => CUT_UP,
  );
}

export function lipGeometry(): BufferGeometry {
  const upper = curvedPatch(
    () => CUT_UP,
    (share) => CUT_UP + 0.04 + LIP_HEIGHT * arch(share),
    0.006,
  );
  const lower = curvedPatch(
    (share) => -0.04 - LIP_HEIGHT * arch(share),
    () => 0,
    0.014,
  );
  return merged([upper, lower]);
}

export function woodBodyGeometry(): BufferGeometry {
  return slab(-0.5, 0.5, 0, 1, -0.46, 0.46);
}

export function woodSlotGeometry(): BufferGeometry {
  return slab(-0.36, 0.36, 0.02, 0.26, 0.4, FACE_Z);
}

export function woodLipGeometry(): BufferGeometry {
  return merged([
    slab(-0.42, 0.42, -0.34, 0.02, 0.44, 0.52),
    slab(-0.4, 0.4, 0.26, 0.32, 0.44, 0.49),
  ]);
}

export function stopperGeometry(): BufferGeometry {
  return merged([
    slab(-0.4, 0.4, 0, 0.3, -0.37, 0.37),
    slab(-0.09, 0.09, 0.3, 0.75, -0.09, 0.09),
    slab(-0.28, 0.28, 0.75, 0.98, -0.12, 0.12),
  ]);
}
