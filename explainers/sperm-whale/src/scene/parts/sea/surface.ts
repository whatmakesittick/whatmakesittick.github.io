import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';
import type { Camera } from 'three';
import { FULL_TURN } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { PartContext } from '../context';
import { WATER_LIGHT_GLSL } from './waterLight';
import type { WaterLight } from './waterLight';

const GRID = { rings: 48, segments: 72, radiusM: 3000, power: 2.6 } as const;
const SURFACE_ORDER = 8;
const HIDDEN_BELOW_M = 220;
const AXES = 3;

const PATCH_GLSL = /* glsl */ `
float rippleHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float patchNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = rippleHash(i);
  float b = rippleHash(i + vec2(1.0, 0.0));
  float c = rippleHash(i + vec2(0.0, 1.0));
  float d = rippleHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`;

const VERTEX = /* glsl */ `
${WATER_LIGHT_GLSL}
${PATCH_GLSL}
varying vec3 vWorld;
varying float vRough;
varying float vNear;
varying vec2 vSwellSlope;
const float SWELL_FADE_NEAR = 250.0;
const float SWELL_FADE_FAR = 900.0;
const float PATCH_SCALE = 0.035;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  float reach = length(world.xz - cameraPosition.xz);
  vNear = 1.0 - smoothstep(SWELL_FADE_NEAR, SWELL_FADE_FAR, reach);
  vec3 swell = seaSwell(world.xz) * vNear;
  world.y += swell.x;
  vSwellSlope = swell.yz;
  float rough = patchNoise(world.xz * PATCH_SCALE + uSeaTime * 0.02) * 0.65 + patchNoise(world.xz * PATCH_SCALE * 1.7) * 0.35;
  vRough = smoothstep(0.25, 0.75, rough);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${WATER_LIGHT_GLSL}
${PATCH_GLSL}
varying vec3 vWorld;
varying float vRough;
varying float vNear;
varying vec2 vSwellSlope;

const float CLEAR_ALPHA = 0.06;
const float OPAQUE_FROM_M = 25.0;
const float OPAQUE_AT_M = 220.0;
const float REFLECT_GAIN = 0.8;
const float WINDOW_GAIN = 1.55;
const float MIRROR_GAIN = 0.6;
const float SPOT_GAIN = 2.0;
const float RIPPLE_STEEPNESS = 0.13;
const float WATERLINE_CLEAR_M = 0.05;
const float WATERLINE_OPAQUE_M = 0.4;
const float WINDOW_FOG = 0.45;
const float SWELL_RELIEF = 3.0;
const float GLITTER_TILT = 4.0;

vec2 rippleGradient(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 du = 6.0 * f * (1.0 - f);
  float a = rippleHash(i);
  float b = rippleHash(i + vec2(1.0, 0.0));
  float c = rippleHash(i + vec2(0.0, 1.0));
  float d = rippleHash(i + vec2(1.0, 1.0));
  float k = a - b - c + d;
  return du * vec2(b - a + k * u.y, c - a + k * u.x);
}

vec2 rippleSlope(vec2 xz, float footprint) {
  vec2 slope = vec2(0.0);
  float scale = 0.8;
  for (int k = 0; k < 3; k++) {
    float turn = float(k) * 2.1;
    vec2 drift = vec2(cos(turn), sin(turn)) * uSeaTime * (0.5 + 0.35 * float(k));
    float fade = 1.0 - smoothstep(0.12 / scale, 0.5 / scale, footprint);
    slope += rippleGradient(xz * scale + drift + float(k) * 7.3) * RIPPLE_STEEPNESS * fade;
    scale *= 2.3;
  }
  return slope;
}

vec2 surfaceSlope() {
  float footprint = length(fwidth(vWorld.xz));
  float air = step(vWorld.y, cameraPosition.y);
  float patches = mix(1.0, mix(0.35, 1.4, vRough), air);
  return vSwellSlope * mix(1.0, SWELL_RELIEF, air) + rippleSlope(vWorld.xz, footprint) * patches;
}

vec4 fromAbove(vec3 n, vec2 slope) {
  vec3 view = normalize(cameraPosition - vWorld);
  float facing = max(dot(n, view), 0.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  vec3 bounce = reflect(-view, n);
  bounce.y = abs(bounce.y);
  vec3 body = uWaterDown * 0.5 + uWaterSide * 0.1 * max(dot(n, uSunAir), 0.0);
  float glint = max(dot(bounce, uSunAir), 0.0);
  vec3 facet = normalize(vec3(-slope.x * GLITTER_TILT, 1.0, -slope.y * GLITTER_TILT));
  float glitter = max(dot(reflect(-view, facet), uSunAir), 0.0);
  float sparkle = pow(glint, 1800.0) * 26.0 + pow(glint, 160.0) * 0.4 + pow(glitter, 700.0) * 9.0;
  float reach = length(vWorld - cameraPosition);
  float alpha = max(max(fresnel, CLEAR_ALPHA), smoothstep(OPAQUE_FROM_M, OPAQUE_AT_M, reach));
  vec3 color = (skyColor(bounce) * REFLECT_GAIN * fresnel + body * (alpha - fresnel)) / alpha;
  color += uSunColor * sparkle / max(alpha, 0.2);
  alpha = clamp(alpha + sparkle, 0.0, 1.0);
  return vec4(color, alpha * smoothstep(WATERLINE_CLEAR_M, WATERLINE_OPAQUE_M, uCameraLift));
}

vec4 fromBelow(vec3 n) {
  vec3 ray = normalize(vWorld - cameraPosition);
  vec3 exit = refract(ray, -n, 1.333);
  float sine = length(cross(ray, n));
  float transmit = (1.0 - smoothstep(0.55, 0.8, sine)) * step(0.001, dot(exit, exit));
  vec3 sky = skyBase(normalize(exit + vec3(0.0, 1e-3, 0.0))) * WINDOW_GAIN;
  sky *= 0.82 + 0.3 * causticAt(vWorld.xz * 0.45);
  sky += uSunColor * pow(max(dot(exit, uSunAir), 0.0), 160.0) * SPOT_GAIN;
  vec3 mirror = waterColor(reflect(ray, -n)) * MIRROR_GAIN;
  float graze = mix(1.0, smoothstep(0.02, 0.25, vWorld.y - cameraPosition.y), smoothstep(-0.6, -0.2, uCameraLift));
  return vec4(mix(mirror, sky * uSurface, transmit), (1.0 - uAbove) * graze);
}

void main() {
  vec2 slope = surfaceSlope();
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec4 color = cameraPosition.y > vWorld.y ? fromAbove(n, slope) : fromBelow(n);
  float thickness = cameraPosition.y > vWorld.y ? 1.0 : WINDOW_FOG;
  gl_FragColor = vec4(throughWaterSoft(color.rgb, vWorld, thickness, vWorld.y, 0.0), color.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function ringRadius(ring: number): number {
  return GRID.radiusM * Math.pow(ring / GRID.rings, GRID.power);
}

function polarGrid(): BufferGeometry {
  const positions = new Float32Array((GRID.rings * GRID.segments + 1) * AXES);
  for (let ring = 1; ring <= GRID.rings; ring++) {
    const radius = ringRadius(ring);
    for (let seg = 0; seg < GRID.segments; seg++) {
      const angle = (seg / GRID.segments) * FULL_TURN;
      const offset = (1 + (ring - 1) * GRID.segments + seg) * AXES;
      positions[offset] = Math.cos(angle) * radius;
      positions[offset + 2] = Math.sin(angle) * radius;
    }
  }
  const vertex = (ring: number, seg: number) =>
    ring === 0 ? 0 : 1 + (ring - 1) * GRID.segments + (seg % GRID.segments);
  const indices: number[] = [];
  for (let ring = 0; ring < GRID.rings; ring++) {
    for (let seg = 0; seg < GRID.segments; seg++) {
      const [a, b] = [vertex(ring, seg), vertex(ring, seg + 1)];
      const [c, d] = [vertex(ring + 1, seg), vertex(ring + 1, seg + 1)];
      if (ring > 0) indices.push(a, d, b);
      indices.push(a, c, d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, AXES));
  geometry.setIndex(indices);
  return geometry;
}

export class SeaSurface {
  readonly mesh: Mesh;

  constructor(context: PartContext, light: WaterLight) {
    const material = registered(
      context,
      UNDIMMED_GROUP,
      new ShaderMaterial({
        uniforms: { ...light.uniforms },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: DoubleSide,
        transparent: true,
      }),
    );
    this.mesh = new Mesh(context.tracker.track(polarGrid()), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = SURFACE_ORDER;
    this.mesh.onBeforeRender = (_renderer, _scene, camera: Camera) => {
      this.mesh.position.set(camera.position.x, 0, camera.position.z);
      this.mesh.updateMatrixWorld();
    };
  }

  follow(camera: Camera): void {
    this.mesh.visible = camera.position.y > -HIDDEN_BELOW_M;
  }
}
