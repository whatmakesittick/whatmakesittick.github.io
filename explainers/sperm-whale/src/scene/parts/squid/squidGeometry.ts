import { BufferGeometry, Float32BufferAttribute, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FULL_TURN, clamp, lerp, smoothstep } from '@core/math';
import { latheAlongX, sampleProfile } from '@core/scene/geometry/lathe';
import type { ProfilePoint } from '@core/scene/geometry/lathe';

const MANTLE = {
  lengthM: 0.5,
  profile: [
    [0, 0.052],
    [0.04, 0.066],
    [0.15, 0.075],
    [0.3, 0.065],
    [0.42, 0.042],
    [0.48, 0.016],
    [0.5, 0],
  ] as readonly ProfilePoint[],
  samples: 24,
  segments: 14,
} as const;

const HEAD = {
  profile: [
    [-0.085, 0],
    [-0.075, 0.03],
    [-0.05, 0.05],
    [-0.02, 0.052],
    [0, 0.05],
  ] as readonly ProfilePoint[],
  samples: 8,
  segments: 12,
} as const;

const EYE = {
  radiusM: 0.02,
  squash: new Vector3(1, 0.85, 0.7),
  x: -0.025,
  y: 0.004,
  z: 0.047,
  widthSegments: 8,
  heightSegments: 6,
} as const;

const FIN = {
  startX: 0.33,
  endX: 0.5,
  leadingHalfM: 0.05,
  halfSpanM: 0.11,
  rootHalfM: 0.045,
  peakShare: 0.5,
  columns: 8,
  rows: 3,
} as const;

const ARMS = {
  count: 8,
  rootX: -0.04,
  ringRadiusM: 0.035,
  convergeShare: 0.5,
  droopM: 0.03,
  minLengthM: 0.28,
  maxLengthM: 0.34,
  rootRadiusM: 0.012,
  tipRadiusM: 0.002,
  rings: 8,
  sides: 6,
  permutationStep: 3,
} as const;

const TENTACLES = {
  rootX: -0.04,
  reachX: -0.5,
  rootSpreadM: 0.014,
  convergeM: 0.008,
  droopM: 0.02,
  swayM: 0.006,
  rootRadiusM: 0.005,
  tipRadiusM: 0.0025,
  rings: 14,
  sides: 6,
  phases: [0.25, 0.75],
} as const;

const CLUB = {
  lengthM: 0.08,
  rampShare: 0.3,
  radiusM: 0.009,
  flatten: 0.45,
  tipTaper: 0.6,
  tipStartShare: 0.93,
} as const;

const TANGENT_STEP = 0.01;
const UP = new Vector3(0, 1, 0);

interface Tags {
  bend: number;
  arm: number;
  fin: number;
  mantle: number;
  eye: number;
}

const NO_TAGS: Tags = { bend: 0, arm: 0, fin: 0, mantle: 0, eye: 0 };

const ATTRIBUTE_KEYS: ReadonlyArray<readonly [string, keyof Tags]> = [
  ['aBend', 'bend'],
  ['aArm', 'arm'],
  ['aFin', 'fin'],
  ['aMantle', 'mantle'],
  ['aEye', 'eye'],
];

export const ANIMATION_ATTRIBUTES: readonly string[] = ATTRIBUTE_KEYS.map(([name]) => name);

interface MeshData {
  positions: number[];
  normals: number[];
  indices: number[];
  tags: Tags[];
}

interface TubeSpec {
  path: (t: number) => Vector3;
  radius: (t: number) => number;
  flatten: (t: number) => number;
  rings: number;
  sides: number;
  arm: number;
}

function emptyData(): MeshData {
  return { positions: [], normals: [], indices: [], tags: [] };
}

function assemble(data: MeshData): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(data.normals, 3));
  for (const [name, key] of ATTRIBUTE_KEYS) {
    geometry.setAttribute(
      name,
      new Float32BufferAttribute(
        data.tags.map((tag) => tag[key]),
        1,
      ),
    );
  }
  geometry.setIndex(data.indices);
  return geometry;
}

function fromGeometry(source: BufferGeometry, tagAt: (position: Vector3) => Tags): BufferGeometry {
  const position = source.getAttribute('position');
  const index = source.index;
  if (!index) throw new Error('squid part geometry must be indexed');
  const tags = Array.from({ length: position.count }, (_, i) =>
    tagAt(new Vector3().fromBufferAttribute(position, i)),
  );
  const geometry = assemble({
    positions: Array.from(position.array),
    normals: Array.from(source.getAttribute('normal').array),
    indices: Array.from(index.array),
    tags,
  });
  source.dispose();
  return geometry;
}

function mantleGeometry(): BufferGeometry {
  const lathe = latheAlongX(sampleProfile(MANTLE.profile, MANTLE.samples), MANTLE.segments);
  return fromGeometry(lathe, (p) => ({
    ...NO_TAGS,
    mantle: clamp(p.x / MANTLE.lengthM, 0, 1),
  }));
}

function headGeometry(): BufferGeometry {
  const lathe = latheAlongX(sampleProfile(HEAD.profile, HEAD.samples), HEAD.segments);
  return fromGeometry(lathe, () => NO_TAGS);
}

function eyeGeometry(side: 1 | -1): BufferGeometry {
  const sphere = new SphereGeometry(EYE.radiusM, EYE.widthSegments, EYE.heightSegments);
  sphere.scale(EYE.squash.x, EYE.squash.y, EYE.squash.z);
  sphere.translate(EYE.x, EYE.y, EYE.z * side);
  return fromGeometry(sphere, () => ({ ...NO_TAGS, eye: 1 }));
}

function finOuterHalf(share: number): number {
  if (share < FIN.peakShare) return lerp(FIN.leadingHalfM, FIN.halfSpanM, share / FIN.peakShare);
  return lerp(FIN.halfSpanM, 0, (share - FIN.peakShare) / (1 - FIN.peakShare));
}

function finGeometry(side: 1 | -1): BufferGeometry {
  const data = emptyData();
  const stride = FIN.rows + 1;
  for (let column = 0; column <= FIN.columns; column++) {
    const share = column / FIN.columns;
    const x = lerp(FIN.startX, FIN.endX, share);
    const root = FIN.rootHalfM * (1 - share);
    const outer = finOuterHalf(share);
    for (let row = 0; row <= FIN.rows; row++) {
      data.positions.push(x, 0, side * lerp(root, outer, row / FIN.rows));
      data.normals.push(0, 1, 0);
      data.tags.push({ ...NO_TAGS, fin: 1 });
    }
  }
  for (let column = 0; column < FIN.columns; column++) {
    for (let row = 0; row < FIN.rows; row++) {
      const a = column * stride + row;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      data.indices.push(...(side > 0 ? [a, c, b, c, d, b] : [a, b, c, c, b, d]));
    }
  }
  return assemble(data);
}

function tangentAt(path: (t: number) => Vector3, t: number): Vector3 {
  const before = path(Math.max(t - TANGENT_STEP, 0));
  const after = path(Math.min(t + TANGENT_STEP, 1));
  return after.sub(before).normalize();
}

function tubeGeometry(spec: TubeSpec): BufferGeometry {
  const data = emptyData();
  const stride = spec.sides + 1;
  for (let ring = 0; ring <= spec.rings; ring++) {
    const t = ring / spec.rings;
    const centre = spec.path(t);
    const tangent = tangentAt(spec.path, t);
    const across = new Vector3().crossVectors(tangent, UP).normalize();
    const up = new Vector3().crossVectors(tangent, across);
    const radius = spec.radius(t);
    const flatten = spec.flatten(t);
    for (let side = 0; side <= spec.sides; side++) {
      const angle = (FULL_TURN * side) / spec.sides;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const offset = across
        .clone()
        .multiplyScalar(cos * radius)
        .addScaledVector(up, sin * radius * flatten);
      const normal = across
        .clone()
        .multiplyScalar(cos)
        .addScaledVector(up, sin / flatten)
        .normalize();
      data.positions.push(centre.x + offset.x, centre.y + offset.y, centre.z + offset.z);
      data.normals.push(normal.x, normal.y, normal.z);
      data.tags.push({ ...NO_TAGS, bend: t, arm: spec.arm });
    }
  }
  for (let ring = 0; ring < spec.rings; ring++) {
    for (let side = 0; side < spec.sides; side++) {
      const a = ring * stride + side;
      const b = a + stride;
      data.indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  return assemble(data);
}

function armSpec(index: number): TubeSpec {
  const angle = (FULL_TURN * (index + 0.5)) / ARMS.count;
  const rank = ((index * ARMS.permutationStep) % ARMS.count) / (ARMS.count - 1);
  const length = lerp(ARMS.minLengthM, ARMS.maxLengthM, rank);
  return {
    path: (t) => {
      const ring = ARMS.ringRadiusM * (1 - ARMS.convergeShare * t);
      return new Vector3(
        ARMS.rootX - length * t,
        ring * Math.sin(angle) - ARMS.droopM * t * t,
        ring * Math.cos(angle),
      );
    },
    radius: (t) => lerp(ARMS.rootRadiusM, ARMS.tipRadiusM, t),
    flatten: () => 1,
    rings: ARMS.rings,
    sides: ARMS.sides,
    arm: (index * 0.618034) % 1,
  };
}

function tentacleSpec(side: 1 | -1, phase: number): TubeSpec {
  const reach = TENTACLES.rootX - TENTACLES.reachX;
  const clubStart = 1 - CLUB.lengthM / reach;
  const clubWeight = (t: number): number =>
    smoothstep(t, clubStart, clubStart + CLUB.rampShare * (1 - clubStart));
  return {
    path: (t) =>
      new Vector3(
        TENTACLES.rootX - reach * t,
        -TENTACLES.droopM * t * t,
        side * (TENTACLES.rootSpreadM - TENTACLES.convergeM * t) +
          Math.sin(t * Math.PI) * TENTACLES.swayM * side,
      ),
    radius: (t) => {
      const stalk = lerp(TENTACLES.rootRadiusM, TENTACLES.tipRadiusM, t);
      const club = CLUB.radiusM * (1 - CLUB.tipTaper * smoothstep(t, CLUB.tipStartShare, 1));
      return lerp(stalk, club, clubWeight(t));
    },
    flatten: (t) => lerp(1, CLUB.flatten, clubWeight(t)),
    rings: TENTACLES.rings,
    sides: TENTACLES.sides,
    arm: phase,
  };
}

export function buildSquidGeometry(): BufferGeometry {
  const parts = [
    mantleGeometry(),
    headGeometry(),
    eyeGeometry(1),
    eyeGeometry(-1),
    finGeometry(1),
    finGeometry(-1),
    ...Array.from({ length: ARMS.count }, (_, i) => tubeGeometry(armSpec(i))),
    tubeGeometry(tentacleSpec(1, TENTACLES.phases[0])),
    tubeGeometry(tentacleSpec(-1, TENTACLES.phases[1])),
  ];
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  if (!merged) throw new Error('squid parts could not be merged');
  return merged;
}
