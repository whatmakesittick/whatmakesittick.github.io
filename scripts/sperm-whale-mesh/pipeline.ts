import { readGlb } from './glb.ts';
import { measureExtent, meshFrames, scaleAbout, transformAll } from './bodyFrame.ts';
import type { MeshFrames } from './bodyFrame.ts';
import { splitAirway } from './airway.ts';
import { at, centerline, createSampling, shareOf } from './centerline.ts';
import type { Point2, Sampling } from './centerline.ts';
import {
  createChain,
  errorByShare,
  fitInfluence,
  fitPose,
  posedJoints,
  reconstructionError,
  segmentMembers,
  trunkAngles,
  defaultInfluence,
} from './chain.ts';
import type { Chain, FrameFit, Influence } from './chain.ts';
import {
  AIRWAY_SOURCE_ID,
  CENTERLINE_SAMPLES,
  CONDYLE_ID,
  EYE_ID,
  LEVEL_CHORD,
  PARTS,
  SAGITTAL_BAND_SHARE,
  SKIN_ID,
  SOURCE_UNITS_PER_METRE,
  SOURCES,
  TARGET_EYE_SHARE,
  TARGET_HEAD_SHARE,
  TARGET_LENGTH_M,
  TARGET_VOLUME_M3,
  TRUNK_JOINT_SHARES,
} from './config.ts';
import type { PartEntry } from './config.ts';
import { chordTilt, rotateSagittal, translateSagittal } from './level.ts';
import { centroidShare, measureProportions, shareRange, trunkMask } from './measure.ts';
import { meshVolume, monotoneMap, remapAlongAxis, scaleSections } from './reshape.ts';
import { simplifyFrames } from './simplify.ts';
import { analyseStroke } from './stroke.ts';

const AXES = 3;
const FIXED = 4;
const DEGREES = 180 / Math.PI;
const ERROR_BINS = 10;

export interface ShapedPart {
  readonly entry: PartEntry;
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
  readonly influence: Influence;
}

export interface ShapedWhale {
  readonly lengthM: number;
  readonly jointShares: readonly number[];
  readonly joints: readonly Point2[];
  readonly line: readonly Point2[];
  readonly parts: readonly ShapedPart[];
}

export function round(value: number): number {
  return Number(value.toFixed(FIXED));
}

export function report(label: string, value: unknown): void {
  const text =
    typeof value === 'number'
      ? String(round(value))
      : JSON.stringify(value, (_, item) => (typeof item === 'number' ? round(item) : item));
  console.log(`${label}: ${text}`);
}

export function sharesOf(positions: Float32Array, snoutX: number, lengthM: number): Float32Array {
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

function lineFor(sampling: Sampling) {
  return (frame: Float32Array) => centerline(frame, sampling);
}

function loadMeshes(path: string): MeshFrames[] {
  const glb = readGlb(path);
  const loaded = SOURCES.map((entry) =>
    meshFrames(entry.id, glb.mesh(entry.source), SOURCE_UNITS_PER_METRE),
  );
  const skin = loaded.find((mesh) => mesh.id === SKIN_ID)!;
  const raw = measureExtent(skin.frames[0]);
  report('source length m', raw.lengthM);
  transformAll(loaded, (positions) => scaleAbout(positions, 0, 0, TARGET_LENGTH_M / raw.lengthM));
  return loaded.flatMap((mesh) =>
    mesh.id === AIRWAY_SOURCE_ID ? Object.values(splitAirway(mesh)) : [mesh],
  );
}

function fitAll(
  chain: Chain,
  meshes: readonly MeshFrames[],
  skinFits: readonly FrameFit[],
  neutral: number,
  lengthM: number,
): { mesh: MeshFrames; positions: Float32Array; influence: Influence }[] {
  return meshes.map((mesh) => {
    const positions = mesh.frames[neutral];
    const shares = sharesOf(positions, lengthM / 2, lengthM);
    const fits = mesh.frames.slice(1).map((frame, f) => ({ ...skinFits[f], frame }));
    const before = reconstructionError(chain, positions, defaultInfluence(chain, shares), fits);
    const influence = fitInfluence(chain, positions, shares, fits);
    const after = reconstructionError(chain, positions, influence, fits);
    report(`${mesh.id} chain error m (default, fitted)`, [before, after]);
    report(
      `${mesh.id} error by share`,
      errorByShare(chain, positions, shares, influence, fits, ERROR_BINS),
    );
    return { mesh, positions: positions.slice(), influence };
  });
}

export async function shapeWhale(path: string): Promise<ShapedWhale> {
  const loaded = loadMeshes(path);
  const byId = (id: string) => loaded.find((mesh) => mesh.id === id)!;
  const skin = byId(SKIN_ID);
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
  level(loaded, toLine(skin.frames[neutral]), rest.lengthM, skin, neutral);

  const lengthM = rest.lengthM;
  const lines = skin.frames.map(toLine);
  const chain = createChain(TRUNK_JOINT_SHARES, lines[neutral]);
  const neutralOf = (mesh: MeshFrames) => mesh.frames[neutral];
  const skinShares = sharesOf(neutralOf(skin), lengthM / 2, lengthM);
  report('proportions', measureProportions(neutralOf(skin), skin.indices, skinShares, lengthM));
  loaded.forEach((mesh) => {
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
  report(
    'stroke',
    analyseStroke(
      cycle.map(({ line }) => line),
      skinFits.map((fit) => fit.pose.angles[0]),
      lengthM,
    ),
  );

  const shipped = await Promise.all(
    PARTS.map((entry) =>
      entry.chunk === 'anatomy'
        ? simplifyFrames(byId(entry.id), neutral, entry.targetVertices)
        : byId(entry.id),
    ),
  );
  const fitted = fitAll(chain, shipped, skinFits, neutral, lengthM);

  const eyeShare = centroidShare(neutralOf(byId(EYE_ID)), lengthM / 2, lengthM);
  const condyleShare = shareRange(neutralOf(byId(CONDYLE_ID)), lengthM / 2, lengthM)[1];
  const remap = monotoneMap([
    [0, 0],
    [eyeShare, TARGET_EYE_SHARE],
    [condyleShare, TARGET_HEAD_SHARE],
    [1, 1],
  ]);
  report('head remap (eye, condyle) from', [eyeShare, condyleShare]);
  fitted.forEach(({ positions }) => remapAlongAxis(positions, remap, lengthM));
  const skinFit = fitted[PARTS.findIndex((entry) => entry.id === SKIN_ID)];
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
  const jointShares = chain.shares.map(remap);
  return {
    lengthM,
    jointShares,
    joints: jointShares.map((share) => at(remappedLine, share)),
    line: remappedLine,
    parts: fitted.map(({ mesh, positions, influence }, k) => ({
      entry: PARTS[k],
      positions,
      indices: mesh.indices,
      influence,
    })),
  };
}
