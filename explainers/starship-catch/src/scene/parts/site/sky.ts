import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { Scene } from 'three';
import { registered } from '@core/scene/meshes';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import { glslFloat } from '@core/scene/shaderPatch';
import { SITE } from '../../../model/layout';
import { SUN, THEME, sunDirection } from '../../../theme';
import { FOG } from '../../sceneOptions';
import type { PartContext } from '../context';
import { SEA_HAZE, seaHaze } from './ground';

const DOME = { width: 32, height: 16, order: -1000 } as const;

const AIR = {
  earth: 6371000,
  scale: 8000,
  horizon: 0.004,
  sunEdge: 0.99993,
  sunCore: 0.99997,
} as const;

interface SkyLook {
  readonly rose: string;
  readonly roseShare: number;
  readonly roseHeight: number;
  readonly belt: number;
  readonly sunward: number;
  readonly gold: number;
  readonly deep: number;
  readonly steep: number;
  readonly steepHigh: number;
  readonly band: number;
  readonly bandHigh: number;
  readonly bandWhite: number;
  readonly below: number;
  readonly limb: number;
  readonly glowWide: number;
  readonly glowWideShare: number;
  readonly glowTight: number;
  readonly glowTightShare: number;
}

const LOOKS: Readonly<Record<Scheme, SkyLook>> = {
  dark: {
    rose: '#d9837f',
    roseShare: 0.5,
    roseHeight: 0.06,
    belt: 0.15,
    sunward: 2.2,
    gold: 0.9,
    deep: 0.1,
    steep: 8,
    steepHigh: 26,
    band: 0.02,
    bandHigh: 0.3,
    bandWhite: 0.35,
    below: 0.25,
    limb: 1.5,
    glowWide: 9,
    glowWideShare: 0.32,
    glowTight: 220,
    glowTightShare: 0.8,
  },
  light: {
    rose: '#f4ecea',
    roseShare: 0,
    roseHeight: 0.06,
    belt: 0,
    sunward: 1.6,
    gold: 1,
    deep: 0.14,
    steep: 6,
    steepHigh: 22,
    band: 0.025,
    bandHigh: 0.3,
    bandWhite: 0.45,
    below: 0.25,
    limb: 1.25,
    glowWide: 6,
    glowWideShare: 0.16,
    glowTight: 300,
    glowTightShare: 0.5,
  },
};

const THIN_FOG = 5000;

const f = (value: number) => glslFloat(value, 5);

function thinFog(fog: Scene['fog'], height: number): void {
  if (fog && 'far' in fog) fog.far = FOG.far * (1 + Math.max(height, 0) / THIN_FOG);
}

const VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
}
`;

function fragment(look: SkyLook): string {
  return /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uHaze;
uniform vec3 uSeaHaze;
uniform vec3 uTint;
uniform vec3 uRose;
uniform vec3 uSun;
varying vec3 vDirection;

void main() {
  vec3 d = normalize(vDirection);
  float height = max(cameraPosition.y, 0.0);
  float thin = exp(-height / ${f(AIR.scale)});
  float dip = sqrt(height * (2.0 * ${f(AIR.earth)} + height)) / (${f(AIR.earth)} + height);
  float up = d.y + dip;
  float lift = max(up, 0.0);
  float sunward = pow(max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz)) * 0.5 + 0.5, 0.0), ${f(look.sunward)});
  float toward = max(dot(d, uSun), 0.0);
  vec3 zenith = mix(uZenith * ${f(look.deep)}, uZenith, thin);
  vec3 horizon = mix(uHorizon, uTint * ${f(look.gold)}, sunward);
  vec3 rosy = mix(horizon, uRose, ${f(look.roseShare)} * mix(${f(look.belt)}, 1.0, sunward) * thin);
  vec3 sky = mix(horizon, rosy, smoothstep(0.0, ${f(look.roseHeight)}, lift));
  sky = mix(sky, zenith, 1.0 - exp(-lift * mix(${f(look.steepHigh)}, ${f(look.steep)}, thin)));
  vec3 band = mix(uHaze, mix(uTint, vec3(1.0), ${f(look.bandWhite)}), sunward) * mix(${f(look.limb)}, 1.0, thin);
  sky = mix(sky, band, exp(-lift / (${f(look.band)} * mix(${f(look.bandHigh)}, 1.0, thin))));
  sky += uTint * (pow(toward, ${f(look.glowWide)}) * ${f(look.glowWideShare)} + pow(toward, ${f(look.glowTight)}) * ${f(look.glowTightShare)});
  sky = mix(sky, vec3(1.0), smoothstep(${f(AIR.sunEdge)}, ${f(AIR.sunCore)}, toward));
  float gap = max(height / ${f(SITE.groundRadius)} - dip, 1e-4);
  vec3 deep = mix(uHaze, uSeaHaze, smoothstep(${f(SEA_HAZE.high[0])}, ${f(SEA_HAZE.high[1])}, height));
  vec3 below = mix(deep, band, exp(min(up, 0.0) / (gap * ${f(look.below)})));
  gl_FragColor = vec4(mix(below, sky, smoothstep(-${f(AIR.horizon)}, ${f(AIR.horizon)}, up)), 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
}
`;
}

export function skyDome(context: PartContext): Mesh {
  const look = LOOKS[activeScheme()];
  const material = new ShaderMaterial({
    uniforms: {
      uZenith: { value: new Color(THEME.skyZenith) },
      uHorizon: { value: new Color(THEME.skyHorizon) },
      uHaze: { value: new Color(THEME.haze) },
      uSeaHaze: { value: seaHaze() },
      uTint: { value: new Color(THEME.sun) },
      uRose: { value: new Color(look.rose) },
      uSun: { value: new Vector3(...sunDirection(SUN)).normalize() },
    },
    vertexShader: VERTEX,
    fragmentShader: fragment(look),
    side: BackSide,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const geometry = context.tracker.track(new SphereGeometry(1, DOME.width, DOME.height));
  const dome = new Mesh(geometry, registered(context, 'site', material));
  dome.name = 'sky';
  dome.frustumCulled = false;
  dome.renderOrder = DOME.order;
  dome.onBeforeRender = (_renderer, scene, camera) => thinFog(scene.fog, camera.position.y);
  return dome;
}
