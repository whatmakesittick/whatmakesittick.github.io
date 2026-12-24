import {
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  ShaderMaterial,
  TorusGeometry,
  Vector3,
} from 'three';
import { FULL_TURN } from '@core/math';
import { registered } from '@core/scene/meshes';
import { SHELL, SHELL_ON_STAND } from '../../model/geometry';
import { NIGHT } from '../../theme';
import { FINISH } from '../finishes';
import { KEY_DIRECTION } from '../lighting';
import { part } from './context';
import type { PartContext } from './context';

export interface Bench {
  readonly root: Group;
  set(turn: number, lid: number): void;
}

const TABLE_RADIUS = 1400;
const RING = { radius: 37, wire: 2.7, height: 49.7 } as const;
const LEGS = 3;
const LEG = { wire: 2, spread: 13 } as const;
const FOOT_RADIUS = RING.radius + LEG.spread;

const VERTEX = `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = `
uniform vec3 uKey, uCentre, uRoom, uFeet[${LEGS}], uKnees[${LEGS}];
uniform float uTurn, uLid;
varying vec3 vWorld;
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x), mix(grain(i + vec2(0, 1)), grain(i + vec2(1, 1)), f.x), f.y);
}
float bar(vec2 p, vec3 a, vec3 b) {
  vec2 from = a.xz - uKey.xz * a.y / uKey.y, to = b.xz - uKey.xz * b.y / uKey.y, d = to - from;
  float t = clamp(dot(p - from, d) / dot(d, d), 0., 1.);
  float blur = .8 + 5. * t;
  return (1. - smoothstep(1.4, 2. + blur, length(p - from - d * t))) * mix(.85, .45, t);
}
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
  vec3 ringTop = vec3(0., ${RING.height.toFixed(1)}, 0.);
  vec2 ring = p - ringTop.xz + uKey.xz * ringTop.y / uKey.y;
  shade = max(shade, (1. - smoothstep(1.5, 6., abs(length(ring) - ${RING.radius}.))) * .6);
  for (int i = 0; i < ${LEGS}; i++) shade = max(shade, bar(p, uFeet[i], uKnees[i]));
  float below = length(p) / 74.;
  float contact = .5 * exp(-below * below * 1.4);
  for (int i = 0; i < ${LEGS}; i++) contact = max(contact, .75 * exp(-length(p - uFeet[i].xz) * .28));
  float pool = exp(-dot(p - vec2(-25., 30.), p - vec2(-25., 30.)) / 52000.);
  float plank = soft(p * vec2(.012, .22)) * .5 + soft(p * vec2(.03, .9)) * .32 + soft(p * vec2(.1, 2.6)) * .18;
  vec3 top = vec3(.285, .222, .168) * (.66 + .5 * plank);
  vec3 lit = top * (.2 + .95 * (1. - shade * .8)) * (1. - contact);
  gl_FragColor = vec4(mix(uRoom, lit, pool) + (grain(gl_FragCoord.xy) - .5) * .008, 1.);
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
  const uTurn = { value: 0 };
  const uLid = { value: 0 };
  const top = registered(
    context,
    'backdrop',
    new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uKey: { value: KEY_DIRECTION },
        uCentre: { value: new Vector3(...SHELL_ON_STAND) },
        uRoom: { value: new Color(NIGHT.room).convertLinearToSRGB() },
        uFeet: { value: feet },
        uKnees: { value: knees },
        uTurn,
        uLid,
      },
    }),
  );
  const table = new Mesh(context.tracker.track(new CircleGeometry(TABLE_RADIUS, 48)), top);
  table.rotation.x = -Math.PI / 2;
  const ring = part(
    context,
    'structure',
    new TorusGeometry(RING.radius, RING.wire, 14, 72).rotateX(Math.PI / 2),
    FINISH.brass,
  );
  ring.position.y = RING.height;
  root.add(
    table,
    ring,
    ...feet.map((foot, index) => part(context, 'structure', leg(foot, knees[index]), FINISH.brass)),
  );
  return {
    root,
    set(turn, lid) {
      uTurn.value = turn;
      uLid.value = lid;
    },
  };
}
