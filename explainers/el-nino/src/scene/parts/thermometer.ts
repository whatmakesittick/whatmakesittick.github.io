import { Color, Mesh } from 'three';
import { lerp } from '@core/math';
import { THERMOMETER_BOX } from '../../model/layout';
import { MARKERS } from '../../theme';
import { LAYERS } from '../constants';
import { gridFaces, shaped } from '../geometry/attributes';
import { SEE_THROUGH, shaded } from './context';
import type { PartContext } from './context';
import { OCEAN_GLSL, SCREEN_GLSL } from './fields';

type Spot = readonly [x: number, z: number];

const { west, east, north, south } = THERMOMETER_BOX;
const EDGE = 0.03;
const TICK = 0.34;
const STEP = 0.12;
const FILL_COLUMNS = 48;
const FILL_ROWS = 10;
const FRONT = south - 0.02;

const LINES: readonly (readonly [Spot, Spot])[] = [
  [
    [west, FRONT],
    [west, north],
  ],
  [
    [west, north],
    [east, north],
  ],
  [
    [east, north],
    [east, FRONT],
  ],
  [
    [west - TICK, north],
    [west - EDGE, north],
  ],
  [
    [west, north - TICK],
    [west, north - EDGE],
  ],
  [
    [east + EDGE, north],
    [east + TICK, north],
  ],
  [
    [east, north - TICK],
    [east, north - EDGE],
  ],
  [
    [west, FRONT],
    [west + TICK, FRONT],
  ],
  [
    [east - TICK, FRONT],
    [east, FRONT],
  ],
];

const VERTEX = /* glsl */ `
${OCEAN_GLSL}
${SCREEN_GLSL}
attribute vec3 aSide;
varying float vAcross;
varying float vLine;
void main() {
  vec3 at = position;
  float wide = max(.13, pixelAt((modelMatrix * vec4(at, 1.)).xyz) * 4.);
  at.xz += aSide.xy * wide;
  at.y = surfaceY(at.x, min(at.z, 0.)) + .03;
  vAcross = aSide.x + aSide.y;
  vLine = aSide.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.);
}
`;

const FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
uniform vec3 uColour;
varying float vAcross;
varying float vLine;
void main() {
  float off = abs(vAcross);
  float soft = max(fwidth(off), .02);
  float line = 1. - smoothstep(.17, .17 + soft, off);
  float halo = exp(-off * off * 5.) * .3 * (1. - smoothstep(.7, 1., off));
  float alpha = mix(.085, max(line * .95, halo), vLine) * uFade;
  gl_FragColor = vec4(dimmed(uColour), alpha);
  #include <colorspace_fragment>
}
`;

function boxGeometry() {
  const positions: number[] = [];
  const sides: number[] = [];
  const faces: number[] = [];
  LINES.forEach(([from, to]) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const steps = Math.max(Math.round(length / STEP), 1);
    const across = [-(to[1] - from[1]) / length, (to[0] - from[0]) / length];
    faces.push(...gridFaces(steps, 1, positions.length / 3));
    [-1, 1].forEach((side) => {
      for (let step = 0; step <= steps; step += 1) {
        const share = step / steps;
        positions.push(lerp(from[0], to[0], share), 0, lerp(from[1], to[1], share));
        sides.push(across[0] * side, across[1] * side, 1);
      }
    });
  });
  faces.push(...gridFaces(FILL_COLUMNS, FILL_ROWS, positions.length / 3));
  for (let row = 0; row <= FILL_ROWS; row += 1) {
    for (let column = 0; column <= FILL_COLUMNS; column += 1) {
      positions.push(
        lerp(west, east, column / FILL_COLUMNS),
        0,
        lerp(FRONT, north, row / FILL_ROWS),
      );
      sides.push(0, 0, 0);
    }
  }
  return shaped({ position: [positions, 3], aSide: [sides, 3] }, faces);
}

export function buildThermometer(context: PartContext): Mesh {
  const material = shaded(
    context,
    'thermometer',
    { uColour: { value: new Color(MARKERS.thermometer) } },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...SEE_THROUGH },
  );
  const mesh = new Mesh(context.tracker.track(boxGeometry()), material);
  mesh.name = 'thermometer';
  mesh.frustumCulled = false;
  mesh.renderOrder = LAYERS.thermometer;
  return mesh;
}
