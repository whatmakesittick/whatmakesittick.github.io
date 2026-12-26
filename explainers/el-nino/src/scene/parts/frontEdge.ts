import { Color, Mesh } from 'three';
import { SEA } from '../../theme';
import { LAYERS } from '../constants';
import { gridFaces, shaped } from '../geometry/attributes';
import { FRONT_LINES, pointsOf } from '../geometry/faceLines';
import { SEE_THROUGH, shaded } from './context';
import type { PartContext } from './context';
import { OCEAN_GLSL, SCREEN_GLSL } from './fields';

const LEAST_PIXELS = 2;

const VERTEX = /* glsl */ `
${OCEAN_GLSL}
${SCREEN_GLSL}
uniform float uNear;
attribute vec2 aTangent;
varying float vAcross;
varying float vCelsius;
void main() {
  vec4 world = modelMatrix * vec4(position.x, 0., position.z, 1.);
  vec3 toward = normalize(cameraPosition - world.xyz);
  vec3 side = normalize(cross(vec3(aTangent.x, 0., aTangent.y), toward));
  float wide = max(pixelAt(world.xyz) * ${LEAST_PIXELS.toFixed(1)}, uNear);
  world.xyz += side * position.y * wide + toward * .02;
  vAcross = position.y;
  vCelsius = surfaceC(position.x, position.z);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
uniform vec3 uColour;
uniform float uShown;
varying float vAcross;
varying float vCelsius;
void main() {
  float off = abs(vAcross);
  float alpha = (1. - smoothstep(.55, 1., off)) * uShown;
  vec3 tone = mix(uColour, temperatureColour(vCelsius), .3 * uTemperature);
  gl_FragColor = vec4(dimmed(tone), alpha);
  #include <colorspace_fragment>
}
`;

export interface FrontEdge {
  readonly mesh: Mesh;
  set(shown: number, cameraDistance: number): void;
}

const NEAR_SHARE = 0.0011;

export function buildFrontEdge(context: PartContext): FrontEdge {
  const positions: number[] = [];
  const tangents: number[] = [];
  const faces: number[] = [];
  FRONT_LINES.forEach((line) => {
    const { from, to, steps } = line;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    faces.push(...gridFaces(steps, 1, positions.length / 3));
    [-1, 1].forEach((side) =>
      pointsOf(line).forEach(({ x, z }) => {
        positions.push(x, side, z);
        tangents.push((to[0] - from[0]) / length, (to[1] - from[1]) / length);
      }),
    );
  });
  const shown = { value: 0 };
  const near = { value: 0 };
  const material = shaded(
    context,
    'wholeOcean',
    { uColour: { value: new Color(SEA.foam) }, uShown: shown, uNear: near },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...SEE_THROUGH },
  );
  const mesh = new Mesh(
    context.tracker.track(shaped({ position: [positions, 3], aTangent: [tangents, 2] }, faces)),
    material,
  );
  mesh.name = 'wholeOcean';
  mesh.frustumCulled = false;
  mesh.renderOrder = LAYERS.edge;
  return {
    mesh,
    set(share, cameraDistance) {
      shown.value = share;
      near.value = cameraDistance * NEAR_SHARE;
    },
  };
}
