import { at } from './centerline.ts';
import type { Point2 } from './centerline.ts';
import type { Influence } from './chain.ts';
import {
  AIRWAY_ID,
  ANATOMY_OUTPUT_FILE,
  ANATOMY_POSITION_STEP_M,
  ANATOMY_TYPE_IMPORT,
  BODY_OUTPUT_FILE,
  BODY_POSITION_STEP_M,
  BODY_TYPE_IMPORT,
  COORD_ONE,
  LUNGS_ID,
  RIBS_ID,
  SKIN_ID,
  SOURCE_FILE,
  TARGET_HEAD_SHARE,
  WEIGHT_ONE,
} from './config.ts';
import type { Chunk, TriangleCodec } from './config.ts';
import { regionsOf } from './measure.ts';
import {
  Blob,
  decodePositionsForCheck,
  encodePositions,
  encodeTriangles,
  encodeTrianglesMeshopt,
  writeModule,
} from './pack.ts';
import { report, round, shapeWhale, sharesOf } from './pipeline.ts';
import type { ShapedPart, ShapedWhale } from './pipeline.ts';
import { softenRidge } from './ridge.ts';
import type { RidgeProfile, RidgeSoftening } from './ridge.ts';
import { ribMarks } from './ribs.ts';
import { smoothSnout } from './snout.ts';
import type { SnoutSmoothing } from './snout.ts';

const AXES = 3;
const BLOWHOLE_BAND_SHARE = 0.01;
const SNOUT: SnoutSmoothing = {
  fullShare: 0.04,
  endShare: 0.1,
  passes: 160,
  keepRadiusM: 0.15,
  keepFadeM: 0.15,
};

const RIDGE: RidgeSoftening = {
  startShare: 0.63,
  fullShare: 0.665,
  fullEndShare: 0.9,
  endShare: 0.94,
  sectorRad: 0.7,
  sectorFadeRad: 0.4,
  cellM: 0.01,
  angleStepRad: 0.02,
  roundSigmaM: 0.035,
  humpSigmaM: 0.3,
  keepKnuckles: 0.75,
  keepTail: 0.3,
  tailFadeShare: [0.77, 0.85],
};

interface PackedPart {
  readonly id: string;
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
  readonly influence: Influence;
  readonly coordinates?: Uint16Array;
  readonly regions?: Uint8Array;
}

function bodyCoordinates(
  positions: Float32Array,
  line: readonly Point2[],
  lengthM: number,
): Uint16Array {
  const count = positions.length / AXES;
  const out = new Uint16Array(count * 2);
  for (let v = 0; v < count; v++) {
    const share = Math.min(1, Math.max(0, (lengthM / 2 - positions[v * AXES]) / lengthM));
    const centre = at(line, share);
    const angle = Math.atan2(positions[v * AXES + 2], positions[v * AXES + 1] - centre.y);
    out[v * 2] = Math.round(share * COORD_ONE);
    out[v * 2 + 1] = Math.round(((angle + Math.PI) / (2 * Math.PI)) * COORD_ONE);
  }
  return out;
}

function packInfluence(influence: Influence): { bones: Uint8Array; weights: Uint8Array } {
  const bones = new Uint8Array(influence.boneA.length * 2);
  const weights = new Uint8Array(influence.boneA.length);
  influence.boneA.forEach((bone, v) => {
    bones[v * 2] = bone;
    bones[v * 2 + 1] = influence.boneB[v];
    weights[v] = Math.round(influence.weightA[v] * WEIGHT_ONE);
  });
  return { bones, weights };
}

function partOf(whale: ShapedWhale, id: string): ShapedPart {
  return whale.parts.find((part) => part.entry.id === id)!;
}

function frontPoint(positions: Float32Array, lengthM: number): number[] {
  const shares = sharesOf(positions, lengthM / 2, lengthM);
  const front = Math.min(...shares);
  const sum = [0, 0, 0];
  let count = 0;
  shares.forEach((share, v) => {
    if (share > front + BLOWHOLE_BAND_SHARE) return;
    for (let axis = 0; axis < AXES; axis++) sum[axis] += positions[v * AXES + axis];
    count++;
  });
  return sum.map((value) => value / count);
}

function openEdgeCentres(positions: Float32Array, indices: Uint32Array): Record<string, number[]> {
  const uses = new Map<string, number>();
  for (let t = 0; t < indices.length; t += AXES) {
    for (let corner = 0; corner < AXES; corner++) {
      const a = indices[t + corner];
      const b = indices[t + ((corner + 1) % AXES)];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      uses.set(key, (uses.get(key) ?? 0) + 1);
    }
  }
  const sides = { left: [0, 0, 0, 0], right: [0, 0, 0, 0] };
  for (const [key, count] of uses) {
    if (count !== 1) continue;
    for (const v of key.split(',').map(Number)) {
      const side = positions[v * AXES + 2] < 0 ? sides.left : sides.right;
      for (let axis = 0; axis < AXES; axis++) side[axis] += positions[v * AXES + axis];
      side[AXES]++;
    }
  }
  if (!sides.left[AXES] || !sides.right[AXES]) throw new Error('lungs have no airway cut');
  const centre = (side: number[]) => side.slice(0, AXES).map((value) => round(value / side[AXES]));
  return { lungLeft: centre(sides.left), lungRight: centre(sides.right) };
}

function reportRidge(profile: RidgeProfile): void {
  report('ridge largest move m', profile.largestMoveM);
}

function bodyParts(whale: ShapedWhale): PackedPart[] {
  const blowhole = frontPoint(partOf(whale, AIRWAY_ID).positions, whale.lengthM);
  report('blowhole point', blowhole);
  return whale.parts
    .filter((part) => part.entry.chunk === 'body')
    .map(({ entry, positions, indices, influence }) => {
      const shares = sharesOf(positions, whale.lengthM / 2, whale.lengthM);
      const coordinates = bodyCoordinates(positions, whale.line, whale.lengthM);
      const regions = regionsOf(positions, indices, shares);
      const shaped = positions.slice();
      if (entry.id === SKIN_ID) {
        smoothSnout(shaped, indices, shares, blowhole, SNOUT);
        reportRidge(softenRidge(shaped, indices, whale.line, whale.lengthM, RIDGE));
      }
      return { id: entry.id, positions: shaped, indices, influence, coordinates, regions };
    });
}

function anatomyParts(whale: ShapedWhale): PackedPart[] {
  return whale.parts
    .filter((part) => part.entry.chunk === 'anatomy')
    .map(({ entry, positions, indices, influence }) => ({
      id: entry.id,
      positions,
      indices,
      influence,
      regions: entry.id === RIBS_ID ? ribMarks(positions, indices) : undefined,
    }));
}

async function pack(parts: readonly PackedPart[], step: number, codec: TriangleCodec) {
  const blob = new Blob();
  const meshes = [];
  for (const part of parts) {
    const count = part.positions.length / AXES;
    const encoded = encodePositions(part.positions, step);
    const check = decodePositionsForCheck(encoded, count, step);
    const drift = check.reduce(
      (worst, value, i) => Math.max(worst, Math.abs(value - part.positions[i])),
      0,
    );
    if (drift > step) throw new Error(`${part.id} positions drift ${drift} m`);
    const { bones, weights } = packInfluence(part.influence);
    blob.add(`${part.id}.positions`, 'u8', encoded);
    const triangles =
      codec === 'meshopt'
        ? await encodeTrianglesMeshopt(part.indices)
        : encodeTriangles(part.indices);
    blob.add(`${part.id}.triangles`, 'u8', triangles);
    if (part.coordinates) blob.add(`${part.id}.coordinates`, 'u16', part.coordinates);
    if (part.regions) blob.add(`${part.id}.regions`, 'u8', part.regions);
    blob.add(`${part.id}.bones`, 'u8', bones);
    blob.add(`${part.id}.weights`, 'u8', weights);
    const summary = { id: part.id, vertexCount: count, triangleCount: part.indices.length / AXES };
    report(`${part.id} counts`, summary);
    meshes.push(summary);
  }
  return { blob, meshes };
}

async function write(
  whale: ShapedWhale,
  chunk: Chunk,
  path: string,
  typeImport: string,
  exportName: string,
): Promise<void> {
  const body = chunk === 'body';
  const parts = body ? bodyParts(whale) : anatomyParts(whale);
  const step = body ? BODY_POSITION_STEP_M : ANATOMY_POSITION_STEP_M;
  const codec: TriangleCodec = body ? 'varint' : 'meshopt';
  const { blob, meshes } = await pack(parts, step, codec);
  const lungs = partOf(whale, LUNGS_ID);
  await writeModule(
    path,
    typeImport,
    'WhaleMeshData',
    exportName,
    {
      lengthM: whale.lengthM,
      headShare: TARGET_HEAD_SHARE,
      positionStep: step,
      coordOne: COORD_ONE,
      weightOne: WEIGHT_ONE,
      jointShares: whale.jointShares.map(round),
      joints: whale.joints.map(({ x, y }) => [round(x), round(y)]),
      meshes,
      ...(body
        ? {}
        : { triangleCodec: codec, points: openEdgeCentres(lungs.positions, lungs.indices) }),
    },
    blob,
  );
}

const USAGE = `usage: node scripts/sperm-whale-mesh/build.ts [source glb] [body module] [anatomy module]

Reads the CC BY 4.0 "sperm whale interior" model (kept outside the repository, default ${SOURCE_FILE})
and writes two lazy data modules: the skin and eyes (default ${BODY_OUTPUT_FILE}) and the
skeleton and organs (default ${ANATOMY_OUTPUT_FILE}). Run from the repository root.

The skin keeps the source vertex order, body coordinates and region marks. Two shape fixes run
after those are measured: the lumpy snout front is smoothed around the blowhole, and the
knuckles behind the dorsal hump are rounded to about half their height.`;

async function main(): Promise<void> {
  if (process.argv.includes('--help')) {
    console.log(USAGE);
    return;
  }
  const [, , source = SOURCE_FILE, bodyFile = BODY_OUTPUT_FILE, anatomyFile = ANATOMY_OUTPUT_FILE] =
    process.argv;
  const whale = await shapeWhale(source);
  await write(whale, 'body', bodyFile, BODY_TYPE_IMPORT, 'whaleMeshData');
  await write(whale, 'anatomy', anatomyFile, ANATOMY_TYPE_IMPORT, 'anatomyMeshData');
}

await main();
