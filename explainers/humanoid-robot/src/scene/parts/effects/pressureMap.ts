import {
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { clamp } from '@core/math';
import { registered, meshOf } from '@core/scene/meshes';
import type { Point, SegmentTransform } from '../../../ids';
import { BODY_WEIGHT_N } from '../../../model/scale';
import { FOOT } from '../../../model/skeleton';
import { schemeColors } from '../../../theme';
import type { PartContext } from '../context';
import { OVERLAY, overlay } from './constants';
import type { Effect } from './constants';

const MAP_ORDER = 20;
const HALF_WIDTH = FOOT.width / 2;
const { heelZ: HEEL_Z, toeTipZ: TOE_Z, toeHingeZ: HINGE_Z } = FOOT;
const CORNER_M = 0.032;
const HALO_M = 0.045;
const LIFT_M = 0.0015;
const GLOW_PER_M = 0.03;
const GLOW_MAX_M = 0.045;
const LOAD_FLOOR = 0.45;
const OPACITY = 0.9;
const HOT_LIFT_DARK = 0.6;
const HOT_LIFT_LIGHT = 0.3;
const REACH_X = HALF_WIDTH + HALO_M;
const REACH_HEEL = HEEL_Z - HALO_M;
const REACH_TOE = TOE_Z + HALO_M;
const GLOW_HEEL = -0.35;
const SOLE_CORNERS = [
  [-REACH_X, REACH_HEEL, 0],
  [REACH_X, REACH_HEEL, 0],
  [REACH_X, REACH_TOE, 0],
  [-REACH_X, REACH_TOE, 0],
  [-1, GLOW_HEEL, 1],
  [1, GLOW_HEEL, 1],
  [1, 1, 1],
  [-1, 1, 1],
] as const;
const QUAD = [0, 2, 1, 0, 3, 2];
const CORNERS = 4;
const QUADS = 4;
const XYZ = 3;
const WHITE = new Color(1, 1, 1);
const FORWARD = new Vector3(0, 0, 1);

const digits = (value: number) => value.toFixed(4);

const VERTEX = /* glsl */ `attribute vec3 sole;
attribute vec3 heat;
uniform float glow;
varying vec3 vSole;
varying vec4 vHeat;
void main() {
vSole = sole;
vec3 eye = cameraPosition - position;
vHeat = vec4(heat, 1.0 - smoothstep(0.1, 0.32, abs(normalize(eye).y)));
vec3 lift = normalize(vec3(eye.z, 0.0, -eye.x) + 1e-5) * sole.x * glow + vec3(0.0, sole.y * glow * 0.9, 0.0);
gl_Position = projectionMatrix * modelViewMatrix * vec4(position + sole.z * lift, 1.0);
}`;

const FRAGMENT = /* glsl */ `uniform vec3 cool;
uniform vec3 hot;
uniform float opacity;
varying vec3 vSole;
varying vec4 vHeat;
const float CORNER = ${digits(CORNER_M)};
void main() {
vec2 offset = (vSole.xy - vHeat.xy) / vec2(0.032, 0.05);
float spread = dot(offset, offset);
float peak = exp(-spread);
float level = peak * 4.0;
float contour = (1.0 - min(abs(fract(level - 0.5) - 0.5) / fwidth(level), 1.0)) * step(0.5, level);
vec2 q = abs(vSole.xy - vec2(0.0, ${digits((HEEL_Z + TOE_Z) / 2)})) - vec2(${digits(HALF_WIDTH)}, ${digits((TOE_Z - HEEL_Z) / 2)}) + CORNER;
float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - CORNER;
float inside = 1.0 - smoothstep(-0.006, 0.0, edge);
float rim = 1.0 - smoothstep(0.0, 0.004, abs(edge + 0.004));
float glow = clamp(mix(0.16, 1.0, peak) + 0.35 * contour + 0.25 * rim, 0.0, 1.0) * inside;
float halo = 0.7 * exp(-0.3 * spread) * exp(-max(edge, 0.0) / ${digits(HALO_M / 3)}) * (1.0 - inside);
float spot = exp(-2.5 * dot(vSole.xy, vSole.xy));
float lifted = step(0.5, vSole.z);
vec3 tone = mix(cool, hot, mix(max(peak * peak, 0.5 * halo), spot, lifted));
gl_FragColor = vec4(tone, mix(glow + halo, spot * vHeat.w, lifted) * vHeat.z * opacity);
#include <colorspace_fragment>
}`;

const forward = new Vector3();
const turn = new Quaternion();

function soleGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  const perFoot = SOLE_CORNERS.flat();
  const dynamic = () =>
    new Float32BufferAttribute(new Float32Array(QUADS * CORNERS * XYZ), XYZ).setUsage(
      DynamicDrawUsage,
    );
  geometry.setAttribute('position', dynamic());
  geometry.setAttribute('heat', dynamic());
  geometry.setAttribute('sole', new Float32BufferAttribute([...perFoot, ...perFoot], XYZ));
  geometry.setIndex(
    Array.from({ length: QUADS }, (_, quad) =>
      QUAD.map((corner) => corner + quad * CORNERS),
    ).flat(),
  );
  return geometry;
}

export function pressureMap(context: PartContext): Effect {
  const geometry = soleGeometry();
  const position = geometry.getAttribute('position');
  const heat = geometry.getAttribute('heat');
  const cool = new Color(schemeColors(context.scheme).centreOfPressure);
  const uniforms = {
    cool: { value: cool },
    hot: {
      value: cool.clone().lerp(WHITE, context.scheme === 'dark' ? HOT_LIFT_DARK : HOT_LIFT_LIGHT),
    },
    opacity: { value: OPACITY },
    glow: { value: GLOW_MAX_M },
  };
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    ...OVERLAY,
  });
  const mesh = overlay(
    meshOf(context, geometry, registered(context, 'pressurePoint', material)),
    MAP_ORDER,
  );

  const placeFoot = (foot: number, toe: SegmentTransform, cop: Point | null, force: number) => {
    forward.copy(FORWARD).applyQuaternion(turn.set(...toe.quaternion));
    const reach = Math.hypot(forward.x, forward.z) || 1;
    const [x0, , z0] = toe.position;
    const fx = forward.x / reach;
    const fz = forward.z / reach;
    const load = cop ? LOAD_FLOOR + (1 - LOAD_FLOOR) * clamp(force / BODY_WEIGHT_N, 0, 1) : 0;
    const dx = cop ? cop[0] - x0 : 0;
    const dz = cop ? cop[2] - z0 : 0;
    const across = clamp(dx * fz - dz * fx, -HALF_WIDTH, HALF_WIDTH);
    const along = clamp(dx * fx + dz * fz + HINGE_Z, HEEL_Z, TOE_Z);
    SOLE_CORNERS.forEach(([cx, cz, glow], corner) => {
      const x = glow ? across : cx;
      const ahead = (glow ? along : cz) - HINGE_Z;
      const vertex = foot * SOLE_CORNERS.length + corner;
      position.setXYZ(vertex, x0 + fz * x + fx * ahead, LIFT_M, z0 - fx * x + fz * ahead);
      heat.setXYZ(vertex, across, along, load);
    });
  };

  return {
    object: mesh,
    draw({ size, quiet }, state) {
      uniforms.opacity.value = OPACITY * quiet;
      uniforms.glow.value = Math.min(GLOW_PER_M * size, GLOW_MAX_M);
      if (!state) return;
      const { balance, skeleton } = state.reading;
      placeFoot(0, skeleton.leftToe, balance.copLeft, balance.groundLeft);
      placeFoot(1, skeleton.rightToe, balance.copRight, balance.groundRight);
      position.needsUpdate = true;
      heat.needsUpdate = true;
    },
  };
}
