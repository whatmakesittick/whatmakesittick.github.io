import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { glslFloat } from '@core/scene/shaderPatch';
import { SUN, THEME, sunDirection } from '../../../theme';
import { owned } from '../context';
import type { PartContext } from '../context';

const DOME = { width: 32, height: 16, order: -1000 } as const;

const LOOK = {
  earth: 6371000,
  air: 8000,
  deep: 0.32,
  steep: 5.5,
  steepHigh: 12,
  away: 0.4,
  awayPower: 1.6,
  warm: 0.55,
  warmPower: 3,
  warmReach: 5,
  hazeBand: 0.035,
  hazeHigh: 0.25,
  glowWide: 6,
  glowWideShare: 0.22,
  glowTight: 180,
  glowTightShare: 0.7,
  sunEdge: 0.99993,
  sunCore: 0.99997,
  horizon: 0.004,
} as const;

const f = (value: number) => glslFloat(value, 5);

const VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uHaze;
uniform vec3 uTint;
uniform vec3 uSun;
varying vec3 vDirection;

void main() {
  vec3 d = normalize(vDirection);
  float height = max(cameraPosition.y, 0.0);
  float thin = exp(-height / ${f(LOOK.air)});
  float up = d.y + sqrt(height * (2.0 * ${f(LOOK.earth)} + height)) / (${f(LOOK.earth)} + height);
  float lift = max(up, 0.0);
  vec3 zenith = mix(uZenith * ${f(LOOK.deep)}, uZenith, thin);
  float sunward = dot(normalize(d.xz + 1e-5), normalize(uSun.xz)) * 0.5 + 0.5;
  vec3 horizon = mix(mix(uHaze, uZenith, ${f(LOOK.away)}), uHorizon, pow(sunward, ${f(LOOK.awayPower)}));
  vec3 sky = mix(horizon, zenith, 1.0 - exp(-lift * mix(${f(LOOK.steepHigh)}, ${f(LOOK.steep)}, thin)));
  sky = mix(sky, uTint, pow(sunward, ${f(LOOK.warmPower)}) * exp(-lift * ${f(LOOK.warmReach)}) * ${f(LOOK.warm)});
  sky = mix(sky, uHaze, exp(-lift / (${f(LOOK.hazeBand)} * mix(${f(LOOK.hazeHigh)}, 1.0, thin))));
  float toward = max(dot(d, uSun), 0.0);
  sky += uTint * (pow(toward, ${f(LOOK.glowWide)}) * ${f(LOOK.glowWideShare)} + pow(toward, ${f(LOOK.glowTight)}) * ${f(LOOK.glowTightShare)});
  sky = mix(sky, vec3(1.0), smoothstep(${f(LOOK.sunEdge)}, ${f(LOOK.sunCore)}, toward));
  gl_FragColor = vec4(mix(uHaze, sky, smoothstep(-${f(LOOK.horizon)}, ${f(LOOK.horizon)}, up)), 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
}
`;

export function skyDome(context: PartContext): Mesh {
  const material = new ShaderMaterial({
    uniforms: {
      uZenith: { value: new Color(THEME.skyZenith) },
      uHorizon: { value: new Color(THEME.skyHorizon) },
      uHaze: { value: new Color(THEME.haze) },
      uTint: { value: new Color(THEME.sun) },
      uSun: { value: new Vector3(...sunDirection(SUN)).normalize() },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: BackSide,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const geometry = context.tracker.track(new SphereGeometry(1, DOME.width, DOME.height));
  const dome = new Mesh(geometry, owned(context, 'site', material));
  dome.name = 'sky';
  dome.frustumCulled = false;
  dome.renderOrder = DOME.order;
  return dome;
}
