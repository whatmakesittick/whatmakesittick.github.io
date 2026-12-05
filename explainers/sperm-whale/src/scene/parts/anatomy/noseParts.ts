import type { BufferGeometry } from 'three';
import { CatmullRomCurve3, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import type { BodyGeometry, WhaleMeshSet } from '../whale/meshData';
import { coordinatesFromPositions } from '../whale/meshData';

const AXES = 3;
const PAIR = 2;
const REGION_CHANNELS = 2;

type Spot = readonly [share: number, y: number, z: number];

export const PHONIC_LIPS_SHARE = 0.03;
export const FRONTAL_SAC_SHARE = 0.235;

const LIPS_CENTRE: Spot = [PHONIC_LIPS_SHARE, 0.62, 0.07];
const LIP_SIZE = [0.05, 0.028, 0.12] as const;
const LIP_GAP_M = 0.026;
const SAC_FACE: Spot = [0.228, 0.44, 0];
const JUNK_BACK: Spot = [0.16, 0.25, 0];
const JUNK_FRONT: Spot = [0.008, 0.13, 0];

interface SacShape {
  readonly centre: Spot;
  readonly size: readonly [thick: number, high: number, wide: number];
  readonly curve: number;
}

const FRONTAL_SAC: SacShape = {
  centre: [FRONTAL_SAC_SHARE, 0.43, 0],
  size: [0.03, 0.22, 0.36],
  curve: 0.5,
};

const DISTAL_SAC: SacShape = {
  centre: [0.014, 0.58, 0.05],
  size: [0.02, 0.1, 0.15],
  curve: -0.9,
};

export const CLICK_LEGS: readonly (readonly Spot[])[] = [
  [LIPS_CENTRE, [0.07, 0.6, 0.05], [0.14, 0.55, 0.02], SAC_FACE],
  [SAC_FACE, [0.232, 0.34, 0], [0.205, 0.26, 0], JUNK_BACK],
  [JUNK_BACK, [0.1, 0.23, 0], [0.05, 0.16, 0], JUNK_FRONT],
  [JUNK_FRONT, [-0.12, 0.12, 0], [-0.24, 0.12, 0]],
];

const PATH_RADIUS_M = 0.022;
export const PATH_SEGMENTS = 48;
export const PATH_SIDES = 8;
const SPHERE_WIDTH = 24;
const SPHERE_HEIGHT = 16;

export const NOSE_PARTS = ['phonicLips', 'frontalSac', 'distalSac'] as const;
export const CLICK_PATH = 'clickPath';
const WEIGHT_SOURCES = ['spermacetiOrgan', 'junk', 'skull'] as const;

export function ringCentre(
  positions: ArrayLike<number>,
  leg: number,
  row: number,
  target: Vector3,
): Vector3 {
  const ring = PATH_SIDES + 1;
  const base = (leg * (PATH_SEGMENTS + 1) + row) * ring;
  target.set(0, 0, 0);
  for (let side = 0; side < PATH_SIDES; side++) {
    const at = (base + side) * AXES;
    target.x += positions[at];
    target.y += positions[at + 1];
    target.z += positions[at + 2];
  }
  return target.divideScalar(PATH_SIDES);
}

export function spotPoint(spot: Spot, lengthM: number, target = new Vector3()): Vector3 {
  return target.set(lengthM / 2 - spot[0] * lengthM, spot[1], spot[2]);
}

function sphere(size: readonly number[], centre: Vector3): BufferGeometry {
  return new SphereGeometry(1, SPHERE_WIDTH, SPHERE_HEIGHT)
    .scale(size[0], size[1], size[2])
    .translate(centre.x, centre.y, centre.z);
}

interface Shape {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly indices: Uint16Array;
  readonly path: Float32Array;
}

function merge(parts: readonly BufferGeometry[], paths: readonly number[][] = []): Shape {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  parts.forEach((part) => {
    const base = positions.length / AXES;
    positions.push(...part.getAttribute('position').array);
    normals.push(...part.getAttribute('normal').array);
    part.getIndex()!.array.forEach((index) => indices.push(index + base));
    part.dispose();
  });
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    indices: Uint16Array.from(indices),
    path: Float32Array.from(paths.flat()),
  };
}

function lipsShape(lengthM: number): Shape {
  const centre = spotPoint(LIPS_CENTRE, lengthM);
  const upper = centre.clone().setY(centre.y + LIP_GAP_M);
  const lower = centre.clone().setY(centre.y - LIP_GAP_M);
  return merge([sphere(LIP_SIZE, upper), sphere(LIP_SIZE, lower)]);
}

function sacShape(shape: SacShape, lengthM: number): Shape {
  const centre = spotPoint(shape.centre, lengthM);
  const geometry = new SphereGeometry(1, SPHERE_WIDTH, SPHERE_HEIGHT);
  const position = geometry.getAttribute('position');
  for (let v = 0; v < position.count; v++) {
    const y = position.getY(v);
    const z = position.getZ(v);
    const x =
      position.getX(v) * shape.size[0] + shape.curve * shape.size[1] * (y * y + z * z) * 0.5;
    position.setXYZ(v, x, y * shape.size[1], z * shape.size[2]);
  }
  geometry.computeVertexNormals();
  geometry.translate(centre.x, centre.y, centre.z);
  return merge([geometry]);
}

export function clickCurves(lengthM: number): CatmullRomCurve3[] {
  return CLICK_LEGS.map((leg) => new CatmullRomCurve3(leg.map((spot) => spotPoint(spot, lengthM))));
}

function pathShape(curves: readonly CatmullRomCurve3[]): Shape {
  const tubes = curves.map(
    (curve) => new TubeGeometry(curve, PATH_SEGMENTS, PATH_RADIUS_M, PATH_SIDES),
  );
  const paths = tubes.map((tube, leg) => {
    const uv = tube.getAttribute('uv');
    return Array.from({ length: uv.count }, (_, v) => leg + uv.getX(v));
  });
  return merge(tubes, paths);
}

interface WeightSource {
  readonly positions: Float32Array;
  readonly bones: Uint8Array;
  readonly weights: Float32Array;
}

function nearestWeights(positions: Float32Array, sources: readonly WeightSource[]) {
  const count = positions.length / AXES;
  const bones = new Uint8Array(count * PAIR);
  const weights = new Float32Array(count);
  for (let v = 0; v < count; v++) {
    let best = Infinity;
    for (const source of sources) {
      for (let u = 0; u < source.weights.length; u++) {
        const gap =
          (positions[v * AXES] - source.positions[u * AXES]) ** 2 +
          (positions[v * AXES + 1] - source.positions[u * AXES + 1]) ** 2 +
          (positions[v * AXES + 2] - source.positions[u * AXES + 2]) ** 2;
        if (gap >= best) continue;
        best = gap;
        bones[v * PAIR] = source.bones[u * PAIR];
        bones[v * PAIR + 1] = source.bones[u * PAIR + 1];
        weights[v] = source.weights[u];
      }
    }
  }
  return { bones, weights };
}

function bodyGeometry(shape: Shape, mesh: WhaleMeshSet): BodyGeometry {
  const { positions, normals, indices } = shape;
  const sources = WEIGHT_SOURCES.map((id) => mesh.parts[id]);
  const vertexCount = positions.length / AXES;
  return {
    vertexCount,
    positions,
    normals,
    indices,
    coordinates: coordinatesFromPositions(positions, mesh.joints, mesh.lengthM),
    regions: new Uint8Array(vertexCount * REGION_CHANNELS),
    ...nearestWeights(positions, sources),
  };
}

export interface NoseBuild {
  readonly parts: Record<string, BodyGeometry>;
  readonly pathParameter: Float32Array;
  readonly curves: readonly CatmullRomCurve3[];
  readonly lips: Vector3;
  readonly frontalSac: Vector3;
}

export function buildNose(mesh: WhaleMeshSet): NoseBuild {
  const curves = clickCurves(mesh.lengthM);
  const path = pathShape(curves);
  const shapes: Record<string, Shape> = {
    phonicLips: lipsShape(mesh.lengthM),
    frontalSac: sacShape(FRONTAL_SAC, mesh.lengthM),
    distalSac: sacShape(DISTAL_SAC, mesh.lengthM),
    [CLICK_PATH]: path,
  };
  const parts = Object.fromEntries(
    Object.entries(shapes).map(([id, shape]) => [id, bodyGeometry(shape, mesh)]),
  );
  return {
    parts,
    pathParameter: path.path,
    curves,
    lips: spotPoint(LIPS_CENTRE, mesh.lengthM),
    frontalSac: spotPoint(FRONTAL_SAC.centre, mesh.lengthM),
  };
}
