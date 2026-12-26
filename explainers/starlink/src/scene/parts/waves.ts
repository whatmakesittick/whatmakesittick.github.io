import { Mesh, PlaneGeometry } from 'three';
import type { IUniform } from 'three';
import { WAVES } from '../../theme';
import { LAYERS } from '../constants';
import { DRAWN_SPACING } from './antennas';
import type { WaveUniforms } from './antennas';
import { GLOWING, shaded } from './context';
import type { PartContext } from './context';
import { SEEN_GLSL, f, toneOf } from './glsl';

const PLANE = { width: 10, height: 7.4 } as const;
const MOST_SOURCES = 16;

const VERTEX = /* glsl */ `
varying vec2 vSpot;
void main() {
  vSpot = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const FRAGMENT = /* glsl */ `
${SEEN_GLSL}
uniform float uLean;
uniform float uBeat;
uniform float uSources;
uniform float uPower;
uniform float uPresence;
varying vec2 vSpot;
void main() {
  vec2 at = vec2(vSpot.x, max(vSpot.y, .001)) / ${f(DRAWN_SPACING)};
  vec2 sum = vec2(0.);
  for (int i = 0; i < ${MOST_SOURCES}; i++) {
    if (float(i) >= uSources) break;
    float source = float(i) - (uSources - 1.) * .5;
    float r = length(vec2(at.x - source, at.y));
    float phase = 3.14159265 * (r + source * uLean);
    sum += vec2(cos(phase), sin(phase)) * sqrt(at.y / r / max(r, .6));
  }
  float strength = length(sum) * .70710678;
  float wave = .5 + .5 * dot(sum, vec2(cos(uBeat), sin(uBeat))) / max(length(sum), 1e-4);
  float gamma = uSources > 8. ? 1.35 : uSources > 2. ? .95 : .75;
  float light = min(pow(strength, gamma), 1.15) * (.06 + .86 * pow(wave, 2.5));
  float sides = 1. - smoothstep(.72, 1., abs(vSpot.x) / ${f(PLANE.width / 2)});
  float top = 1. - smoothstep(.6, 1., vSpot.y / ${f(PLANE.height)});
  light *= sides * top * smoothstep(0., .1, vSpot.y) * uPower * uPresence;
  vec3 tone = mix(${toneOf(WAVES.weak)}, ${toneOf(WAVES.strong)}, smoothstep(.15, .9, light));
  gl_FragColor = vec4(tone * seen(light), 1.);
  #include <colorspace_fragment>
}
`;

export function buildWaves(
  context: PartContext,
  waves: WaveUniforms,
  presence: IUniform<number>,
): Mesh {
  const geometry = new PlaneGeometry(PLANE.width, PLANE.height).translate(0, PLANE.height / 2, 0);
  const material = shaded(
    context,
    'waves',
    { ...waves, uPresence: presence },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...GLOWING },
  );
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.name = 'waves';
  mesh.renderOrder = LAYERS.waves;
  mesh.raycast = () => undefined;
  return mesh;
}
