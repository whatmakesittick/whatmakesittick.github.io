import { CircleGeometry, CylinderGeometry, Group, Mesh, TorusGeometry, Vector3 } from 'three';
import { FULL_TURN } from '@core/math';
import { SHELL, SHELL_ON_STAND, TUBE } from '../../model/geometry';
import { NIGHT } from '../../theme';
import { FINISH } from '../finishes';
import { KEY_DIRECTION } from '../lighting';
import { part } from './context';
import { NOISE, WORLD_VERTEX } from './glsl';
import type { PartContext } from './context';
import { shaded } from './material';
import { shownColor } from './starShader';

export interface Bench {
  readonly root: Group;
  set(floor: number, stands: boolean): void;
}

const TABLE_RADIUS = 1400;
const RING = { radius: 37, wire: 2.7, height: 49.7 } as const;
const LEGS = 3;
const LEG = { wire: 2, spread: 13 } as const;
const FOOT_RADIUS = RING.radius + LEG.spread;

const FRAGMENT = `
uniform vec3 uKey, uCentre, uRoom, uFeet[${LEGS}];
uniform float uStand;
varying vec3 vWorld;
${NOISE}
void main() {
  vec2 p = vWorld.xz;
  vec3 away = uCentre - vWorld;
  float miss = length(away - uKey * dot(away, uKey));
  float shade = 1. - smoothstep(${SHELL.radius}. - 15., ${SHELL.radius}. + 13., miss);
  vec2 ring = p + uKey.xz * ${RING.height} / uKey.y;
  shade = max(shade, (1. - smoothstep(1.5, 6., abs(length(ring) - ${RING.radius}.))) * .6);
  float contact = .5 * exp(-dot(p, p) / 3900.);
  for (int i = 0; i < ${LEGS}; i++) contact = max(contact, .75 * exp(-length(p - uFeet[i].xz) * .28));
  float beside = length(max(vec2(abs(p.x) - ${TUBE.bore / 2}., p.y), 0.));
  contact = mix(.85 * exp(-beside * .09), contact, uStand);
  shade *= uStand;
  float pool = exp(-pow(length(p - vec2(-25., 30.)) / 228., 2.));
  float plank = soft(p * vec2(.012, .22)) * .5 + soft(p * vec2(.03, .9)) * .32 + soft(p * vec2(.1, 2.6)) * .18;
  vec3 top = vec3(.285, .222, .168) * (.66 + .5 * plank);
  vec3 lit = top * (.2 + .95 * (1. - shade * .8)) * (1. - contact);
  gl_FragColor = vec4(mix(uRoom, lit, pool) + (hash(gl_FragCoord.xy) - .5) * .008, 1.);
}
`;

function legEnds(): { feet: Vector3[]; knees: Vector3[] } {
  const place = (radius: number, height: number) => (_: unknown, index: number) => {
    const turn = ((index + 0.25) / LEGS) * FULL_TURN;
    return new Vector3(Math.cos(turn) * radius, height, Math.sin(turn) * radius);
  };
  const legs = Array.from({ length: LEGS });
  return {
    feet: legs.map(place(FOOT_RADIUS, 0)),
    knees: legs.map(place(RING.radius, RING.height)),
  };
}

function leg(foot: Vector3, knee: Vector3): CylinderGeometry {
  const along = knee.clone().sub(foot);
  const shape = new CylinderGeometry(LEG.wire, LEG.wire, along.length(), 10);
  shape.rotateX(Math.PI / 2).lookAt(along);
  return shape.translate(...foot.clone().addScaledVector(along, 0.5).toArray());
}

export function buildBench(context: PartContext): Bench {
  const root = new Group();
  const { feet, knees } = legEnds();
  const uStand = { value: 1 };
  const top = shaded(context, 'backdrop', [WORLD_VERTEX, FRAGMENT], {
    uStand,
    uKey: { value: KEY_DIRECTION },
    uCentre: { value: new Vector3(...SHELL_ON_STAND) },
    uRoom: { value: shownColor(NIGHT.room) },
    uFeet: { value: feet },
  });
  const table = new Mesh(context.tracker.track(new CircleGeometry(TABLE_RADIUS, 48)), top);
  table.rotation.x = -Math.PI / 2;
  const ring = part(
    context,
    'structure',
    new TorusGeometry(RING.radius, RING.wire, 14, 72).rotateX(Math.PI / 2),
    FINISH.brass,
  );
  ring.position.y = RING.height;
  const stand = new Group();
  stand.add(
    ring,
    ...feet.map((foot, index) => part(context, 'structure', leg(foot, knees[index]), FINISH.brass)),
  );
  root.add(table, stand);
  return {
    root,
    set(floor, stands) {
      table.position.y = floor;
      stand.visible = stands;
      uStand.value = stands ? 1 : 0;
    },
  };
}
