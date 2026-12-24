import { Mesh, PlaneGeometry } from 'three';
import { NIGHT } from '../../theme';
import type { PartContext } from './context';
import { FACING_VERTEX, NOISE } from './glsl';
import { ADDED, shaded } from './material';
import { shownColor } from './starShader';
import { numbers } from './uniforms';

export interface Flash {
  readonly root: Mesh;
  set(strength: number, close: boolean): void;
}

const WIDTH_M = { far: 260, close: 0.5 } as const;

const FRAGMENT = `
uniform vec3 uHot, uWarm;
uniform float uStrength, uClose;
varying vec2 vSpot;
${NOISE}
void main() {
  float d = min(length(vSpot), 1.);
  float edge = (1. - d) * (1. - d);
  float turn = atan(vSpot.y, vSpot.x);
  float ragged = 1. + .5 * (soft(vec2(turn * 3.2 + 11., 2.)) + soft(vec2(turn * 8. + 40., 5.)) - 1.);
  float core = exp(-d * d * 1100. / ragged) * (1. - uClose);
  float body = exp(-d * mix(19., 7., uClose) / ragged) * edge;
  float haze = .2 * exp(-d * 4.2) * edge;
  vec3 light = uHot * (core + body * .7) + uWarm * (body * .5 + haze);
  gl_FragColor = vec4((light + (hash(gl_FragCoord.xy) - .5) * .008) * uStrength, 1.);
}
`;

export function buildFlash(context: PartContext): Flash {
  const { uStrength, uClose } = numbers({ uStrength: 0, uClose: 0 });
  const colours = {
    uHot: { value: shownColor(NIGHT.flash) },
    uWarm: { value: shownColor(NIGHT.trail) },
  };
  const root = new Mesh(
    context.tracker.track(new PlaneGeometry(2, 2)),
    shaded(
      context,
      'backdrop',
      [FACING_VERTEX, FRAGMENT],
      { ...colours, uStrength, uClose },
      ADDED,
    ),
  );
  root.frustumCulled = false;
  return {
    root,
    set(strength, close) {
      root.visible = strength > 0;
      root.scale.setScalar((close ? WIDTH_M.close : WIDTH_M.far) / 2);
      uStrength.value = strength;
      uClose.value = Number(close);
    },
  };
}
