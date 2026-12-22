import { BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { Camera, Scene } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { PartContext } from '../context';
import { WATER_LIGHT_GLSL } from './waterLight';
import type { WaterLight } from './waterLight';

const RADIUS_M = 400;
const WIDTH_SEGMENTS = 32;
const HEIGHT_SEGMENTS = 20;
const BACKDROP_ORDER = -10;

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 world = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  gl_Position.z = gl_Position.w;
}
`;

const FRAGMENT = /* glsl */ `
${WATER_LIGHT_GLSL}
uniform vec3 uFocus;
uniform float uGlow;
varying vec3 vDir;

const float GLOW_RADIUS_M = 9.0;

vec3 focusGlow(vec3 dir) {
  vec3 toFocus = uFocus - cameraPosition;
  float reach = max(length(toFocus), 1.0);
  float spread = GLOW_RADIUS_M / reach;
  float off = 1.0 - dot(dir, toFocus / reach);
  return uLampColor * uGlow * exp(-2.0 * off / (spread * spread));
}

vec3 underwater(vec3 dir) {
  vec3 color = waterColor(dir);
  float sun = max(dot(dir, uSunDir), 0.0);
  color += uSunColor * (pow(sun, 24.0) * 0.5 + pow(sun, 4.0) * 0.1) * uShafts;
  return color + uSunColor * shaftPattern(dir) * uShafts * 0.45;
}

const float CLOUD_SCALE = 1.6;
const float CLOUD_TOP = 0.22;
const vec3 CLOUD_SHADE = vec3(0.72, 0.76, 0.82);

float cloudHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float cloudNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = cloudHash(i);
  float b = cloudHash(i + vec2(1.0, 0.0));
  float c = cloudHash(i + vec2(0.0, 1.0));
  float d = cloudHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec3 withClouds(vec3 sky, vec3 dir) {
  vec2 p = dir.xz / (dir.y + 0.12) * CLOUD_SCALE;
  float puff = cloudNoise(p) * 0.65 + cloudNoise(p * 2.7 + 4.0) * 0.35;
  float band = smoothstep(0.004, 0.03, dir.y) * (1.0 - smoothstep(CLOUD_TOP * 0.4, CLOUD_TOP, dir.y));
  float cover = smoothstep(0.48, 0.72, puff) * band;
  float sunSide = 0.5 + 0.5 * dot(normalize(dir.xz + 1e-4), normalize(uSunAir.xz));
  vec3 tone = mix(uSkyHaze * CLOUD_SHADE, uSkyWarm * 1.08, 0.25 + 0.6 * sunSide * smoothstep(0.5, 0.9, puff));
  return mix(sky, tone, cover * 0.9);
}

void main() {
  vec3 dir = normalize(vDir);
  vec3 color = underwater(dir) + focusGlow(dir) * (1.0 - uAbove);
  #ifdef SKY
  vec3 deep = waterColor(refract(dir, vec3(0.0, 1.0, 0.0), 0.75)) * 0.7;
  vec3 sky = dir.y > 0.0 ? withClouds(skyColor(dir), dir) : mix(uSkyHaze, deep, smoothstep(0.0, -0.06, dir.y));
  color = mix(color, sky, uAbove);
  #endif
  gl_FragColor = vec4(color * vignetteAt(dir), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export class SeaBackdrop {
  readonly mesh: Mesh;
  private readonly focus = new Vector3();
  private readonly glow = { value: 0 };
  private readonly underwater: ShaderMaterial;
  private readonly withSky: ShaderMaterial;

  constructor(
    context: PartContext,
    light: WaterLight,
    onCamera: (camera: Camera, scene: Scene) => void,
  ) {
    const variant = (defines: Record<string, string>) =>
      registered(
        context,
        UNDIMMED_GROUP,
        new ShaderMaterial({
          uniforms: { ...light.uniforms, uFocus: { value: this.focus }, uGlow: this.glow },
          defines,
          vertexShader: VERTEX,
          fragmentShader: FRAGMENT,
          side: BackSide,
          depthWrite: false,
        }),
      );
    this.underwater = variant({});
    this.withSky = variant({ SKY: '' });
    const geometry = context.tracker.track(
      new SphereGeometry(RADIUS_M, WIDTH_SEGMENTS, HEIGHT_SEGMENTS),
    );
    this.mesh = new Mesh(geometry, this.underwater);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = BACKDROP_ORDER;
    this.mesh.onBeforeRender = (_renderer, scene: Scene, camera: Camera) => {
      this.mesh.position.copy(camera.position);
      this.mesh.updateMatrixWorld();
      onCamera(camera, scene);
    };
  }

  showSky(visible: boolean): void {
    this.mesh.material = visible ? this.withSky : this.underwater;
  }

  aimGlow(focus: Vector3, strength: number): void {
    this.focus.copy(focus);
    this.glow.value = strength;
  }
}
