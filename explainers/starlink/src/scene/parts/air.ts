import { AdditiveBlending, BackSide, Mesh, SphereGeometry } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { EARTH_RADIUS } from '../../model/scale';
import { LAYERS } from '../constants';
import { shaded } from './context';
import type { PartContext } from './context';
import { DISPLAY_GLSL, EARTH_GLSL, GRAIN_GLSL } from './glsl';

const REACH = 3.2;
const SEGMENTS = { around: 96, down: 64 } as const;

const VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${EARTH_GLSL}
${DISPLAY_GLSL}
${GRAIN_GLSL}
uniform float uPixel;
varying vec3 vWorld;
void main() {
  vec3 ray = normalize(vWorld - cameraPosition);
  vec3 eye = cameraPosition - uMiddle;
  float along = -dot(eye, ray);
  vec3 nearest = eye + ray * along;
  float height = max(length(nearest) - RADIUS, 0.);
  vec3 n = normalize(nearest);
  float pixel = uPixel * along;
  float km = height * 100.;
  float fall = max(AIR_KM, pixel * 90.);
  vec3 colour = airGlow(exp(-km / fall) * step(0., along), n, ray, km + 5., 1.);
  float halo = exp(-height / max(.32, pixel * 5.));
  colour += airGlow(.035 * halo, n, ray, 14., 1.) * step(0., along);
  gl_FragColor = vec4(developed(colour), 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb = max(undithered(gl_FragColor.rgb), 0.);
}
`;

export function buildAir(context: PartContext): Mesh {
  const geometry = new SphereGeometry(EARTH_RADIUS + REACH, SEGMENTS.around, SEGMENTS.down);
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    {},
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: BackSide,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    },
  );
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.name = 'air';
  mesh.renderOrder = LAYERS.air;
  mesh.raycast = () => undefined;
  return mesh;
}
