import { Color, DoubleSide, ShaderMaterial } from 'three';
import { PROP_RADIUS_M } from '../../../../model';
import { LOOK } from '../../../finishes';

export type DiscMaterial = ShaderMaterial & { color: Color };

export const HUB_SHARE = 0.08;
const DISC_OPACITY = 0.92;

const VERTEX = `
attribute vec4 spin;
varying vec2 vPlan;
varying vec4 vSpin;
void main() {
  vPlan = position.xz;
  vSpin = spin;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = `
uniform vec3 color;
uniform vec3 ringColor;
uniform vec3 ghostColor;
uniform float opacity;
uniform float radius;
uniform float hub;
uniform float forces;
uniform float streaks;
varying vec2 vPlan;
varying vec4 vSpin;
const float PI = 3.14159265;
void main() {
  float r = length(vPlan) / radius;
  float theta = atan(vPlan.y, vPlan.x);
  float density = vSpin.x;
  float edge = smoothstep(hub, hub + 0.06, r) * (1.0 - smoothstep(0.975, 1.0, r));
  float tip = exp(-pow((r - 0.9) / 0.07, 2.0));
  float streak = 1.0 + streaks * 0.25 * sin(r * 160.0 + 3.0 * sin(r * 27.0));
  float disc = (0.22 + 0.32 * r + 0.6 * tip) * streak;
  float ahead = mod(vSpin.z * (-vSpin.y - theta) + 0.5 * PI, PI) - 0.5 * PI;
  float width = clamp(mix(0.055, 0.02, smoothstep(0.25, 1.0, r)) / (r * radius), 0.07, 0.4);
  float ghost = (1.0 - smoothstep(0.0, 0.04, ahead)) * exp(min(ahead + width, 0.0) / 0.38);
  ghost *= smoothstep(hub, hub + 0.16, r) * (1.0 - smoothstep(0.9, 1.0, r)) * (1.1 - 0.4 * r);
  float ring = forces * vSpin.w * exp(-pow((r - 0.975) / 0.016, 2.0));
  float haze = edge * density * 0.34 * disc;
  float blade = edge * 0.5 * ghost;
  float alpha = haze + blade;
  vec3 rgb = mix(color, ghostColor, blade / max(alpha, 0.001));
  rgb = mix(rgb, ringColor, clamp(ring * 1.4, 0.0, 1.0));
  gl_FragColor = vec4(rgb, opacity * clamp(alpha + ring, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function discMaterial(): DiscMaterial {
  const color = new Color(LOOK.discTint);
  const material = new ShaderMaterial({
    uniforms: {
      color: { value: color },
      ringColor: { value: new Color(LOOK.tipRing) },
      ghostColor: { value: new Color(LOOK.ghostTint) },
      opacity: { value: DISC_OPACITY },
      radius: { value: PROP_RADIUS_M },
      hub: { value: HUB_SHARE },
      forces: { value: 0 },
      streaks: { value: 1 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    opacity: DISC_OPACITY,
    depthWrite: false,
    side: DoubleSide,
  });
  return Object.assign(material, { color });
}
