import { BackSide, Mesh, SphereGeometry } from 'three';
import type { IUniform, Texture } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { LAYERS } from '../constants';
import { shaded } from './context';
import type { PartContext } from './context';
import { DISPLAY_GLSL, GRAIN_GLSL } from './glsl';
import { DUSK_GLSL } from './duskSky';

const SEGMENTS = { around: 32, down: 16 } as const;

const VERTEX = /* glsl */ `
varying vec3 vRay;
void main() {
  vRay = position;
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
}
`;

const FRAGMENT = /* glsl */ `
${DUSK_GLSL}
${DISPLAY_GLSL}
${GRAIN_GLSL}
uniform sampler3D uNoise;
uniform float uPresence;
uniform float uTime;
varying vec3 vRay;
float streaks(vec3 ray) {
  vec2 spot = ray.xz / (max(ray.y, 0.) + .09);
  vec3 at = vec3(spot * vec2(.05, .13), .3) + vec3(uTime * .0004, 0., 0.);
  vec4 wide = texture(uNoise, at);
  vec4 fine = texture(uNoise, at * vec3(3.1, 4.7, 1.) + wide.rgb * .2);
  float body = wide.r * .8 + wide.b * .35 + fine.r * .42 + fine.b * .2;
  return smoothstep(.86, 1.3, body) * smoothstep(.012, .05, ray.y) * smoothstep(.75, .2, ray.y);
}
void main() {
  vec3 ray = normalize(vRay);
  vec3 colour = skyAt(ray);
  float warm = smoothstep(-.2, 1., towardSunset(ray));
  float cloud = streaks(ray);
  vec3 below = mix(vec3(.055, .065, .115), vec3(.95, .30, .15), warm * exp(-max(ray.y, 0.) * 6.));
  colour = mix(colour, below, cloud * .62);
  float disc = smoothstep(.0125, .0105, distance(ray, SUNSET));
  colour = mix(colour, vec3(4.6, 2.1, .7), disc * smoothstep(-.002, .004, ray.y));
  colour = mix(farSea(ray), colour, smoothstep(-.004, .0015, ray.y));
  gl_FragColor = vec4(developed(colour), uPresence);
  #include <colorspace_fragment>
  gl_FragColor.rgb = undithered(gl_FragColor.rgb);
}
`;

export function buildDome(context: PartContext, noise: Texture, presence: IUniform<number>): Mesh {
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uNoise: { value: noise }, uPresence: presence },
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: BackSide,
      transparent: true,
      depthWrite: false,
    },
  );
  const geometry = new SphereGeometry(1, SEGMENTS.around, SEGMENTS.down);
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.name = 'dome';
  mesh.renderOrder = LAYERS.dome;
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  mesh.onBeforeRender = context.screen.measure;
  return mesh;
}
