import { Mesh } from 'three';
import type { IUniform, Texture } from 'three';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import { LAYERS } from '../constants';
import { seaGrid } from '../geometry/seaGrid';
import { shaded } from './context';
import type { PartContext } from './context';
import { DISPLAY_GLSL, GRAIN_GLSL } from './glsl';
import { DUSK_GLSL } from './duskSky';

const GRID = { full: { rings: 130, sectors: 200 }, software: { rings: 65, sectors: 100 } } as const;

const SWELL_GLSL = /* glsl */ `
const vec4 SWELL[5] = vec4[5](
  vec4(.86, .51, 118., 1.05), vec4(.99, -.12, 71., .62), vec4(.55, .83, 43., .34),
  vec4(.93, -.36, 27., .2), vec4(.31, .95, 17.5, .12));
vec3 swellAt(vec2 spot, float calm) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < 5; i++) {
    float wave = 6.2831853 / SWELL[i].z;
    float phase = dot(SWELL[i].xy, spot) * wave - uTime * sqrt(49. * wave) + float(i) * 1.7;
    float rise = SWELL[i].w * calm;
    sum.x += rise * sin(phase);
    sum.yz += SWELL[i].xy * (rise * wave * cos(phase));
  }
  return sum;
}
`;

const VERTEX = /* glsl */ `
uniform float uTime;
${SWELL_GLSL}
varying vec3 vSpot;
void main() {
  float reach = length(position.xz);
  vec3 swell = swellAt(position.xz, 1. - smoothstep(300., 900., reach));
  vSpot = position + vec3(0., swell.x, 0.);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vSpot, 1.);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uTile;
uniform float uTime;
uniform float uPresence;
varying vec3 vSpot;
${SWELL_GLSL}
${DUSK_GLSL}
${DISPLAY_GLSL}
${GRAIN_GLSL}
vec3 tileAt(vec2 spot, float size, float turn, vec2 drift) {
  vec2 way = vec2(cos(turn), sin(turn));
  mat2 rotate = mat2(way.x, -way.y, way.y, way.x);
  vec3 read = texture2D(uTile, (rotate * spot + drift * uTime) / size).xyz * 2. - 1.;
  return vec3(read.xy * rotate, read.z);
}
void main() {
  vec3 toEye = cameraPosition - vSpot;
  float away = length(toEye);
  vec3 view = toEye / away;
  vec3 swell = swellAt(vSpot.xz, 1. - smoothstep(300., 900., length(vSpot.xz)));
  vec3 big = tileAt(vSpot.xz, 160., 0., vec2(5.2, 1.4));
  vec3 middle = tileAt(vSpot.xz, 47., .9, vec2(3.3, -1.1));
  vec3 small = tileAt(vSpot.xz, 13.3, -.55, vec2(1.9, 1.2));
  float near = smoothstep(420., 20., away);
  float close = smoothstep(110., 8., away);
  float gusts = .75 + .5 * tileAt(vSpot.xz, 900., .3, vec2(9., 2.)).z;
  vec2 slope = swell.yz + (big.xy * .30 + middle.xy * .26 * mix(.55, 1., near) + small.xy * .17 * close) * gusts;
  vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
  float rough = mix(.17, .02, near);

  float facing = max(dot(n, view), 0.02);
  float fresnel = .02 + .98 * pow(1. - facing, 5.);
  fresnel *= mix(.62, 1., near);
  vec3 ray = reflect(-view, n);
  ray.y = abs(ray.y) + rough;
  vec3 sky = skyAt(normalize(ray));

  float crest = clamp(swell.x * .28 + big.z * .5 + middle.z * .28 + .35, 0., 1.);
  float lean = clamp(dot(slope, view.xz) * 1.3 + .4, 0., 1.);
  vec3 body = mix(vec3(.0025, .0085, .020), vec3(.006, .034, .050), crest * lean);
  body += vec3(.010, .058, .066) * pow(crest, 3.) * lean * near;
  vec3 colour = mix(body, sky, fresnel);

  float spark = max(dot(normalize(ray), SUNSET), 0.);
  colour += vec3(1., .5, .18) * (pow(spark, 60.) * .5 + pow(spark, 420.) * 3.) * mix(.4, 1., near);

  float lace = smoothstep(.52, .95, big.z * .7 + middle.z * .45 + small.z * .3 + swell.x * .12) * near;
  colour = mix(colour, vec3(.20, .22, .27) + skyAt(vec3(0., 1., 0.)) * .5, lace * .26);

  vec3 flat3 = normalize(vec3(-view.x, 0., -view.z));
  colour = mix(colour, farSea(flat3), smoothstep(500., 2700., away));
  gl_FragColor = vec4(developed(colour), uPresence);
  #include <colorspace_fragment>
  gl_FragColor.rgb = undithered(gl_FragColor.rgb);
}
`;

export function buildSea(context: PartContext, tile: Texture, presence: IUniform<number>): Mesh {
  const material = shaded(
    context,
    STRUCTURE_GROUP,
    { uTile: { value: tile }, uPresence: presence },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true },
  );
  const { rings, sectors } = context.software ? GRID.software : GRID.full;
  const mesh = new Mesh(context.tracker.track(seaGrid(rings, sectors)), material);
  mesh.name = 'sea';
  mesh.renderOrder = LAYERS.sea;
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  return mesh;
}
