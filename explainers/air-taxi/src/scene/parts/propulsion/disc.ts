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
  readonly lift: number;
  readonly ring: number;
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

const glsl = (value: number) => value.toFixed(3);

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
uniform float uSigma;
uniform float uPitch;
uniform float uLift;
uniform float uRing;
varying vec3 vWorld;
varying vec3 vAxis;
varying vec3 vTangent;
varying vec2 vPlane;
varying float vBand;
varying float vHeight;
varying vec3 vRadial;
const float TAU = 6.2831853;
const float RADIUS = ${glsl(PROPELLER_RADIUS_M)};
const float ROOT = ${glsl(BLADE.cuffTo)};
const float WIDEST = ${glsl(BLADE.widest)};
const float ROUND_FROM = ${glsl(BLADE.roundFrom)};
const float BLADES = ${BLADE_COUNT.toFixed(1)};
const float HALF_BAND = ${glsl(ROTOR.bandHeight / 2)};
float chordAt(float r) {
  float c = mix(${glsl(BLADE.rootChord)}, ${glsl(BLADE.widestChord)}, smoothstep(ROOT, WIDEST, r));
  c = mix(c, ${glsl(BLADE.tipChord)}, pow(clamp((r - WIDEST) / (ROUND_FROM - WIDEST), 0.0, 1.0), 1.15));
  float round = clamp((r - ROUND_FROM) / (RADIUS - ROUND_FROM), 0.0, 1.0);
  return c * sqrt(1.0 - round * round);
}
void main() {
  float r = length(vPlane);
  float span = clamp((r - ROOT) / (RADIUS - ROOT), 0.0, 1.0);
  float psi = atan(vPlane.y, vPlane.x);
  vec3 view = normalize(cameraPosition - vWorld);
  float facing = abs(dot(vAxis, view));
  vec3 tangent = normalize(vTangent) * uSigma;
  float pitch = uPitch + mix(0.27, -0.12, span);
  float period = TAU / BLADES;
  float width = chordAt(r) * abs(cos(pitch)) / max(r, 0.1);
  float behind = mod(uSigma * (uBlade - psi) + width * ${glsl(BLADE.pitchAxis)} - ${glsl(BLADE.sweep)} * span * span / max(r, 0.1), period);
  float body = 1.0 - smoothstep(width * 0.75, width * 1.1, behind);
  float tail = exp(-max(behind - width, 0.0) / uSmearLength) * (1.0 - smoothstep(period - 0.15, period, behind)) * (1.0 - body);
  float root = 1.0 - smoothstep(0.0, 0.8, span);
  float rings = 1.0 + 0.12 * uBlur * (sin(r * 23.0) * 0.5 + sin(r * 53.0 + 1.7) * 0.3 + sin(r * 9.0 + 0.4) * 0.2);
  float rim = 1.0 - smoothstep(RADIUS - 0.05, RADIUS, r);
  float tipRing = smoothstep(RADIUS - 0.12, RADIUS - 0.06, r) * (1.0 - smoothstep(RADIUS - 0.03, RADIUS, r));
  float density = uBlur * (0.15 + 0.12 * root + 0.48 * body + 0.22 * tail) + uSmear * 0.4 * tail;
  float graze = 1.0 / max(facing, 0.12);
  float alpha = (1.0 - pow(1.0 - clamp(density * rings, 0.0, 0.9), min(graze, 4.0))) * rim;
  vec3 sunInPlane = uSun - dot(uSun, vAxis) * vAxis;
  float toSun = dot(normalize(vRadial), sunInPlane / max(length(sunInPlane), 0.001));
  float lit = mix(0.1, 1.0, smoothstep(-0.2, 0.9, toSun));
  vec3 bladeNormal = normalize(cos(pitch) * vAxis - sin(pitch) * tangent);
  vec3 halfway = normalize(uSun + view);
  float glint = pow(abs(dot(bladeNormal, halfway)), 18.0) * smoothstep(0.0, 0.08, uSun.y + 0.05);
  vec3 color = mix(uDark, uSheen, uLift + 0.22 * pow(1.0 - facing, 2.0));
  color = mix(color, uTip, tipRing * (0.35 + 0.4 * lit) * uBlur);
  alpha += tipRing * uRing * uBlur * rim;
  float bright = glint * (uBlur * (0.25 + body) + uSmear * tail) * (0.2 + 0.4 * span) * lit;
  if (vBand > 0.5) {
    float edge = 1.0 - smoothstep(0.0, HALF_BAND, abs(vHeight));
    alpha = (uBlur * 0.6 + uSmear * 0.15) * edge * pow(1.0 - facing, 4.0);
    bright = glint * uBlur * 0.15 * edge * lit;
  }
  color += uSunColor * bright;
  float shown = clamp(alpha + bright * 0.6, 0.0, 0.9);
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
      uSigma: { value: 1 },
      uPitch: { value: 0 },
      uLift: { value: colors.lift },
      uRing: { value: colors.ring },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
}
