import { Color, ShaderMaterial } from 'three';
import { CUTAWAY } from './constants';

export const POWER_SLOTS = 8;

const vertexShader = /* glsl */ `
attribute float aArc;
attribute float aStation;
uniform float uPower[${POWER_SLOTS}];
varying float vArc;
varying float vPower;
varying vec3 vNormalW;
varying vec3 vWorld;
void main() {
  vArc = aArc;
  vPower = uPower[int(aStation + 0.5)];
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const fragmentShader = /* glsl */ `
uniform float uPhase;
uniform vec3 uGlow;
uniform vec3 uSheath;
varying float vArc;
varying float vPower;
varying vec3 vNormalW;
varying vec3 vWorld;
const float TAU = 6.2831853;
void main() {
  float wave = 0.5 + 0.5 * cos(TAU * (vArc - uPhase * ${CUTAWAY.pulseSpeed.toFixed(2)}) / ${CUTAWAY.pulseSpacing.toFixed(2)});
  float pulse = pow(wave, 6.0);
  float facing = abs(dot(normalize(vNormalW), normalize(cameraPosition - vWorld)));
  float glow = ${CUTAWAY.idleGlow.toFixed(2)} + vPower * (0.5 + ${CUTAWAY.glow.toFixed(2)} * pulse);
  vec3 color = uSheath * (0.5 + 0.5 * facing) + uGlow * glow * (0.55 + 0.45 * facing);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

export function cableMaterial(glow: string): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uPower: { value: new Array<number>(POWER_SLOTS).fill(0) },
      uPhase: { value: 0 },
      uGlow: { value: new Color(glow) },
      uSheath: { value: new Color('#2a2c30') },
    },
    vertexShader,
    fragmentShader,
  });
}
