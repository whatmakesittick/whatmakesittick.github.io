import { readGlb } from './glb.ts';
import { measureExtent, meshFrames, scaleAbout, transformAll } from './bodyFrame.ts';
import type { MeshFrames } from './bodyFrame.ts';
import { at, centerline, createSampling, shareOf } from './centerline.ts';
import type { Point2, Sampling } from './centerline.ts';
import {
  createChain,
  defaultInfluence,
  errorByShare,
  fitInfluence,
  fitPose,
  posedJoints,
  reconstructionError,
  segmentMembers,
  trunkAngles,
} from './chain.ts';
import type { Chain, FrameFit, Influence } from './chain.ts';
import {
  CENTERLINE_SAMPLES,
  CONDYLE_MESH,
  COORD_ONE,
  EYE_MESH,
  DATA_TYPE_IMPORT,
  LEVEL_CHORD,
  MESHES,
  OUTPUT_FILE,
  POSITION_STEP_M,
  SAGITTAL_BAND_SHARE,
  SKIN_MESH,
  SOURCE_FILE,
  SOURCE_UNITS_PER_METRE,
  TARGET_EYE_SHARE,
  TARGET_HEAD_SHARE,
  TARGET_LENGTH_M,
  TARGET_VOLUME_M3,
  TRUNK_JOINT_SHARES,
  WEIGHT_ONE,
} from './config.ts';
import { chordTilt, rotateSagittal, translateSagittal } from './level.ts';
import { centroidShare, measureProportions, regionsOf, shareRange, trunkMask } from './measure.ts';
import {
  Blob,
  decodePositionsForCheck,
  encodePositions,
  encodeTriangles,
  writeModule,
} from './pack.ts';
import { meshVolume, monotoneMap, remapAlongAxis, scaleSections } from './reshape.ts';
import { analyseStroke } from './stroke.ts';

const AXES = 3;
const FIXED = 4;
const DEGREES = 180 / Math.PI;

function sharesOf(positions: Float32Array, snoutX: number, lengthM: number): Float32Array {
  const out = new Float32Array(positions.length / AXES);
  for (let v = 0; v < out.length; v++) out[v] = shareOf(positions[v * AXES], snoutX, lengthM);
  return out;
}

function neutralFrame(chain: Chain, lines: readonly (readonly Point2[])[]): number {
  const angles = lines.map((line) => trunkAngles(chain, line));
  const mean = angles[0].map(
    (_, bone) => angles.reduce((sum, row) => sum + row[bone], 0) / angles.length,
  );
  const distance = (row: readonly number[]) =>
    row.reduce((sum, angle, bone) => sum + (angle - mean[bone]) ** 2, 0);
  return angles.reduce((best, row, k) => (distance(row) < distance(angles[best]) ? k : best), 1);
}

function level(
  meshes: readonly MeshFrames[],
  line: readonly Point2[],
  lengthM: number,
  skin: MeshFrames,
  neutral: number,
): void {
  const tilt = chordTilt(line, LEVEL_CHORD[0], LEVEL_CHORD[1]);
  transformAll(meshes, (positions) => rotateSagittal(positions, -tilt));
  const snoutX = measureExtent(skin.frames[neutral]).snoutX;
  const rotated = line.map(({ x, y }) => ({
    x: x * Math.cos(-tilt) - y * Math.sin(-tilt),
    y: x * Math.sin(-tilt) + y * Math.cos(-tilt),
  }));
  const middleY = at(rotated, 0.5).y;
  transformAll(meshes, (positions) => translateSagittal(positions, lengthM / 2 - snoutX, -middleY));
  report('level tilt deg', tilt * DEGREES);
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

function round(value: number): number {
  return Number(value.toFixed(FIXED));
}

function report(label: string, value: unknown): void {
  const text =
    typeof value === 'number'
      ? String(round(value))
      : JSON.stringify(value, (_, item) => (typeof item === 'number' ? round(item) : item));
  console.log(`${label}: ${text}`);
}

function lineFor(sampling: Sampling) {
  return (frame: Float32Array) => centerline(frame, sampling);
}

async function main(): Promise<void> {
  const glb = readGlb(process.argv[2] ?? SOURCE_FILE);
  const meshes: MeshFrames[] = MESHES.map((entry) =>
    meshFrames(entry.id, glb.mesh(entry.source), SOURCE_UNITS_PER_METRE),
  );
  const skin = meshes[MESHES.findIndex((entry) => entry.source === SKIN_MESH)];
  const raw = measureExtent(skin.frames[0]);
  report('source length m', raw.lengthM);
  transformAll(meshes, (positions) => scaleAbout(positions, 0, 0, TARGET_LENGTH_M / raw.lengthM));
  const rest = measureExtent(skin.frames[0]);
  const sampling = createSampling(
    skin.frames[0],
    sharesOf(skin.frames[0], rest.snoutX, rest.lengthM),
    CENTERLINE_SAMPLES,
    SAGITTAL_BAND_SHARE,
  );
  const toLine = lineFor(sampling);
  const draft = createChain(TRUNK_JOINT_SHARES, toLine(skin.frames[0]));
  const neutral = neutralFrame(draft, skin.frames.map(toLine));
  report('neutral frame', neutral);
  level(meshes, toLine(skin.frames[neutral]), rest.lengthM, skin, neutral);

  const lengthM = rest.lengthM;
  const lines = skin.frames.map(toLine);
  const neutralLine = lines[neutral];
  const chain = createChain(TRUNK_JOINT_SHARES, neutralLine);
  const neutralOf = (mesh: MeshFrames) => mesh.frames[neutral];
  const skinShares = sharesOf(neutralOf(skin), lengthM / 2, lengthM);
  report('proportions', measureProportions(neutralOf(skin), skin.indices, skinShares, lengthM));
  meshes.forEach((mesh) => {
    report(`${mesh.id} share range`, shareRange(neutralOf(mesh), lengthM / 2, lengthM));
    report(`${mesh.id} centroid share`, centroidShare(neutralOf(mesh), lengthM / 2, lengthM));
  });

  const members = segmentMembers(
    chain,
    skinShares,
    trunkMask(neutralOf(skin), skin.indices, skinShares),
  );
  const cycle = skin.frames.slice(1).map((frame, k) => ({ frame, line: lines[k + 1] }));
  const skinFits: FrameFit[] = cycle.map(({ frame }) => {
    const pose = fitPose(chain, neutralOf(skin), frame, members);
    return { frame, pose, posed: posedJoints(chain, pose) };
  });
  const stroke = analyseStroke(
    cycle.map(({ line }) => line),
    skinFits.map((fit) => fit.pose.angles[0]),
    lengthM,
  );
  report('stroke', stroke);

  const shipped = meshes.filter((_, k) => MESHES[k].ship);
  const fitted = shipped.map((mesh) => {
    const positions = neutralOf(mesh);
    const shares = sharesOf(positions, lengthM / 2, lengthM);
    const fits = mesh.frames.slice(1).map((frame, f) => ({ ...skinFits[f], frame }));
    const before = reconstructionError(chain, positions, defaultInfluence(chain, shares), fits);
    const influence = fitInfluence(chain, positions, shares, fits);
    const after = reconstructionError(chain, positions, influence, fits);
    report(`${mesh.id} chain error m (default, fitted)`, [before, after]);
    report(
      `${mesh.id} error by share`,
      errorByShare(chain, positions, shares, influence, fits, 10),
    );
    return { mesh, positions: positions.slice(), influence };
  });

  const byId = (id: string) => meshes[MESHES.findIndex((entry) => entry.id === id)];
  const eyeShare = centroidShare(neutralOf(byId(EYE_MESH)), lengthM / 2, lengthM);
  const condyleShare = shareRange(neutralOf(byId(CONDYLE_MESH)), lengthM / 2, lengthM)[1];
  const remap = monotoneMap([
    [0, 0],
    [eyeShare, TARGET_EYE_SHARE],
    [condyleShare, TARGET_HEAD_SHARE],
    [1, 1],
  ]);
  report('head remap (eye, condyle) from', [eyeShare, condyleShare]);
  fitted.forEach(({ positions }) => remapAlongAxis(positions, remap, lengthM));
  const skinFit = fitted[shipped.indexOf(skin)];
  const remappedLine = centerline(
    skinFit.positions,
    createSampling(
      skinFit.positions,
      sharesOf(skinFit.positions, lengthM / 2, lengthM),
      CENTERLINE_SAMPLES,
      SAGITTAL_BAND_SHARE,
    ),
  );
  const volume = meshVolume(skinFit.positions, skin.indices);
  const sectionFactor = Math.sqrt(TARGET_VOLUME_M3 / volume);
  report('volume m3 before, section factor', [volume, sectionFactor]);
  fitted.forEach(({ positions }) => scaleSections(positions, remappedLine, sectionFactor, lengthM));
  const finalShares = sharesOf(skinFit.positions, lengthM / 2, lengthM);
  report(
    'reshaped proportions',
    measureProportions(skinFit.positions, skin.indices, finalShares, lengthM),
  );
  report('reshaped volume m3', meshVolume(skinFit.positions, skin.indices));
  report(
    'reshaped eye share',
    centroidShare(fitted[shipped.indexOf(byId(EYE_MESH))].positions, lengthM / 2, lengthM),
  );
  const jointShares = chain.shares.map(remap);
  const joints = jointShares.map((share) => at(remappedLine, share));

  const blob = new Blob();
  const summaries = fitted.map(({ mesh, positions, influence }) => {
    const encoded = encodePositions(positions, POSITION_STEP_M);
    const check = decodePositionsForCheck(encoded, positions.length / AXES, POSITION_STEP_M);
    const drift = check.reduce(
      (worst, value, i) => Math.max(worst, Math.abs(value - positions[i])),
      0,
    );
    if (drift > POSITION_STEP_M) throw new Error(`${mesh.id} positions drift ${drift} m`);
    const { bones, weights } = packInfluence(influence);
    blob.add(`${mesh.id}.positions`, 'u8', encoded);
    blob.add(`${mesh.id}.triangles`, 'u8', encodeTriangles(mesh.indices));
    blob.add(`${mesh.id}.coordinates`, 'u16', bodyCoordinates(positions, remappedLine, lengthM));
    blob.add(
      `${mesh.id}.regions`,
      'u8',
      regionsOf(positions, mesh.indices, sharesOf(positions, lengthM / 2, lengthM)),
    );
    blob.add(`${mesh.id}.bones`, 'u8', bones);
    blob.add(`${mesh.id}.weights`, 'u8', weights);
    return {
      id: mesh.id,
      vertexCount: positions.length / AXES,
      triangleCount: mesh.indices.length / AXES,
    };
  });
  summaries.forEach((summary) => report(`${summary.id} counts`, summary));

  await writeModule(
    process.argv[3] ?? OUTPUT_FILE,
    DATA_TYPE_IMPORT,
    'WhaleMeshData',
    'whaleMeshData',
    {
      lengthM,
      headShare: TARGET_HEAD_SHARE,
      positionStep: POSITION_STEP_M,
      coordOne: COORD_ONE,
      weightOne: WEIGHT_ONE,
      jointShares: jointShares.map(round),
      joints: joints.map(({ x, y }) => [round(x), round(y)]),
      meshes: summaries,
    },
    blob,
  );
}

await main();
