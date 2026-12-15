import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import type { Figure } from '@core/figure';
import { computeNormals } from '@core/figure/normals';
import type { Side } from '@core/figure/retarget';
import { smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { KIT } from '../finishes';
import { GLOVES } from '../garments/cut';
import { CHANNELS, sideOf } from '../garments/fields';
import type { RiderFields } from '../garments/fields';
import {
  BODY,
  ShellMesh,
  bodyPatch,
  clipPatch,
  compact,
  keepClear,
  neighbours,
  recordCount,
  relaxPatch,
  shellInfluence,
  smoothChannel,
  subdivide,
  vec,
} from '../garments/shell';
import type { Patch } from '../garments/shell';
import { AXES, OUTWARD, PREFIX, SIDES } from '../stance/measure';

const R = { ...BODY, field: 9, finger: 10, seam: 11, color: 12, weights: 15 } as const;
const SEAM_AND_COLOR = [0, 0, 0, 0];
const TRIANGLE = 3;
const GLOVE_CHANNEL = 2;
const FINGERS = /^([lr])_(pinky|ring|middle|index|thumb)/;
const KEPT = /^[lr]_(lowarm|wrist)/;

export const GLOVE = {
  fingerM: 0.0115,
  handM: 0.014,
  padM: 0.01,
  padFrom: 0.2,
  padTo: 0.6,
  cuffM: 0.019,
  cuffFromM: 0.025,
  cuffRampM: 0.035,
  taperM: 0.007,
  taperFromM: 0.015,
  taperToM: 0.055,
  panelM: 0.0035,
  panelFrom: 0.45,
  panelTo: 0.65,
  panelStartM: 0.02,
  panelEndM: 0.09,
  panelEdgeM: 0.008,
  keep: 0.85,
  relax: 0.5,
  relaxPasses: 6,
  weightPasses: 6,
  seamM: -0.012,
  pinM: 0.02,
  palmFrom: -0.15,
  palmTo: 0.25,
  bandEdgeM: 0.003,
  bandM: 0.016,
} as const;

const HANDS: Readonly<Record<Side, Readonly<Record<string, number>>>> = {
  right: {
    index1_ry: -0.2,
    ring1_ry: 0.14,
    pinky1_ry: 0.3,
    index1_rz: 0.32,
    index2_rz: 0.42,
    index3_rz: 0.22,
    middle1_rz: 0.36,
    middle2_rz: 0.46,
    middle3_rz: 0.24,
    ring1_rz: 0.42,
    ring2_rz: 0.5,
    ring3_rz: 0.26,
    pinky1_rz: 0.5,
    pinky2_rz: 0.55,
    pinky3_rz: 0.3,
    thumb0_rz: 0.32,
    thumb1_rz: 0.2,
    thumb2_rz: 0.25,
  },
  left: {
    index1_ry: -0.15,
    ring1_ry: 0.12,
    pinky1_ry: 0.26,
    index1_rz: 0.22,
    index2_rz: 0.3,
    index3_rz: 0.16,
    middle1_rz: 0.28,
    middle2_rz: 0.36,
    middle3_rz: 0.2,
    ring1_rz: 0.36,
    ring2_rz: 0.42,
    ring3_rz: 0.22,
    pinky1_rz: 0.44,
    pinky2_rz: 0.48,
    pinky3_rz: 0.26,
    thumb0_rz: 0.2,
    thumb1_rz: 0.12,
    thumb2_rz: 0.18,
  },
};

function remap(name: string): string {
  const finger = FINGERS.exec(name);
  if (finger) return `${finger[1]}_wrist`;
  return KEPT.test(name) ? name : 'root';
}

function poseHands(figure: Figure): void {
  const parameters = figure.createParameters();
  SIDES.forEach((side) =>
    Object.entries(HANDS[side]).forEach(([joint, value]) => {
      parameters[figure.parameterIndex(`${PREFIX[side]}_${joint}`)] = value;
    }),
  );
  figure.pose(parameters);
}

function fingerShare(figure: Figure, v: number): number {
  const { start, joints, weights } = figure.skin;
  let share = 0;
  for (let i = start[v]; i < start[v + 1]; i++) {
    if (FINGERS.test(figure.jointNames[joints[i]])) share += weights[i];
  }
  return share;
}

function backOf(figure: Figure, side: Side): Vector3 {
  const joint = (name: string): Vector3 =>
    new Vector3().fromArray(
      figure.jointPositions,
      figure.jointIndex(`${PREFIX[side]}_${name}`) * AXES,
    );
  const across = joint('index1').sub(joint('pinky1'));
  const reach = joint('middle_null').sub(joint('wrist'));
  return across.cross(reach).normalize().multiplyScalar(OUTWARD[side]);
}

interface GloveShape {
  readonly patch: Patch;
  readonly backs: Readonly<Record<Side, Vector3>>;
}

export interface Gloves {
  readonly cuffs: ShellMesh;
  readonly hands: Readonly<Record<Side, BufferGeometry>>;
}

function fromWrist(patch: Patch, v: number): number {
  return patch.records[v * patch.stride + R.field] - GLOVES.cuffM;
}

function backFacing(shape: GloveShape, v: number, scratch: Vector3): number {
  const anchor = vec(shape.patch, v, R.anchor, scratch);
  const back = shape.backs[sideOf(anchor)];
  return vec(shape.patch, v, R.normal, scratch).dot(back);
}

function thickness(shape: GloveShape, v: number, scratch: Vector3): number {
  const finger = shape.patch.records[v * shape.patch.stride + R.finger];
  const back = smoothstep(backFacing(shape, v, scratch), GLOVE.padFrom, GLOVE.padTo);
  const hand = GLOVE.handM + GLOVE.padM * back;
  const wrist = hand + (GLOVE.fingerM - hand) * finger;
  const reach = fromWrist(shape.patch, v);
  const cuff = smoothstep(GLOVE.cuffFromM - reach, 0, GLOVE.cuffRampM);
  const sleeve = GLOVE.cuffM - GLOVE.taperM * smoothstep(-reach, GLOVE.taperFromM, GLOVE.taperToM);
  return wrist + (sleeve - wrist) * cuff;
}

function panel(shape: GloveShape, v: number, scratch: Vector3): number {
  const reach = fromWrist(shape.patch, v);
  const { panelFrom, panelTo, panelStartM: from, panelEndM: to, panelEdgeM: edge } = GLOVE;
  return (
    GLOVE.panelM *
    smoothstep(backFacing(shape, v, scratch), panelFrom, panelTo) *
    smoothstep(reach, from, from + edge) *
    (1 - smoothstep(reach, to - edge, to))
  );
}

function inflate(shape: GloveShape, links: readonly number[][]): void {
  const { patch } = shape;
  const scratch = new Vector3();
  const goals = Array.from({ length: recordCount(patch) }, (_, v) => thickness(shape, v, scratch));
  const point = new Vector3();
  const normal = new Vector3();
  goals.forEach((goal, v) => {
    vec(patch, v, R.anchor, point)
      .addScaledVector(vec(patch, v, R.normal, normal), goal)
      .toArray(patch.records, v * patch.stride);
  });
  relaxPatch(patch, links, [GLOVE.relaxPasses, GLOVE.relax], R.field, (v) =>
    keepClear(patch, v, goals[v] * GLOVE.keep),
  );
  goals.forEach((_, v) => {
    vec(patch, v, 0, point)
      .addScaledVector(vec(patch, v, R.normal, normal), panel(shape, v, scratch))
      .toArray(patch.records, v * patch.stride);
  });
}

function paint(shape: GloveShape): void {
  const { records, stride } = shape.patch;
  const [main, palm, band, pad] = [KIT.gloves, KIT.palm, KIT.cuffBand, KIT.glovePad].map(
    (hex) => new Color(hex),
  );
  const color = new Color();
  const scratch = new Vector3();
  for (let v = 0; v < recordCount(shape.patch); v++) {
    const reach = fromWrist(shape.patch, v);
    const inside = 1 - smoothstep(backFacing(shape, v, scratch), GLOVE.palmFrom, GLOVE.palmTo);
    const strap =
      smoothstep(reach, 0, GLOVE.bandEdgeM) *
      (1 - smoothstep(reach, GLOVE.bandM, GLOVE.bandM + GLOVE.bandEdgeM));
    color
      .copy(main)
      .lerp(pad, panel(shape, v, scratch) / GLOVE.panelM)
      .lerp(palm, inside * smoothstep(reach, 0, GLOVE.bandM))
      .lerp(band, strap)
      .toArray(records, v * stride + R.color);
  }
}

function pinToWrist(patch: Patch, wrists: Readonly<Record<Side, number>>): void {
  const { records, stride } = patch;
  const scratch = new Vector3();
  for (let v = 0; v < recordCount(patch); v++) {
    const reach = fromWrist(patch, v);
    records[v * stride + R.seam] = reach - GLOVE.seamM;
    const pin = smoothstep(reach, GLOVE.seamM - GLOVE.pinM, GLOVE.seamM);
    for (let k = R.weights; k < stride; k++) records[v * stride + k] *= 1 - pin;
    records[v * stride + R.weights + wrists[sideOf(vec(patch, v, R.anchor, scratch))]] += pin;
  }
}

function channel(patch: Patch, from: number): Float32Array {
  const count = recordCount(patch);
  const out = new Float32Array(count * AXES);
  for (let v = 0; v < count; v++) {
    for (let a = 0; a < AXES; a++) out[v * AXES + a] = patch.records[v * patch.stride + from + a];
  }
  return out;
}

function handGeometry(patch: Patch, side: Side): BufferGeometry {
  const right = side === 'right';
  const indices = patch.indices.filter(
    (_, i, all) => patch.records[all[i - (i % TRIANGLE)] * patch.stride] < 0 === right,
  );
  const part = compact({ ...patch, indices });
  const positions = channel(part, 0);
  const normals = new Float32Array(positions.length);
  const index = Uint16Array.from(part.indices);
  computeNormals(positions, index, normals);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, AXES));
  geometry.setAttribute('normal', new BufferAttribute(normals, AXES));
  geometry.setAttribute('color', new BufferAttribute(channel(part, R.color), AXES));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

export function* gloveSteps(figure: Figure, fields: RiderFields): Steps<Gloves> {
  poseHands(figure);
  yield;
  const influence = shellInfluence(figure, remap);
  const extras = (v: number): number[] => [
    fields.garments[v * CHANNELS + GLOVE_CHANNEL],
    fingerShare(figure, v),
    ...SEAM_AND_COLOR,
  ];
  const coarse = clipPatch(bodyPatch(figure, influence, extras), R.field);
  const coarseLinks = neighbours(recordCount(coarse), coarse.indices);
  smoothChannel(
    coarse,
    coarseLinks,
    R.weights,
    influence.joints.length,
    GLOVE.weightPasses,
    () => 1,
  );
  yield;
  const patch = subdivide(coarse);
  const shape: GloveShape = {
    patch,
    backs: { right: backOf(figure, 'right'), left: backOf(figure, 'left') },
  };
  inflate(shape, neighbours(recordCount(patch), patch.indices));
  yield;
  const wristOf = (side: Side): number =>
    influence.joints.indexOf(figure.jointIndex(`${PREFIX[side]}_wrist`));
  paint(shape);
  pinToWrist(patch, { right: wristOf('right'), left: wristOf('left') });
  const hand = clipPatch(patch, R.seam);
  for (let v = 0; v < recordCount(patch); v++) patch.records[v * patch.stride + R.seam] *= -1;
  const cuff = clipPatch(patch, R.seam);
  const cuffs = new ShellMesh(figure, cuff, influence.joints, R.weights);
  cuffs.geometry.setAttribute('color', new BufferAttribute(channel(cuff, R.color), AXES));
  return { cuffs, hands: { right: handGeometry(hand, 'right'), left: handGeometry(hand, 'left') } };
}
