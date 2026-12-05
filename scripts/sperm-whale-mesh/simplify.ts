import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import type { MeshFrames } from './bodyFrame.ts';
import { pickFrames } from './topology.ts';

const AXES = 3;
const CORNERS = 3;
const TRIANGLES_PER_VERTEX = 2;
const ANY_ERROR = 1;
const TOLERANCE = 0.03;
const ATTEMPTS = 6;

function usedVertices(indices: Uint32Array): number {
  return new Set(indices).size;
}

function reduce(mesh: MeshFrames, neutral: number, targetVertices: number): Uint32Array {
  const positions = mesh.frames[neutral];
  let indexTarget = targetVertices * TRIANGLES_PER_VERTEX * CORNERS;
  let best = mesh.indices;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const [indices] = MeshoptSimplifier.simplify(
      mesh.indices,
      positions,
      AXES,
      indexTarget,
      ANY_ERROR,
    );
    best = indices;
    const used = usedVertices(indices);
    if (Math.abs(used - targetVertices) <= targetVertices * TOLERANCE) break;
    indexTarget = Math.round((indexTarget * targetVertices) / used / CORNERS) * CORNERS;
  }
  return best;
}

export async function simplifyFrames(
  mesh: MeshFrames,
  neutral: number,
  targetVertices?: number,
): Promise<MeshFrames> {
  await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
  const vertexCount = mesh.frames[0].length / AXES;
  const indices =
    targetVertices && targetVertices < vertexCount
      ? reduce(mesh, neutral, targetVertices)
      : mesh.indices.slice();
  const [remap, unique] = MeshoptEncoder.reorderMesh(indices, true, true);
  const order = new Array<number>(unique);
  remap.forEach((to, from) => {
    if (to < unique) order[to] = from;
  });
  return { id: mesh.id, indices, frames: pickFrames(mesh.frames, order) };
}
