import {
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  RingGeometry,
  ShaderMaterial,
} from 'three';
import type { BufferGeometry, Vector3 } from 'three';
import { BLADE_COUNT, PROPELLER_RADIUS_M, SPINNER_RADIUS_M } from '../../../model/scale';
import { BLADE, ROTOR } from './constants';
import { merge } from './shapes';

export interface DiscColors {
  readonly dark: string;
  readonly sheen: string;
  readonly tip: string;
  readonly sun: string;
}

const vertexShader = /* glsl */ `
attribute float aBand;
varying vec3 vWorld;
varying vec3 vAxis;
varying vec3 vTangent;
varying vec2 vPlane;
varying float vBand;
varying float vHeight;
varying vec3 vRadial;
void main() {
  vPlane = position.yz;
  vRadial = mat3(modelMatrix) * vec3(0.0, position.y, position.z);
  vBand = aBand;
  vHeight = position.x;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vAxis = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
  vTangent = mat3(modelMatrix) * vec3(0.0, -position.z, position.y);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const fragmentShader = /* glsl */ `
uniform vec3 uDark;
uniform vec3 uSheen;
uniform vec3 uTip;
uniform vec3 uSunColor;
uniform vec3 uSun;
uniform float uBlur;
uniform float uSmear;
uniform float uSmearLength;
uniform float uBlade;
uniform float uGhost;
uniform float uSigma;
uniform float uPitch;
varying vec3 vWorld;
varying vec3 vAxis;
varying vec3 vTangent;
varying vec2 vPlane;
varying float vBand;
varying float vHeight;
varying vec3 vRadial;
const float TAU = 6.2831853;
const float RADIUS = ${PROPELLER_RADIUS_M.toFixed(3)};
const float ROOT = ${BLADE.cuffTo.toFixed(3)};
const float BLADES = ${BLADE_COUNT.toFixed(1)};
const float HALF_BAND = ${(ROTOR.bandHeight / 2).toFixed(3)};
void main() {
  float r = length(vPlane);
  float span = clamp((r - ROOT) / (RADIUS - ROOT), 0.0, 1.0);
  float psi = atan(vPlane.y, vPlane.x);
  vec3 view = normalize(cameraPosition - vWorld);
  float facing = abs(dot(vAxis, view));
  vec3 tangent = normalize(vTangent) * uSigma;
  float pitch = uPitch + mix(0.27, -0.12, span);
  vec3 bladeNormal = normalize(cos(pitch) * vAxis - sin(pitch) * tangent);
  vec3 halfway = normalize(uSun + view);
  float glint = pow(abs(dot(bladeNormal, halfway)), 14.0) * smoothstep(0.0, 0.08, uSun.y + 0.05);
  float lag = 0.07 * span * span;
  float period = TAU / BLADES;
  float behind = mod(uSigma * (uBlade - psi) - lag + 0.04, period);
  float smear = exp(-behind / uSmearLength) * (1.0 - smoothstep(period - 0.12, period, behind));
  float ghostAt = mod(psi - uSigma * (uGhost - lag), period);
  float sector = min(ghostAt, period - ghostAt);
  float ghost = exp(-sector * sector / 0.05);
  float root = 1.0 - smoothstep(0.0, 0.85, span);
  float rim = 1.0 - smoothstep(RADIUS - 0.09, RADIUS, r);
  float tipRing = smoothstep(RADIUS - 0.14, RADIUS - 0.07, r) * (1.0 - smoothstep(RADIUS - 0.02, RADIUS, r));
  float veil0 = uBlur * (0.07 + 0.1 * root + 0.16 * ghost * (0.4 + 0.6 * root)) + uSmear * smear * (0.25 + 0.35 * root);
  float sheen = 0.12 + 0.5 * pow(1.0 - facing, 2.0);
  vec3 sunInPlane = uSun - dot(uSun, vAxis) * vAxis;
  float toSun = dot(normalize(vRadial), sunInPlane / max(length(sunInPlane), 0.001));
  float lit = mix(0.04, 1.0, smoothstep(-0.2, 0.9, toSun));
  tipRing *= lit;
  vec3 color = mix(uDark, uSheen, sheen * (1.0 - 0.7 * root));
  color = mix(color, uTip, tipRing * 0.75);
  float graze = 1.0 / max(facing, 0.12);
  float veil = (1.0 - pow(1.0 - clamp(veil0, 0.0, 0.95), graze)) * rim;
  graze = min(graze, 2.5);
  float alpha = veil + tipRing * 0.22 * uBlur * graze;
  float bright = glint * (uBlur * (0.3 + 0.7 * ghost) + uSmear * smear) * (0.25 + 0.4 * span) * lit;
  if (vBand > 0.5) {
    float edge = 1.0 - smoothstep(HALF_BAND * 0.3, HALF_BAND, abs(vHeight));
    color = mix(uSheen, uTip, 0.6);
    alpha = uBlur * 0.3 * edge * pow(1.0 - facing, 3.0) * mix(0.25, 1.0, lit);
    bright = glint * uBlur * 0.3 * edge * lit;
  }
  color += uSunColor * bright;
  float shown = clamp(alpha + bright * 0.7, 0.0, 0.92);
  if (shown < 0.004) discard;
  gl_FragColor = vec4(color, shown);
  #include <colorspace_fragment>
}`;

export function discGeometry(): BufferGeometry {
  const ring = new RingGeometry(
    SPINNER_RADIUS_M,
    PROPELLER_RADIUS_M,
    ROTOR.discSegments,
    4,
  ).rotateY(Math.PI / 2);
  const band = new CylinderGeometry(
    PROPELLER_RADIUS_M,
    PROPELLER_RADIUS_M,
    ROTOR.bandHeight,
    ROTOR.discSegments,
    1,
    true,
  ).rotateZ(-Math.PI / 2);
  const flag = (geometry: BufferGeometry, value: number) => {
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('aBand', new Float32BufferAttribute(new Array(count).fill(value), 1));
    return geometry;
  };
  return merge([flag(ring, 0), flag(band, 1)]);
}

export function discMaterial(colors: DiscColors, sun: Vector3): ShaderMaterial {
  const tint = (value: string) => ({ value: new Color(value) });
  return new ShaderMaterial({
    uniforms: {
      uDark: tint(colors.dark),
      uSheen: tint(colors.sheen),
      uTip: tint(colors.tip),
      uSunColor: tint(colors.sun),
      uSun: { value: sun },
      uBlur: { value: 0 },
      uSmear: { value: 0 },
      uSmearLength: { value: 0.1 },
      uBlade: { value: 0 },
      uGhost: { value: 0 },
      uSigma: { value: 1 },
      uPitch: { value: 0 },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
}
