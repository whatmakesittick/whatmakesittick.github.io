import {
  AdditiveBlending,
  BackSide,
  Color,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { BufferGeometry, IUniform, Object3D } from 'three';
import type { ActuatorDesignId, ActuatorFocus, SkeletonTransforms } from '../../../ids';
import { familyOf } from '../../../model/actuators';
import { schemeColors } from '../../../theme';
import { owned } from '../context';
import type { MaterialGroup, PartContext } from '../context';
import type { SegmentId } from '../../../ids';

const DETAIL = 2;
const SPREAD_NEAR = 1.3;
const SPREAD_FAR = 2.7;
const GAIN_NEAR = 0.25;
const GAIN_FAR = 1.1;
const NEAR_M = 1;
const FAR_M = 5.5;
const FALLOFF = 2.4;
const SATURATE = 1.6;

const VERTEX = /* glsl */ `
uniform float uSpread;
varying vec3 vTint;
varying vec3 vNormalView;
varying vec3 vViewDir;
void main() {
  mat3 basis = mat3(instanceMatrix);
  vec3 squared = vec3(dot(basis[0], basis[0]), dot(basis[1], basis[1]), dot(basis[2], basis[2]));
  vNormalView = normalize(normalMatrix * (basis * (normal / squared)));
  vec4 view = modelViewMatrix * instanceMatrix * vec4(position * uSpread, 1.0);
  vViewDir = normalize(-view.xyz);
#ifdef USE_INSTANCING_COLOR
  vTint = instanceColor;
#else
  vTint = vec3(0.0);
#endif
  gl_Position = projectionMatrix * view;
}
`;

const FRAGMENT = /* glsl */ `
uniform float uGain;
varying vec3 vTint;
varying vec3 vNormalView;
varying vec3 vViewDir;
void main() {
  float facing = clamp(-dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
  gl_FragColor = vec4(vTint * pow(facing, ${FALLOFF.toFixed(1)}) * uGain, 1.0);
}
`;

export interface HaloShared {
  readonly geometry: BufferGeometry;
  readonly material: ShaderMaterial;
  readonly spread: IUniform<number>;
  readonly gain: IUniform<number>;
  readonly tones: ReadonlyMap<ActuatorDesignId, Color>;
}

export type HaloPlacer = (skeleton: SkeletonTransforms, out: Matrix4) => boolean;

export interface HaloEntry {
  readonly design: ActuatorDesignId;
  readonly place: HaloPlacer;
}

export function glowTone(hex: string): Color {
  const colour = new Color(hex);
  return colour.multiply(colour).multiplyScalar(SATURATE);
}

export function createHaloShared(context: PartContext, group: MaterialGroup): HaloShared {
  const spread = { value: SPREAD_NEAR };
  const gain = { value: GAIN_NEAR };
  const material = new ShaderMaterial({
    uniforms: { uSpread: spread, uGain: gain },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    blending: AdditiveBlending,
    side: BackSide,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const design = schemeColors(context.scheme).design;
  const tones = new Map(
    (Object.keys(design) as ActuatorDesignId[]).map((id) => [id, glowTone(design[id])]),
  );
  return {
    geometry: context.tracker.track(new IcosahedronGeometry(1, DETAIL)),
    material: owned(context, group, material),
    spread,
    gain,
    tones,
  };
}

export function scaleHalo(shared: HaloShared, cameraDistance: number): void {
  const far = MathUtils.clamp((cameraDistance - NEAR_M) / (FAR_M - NEAR_M), 0, 1);
  shared.spread.value = MathUtils.lerp(SPREAD_NEAR, SPREAD_FAR, far);
  shared.gain.value = MathUtils.lerp(GAIN_NEAR, GAIN_FAR, far);
}

const segmentMatrix = new Matrix4();
const local = new Matrix4();
const turn = new Quaternion();
const spot = new Vector3();
const size = new Vector3();
const UP = new Vector3(0, 1, 0);
const AXIS = { x: new Vector3(1, 0, 0), y: UP, z: new Vector3(0, 0, 1) } as const;

export function segmentFrame(skeleton: SkeletonTransforms, id: SegmentId, out: Matrix4): Matrix4 {
  const { position, quaternion } = skeleton[id];
  return out.compose(spot.set(...position), turn.set(...quaternion), size.set(1, 1, 1));
}

export function ellipsoid(
  centre: readonly [number, number, number],
  axis: keyof typeof AXIS,
  radius: number,
  half: number,
): Matrix4 {
  turn.setFromUnitVectors(UP, AXIS[axis]);
  return new Matrix4().compose(new Vector3(...centre), turn, new Vector3(radius, half, radius));
}

export function onSegment(id: SegmentId, shape: Matrix4): HaloPlacer {
  return (skeleton, out) => {
    out.multiplyMatrices(segmentFrame(skeleton, id, segmentMatrix), shape);
    return true;
  };
}

export function onObject(id: SegmentId, object: Object3D | null, shape: Matrix4): HaloPlacer {
  return (skeleton, out) => {
    if (!object || !object.visible) return false;
    object.updateMatrix();
    local.multiplyMatrices(object.matrix, shape);
    out.multiplyMatrices(segmentFrame(skeleton, id, segmentMatrix), local);
    return true;
  };
}

export class HaloField {
  readonly mesh: InstancedMesh;
  private readonly entries: readonly HaloEntry[];
  private readonly shared: HaloShared;
  private readonly matrix = new Matrix4();
  private readonly tint = new Color();

  get count(): number {
    return this.entries.length;
  }

  constructor(shared: HaloShared, entries: readonly HaloEntry[]) {
    this.shared = shared;
    this.entries = entries;
    this.mesh = new InstancedMesh(shared.geometry, shared.material, entries.length);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    entries.forEach((_, i) => this.mesh.setColorAt(i, this.tint.setRGB(0, 0, 0)));
  }

  set(skeleton: SkeletonTransforms, focus: ActuatorFocus, level: number, skip?: number): void {
    this.mesh.visible = level > 0;
    if (!this.mesh.visible) return;
    this.entries.forEach((entry, i) => {
      const shown = entry.place(skeleton, this.matrix) && i !== skip;
      const lit = shown && (focus === 'all' || familyOf(entry.design) === focus);
      this.mesh.setMatrixAt(i, this.matrix);
      this.tint.copy(this.shared.tones.get(entry.design)!).multiplyScalar(lit ? level : 0);
      this.mesh.setColorAt(i, this.tint);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
