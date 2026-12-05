import type { MeshFrames } from './bodyFrame.ts';
import { inwardThickness } from './thickness.ts';
import {
  components,
  members,
  neighbours,
  smoothField,
  spreadLabels,
  subMesh,
  trianglesWhere,
} from './topology.ts';

const AXES = 3;
const THICKNESS_CAP_M = 0.6;
const SMOOTHING_PASSES = 6;
const BLOB_THICKNESS_M = 0.15;
const LUNG_SIDE_M = 0.15;
const STRAY_VERTICES = 30;

export const AIRWAY_PARTS = ['airway', 'lungs', 'stomachs'] as const;
type AirwayPart = (typeof AIRWAY_PARTS)[number];

const AIRWAY = 0;
const LUNGS = 1;
const STOMACHS = 2;

function centroidZ(positions: Float32Array, group: readonly number[]): number {
  return group.reduce((sum, v) => sum + positions[v * AXES + 2], 0) / group.length;
}

function blobRoles(
  positions: Float32Array,
  groups: readonly number[][],
  thick: (v: number) => boolean,
): Map<number, number> {
  const blobs = groups
    .map((group, id) => ({ id, group }))
    .filter(({ group }) => thick(group[0]))
    .sort((a, b) => b.group.length - a.group.length);
  const sided = blobs.filter(({ group }) => Math.abs(centroidZ(positions, group)) > LUNG_SIDE_M);
  const middle = blobs.filter(({ group }) => Math.abs(centroidZ(positions, group)) <= LUNG_SIDE_M);
  if (sided.length < 2 || !middle.length) throw new Error('airway split found no lungs or stomach');
  return new Map([
    [sided[0].id, LUNGS],
    [sided[1].id, LUNGS],
    [middle[0].id, STOMACHS],
  ]);
}

export function partOfVertices(positions: Float32Array, indices: Uint32Array): Uint8Array {
  const count = positions.length / AXES;
  const links = neighbours(count, indices);
  const capped = inwardThickness(positions, indices).map((value) =>
    Math.min(value, THICKNESS_CAP_M),
  );
  const smooth = smoothField(capped, links, SMOOTHING_PASSES);
  const thick = (v: number) => smooth[v] > BLOB_THICKNESS_M;
  const label = components(links, (a, b) => thick(a) === thick(b));
  const groups = members(label);
  const roles = blobRoles(positions, groups, thick);
  const seeds = Int32Array.from(label, (group) => roles.get(group) ?? -1);
  const nearest = spreadLabels(positions, links, seeds);
  const part = new Uint8Array(count);
  for (let v = 0; v < count; v++) {
    const role = roles.get(label[v]);
    const stray = groups[label[v]].length < STRAY_VERTICES;
    if (role !== undefined) part[v] = role;
    else if (nearest[v] === STOMACHS) part[v] = STOMACHS;
    else part[v] = stray ? nearest[v] : AIRWAY;
  }
  return part;
}

export function splitAirway(mesh: MeshFrames): Record<AirwayPart, MeshFrames> {
  const part = partOfVertices(mesh.frames[0], mesh.indices);
  const majority = (a: number, b: number, c: number): number =>
    part[a] === part[b] || part[a] === part[c] ? part[a] : part[b] === part[c] ? part[b] : AIRWAY;
  const pick = (role: number, id: AirwayPart) =>
    subMesh(
      mesh,
      id,
      trianglesWhere(mesh.indices, (a, b, c) => majority(a, b, c) === role),
    );
  return {
    airway: pick(AIRWAY, 'airway'),
    lungs: pick(LUNGS, 'lungs'),
    stomachs: pick(STOMACHS, 'stomachs'),
  };
}
