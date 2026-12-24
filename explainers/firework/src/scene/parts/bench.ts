import { CircleGeometry, CylinderGeometry, Group, Mesh, TorusGeometry, Vector3 } from 'three';
import { FULL_TURN } from '@core/math';
import { SHELL, SHELL_ON_STAND } from '../../model/geometry';
import { NIGHT } from '../../theme';
import { FINISH } from '../finishes';
import { KEY_DIRECTION } from '../lighting';
import { part } from './context';
import { NOISE, WORLD_VERTEX } from './glsl';
import type { PartContext } from './context';
import { shaded } from './material';
import { shownColor } from './starShader';
import { give, numbers } from './uniforms';

export interface Bench {
  readonly root: Group;
  set(turn: number, lid: number): void;
  standIn(floor: number): void;
}

const TABLE_RADIUS = 1400;
const RING = { radius: 37, wire: 2.7, height: 49.7 } as const;
const LEGS = 3;
const LEG = { wire: 2, spread: 13 } as const;
const FOOT_RADIUS = RING.radius + LEG.spread;

const FRAGMENT = `
uniform vec3 uKey, uCentre, uRoom, uFeet[${LEGS}];
uniform float uTurn, uLid, uStand;
varying vec3 vWorld;
${NOISE}
float ball() {
  vec3 away = uCentre - vWorld;
  float along = dot(away, uKey);
  vec3 nearest = uKey * along - away;
  float c = cos(uTurn), s = sin(uTurn);
  vec3 face = vec3(s, 0., c);
  float whole = 1. - smoothstep(${SHELL.radius}. - 15., ${SHELL.radius}. + 13., length(nearest));
  float depth = dot(nearest, face);
  vec3 crossing = nearest - uKey * depth / dot(uKey, face);
  float disc = 1. - smoothstep(${SHELL.radius}. - 15., ${SHELL.radius}. + 13., length(crossing));
  float halfOnly = max(disc, whole * (1. - smoothstep(-9., 9., depth)));
  return mix(halfOnly, whole, uLid);
}
void main() {
  vec2 p = vWorld.xz;
  float shade = ball();
  vec2 ring = p + uKey.xz * ${RING.height} / uKey.y;
  shade = max(shade, (1. - smoothstep(1.5, 6., abs(length(ring) - ${RING.radius}.))) * .6);
  float below = length(p) / 74.;
  float contact = .5 * exp(-below * below * 1.4);
  for (int i = 0; i < ${LEGS}; i++) contact = max(contact, .75 * exp(-length(p - uFeet[i].xz) * .28));
  shade *= uStand;
  contact = mix(.75 * exp(-below * below * 2.2), contact, uStand);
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
  const pose = numbers({ uTurn: 0, uLid: 0, uStand: 1 });
  const top = shaded(context, 'backdrop', [WORLD_VERTEX, FRAGMENT], {
    ...pose,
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
    set(turn, lid) {
      table.position.y = 0;
      stand.visible = true;
      give(pose, { uTurn: turn, uLid: lid, uStand: 1 });
    },
    standIn(floor) {
      table.position.y = floor;
      stand.visible = false;
      give(pose, { uStand: 0 });
    },
  };
}
