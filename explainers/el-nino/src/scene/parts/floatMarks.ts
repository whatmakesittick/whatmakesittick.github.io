import { Color, Mesh, PlaneGeometry } from 'three';
import { glslFloat } from '@core/scene/shaderPatch';
import { BAY } from '../../model/layout';
import { lonToX } from '../../model/scale';
import { FLOAT_HOMES_E } from '../../model/waves';
import { SEA } from '../../theme';
import { LAYERS } from '../constants';
import { instancesOf } from '../geometry/attributes';
import { SEE_THROUGH, shaded } from './context';
import type { PartContext } from './context';
import { OCEAN_GLSL, SCREEN_GLSL } from './fields';

const KINDS = { shadow: 0, home: 1, drift: 2 } as const;
const BEFORE_FACE_Z = '.03';
const COUNT = FLOAT_HOMES_E.length;
const CELLS = 10;

const VERTEX = /* glsl */ `
${OCEAN_GLSL}
${SCREEN_GLSL}
uniform vec2 uBall;
uniform float uFloats[${COUNT}];
attribute vec3 aMark;
varying vec2 vOff;
varying vec4 vLook;
void main() {
  float radius = uBall.x;
  float homeX = aMark.y;
  float ballX = uFloats[int(aMark.z + .5)];
  vec3 at = vec3(aMark.x < .5 ? ballX : homeX, 0., uBall.y);
  float reach = radius * 2.4;
  vOff = position.xy * 2. * reach;
  if (aMark.x > 1.5) {
    float drift = ballX - homeX;
    vOff = vec2(mix(min(drift, 0.), max(drift, 0.), position.x + .5) + position.x * radius, (position.y - .5) * radius * 2.2);
    float level = levelAt(waterAt(homeX), 0.);
    at = vec3(homeX + vOff.x, level + vOff.y - .02, ${BEFORE_FACE_Z});
  } else {
    at.xz += vec2(vOff.x, -vOff.y);
    at.y = surfaceY(at.x, min(at.z, 0.)) + .045;
  }
  vec4 world = modelMatrix * vec4(at, 1.);
  float overBay = step(${glslFloat(BAY.west, 1)}, at.x);
  vLook = vec4(aMark.x, max(radius * .07, pixelAt(world.xyz) * .7), ballX - homeX, aMark.x > 1.5 ? -1. : at.z - overBay * 9.);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
uniform vec3 uFoam;
uniform vec2 uBall;
varying vec2 vOff;
varying vec4 vLook;
void main() {
  if (vLook.w > -.01) discard;
  float radius = uBall.x;
  float away = length(vOff);
  float thin = vLook.y;
  float light;
  float dark;
  if (vLook.x < .5) {
    dark = exp(-pow(away / (radius * 1.35), 4.)) * .72;
    light = (1. - smoothstep(thin * .7, thin * 1.6, abs(away - radius * 1.42))) * .6;
  } else if (vLook.x < 1.5) {
    float off = abs(away - radius * 1.95);
    light = 1. - smoothstep(thin * 1.2, thin * 2.2, off);
    dark = (1. - smoothstep(thin, thin * 4., off)) * .5;
  } else {
    float line = thin * 1.1;
    float post = max(abs(vOff.x) - line, -vOff.y - radius * 1.9);
    float lies = -radius * 1.25;
    float gone = sign(vLook.z) * vOff.x;
    float left = abs(vLook.z) - gone;
    float head = max(abs(vOff.y - lies) - min(left * .55, radius * .34), left - radius * .62);
    float path = max(abs(vOff.y - lies) - line * .8, max(-gone, -left + line));
    float off = min(post, abs(vLook.z) > radius * .7 ? min(path, max(head, -left)) : 1.);
    light = 1. - smoothstep(0., thin, off);
    dark = (1. - smoothstep(0., thin * 3., off)) * .4;
  }
  float alpha = max(light, dark) * uFade;
  if (alpha < .004) discard;
  gl_FragColor = vec4(dimmed(mix(vec3(.03, .035, .06), uFoam, clamp(light * 1.3, 0., 1.))), alpha);
  #include <colorspace_fragment>
}
`;

export interface FloatMarks {
  readonly mesh: Mesh;
  set(xs: readonly number[], radius: number, z: number): void;
}

export function buildFloatMarks(context: PartContext): FloatMarks {
  const marks = Object.values(KINDS).flatMap((kind) =>
    FLOAT_HOMES_E.map((homeE, index) => [kind, lonToX(homeE), index]),
  );
  const floats = { value: FLOAT_HOMES_E.map(lonToX) };
  const ball = { value: { x: 1, y: 0 } };
  const material = shaded(
    context,
    'floats',
    { uFoam: { value: new Color(SEA.foam) }, uBall: ball, uFloats: floats },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...SEE_THROUGH },
  );
  const geometry = instancesOf(new PlaneGeometry(1, 1, CELLS, CELLS), marks.length, {
    aMark: [marks.flat(), 3],
  });
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.name = 'floatMarks';
  mesh.frustumCulled = false;
  mesh.renderOrder = LAYERS.shadows;
  return {
    mesh,
    set(xs, radius, z) {
      floats.value.splice(0, xs.length, ...xs);
      ball.value.x = radius;
      ball.value.y = z;
    },
  };
}
