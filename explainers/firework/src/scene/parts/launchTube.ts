import type { BufferGeometry } from 'three';
import {
  CylinderGeometry,
  Group,
  InstancedMesh,
  Mesh,
  Object3D,
  PlaneGeometry,
  RingGeometry,
} from 'three';
import { FULL_TURN, clamp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import { SHELL, TRAVEL_IN_TUBE, TUBE } from '../../model/geometry';
import { CLIMB_FROM, LAUNCH_FROM, TUBE_EXIT } from '../../model/phases';
import { FINISH } from '../finishes';
import { merged } from '../geometry/merge';
import { woundTexture } from '../geometry/paper';
import { pellet } from '../geometry/pellets';
import { part } from './context';
import type { PartContext } from './context';
import { NOISE, UPRIGHT_VERTEX } from './glsl';
import { LAID_OVER, shaded } from './material';

export interface LaunchTube {
  readonly root: Group;
  readonly gas: Group;
  readonly charge: Group;
  set(phase: number, shellHeight: number): void;
  blaze(): number;
}

export const TUBE_FOOT = -46;
export const GAS_FROM = LAUNCH_FROM + 0.3;
const GAS_FULL = 0.55;
const INSIDE = TUBE.bore / 2;
const OUTSIDE = INSIDE + TUBE.wall;
const TURNS = 48;
const HALF: readonly [number, number] = [Math.PI / 2, Math.PI];
const HEIGHT = TUBE.length - TUBE_FOOT;
const JET = 900;
const JET_HALF_WIDTH = 330;
const GRAINS = 170;
const HEAP = { height: 24, size: 5 } as const;

const GAS = `
uniform float uBlaze, uTop, uVent, uTime, uShell;
varying vec2 vSpot;
${NOISE}
void main() {
  float above = max(vSpot.y - ${TUBE.length}., 0.);
  float wide = ${INSIDE}. + above * .42;
  float x = vSpot.x / wide;
  vec2 fromShell = vSpot - vec2(0., uShell);
  if (abs(x) > 1. || vSpot.y > uTop || length(fromShell) < ${SHELL.radius}.) discard;
  float deep = sqrt(1. - x * x);
  float rise = vSpot.y / max(uTop, 1.);
  vec2 p = vec2(vSpot.x * .018, vSpot.y * .0085 - uTime * 2.6);
  float swirl = cloud(p + cloud(p * 1.7 + uTime * .6) * 1.1);
  float jet = above / ${JET}.;
  float dense = mix(1., .5, rise) * mix(1., .55, uVent) * exp(-jet * 1.7);
  float body = deep * dense * smoothstep(.1, .75, swirl + .32 * (1. - rise)) * uBlaze;
  body *= smoothstep(0., 26. + above * .3, uTop - vSpot.y + 8.);
  float heat = clamp(body * 1.35 - uVent * .25 - jet * .55, 0., 1.);
  vec3 fire = mix(vec3(.5, .1, .02), vec3(1., .46, .12), smoothstep(.08, .5, heat));
  fire = mix(fire, vec3(1., .8, .46), smoothstep(.48, 1.05, heat));
  vec2 cell = vec2(vSpot.x * .11, vSpot.y * .035 - uTime * 7.);
  float spark = step(.985, hash(floor(cell))) * smoothstep(.45, .1, length(fract(cell) - .5));
  vec3 smoke = vec3(.36, .31, .28) * (.5 + .7 * swirl);
  float veil = clamp(body * .75, 0., .8);
  gl_FragColor = vec4(fire * heat + smoke * veil * .55 + vec3(1., .72, .36) * spark * body, veil);
}
`;

function halfTube(radius: number): CylinderGeometry {
  const shape = new CylinderGeometry(radius, radius, HEIGHT, TURNS, 1, true, ...HALF);
  return shape.translate(0, TUBE_FOOT + HEIGHT / 2, 0);
}

function cutFaces(): BufferGeometry {
  const strip = (x: number) =>
    new PlaneGeometry(TUBE.wall, HEIGHT).translate(x, TUBE_FOOT + HEIGHT / 2, 0);
  const middle = INSIDE + TUBE.wall / 2;
  const mouth = new RingGeometry(INSIDE, OUTSIDE, TURNS, 1, 0, Math.PI)
    .rotateX(-Math.PI / 2)
    .translate(0, TUBE.length, 0);
  return merged([strip(-middle), strip(middle), mouth]);
}

function plug(): BufferGeometry {
  const depth = -TUBE_FOOT;
  const block = new CylinderGeometry(INSIDE, INSIDE, depth, TURNS, 1, false, ...HALF);
  const face = new PlaneGeometry(INSIDE * 2, depth);
  return merged([block, face]).translate(0, TUBE_FOOT / 2, 0);
}

function chargeHeap(context: PartContext): InstancedMesh {
  const { tracker, materials } = context;
  const random = seededRandom(23);
  const heap = tracker.track(
    new InstancedMesh(tracker.track(pellet(0)), materials.get('liftCharge', FINISH.charge), GRAINS),
  );
  const grain = new Object3D();
  for (let index = 0; index < GRAINS; index += 1) {
    const far = Math.sqrt(random()) * (INSIDE - 5);
    const turn = Math.PI * (1 + random());
    grain.position.set(
      Math.cos(turn) * far,
      random() * HEAP.height * (1 - (far / INSIDE) ** 2 * 0.35) + 2,
      Math.sin(turn) * far * 0.9,
    );
    grain.rotation.set(random() * FULL_TURN, random() * FULL_TURN, 0);
    grain.scale.set(HEAP.size * 1.3, HEAP.size * 0.8, HEAP.size * 0.8);
    grain.updateMatrix();
    heap.setMatrixAt(index, grain.matrix);
  }
  return heap;
}

export function buildLaunchTube(context: PartContext): LaunchTube {
  const root = new Group();
  const gas = new Group();
  const charge = new Group();
  const uniforms = {
    uBlaze: { value: 0 },
    uTop: { value: 1 },
    uVent: { value: 0 },
    uTime: { value: 0 },
    uShell: { value: 0 },
  };
  const top = TUBE.length + JET;
  const sheet = new PlaneGeometry(JET_HALF_WIDTH * 2, top).translate(0, top / 2, 0);
  const plume = new Mesh(
    context.tracker.track(sheet),
    shaded(context, 'gas', [UPRIGHT_VERTEX, GAS], uniforms, LAID_OVER),
  );
  plume.frustumCulled = false;
  gas.add(plume);
  charge.add(chargeHeap(context));
  const wound = context.tracker.track(woundTexture());
  root.add(
    part(context, 'tube', halfTube(OUTSIDE), { ...FINISH.tubeOutside, map: wound }),
    part(context, 'tube', halfTube(INSIDE), { ...FINISH.tubeInside, map: wound }),
    part(context, 'tube', cutFaces(), FINISH.tubeCut),
    part(context, 'tube', plug(), FINISH.plug),
    charge,
    gas,
  );
  return {
    root,
    gas,
    charge,
    blaze: () => uniforms.uBlaze.value * (1 - uniforms.uVent.value),
    set(phase, shellHeight) {
      const vent = smoothstep(phase, TUBE_EXIT, CLIMB_FROM + 0.6);
      const inTube = shellHeight - TUBE.shellStart < TRAVEL_IN_TUBE;
      const escaped = clamp((phase - TUBE_EXIT) / (CLIMB_FROM - TUBE_EXIT), 0, 1);
      uniforms.uBlaze.value = smoothstep(phase, GAS_FROM, GAS_FROM + GAS_FULL);
      uniforms.uTop.value = inTube ? shellHeight : TUBE.length + 75 + escaped * (JET - 100);
      uniforms.uVent.value = vent;
      uniforms.uTime.value = phase;
      uniforms.uShell.value = shellHeight;
      gas.visible = phase >= GAS_FROM;
      charge.visible = phase < GAS_FROM;
    },
  };
}
