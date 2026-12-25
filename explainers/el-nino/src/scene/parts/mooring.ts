import { Color, Mesh, PlaneGeometry } from 'three';
import { UNITS_PER_LAYER_METRE } from '../../model/scale';
import { LAYERS } from '../constants';
import { instancesOf } from '../geometry/attributes';
import { SEE_THROUGH, shaded } from './context';
import type { PartContext, PartName } from './context';
import { OCEAN_GLSL, SCREEN_GLSL } from './fields';

export interface MooringPlan {
  readonly xs: readonly number[];
  readonly z: number;
  readonly foot: number;
  readonly beadsM: readonly [number, number, number];
  readonly beadSize: number;
  readonly dotted: boolean;
  readonly color: string;
  readonly opacity: number;
}

const HALF_WIDTH = 0.09;

const VERTEX = /* glsl */ `
${OCEAN_GLSL}
${SCREEN_GLSL}
uniform vec3 uLine;
attribute float aX;
varying vec2 vSpot;
varying float vTop;
varying float vPixel;
void main() {
  float top = levelAt(waterAt(aX), 0.);
  vec3 at = vec3(aX, mix(uLine.y, top, position.y + .5), uLine.x);
  vec4 world = modelMatrix * vec4(at, 1.);
  vPixel = pixelAt(world.xyz);
  float wide = max(${HALF_WIDTH.toFixed(3)}, vPixel * 4.);
  world.x += position.x * 2. * wide;
  vSpot = vec2(position.x * 2. * wide, at.y);
  vTop = top;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
uniform vec3 uColour;
uniform vec3 uLine;
uniform vec3 uBeads;
uniform vec3 uLook;
varying vec2 vSpot;
varying float vTop;
varying float vPixel;
void main() {
  float thick = max(.007, vPixel * .6);
  float line = 1. - smoothstep(thick, thick + vPixel, abs(vSpot.x));
  line *= mix(1., step(.45, fract(vSpot.y * 7.)), uLook.y);
  line *= smoothstep(uLine.y, uLine.y + .3, vSpot.y) * uLook.z;
  float size = max(uLook.x, vPixel * 1.6);
  float bead = 0.;
  for (int i = 0; i < 3; i++) {
    float y = vTop - uBeads[i] * ${UNITS_PER_LAYER_METRE.toFixed(4)};
    bead = max(bead, 1. - smoothstep(size - vPixel, size + vPixel * .5, length(vec2(vSpot.x, vSpot.y - y))));
  }
  float alpha = max(line, bead * step(.001, uLook.x)) * uFade;
  if (alpha < .004) discard;
  gl_FragColor = vec4(dimmed(uColour), alpha);
  #include <colorspace_fragment>
}
`;

export function buildMooring(context: PartContext, part: PartName, plan: MooringPlan): Mesh {
  const { xs, z, foot, beadsM, beadSize, dotted, color, opacity } = plan;
  const geometry = instancesOf(new PlaneGeometry(1, 1), xs.length, { aX: [xs, 1] });
  const material = shaded(
    context,
    part,
    {
      uColour: { value: new Color(color) },
      uLine: { value: { x: z, y: foot, z: 0 } },
      uBeads: { value: beadsM },
      uLook: { value: { x: beadSize, y: Number(dotted), z: opacity } },
    },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...SEE_THROUGH },
  );
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = LAYERS.mooring;
  return mesh;
}
