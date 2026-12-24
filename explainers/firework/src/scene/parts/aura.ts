import { CircleGeometry, Mesh } from 'three';
import type { Vector3 } from 'three';
import type { PartContext } from './context';
import { NOISE } from './glsl';
import { SCREEN_LIGHT, shaded } from './material';
import { PICTURE_SPOT, createPicture } from './picture';
import type { PictureFrame } from './picture';

const PICTURE_SIZE = 384;
const TAPS = 14;
const WIDTH = { share: 1.55, least: 22 } as const;

const VERTEX = `
uniform float uReach;
varying vec3 vWorld;
void main() {
  vec4 middle = modelMatrix * vec4(0., 0., 0., 1.);
  vec4 seen = viewMatrix * middle;
  float size = uReach * ${WIDTH.share.toFixed(2)} + ${WIDTH.least.toFixed(1)};
  vec3 across = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vWorld = middle.xyz + (across * position.x + up * position.y) * size;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}
`;

const FRAGMENT = `
uniform float uTight;
varying vec3 vWorld;
${NOISE}
${PICTURE_SPOT}
void main() {
  vec3 at = spotOf(vWorld);
  float turn = hash(gl_FragCoord.xy) * 6.2832;
  vec3 near = vec3(0.), wide = vec3(0.);
  for (int i = 0; i < ${TAPS}; i++) {
    float far = (float(i) + .5) / ${TAPS}.;
    vec2 aim = vec2(cos(turn), sin(turn));
    near += textureLod(uPicture, at.xy + aim * far * .016 * uTight, 2.).rgb * (1. - far);
    wide += textureLod(uPicture, at.xy + aim * far * .085 * uTight, 4.).rgb * (1. - far * .8);
    turn += 2.39996;
  }
  vec3 light = (near + wide * 1.3) / ${TAPS}.;
  gl_FragColor = vec4(light * at.z + (hash(gl_FragCoord.yx) - .5) * .006, 1.);
}
`;

export function buildAura(context: PartContext, frame: PictureFrame): Mesh {
  const picture = createPicture(context, frame, PICTURE_SIZE);
  const aura = new Mesh(
    context.tracker.track(new CircleGeometry(1, 40)),
    shaded(
      context,
      'stars',
      [VERTEX, FRAGMENT],
      { ...picture.uniforms, uReach: frame.uReach, uTight: frame.uTight },
      SCREEN_LIGHT,
    ),
  );
  aura.frustumCulled = false;
  aura.renderOrder = 1;
  aura.onBeforeRender = (renderer, _, camera) => {
    picture.take(renderer, camera.position as Vector3);
  };
  return aura;
}
