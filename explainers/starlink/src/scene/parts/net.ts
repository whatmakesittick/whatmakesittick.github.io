import {
  BufferAttribute,
  BufferGeometry,
  LineSegments,
  Matrix4,
  Points,
  Quaternion,
  Vector3,
  Vector4,
} from 'three';
import type { Group, IUniform, Object3D } from 'three';
import { FULL_TURN, toRadians, wrapInto } from '@core/math';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { NET_IDS, SHELL_IDS } from '../../ids';
import type { NetId, Point, SatellitePick } from '../../ids';
import {
  FIRST_PICK,
  ORBIT_RATE,
  SHELLS,
  orbitAngle,
  picksOf,
  smallestNet,
} from '../../model/constellation';
import { groundAngleRad } from '../../model/coverage';
import { READER_LON_E } from '../../model/layout';
import { EARTH_RADIUS, ORBIT_HEIGHT, ORBIT_HEIGHT_KM, geographic } from '../../model/scale';
import { NET } from '../../theme';
import { LAYERS, TIMES_S } from '../constants';
import { Level } from '../motions';
import { COVERING, GLOWING, shaded } from './context';
import type { PartContext } from './context';
import { EARTH_GLSL, SEEN_GLSL, f, toneOf } from './glsl';
import { EARTH_MIDDLE } from './places';
import { Thread } from './thread';

const REACH = EARTH_RADIUS + ORBIT_HEIGHT;
const GLOBE_CLOCK = 60;
const EARTH_TURN_RATE = FULL_TURN / 86_164;
const LABEL_WEST_DEG = 25;
const LABEL_TOP_DEG = 45;
const LABEL_IN_SKY: Point = [-6.5, 4.4, -2];
const POINT_PX = { most: 7, least: 1.5, few: 5.5 } as const;
const WEB_LEVELS: Readonly<Record<NetId, number>> = { one: 0, orbit: 0.6, shell: 0.24, all: 0.17 };
const ORBIT_LINE = { corePx: 1.1, haloPx: 6, haze: 0.28, order: LAYERS.web, steps: 160 } as const;
const WEB_STAYS = 0.4;
const ORBIT_LINE_LEVEL = 0.5;

const PLACE_GLSL = /* glsl */ `
${EARTH_GLSL}
attribute vec4 aPlane;
attribute float aArgument;
uniform float uAngle;
uniform vec2 uDrift;
vec3 aloft() {
  float angle = aArgument + uAngle;
  float along = cos(angle);
  float across = sin(angle) * aPlane.z;
  vec2 flat2 = vec2(aPlane.x * along - aPlane.y * across, aPlane.y * along + aPlane.x * across);
  return vec3(flat2.x * uDrift.x + flat2.y * uDrift.y, flat2.y * uDrift.x - flat2.x * uDrift.y, sin(angle) * aPlane.w);
}
float sunlit(vec3 world) {
  vec3 from = world - uMiddle;
  float ahead = dot(from, SUN);
  float beside = length(from - SUN * ahead);
  return max(smoothstep(-3., 3., ahead), smoothstep(RADIUS - 1., RADIUS + 1.5, beside));
}
`;

const VERTEX = /* glsl */ `
${PLACE_GLSL}
uniform float uPixel;
uniform float uDensity;
uniform vec4 uRanks;
uniform vec3 uReader;
uniform float uSight;
uniform float uNear;
uniform float uFew;
uniform float uMost;
uniform float uGlow;
varying vec3 vTone;
varying float vCover;
varying float vLevel;
varying float vCore;
void main() {
  vec3 spot = aloft();
  vec4 world = modelMatrix * vec4(spot * ${f(REACH)}, 1.);
  vec4 seen = viewMatrix * world;
  gl_Position = projectionMatrix * seen;
  float rank = position.x;
  float shown = dot(uRanks, vec4(equal(vec4(rank), vec4(0., 1., 2., 3.))));
  float unit = uPixel * -seen.z;
  float inView = smoothstep(uSight - .0006, uSight + .0006, dot(spot, uReader)) * uNear;
  float natural = .13 / unit;
  float px = clamp(natural, ${f(POINT_PX.least)}, uMost);
  px = max(px, uFew * ${f(POINT_PX.few)});
  px = mix(px, max(px * 1.3, 2.9), inView);
  float lit = sunlit(world.xyz);
  vec3 tone = mix(${toneOf(NET.point)}, vec3(1., .84, .62), lit * .35);
  tone = mix(tone, ${toneOf(NET.inView)}, inView);
  float level = mix(.34, 1., lit) * mix(clamp(natural / ${f(POINT_PX.least)}, .5, 1.), 1., max(uFew, inView));
  vTone = tone;
  vLevel = mix(level, 1., inView) * shown * uGlow;
  vCover = inView;
  vCore = px;
  gl_PointSize = (px * 2.4 + 1.) * uDensity;
  if (shown < .004) gl_Position = vec4(2., 2., 2., 1.);
}
`;

const FRAGMENT = /* glsl */ `
${SEEN_GLSL}
uniform float uPresence;
varying vec3 vTone;
varying float vLevel;
varying float vCore;
varying float vCover;
void main() {
  float away = length(gl_PointCoord - .5) * (vCore * 2.4 + 1.);
  float core = 1. - smoothstep(vCore * .5 - .45, vCore * .5 + .45, away);
  float halo = pow(max(1. - away / (vCore * 1.2 + .5), 0.), 2.);
  gl_FragColor = vec4(vTone * seen((core + halo * .4) * vLevel * uPresence), core * vCover * uPresence);
  #include <colorspace_fragment>
}
`;

const WEB_VERTEX = /* glsl */ `
${PLACE_GLSL}
uniform vec4 uRanks;
uniform float uWeb;
varying float vLight;
void main() {
  vec4 world = modelMatrix * vec4(aloft() * ${f(REACH)}, 1.);
  gl_Position = projectionMatrix * viewMatrix * world;
  float shown = dot(uRanks, vec4(equal(vec4(max(position.x, 1.)), vec4(0., 1., 2., 3.))));
  vLight = shown * uWeb * mix(.45, 1., sunlit(world.xyz));
}
`;

const WEB_FRAGMENT = /* glsl */ `
${SEEN_GLSL}
uniform float uPresence;
varying float vLight;
void main() {
  gl_FragColor = vec4(${toneOf(NET.point)} * seen(vLight * uPresence), 1.);
  #include <colorspace_fragment>
}
`;

function rankOf(pick: SatellitePick): number {
  return NET_IDS.indexOf(smallestNet(pick));
}

function netGeometries(): Readonly<Record<'points' | 'web', BufferGeometry>> {
  const picks = SHELL_IDS.flatMap(picksOf);
  const ranks = new Float32Array(picks.length * 3);
  const planes = new Float32Array(picks.length * 4);
  const places = new Float32Array(picks.length);
  const pairs: number[] = [];
  picks.forEach((pick, index) => {
    const { tiltDeg, planes: count, perPlane, firstNodeDeg } = SHELLS[pick.shell];
    const node = toRadians(firstNodeDeg) + (FULL_TURN * pick.plane) / count;
    const tilt = toRadians(tiltDeg);
    ranks[index * 3] = rankOf(pick);
    planes.set([Math.cos(node), Math.sin(node), Math.cos(tilt), Math.sin(tilt)], index * 4);
    places[index] = orbitAngle(pick, 0);
    const isLast = pick.place === perPlane - 1;
    pairs.push(index, isLast ? index - pick.place : index + 1);
  });
  const attributes = {
    position: new BufferAttribute(ranks, 3),
    aPlane: new BufferAttribute(planes, 4),
    aArgument: new BufferAttribute(places, 1),
  };
  const points = new BufferGeometry();
  const web = new BufferGeometry();
  Object.entries(attributes).forEach(([name, attribute]) => {
    points.setAttribute(name, attribute);
    web.setAttribute(name, attribute);
  });
  web.setIndex(pairs);
  return { points, web };
}

function orbitPlane(): Quaternion {
  const { tiltDeg, planes, firstNodeDeg } = SHELLS[FIRST_PICK.shell];
  const node = toRadians(firstNodeDeg) + (FULL_TURN * FIRST_PICK.plane) / planes;
  const tilt = toRadians(tiltDeg);
  const toNode = new Vector3(Math.cos(node), Math.sin(node), 0);
  const onward = new Vector3(
    -Math.sin(node) * Math.cos(tilt),
    Math.cos(node) * Math.cos(tilt),
    Math.sin(tilt),
  );
  const side = new Vector3().crossVectors(onward, toNode);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(toNode, side, onward));
}

const POLE = new Vector3(0, 0, 1);

export interface NetFrame {
  readonly isGlobe: boolean;
  readonly net: NetId;
  readonly latitude: number;
  readonly skySeconds: number;
  readonly links: boolean;
  readonly brightness: number;
  readonly mostPx: number;
}

export class Net {
  readonly group: Group = namedGroup('net');
  private readonly holder: Group;
  private readonly orbit: Thread;
  private readonly web: LineSegments;
  private readonly label: Object3D;
  private readonly plane = orbitPlane();
  private readonly ranks = NET_IDS.map(() => new Level(0, TIMES_S.fade));
  private readonly strand = new Level(0, TIMES_S.fade);
  private readonly webs = new Level(0, TIMES_S.fade);
  private readonly few = new Level(0, TIMES_S.fade);
  private readonly glow = new Level(1, TIMES_S.fade);
  private readonly uniforms = {
    uAngle: { value: 0 },
    uDrift: { value: [1, 0] },
    uRanks: { value: new Vector4() },
    uWeb: { value: 0 },
    uReader: { value: new Vector3(0, 0, 1) },
    uSight: { value: Math.cos(groundAngleRad(ORBIT_HEIGHT_KM)) },
    uNear: { value: 0 },
    uFew: { value: 0 },
    uMost: { value: POINT_PX.most as number },
    uGlow: { value: 1 },
  };
  private clock = 0;
  private start = 0;

  constructor(context: PartContext, presence: IUniform<number>) {
    this.holder = namedGroup('orbits', this.group);
    this.holder.position.copy(EARTH_MIDDLE);
    const uniforms = { ...this.uniforms, uPresence: presence };
    const { points, web } = netGeometries();
    const spots = new Points(
      context.tracker.track(points),
      shaded(context, 'net', uniforms, {
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        ...COVERING,
      }),
    );
    this.web = new LineSegments(
      context.tracker.track(web),
      shaded(context, 'net', uniforms, {
        vertexShader: WEB_VERTEX,
        fragmentShader: WEB_FRAGMENT,
        ...GLOWING,
      }),
    );
    spots.renderOrder = LAYERS.net;
    this.web.renderOrder = LAYERS.web;
    const { steps, ...look } = ORBIT_LINE;
    this.orbit = new Thread(context, 'net', steps, { color: NET.point, ...look }, presence);
    this.orbit.circle().mesh.scale.setScalar(REACH);
    [spots, this.web].forEach((object) => {
      object.frustumCulled = false;
      object.raycast = () => undefined;
    });
    this.holder.add(spots, this.web, this.orbit.mesh);
    this.label = anchorAt(this.group, ...LABEL_IN_SKY);
    context.anchors.set('net', this.label);
  }

  turn(ground: Quaternion): void {
    this.holder.quaternion.copy(ground);
  }

  show(
    { isGlobe, net, latitude, skySeconds, links, brightness, mostPx }: NetFrame,
    jump: boolean,
  ): void {
    const rank = NET_IDS.indexOf(net);
    this.ranks.forEach((level, index) => {
      level.target = Number(index <= rank);
    });
    this.webs.target = links ? WEB_LEVELS[net] * Math.min(1, brightness + WEB_STAYS) : 0;
    this.glow.target = brightness;
    this.uniforms.uMost.value = mostPx;
    this.strand.target = Number(rank < 2);
    this.few.target = Number(rank < 2);
    this.uniforms.uNear.value = Number(isGlobe);
    this.uniforms.uReader.value.set(...geographic(latitude, READER_LON_E));
    const [parent, spot] = isGlobe
      ? [this.holder, geographic(Math.min(latitude, LABEL_TOP_DEG), READER_LON_E - LABEL_WEST_DEG)]
      : [this.group, LABEL_IN_SKY];
    parent.add(this.label);
    this.label.position.set(...spot).multiplyScalar(isGlobe ? REACH : 1);
    if (!isGlobe) this.runTo(skySeconds, 0);
    if (jump) this.levels.forEach((level) => level.jump(level.target));
    this.apply();
  }

  restart(skySeconds: number): void {
    this.clock = 0;
    this.start = skySeconds;
    this.runTo(this.start, 0);
  }

  run(deltaSeconds: number): void {
    this.clock += deltaSeconds * GLOBE_CLOCK;
    this.runTo(this.start + this.clock, this.clock);
  }

  advance(deltaSeconds: number): boolean {
    const isMoving = this.levels.reduce(
      (moving, level) => level.advance(deltaSeconds) || moving,
      false,
    );
    this.apply();
    return isMoving;
  }

  private get levels(): readonly Level[] {
    return [...this.ranks, this.strand, this.webs, this.few, this.glow];
  }

  private runTo(skySeconds: number, clock: number): void {
    const drift = clock * EARTH_TURN_RATE;
    this.uniforms.uAngle.value = wrapInto(ORBIT_RATE * skySeconds, FULL_TURN);
    this.uniforms.uDrift.value = [Math.cos(drift), Math.sin(drift)];
    this.orbit.mesh.quaternion.setFromAxisAngle(POLE, -drift).multiply(this.plane);
  }

  private apply(): void {
    const { uRanks, uWeb, uFew } = this.uniforms;
    const [one, orbit, shell, all] = this.ranks.map(({ value }) => value);
    uRanks.value.set(one, orbit, shell, all);
    uWeb.value = this.webs.value;
    this.web.visible = this.webs.value > 0;
    this.orbit.brightness = this.strand.value * ORBIT_LINE_LEVEL;
    uFew.value = this.few.value;
    this.uniforms.uGlow.value = this.glow.value;
  }
}
