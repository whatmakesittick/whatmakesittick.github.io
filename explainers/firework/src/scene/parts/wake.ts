import { Group, Mesh, PlaneGeometry } from 'three';
import { FUSE_PATH, MM_PER_M } from '../../model/geometry';
import type { PartContext } from './context';
import { NOISE, UPRIGHT_VERTEX } from './glsl';
import { LAID_OVER, shaded } from './material';

export interface Wake {
  readonly root: Group;
  set(height: number, strength: number): void;
}

const LENGTH = 1100;
const HALF_WIDTH = 150;
const SHOWN_PACE = 0.05;

const STREAM = `
uniform float uTravel, uStrength;
varying vec2 vSpot;
${NOISE}
void main() {
  float down = ${FUSE_PATH.bottom.toFixed(1)} - vSpot.y;
  if (down < 0.) discard;
  float wide = 5. + down * .11;
  float x = vSpot.x / wide;
  float along = vSpot.y + uTravel;
  float curl = cloud(vec2(vSpot.x * .045 + 3., along * .016));
  float body = exp(-x * x * 1.6) * smoothstep(.38, .8, curl) * exp(-down * .0035);
  vec2 cell = vec2(vSpot.x * .34, along * .022);
  float spark = step(.86, hash(floor(cell))) * smoothstep(.5, .1, abs(fract(cell.x) - .5) * 2.4);
  spark *= smoothstep(0., .3, fract(cell.y)) * smoothstep(1., .5, fract(cell.y)) * exp(-x * x) * exp(-down * .006);
  float hot = exp(-down * .055) * exp(-x * x * 2.);
  vec3 light = vec3(1., .6, .24) * (spark * 1.1 + hot * .75);
  float veil = body * .3;
  gl_FragColor = vec4((light + vec3(.27, .26, .27) * veil) * uStrength, veil * uStrength);
}
`;

export function buildWake(context: PartContext): Wake {
  const root = new Group();
  const uTravel = { value: 0 };
  const uStrength = { value: 0 };
  const shape = new PlaneGeometry(HALF_WIDTH * 2, LENGTH);
  const stream = new Mesh(
    context.tracker.track(shape.translate(0, -LENGTH / 2, 0)),
    shaded(context, 'backdrop', [UPRIGHT_VERTEX, STREAM], { uTravel, uStrength }, LAID_OVER),
  );
  stream.frustumCulled = false;
  root.add(stream);
  return {
    root,
    set(height, strength) {
      root.visible = strength > 0;
      uTravel.value = height * MM_PER_M * SHOWN_PACE;
      uStrength.value = strength;
    },
  };
}
