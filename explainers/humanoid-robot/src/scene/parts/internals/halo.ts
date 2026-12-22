import {
  AdditiveBlending,
  BackSide,
  Color,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Object3D } from 'three';
import { clamp, lerp } from '@core/math';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { ActuatorDesignId, ActuatorFocus, SegmentId, SkeletonTransforms } from '../../../ids';
import { familyOf } from '../../../model/actuators';
import { schemeColors } from '../../../theme';
import type { PartContext } from '../context';
import { axisTurn } from './shapes';
import type { Axis } from './shapes';

const DETAIL = 2;
const SPREAD_NEAR = 1.3;
const SPREAD_FAR = 2.7;
const GAIN_NEAR = 0.25;
const GAIN_FAR = 1.1;
const NEAR_M = 1;
const FAR_M = 5.5;
const SATURATE = 1.6;
const REACH_M = 1;

const VERTEX = /* glsl */ `uniform float uSpread;
varying vec3 vTint;
varying vec3 vNormalView;
varying vec3 vViewDir;
void main() {
mat3 basis = mat3(instanceMatrix);
vec3 squared = vec3(dot(basis[0], basis[0]), dot(basis[1], basis[1]), dot(basis[2], basis[2]));
vNormalView = normalize(normalMatrix * (basis * (normal / squared)));
vec4 view = modelViewMatrix * instanceMatrix * vec4(position * uSpread, 1.0);
vViewDir = normalize(-view.xyz);
vTint = instanceColor;
gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = /* glsl */ `uniform float uGain;
varying vec3 vTint;
varying vec3 vNormalView;
varying vec3 vViewDir;
void main() {
float facing = clamp(-dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
gl_FragColor = vec4(vTint * pow(facing, 2.4) * uGain, 1.0);
}`;

export type HaloPlacer = (skeleton: SkeletonTransforms, out: Matrix4) => boolean;

export interface HaloEntry {
  readonly design: ActuatorDesignId;
  readonly place: HaloPlacer;
}

export interface HaloField {
  readonly mesh: InstancedMesh;
  set(
    skeleton: SkeletonTransforms,
    focus: ActuatorFocus,
    level: number,
    skip: number,
    wave?: (reach: number) => number,
  ): void;
}

export interface Halos {
  field(entries: readonly HaloEntry[]): HaloField;
  scale(cameraDistance: number): void;
}

export function glowTone(hex: string): Color {
  const colour = new Color(hex);
  return colour.multiply(colour).multiplyScalar(SATURATE);
}

const segmentMatrix = new Matrix4();
const local = new Matrix4();
const matrix = new Matrix4();
const tint = new Color();
const turn = new Quaternion();
const spot = new Vector3();
const chest = new Vector3();
const ONE = new Vector3(1, 1, 1);

export function createHalos(context: PartContext): Halos {
  const uSpread = { value: SPREAD_NEAR };
  const uGain = { value: GAIN_NEAR };
  const material = new ShaderMaterial({
    uniforms: { uSpread, uGain },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    blending: AdditiveBlending,
    side: BackSide,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const design = schemeColors(context.scheme).design;
  const geometry = context.tracker.track(new IcosahedronGeometry(1, DETAIL));
  registered(context, STRUCTURE_GROUP, material);
  return {
    field(entries) {
      const tones = entries.map((entry) => glowTone(design[entry.design]));
      const mesh = new InstancedMesh(geometry, material, entries.length);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      entries.forEach((_, i) => mesh.setColorAt(i, tint.setRGB(0, 0, 0)));
      return {
        mesh,
        set(skeleton, focus, level, skip, wave) {
          mesh.visible = level > 0;
          if (!mesh.visible) return;
          chest.set(...skeleton.chest.position);
          entries.forEach((entry, i) => {
            const shown = entry.place(skeleton, matrix) && i !== skip;
            const lit = shown && (focus === 'all' || familyOf(entry.design) === focus);
            const reach = spot.setFromMatrixPosition(matrix).distanceTo(chest) / REACH_M;
            const share = lit ? level * (wave?.(Math.min(1, reach)) ?? 1) : 0;
            mesh.setMatrixAt(i, matrix);
            mesh.setColorAt(i, tint.copy(tones[i]).multiplyScalar(share));
          });
          mesh.instanceMatrix.needsUpdate = true;
          mesh.instanceColor!.needsUpdate = true;
        },
      };
    },
    scale(cameraDistance) {
      const far = clamp((cameraDistance - NEAR_M) / (FAR_M - NEAR_M), 0, 1);
      uSpread.value = lerp(SPREAD_NEAR, SPREAD_FAR, far);
      uGain.value = lerp(GAIN_NEAR, GAIN_FAR, far);
    },
  };
}

function placeOn(skeleton: SkeletonTransforms, id: SegmentId, shape: Matrix4, out: Matrix4) {
  const { position, quaternion } = skeleton[id];
  segmentMatrix.compose(spot.set(...position), turn.set(...quaternion), ONE);
  out.multiplyMatrices(segmentMatrix, shape);
  return true;
}

export function ellipsoid(
  centre: readonly [number, number, number],
  axis: Axis,
  radius: number,
  half: number,
): Matrix4 {
  return new Matrix4().compose(
    new Vector3(...centre),
    axisTurn(axis),
    new Vector3(radius, half, radius),
  );
}

export function onSegment(id: SegmentId, shape: Matrix4): HaloPlacer {
  return (skeleton, out) => placeOn(skeleton, id, shape, out);
}

export function onObject(id: SegmentId, object: Object3D | null, shape: Matrix4): HaloPlacer {
  return (skeleton, out) => {
    if (!object?.visible) return false;
    object.updateMatrix();
    return placeOn(skeleton, id, local.multiplyMatrices(object.matrix, shape), out);
  };
}
