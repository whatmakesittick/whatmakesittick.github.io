import type { BodyGeometry, WhaleMeshSet } from './meshData';

const AXES = 3;
const PLANE = 2;
const COORDS = 2;

export type ShareMap = (share: number) => number;

export function headRemap(fromShare: number, toShare: number): ShareMap {
  const front = toShare / fromShare;
  const back = (1 - toShare) / (1 - fromShare);
  return (share) => (share <= fromShare ? share * front : toShare + (share - fromShare) * back);
}

export function centrelineHeight(joints: Float32Array, lengthM: number, share: number): number {
  const count = joints.length / PLANE;
  const xAt = lengthM / 2 - share * lengthM;
  if (xAt >= joints[PLANE]) return joints[PLANE + 1];
  for (let joint = 1; joint + 1 < count; joint++) {
    const ax = joints[joint * PLANE];
    const bx = joints[(joint + 1) * PLANE];
    if (xAt <= ax && xAt >= bx) {
      const t = (ax - xAt) / (ax - bx);
      return (
        joints[joint * PLANE + 1] +
        (joints[(joint + 1) * PLANE + 1] - joints[joint * PLANE + 1]) * t
      );
    }
  }
  return joints[(count - 1) * PLANE + 1];
}

export function remapGeometry(part: BodyGeometry, map: ShareMap, lengthM: number): BodyGeometry {
  const positions = part.positions.slice();
  const coordinates = part.coordinates.slice();
  for (let v = 0; v < part.vertexCount; v++) {
    const share = (lengthM / 2 - positions[v * AXES]) / lengthM;
    const moved = map(share);
    positions[v * AXES] = lengthM / 2 - moved * lengthM;
    coordinates[v * COORDS] = Math.min(1, Math.max(0, map(coordinates[v * COORDS])));
  }
  return { ...part, positions, coordinates };
}

export function remapJoints(mesh: WhaleMeshSet, map: ShareMap): Float32Array {
  const joints = mesh.joints.slice();
  mesh.jointShares.forEach((share, joint) => {
    joints[joint * PLANE] = mesh.lengthM / 2 - map(share) * mesh.lengthM;
  });
  return joints;
}

export function surfaceCoordinates(
  part: BodyGeometry,
  joints: Float32Array,
  lengthM: number,
  scale: number,
): Float32Array {
  const out = new Float32Array(part.vertexCount * COORDS);
  for (let v = 0; v < part.vertexCount; v++) {
    const share = part.coordinates[v * COORDS];
    const y = part.positions[v * AXES + 1] - centrelineHeight(joints, lengthM, share);
    const radius = Math.hypot(y, part.positions[v * AXES + 2]);
    out[v * COORDS] = share * lengthM * scale;
    out[v * COORDS + 1] = part.coordinates[v * COORDS + 1] * radius * scale;
  }
  return out;
}
