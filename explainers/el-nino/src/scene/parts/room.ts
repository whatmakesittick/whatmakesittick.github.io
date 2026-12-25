import { BackSide, Color, Mesh, SphereGeometry, Vector3 } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { glslFloat } from '@core/scene/shaderPatch';
import { SLAB } from '../../model/layout';
import { SEA } from '../../theme';
import { LAYERS } from '../constants';
import { shaded } from './context';
import type { PartContext } from './context';
import { NOISE_GLSL } from './fields';

const RADIUS = 300;
const SEGMENTS = 24;
const GLOW_AT = [0.5, 0.6, -14] as const;

const FLOOR_Y = SLAB.floor - 1.1;

const middle = (from: number, to: number) => glslFloat((from + to) / 2, 2);
const half = (from: number, to: number) => glslFloat((to - from) / 2, 2);

const VERTEX = /* glsl */ `
varying vec3 vRay;
void main() {
  vRay = position;
  gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.);
}
`;

const FRAGMENT = /* glsl */ `
${NOISE_GLSL}
uniform float uTime;
uniform vec3 uRoom;
uniform vec3 uGlow;
uniform vec3 uAt;
varying vec3 vRay;
const float FLOOR = ${glslFloat(FLOOR_Y, 2)};
const vec2 SLAB_AT = vec2(${middle(SLAB.west, SLAB.east)}, ${middle(SLAB.north, SLAB.south)});
const vec2 SLAB_HALF = vec2(${half(SLAB.west, SLAB.east)}, ${half(SLAB.north, SLAB.south)});
void main() {
  vec3 ray = normalize(vRay);
  vec3 toward = normalize(uAt - cameraPosition);
  vec3 side = normalize(cross(toward, vec3(0., 1., 0.)));
  vec3 up = cross(side, toward);
  vec2 off = vec2(dot(ray, side), dot(ray, up)) / vec2(.52, .3);
  float glow = exp(-dot(off, off) * 1.1) * step(0., dot(ray, toward));
  float wide = exp(-dot(off, off) * .22) * step(0., dot(ray, toward));
  float haze = noise2(ray.xz * 3.1 + ray.y * 2.3 + uTime * .012) * noise2(ray.xy * 5.7 - uTime * .009);
  vec3 colour = uRoom * (.62 + .45 * wide) + uGlow * glow * (.5 + .6 * haze);
  float down = max(-ray.y, .0001);
  float near = smoothstep(.02, .22, down);
  vec2 spot = (cameraPosition + ray * (cameraPosition.y - FLOOR) / down).xz;
  vec2 past = max(abs(spot - SLAB_AT) - SLAB_HALF, 0.);
  float gap = length(past);
  colour += uGlow * near * .5 * exp(-gap * gap / 90.);
  colour *= 1. - .62 * near * exp(-gap * gap / 7.);
  gl_FragColor = vec4(dimmed(max(colour, 0.)), 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (grainAt(gl_FragCoord.xy) - .5) / 255.;
}
`;

export function buildRoom(context: PartContext): Mesh {
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    {
      uRoom: { value: new Color(SEA.room) },
      uGlow: { value: new Color(SEA.roomGlow) },
      uAt: { value: new Vector3(...GLOW_AT) },
    },
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: BackSide,
      depthWrite: false,
      depthTest: false,
    },
  );
  const mesh = new Mesh(
    context.tracker.track(new SphereGeometry(RADIUS, SEGMENTS, SEGMENTS)),
    material,
  );
  mesh.name = 'room';
  mesh.renderOrder = LAYERS.room;
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  mesh.onBeforeRender = (renderer, _scene, camera) => context.fields.measure(renderer, camera);
  return mesh;
}
