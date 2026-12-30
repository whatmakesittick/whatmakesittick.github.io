import {
  BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LineSegments,
  Mesh,
  Vector2,
} from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN, lerp, smoothstep } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { anchorAt } from '@core/scene/parts';
import type { AssemblyState, Point } from '../../ids';
import { CABIN, CHUTES } from '../../model/scale';
import { LAYERS } from '../constants';
import { axisPoint } from '../pose';
import {
  CANOPY_FRAGMENT,
  CANOPY_VERTEX,
  CORD_FRAGMENT,
  CORD_VERTEX,
  LYING,
} from '../shaders/chuteShader';
import { COVERING, level, shaded, unpicked } from './context';
import type { PartContext, SceneUnit } from './context';

const FULL_OPEN = 0.66;
const MAIN_RADIUS = CHUTES.mainWidth / 2;
const MAIN_HANG = CHUTES.aboveCabin - MAIN_RADIUS * FULL_OPEN;
const DROGUE_RADIUS = CHUTES.drogueWidth / 2;
const GRID = { round: 144, up: 14 } as const;
const CORDS = 24;
const VALUES = 4;
const AXES = 3;

type Hang = readonly [turn: number, tilt: number, length: number, radius: number];
type Fall = readonly [turn: number, tilt: number, late: number, drogue: 0 | 1];

const HANGS: readonly (readonly [Hang, Fall])[] = [
  [
    [-1.42, 0.31, MAIN_HANG, MAIN_RADIUS],
    [-2.98, 1.56, 0, 0],
  ],
  [
    [1.5, 0.3, MAIN_HANG, MAIN_RADIUS],
    [2.45, 1.53, 0.08, 0],
  ],
  [
    [0.05, 0.24, MAIN_HANG, MAIN_RADIUS],
    [2.89, 1.5, LYING.last, 0],
  ],
  [
    [-1.3, 0.16, CHUTES.droguesAboveCabin, DROGUE_RADIUS],
    [-1.3, 0.16, 0, 1],
  ],
  [
    [1.7, 0.16, CHUTES.droguesAboveCabin, DROGUE_RADIUS],
    [1.7, 0.16, 0, 1],
  ],
];

function hung(geometry: InstancedBufferGeometry): InstancedBufferGeometry {
  const flat = (which: 0 | 1) => new Float32Array(HANGS.flatMap((hang) => [...hang[which]]));
  geometry.setAttribute('aHang', new InstancedBufferAttribute(flat(0), VALUES));
  geometry.setAttribute('aFall', new InstancedBufferAttribute(flat(1), VALUES));
  geometry.instanceCount = HANGS.length;
  return geometry;
}

function canopies(): BufferGeometry {
  const { round, up } = GRID;
  const places: number[] = [];
  const index: number[] = [];
  for (let row = 0; row <= up; row += 1)
    for (let column = 0; column <= round; column += 1) {
      places.push((column / round) * FULL_TURN, row / up, 0);
      if (row === up || column === round) continue;
      const here = row * (round + 1) + column;
      const above = here + round + 1;
      index.push(here, above, here + 1, here + 1, above, above + 1);
    }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), AXES));
  geometry.setIndex(index);
  return hung(geometry);
}

function cords(): BufferGeometry {
  const places: number[] = [];
  for (let cord = 0; cord < CORDS; cord += 1) {
    const turn = (cord / CORDS) * FULL_TURN;
    places.push(turn, 0.5, 0, turn, 1, 0);
  }
  places.push(0, 0, 0, 0, 0.499, 0);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), AXES));
  return hung(geometry);
}

const LABELLED = { mains: 1, drogues: 4 } as const;
const SINK_SHARE = 0.62;
const LEAST_ABOVE_SEA = 2;

function crownAt([hang, fall]: readonly [Hang, Fall], slack: number, seaY: number): Point {
  const [turn, tilt, length, radius] = hang;
  const [turned, fallen, late] = fall;
  const down = smoothstep(slack, late, late + SINK_SHARE);
  const [round, lean] = [lerp(turn, turned, down), lerp(tilt, fallen, down * down)];
  const nearer = lerp(1, lerp(LYING.nearer, 1, late / LYING.last), down * down);
  const reach = (length + radius * FULL_OPEN) * nearer;
  const aside = reach * Math.sin(lean);
  const floats = lerp(reach * Math.cos(lean), seaY + LEAST_ABOVE_SEA, down ** 4);
  const height = Math.max(floats, seaY + LEAST_ABOVE_SEA);
  return [aside * Math.sin(round), height, aside * Math.cos(round)];
}

export interface Chutes extends SceneUnit {
  readonly group: Group;
}

export function buildChutes(context: PartContext): Chutes {
  const { tracker } = context;
  const group = new Group();
  group.name = 'chutes';
  const uOpen = { value: new Vector2() };
  const uSlack = level(0);
  const uSeaY = level(0);
  const uniforms = { uOpen, uSlack, uSeaY };
  const canopy = new Mesh(
    tracker.track(canopies()),
    shaded(context, 'mains', uniforms, {
      vertexShader: CANOPY_VERTEX,
      fragmentShader: CANOPY_FRAGMENT,
      ...COVERING,
      depthWrite: true,
    }),
  );
  canopy.renderOrder = LAYERS.chutes;
  canopy.frustumCulled = false;
  const lines = new LineSegments(
    tracker.track(cords()),
    shaded(context, UNDIMMED_GROUP, uniforms, {
      vertexShader: CORD_VERTEX,
      fragmentShader: CORD_FRAGMENT,
      ...COVERING,
    }),
  );
  lines.renderOrder = LAYERS.chutes;
  lines.frustumCulled = false;
  lines.raycast = () => undefined;
  group.add(unpicked(canopy), lines);
  const labels = {
    mains: anchorAt(group, 0, 0, 0),
    drogues: anchorAt(group, 0, 0, 0),
  };
  context.anchors.set('mains', labels.mains).set('drogues', labels.drogues);
  return {
    group,
    setState({ chutes, pose, map, pad }: AssemblyState) {
      const { mains, drogues, slack } = chutes;
      group.visible = map === null && mains + drogues > 0;
      if (!group.visible) return;
      group.position.set(...axisPoint(pose, CABIN.span[1]));
      uOpen.value.set(mains, drogues);
      uSlack.value = slack;
      uSeaY.value = pad.groundY - group.position.y;
      labels.mains.visible = mains > 0;
      labels.drogues.visible = drogues > 0;
      (['mains', 'drogues'] as const).forEach((part) =>
        labels[part].position.set(...crownAt(HANGS[LABELLED[part]], slack, uSeaY.value)),
      );
    },
  };
}
