import { BufferAttribute, Color, Group, Matrix4, Vector3 } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import type { Side } from '@core/figure/retarget';
import { KIT } from '../finishes';
import type { FootShape } from '../stance/measure';
import type { StancePose } from '../stance/pose';
import { BOOT_SOLE_M } from '../stance/legs';
import { SEGMENTS, loftGeometry } from './loft';
import type { Ring } from './loft';

const AXES = 3;
const QUARTER_TURN = Math.PI / 2;
const TOE_M = 0.024;
const SIDE_M = 0.016;
const SOLE_LIP_M = 0.005;
const SOLE_INSET_M = 0.006;
const SOLE_EDGE_M = 0.007;
const RAND_TOP_M = 0.05;
const RAND_SHADE = 0.62;

export interface BootMeshes {
  readonly upper: (geometry: BufferGeometry, parent: Group) => Mesh;
  readonly sole: (geometry: BufferGeometry, parent: Group) => Mesh;
}

function upperRings(foot: FootShape, ankle: Vector3): Ring[] {
  const front = foot.lengthM / 2 + TOE_M;
  const back = -foot.lengthM / 2 - SIDE_M;
  const half = foot.widthM / 2 + SIDE_M;
  const a = ankle.x;
  const ring = (
    y: number,
    f: number,
    b: number,
    h: number,
    round: number,
    follow: number,
  ): Ring => ({
    y: BOOT_SOLE_M + y,
    front: f,
    back: b,
    half: h,
    round,
    follow,
  });
  return [
    ring(-0.004, front, back, half, 3.2, 0),
    ring(0.022, front - 0.002, back + 0.001, half, 3.2, 0),
    ring(0.045, front - 0.014, back + 0.003, half - 0.002, 3, 0),
    ring(0.062, front - 0.04, back + 0.006, half - 0.006, 2.8, 0.1),
    ring(0.078, a + 0.12, back + 0.01, half - 0.009, 2.6, 0.35),
    ring(0.1, a + 0.088, a - 0.07, 0.058, 2.4, 0.7),
    ring(0.13, a + 0.077, a - 0.068, 0.056, 2.3, 1),
    ring(0.17, a + 0.072, a - 0.066, 0.055, 2.2, 1),
    ring(0.21, a + 0.073, a - 0.067, 0.056, 2.2, 1),
    ring(0.23, a + 0.074, a - 0.068, 0.057, 2.2, 1),
  ];
}

function soleRings(foot: FootShape): Ring[] {
  const front = foot.lengthM / 2 + TOE_M + SOLE_LIP_M;
  const back = -foot.lengthM / 2 - SIDE_M - SOLE_LIP_M;
  const half = foot.widthM / 2 + SIDE_M + SOLE_LIP_M;
  const ring = (y: number, inset: number): Ring => ({
    y,
    front: front - inset,
    back: back + inset,
    half: half - inset,
    round: 3.4,
    follow: 0,
  });
  return [ring(0, SOLE_INSET_M), ring(SOLE_EDGE_M, 0), ring(BOOT_SOLE_M, 0)];
}

function paintRand(geometry: BufferGeometry, rings: readonly Ring[]): void {
  const base = new Color(KIT.bootUpper);
  const rand = base.clone().multiplyScalar(RAND_SHADE);
  const colors = new Float32Array(rings.length * SEGMENTS * AXES);
  rings.forEach((ring, r) => {
    const color = ring.y < BOOT_SOLE_M + RAND_TOP_M ? rand : base;
    for (let k = 0; k < SEGMENTS; k++) color.toArray(colors, (r * SEGMENTS + k) * AXES);
  });
  geometry.setAttribute('color', new BufferAttribute(colors, AXES));
}

export class Boot {
  readonly group = new Group();
  private readonly side: Side;
  private readonly rings: readonly Ring[];
  private readonly rest: Float32Array;
  private readonly geometry: BufferGeometry;
  private readonly ankle: Vector3;
  private readonly toLocal = new Matrix4();
  private readonly shin = new Vector3();

  constructor(foot: FootShape, pose: StancePose, side: Side, meshes: BootMeshes) {
    this.side = side;
    const binding = pose.bindings[side];
    this.group.name = `${side}Boot`;
    this.group.position.copy(binding.centre);
    this.group.rotation.y = binding.heading - QUARTER_TURN;
    this.group.updateMatrix();
    this.toLocal.copy(this.group.matrix).invert();
    this.ankle = pose.legs[side].ankle.clone().applyMatrix4(this.toLocal);
    this.rings = upperRings(foot, this.ankle);
    this.geometry = loftGeometry(this.rings, false);
    paintRand(this.geometry, this.rings);
    this.rest = (this.geometry.getAttribute('position').array as Float32Array).slice();
    meshes.upper(this.geometry, this.group);
    meshes.sole(loftGeometry(soleRings(foot), true), this.group);
    this.fit(pose);
  }

  fit(pose: StancePose): void {
    const leg = pose.legs[this.side];
    this.shin.copy(leg.knee).sub(leg.ankle).transformDirection(this.toLocal);
    const tanForward = this.shin.x / this.shin.y;
    const tanSide = this.shin.z / this.shin.y;
    const attribute = this.geometry.getAttribute('position');
    const positions = attribute.array as Float32Array;
    this.rings.forEach((ring, r) => {
      const rise = ring.y - this.ankle.y;
      const dx = ring.follow * tanForward * Math.max(rise, 0);
      const dz = ring.follow * (this.ankle.z + tanSide * Math.max(rise, 0));
      for (let k = 0; k < SEGMENTS; k++) {
        const at = (r * SEGMENTS + k) * AXES;
        positions[at] = this.rest[at] + dx;
        positions[at + 2] = this.rest[at + 2] + dz;
      }
    });
    attribute.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
  }
}
