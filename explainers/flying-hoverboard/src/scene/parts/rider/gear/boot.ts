import { BufferAttribute, Color, Group, Matrix4, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import type { Side } from '@core/figure/retarget';
import { clamp, lerp, smoothstep } from '@core/math';
import { KIT } from '../finishes';
import { ankleFollow } from '../garments/trousers';
import type { FootShape } from '../stance/measure';
import type { StancePose } from '../stance/pose';
import { BOOT_SOLE_M } from '../stance/legs';
import { SEGMENTS, loftGeometry } from './loft';
import type { Ring } from './loft';

const AXES = 3;
const QUARTER_TURN = Math.PI / 2;
const UP = new Vector3(0, 1, 0);

const BOOT = {
  toeM: 0.017,
  heelM: 0.016,
  sideM: 0.012,
  lipM: 0.004,
  baseM: 0.024,
  noseM: 0.05,
  toeTopM: 0.088,
  vampCurve: 1.4,
  instepM: 0.15,
  topM: 0.216,
  stepM: 0.004,
  shaftFrontM: 0.066,
  shaftBackM: 0.064,
  shaftHalfM: 0.055,
  heelTopM: 0.06,
  cuffM: 0.004,
  cuffReachM: 0.016,
  collarM: 0.006,
  footRound: 2.8,
  shaftRound: 2.4,
  soleRound: 3.2,
} as const;

const TRIM = {
  tongueFromM: 0.088,
  tongueHalfM: 0.022,
  tongueEdgeM: 0.006,
  tongueM: 0.004,
  laceFromStep: 16,
  laceEverySteps: 4,
  laceHalfM: 0.03,
  laceM: 0.0025,
  randTopM: 0.036,
  capFrom: 0.55,
  capTopM: 0.07,
  capBlend: 0.1,
  edgeM: 0.004,
} as const;

const SOLE: readonly (readonly [y: number, inset: number, outsole: boolean])[] = [
  [0, 0.007, true],
  [0.004, 0.002, true],
  [0.01, 0, true],
  [0.0125, 0, true],
  [0.0135, 0, false],
  [0.026, 0, false],
  [BOOT_SOLE_M, 0.002, false],
];

export interface BootMeshes {
  readonly upper: (geometry: BufferGeometry, parent: Group) => Mesh;
  readonly sole: (geometry: BufferGeometry, parent: Group) => Mesh;
}

interface Last {
  readonly toe: number;
  readonly heel: number;
  readonly half: number;
}

function lastOf(foot: FootShape): Last {
  return {
    toe: foot.lengthM / 2 + BOOT.toeM,
    heel: -foot.lengthM / 2 - BOOT.heelM,
    half: foot.widthM / 2 + BOOT.sideM,
  };
}

function upperRing(y: number, last: Last, ankle: Vector3): Ring {
  const shaftFront = ankle.x + BOOT.shaftFrontM;
  const slope =
    ((BOOT.vampCurve / 2) * (BOOT.toeTopM - BOOT.noseM)) / (BOOT.instepM - BOOT.toeTopM);
  const run = (slope * (last.toe - shaftFront)) / (1 + slope);
  const nose = clamp((y - BOOT.noseM) / (BOOT.toeTopM - BOOT.noseM), 0, 1);
  const vamp = clamp((y - BOOT.toeTopM) / (BOOT.instepM - BOOT.toeTopM), 0, 1);
  const front =
    y < BOOT.toeTopM
      ? last.toe - run * nose * nose
      : shaftFront + (last.toe - run - shaftFront) * (1 - vamp) ** BOOT.vampCurve;
  const shaft = smoothstep(y, BOOT.toeTopM, BOOT.instepM);
  const cuff = BOOT.cuffM * smoothstep(y, BOOT.topM - BOOT.cuffReachM, BOOT.topM);
  const back = lerp(
    last.heel,
    ankle.x - BOOT.shaftBackM,
    smoothstep(y, BOOT.heelTopM, BOOT.instepM),
  );
  return {
    y,
    front: front + cuff,
    back: back - cuff,
    half: lerp(last.half, BOOT.shaftHalfM, shaft) + cuff,
    round: lerp(BOOT.footRound, BOOT.shaftRound, shaft),
    z: ankle.z * shaft,
  };
}

function upperRings(last: Last, ankle: Vector3): Ring[] {
  const count = Math.round((BOOT.topM - BOOT.baseM) / BOOT.stepM);
  const rings = Array.from({ length: count + 1 }, (_, k) =>
    upperRing(BOOT.baseM + k * BOOT.stepM, last, ankle),
  );
  const top = rings[count];
  rings.push({
    ...top,
    front: top.front - BOOT.collarM,
    back: top.back + BOOT.collarM,
    half: top.half - BOOT.collarM,
  });
  return rings;
}

function soleRings(last: Last): Ring[] {
  return SOLE.map(([y, inset]) => ({
    y,
    front: last.toe + BOOT.lipM - inset,
    back: last.heel - BOOT.lipM + inset,
    half: last.half + BOOT.lipM - inset,
    round: BOOT.soleRound,
    z: 0,
  }));
}

function paint(geometry: BufferGeometry, pick: (v: number) => string): void {
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * AXES);
  const color = new Color();
  for (let v = 0; v < count; v++) color.set(pick(v)).toArray(colors, v * AXES);
  geometry.setAttribute('color', new BufferAttribute(colors, AXES));
}

function band(distance: number, half: number): number {
  return 1 - smoothstep(Math.abs(distance), half - TRIM.tongueEdgeM, half);
}

function capEdge(y: number): number {
  const rise = clamp((y - TRIM.randTopM) / (TRIM.capTopM - TRIM.randTopM), 0, 1);
  return TRIM.capFrom + (1 - TRIM.capFrom) * rise * rise;
}

function trimUpper(geometry: BufferGeometry, rings: readonly Ring[]): void {
  const positions = geometry.getAttribute('position').array as Float32Array;
  const colors = new Float32Array(positions.length);
  const tones = [KIT.bootUpper, KIT.bootTongue, KIT.bootRand, KIT.bootLace].map(
    (tone) => new Color(tone),
  );
  const [upper, tongueTone, rubberTone, laceTone] = tones;
  const color = new Color();
  rings.forEach((ring, r) => {
    const step = r - TRIM.laceFromStep;
    const lace = step >= 0 && step % TRIM.laceEverySteps === 0 && ring.y < BOOT.instepM;
    for (let k = 0; k < SEGMENTS; k++) {
      const at = (r * SEGMENTS + k) * AXES;
      const [x, y, z] = positions.subarray(at, at + AXES);
      const reach = (x - (ring.front + ring.back) / 2) / ((ring.front - ring.back) / 2);
      const ahead = reach > 0 ? 1 : 0;
      const tongue = ahead * (y >= TRIM.tongueFromM ? band(z - ring.z, TRIM.tongueHalfM) : 0);
      const laced = lace ? ahead * band(z - ring.z, TRIM.laceHalfM) : 0;
      positions[at] += TRIM.tongueM * tongue + TRIM.laceM * laced;
      const rubber = Math.max(
        1 - smoothstep(y, TRIM.randTopM - TRIM.edgeM, TRIM.randTopM),
        smoothstep(reach, capEdge(y) - TRIM.capBlend, capEdge(y) + TRIM.capBlend),
      );
      color
        .copy(upper)
        .lerp(tongueTone, tongue)
        .lerp(rubberTone, rubber)
        .lerp(laceTone, laced)
        .toArray(colors, at);
    }
  });
  geometry.setAttribute('color', new BufferAttribute(colors, AXES));
}

export class Boot {
  readonly group = new Group();
  private readonly side: Side;
  private readonly rest: Float32Array;
  private readonly restNormals: Float32Array;
  private readonly follow: Float32Array;
  private readonly geometry: BufferGeometry;
  private readonly ankle: Vector3;
  private readonly toLocal = new Matrix4();
  private readonly shin = new Vector3();
  private readonly turn = new Quaternion();
  private readonly point = new Vector3();

  constructor(foot: FootShape, pose: StancePose, side: Side, meshes: BootMeshes) {
    this.side = side;
    const binding = pose.bindings[side];
    this.group.name = `${side}Boot`;
    this.group.position.copy(binding.centre);
    this.group.rotation.y = binding.heading - QUARTER_TURN;
    this.group.updateMatrix();
    this.toLocal.copy(this.group.matrix).invert();
    this.ankle = pose.legs[side].ankle.clone().applyMatrix4(this.toLocal);
    const last = lastOf(foot);
    const rings = upperRings(last, this.ankle);
    this.geometry = loftGeometry(rings, false);
    trimUpper(this.geometry, rings);
    this.geometry.computeVertexNormals();
    this.rest = (this.geometry.getAttribute('position').array as Float32Array).slice();
    this.restNormals = (this.geometry.getAttribute('normal').array as Float32Array).slice();
    this.follow = Float32Array.from(rings, (ring) => ankleFollow(ring.y - this.ankle.y));
    meshes.upper(this.geometry, this.group);
    const sole = loftGeometry(soleRings(last), true);
    paint(sole, (v) =>
      (SOLE[Math.floor(v / SEGMENTS)]?.[2] ?? true) ? KIT.bootSole : KIT.midsole,
    );
    meshes.sole(sole, this.group);
    this.fit(pose);
  }

  fit(pose: StancePose): void {
    const leg = pose.legs[this.side];
    this.shin.copy(leg.knee).sub(leg.ankle).transformDirection(this.toLocal);
    this.turn.setFromUnitVectors(UP, this.shin);
    const position = this.geometry.getAttribute('position');
    const normal = this.geometry.getAttribute('normal');
    const positions = position.array as Float32Array;
    const normals = normal.array as Float32Array;
    const { rest, restNormals, ankle, point } = this;
    for (let v = 0; v < rest.length / AXES; v++) {
      const follow = this.follow[Math.floor(v / SEGMENTS)];
      const at = v * AXES;
      if (follow === 0) continue;
      point.fromArray(rest, at).sub(ankle).applyQuaternion(this.turn).add(ankle);
      for (let a = 0; a < AXES; a++)
        positions[at + a] = lerp(rest[at + a], point.getComponent(a), follow);
      point.fromArray(restNormals, at).applyQuaternion(this.turn);
      for (let a = 0; a < AXES; a++)
        normals[at + a] = lerp(restNormals[at + a], point.getComponent(a), follow);
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }
}
