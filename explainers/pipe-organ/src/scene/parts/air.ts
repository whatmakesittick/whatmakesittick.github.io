import { Color, Vector3 } from 'three';
import type { Object3D } from 'three';
import { clamp, wrapInto } from '@core/math';
import { registered } from '@core/scene/meshes';
import { PointCloud, createPointMaterial } from '@core/scene/pointCloud';
import type { AssemblyState, PartId } from '../../ids';
import { CHEST, CHEST_TOP_Y, RESERVOIR, pipeX, slotWidth } from '../../model/layout';
import { jetSpeed } from '../../model/wind';
import { THEME } from '../../theme';
import { AIR_GROUP, CHEST_BUILD } from '../constants';
import { WIND_SYSTEM } from './windLayout';
import { namedGroup } from './context';
import type { PartContext, SceneUnit } from './context';
import { keyPipes, mouthY } from './pipeTable';
import { GLOW_BLENDING } from './shaders';
import type { RankPipe } from './pipeTable';

const COUNTS = { supply: 46, delivery: 62, box: 70, reservoir: 60, branch: 34 } as const;
const BRANCHES = 8;
const CAPACITY =
  COUNTS.supply + COUNTS.delivery + COUNTS.box + COUNTS.reservoir + COUNTS.branch * BRANCHES;
const SPEED_SHARE = 0.012;
const POINT_M = 0.048;
const WHITENED = 0.25;
const SPREAD_M = 0.03;
const BOX_Y = 1.548;
const CHANNEL_Y = (CHEST.channelY[0] + CHEST.channelY[1]) / 2;
const RESTING = 0.55;
const SUPPLY_SHARE = 0.9;

class Route {
  private readonly points: readonly Vector3[];
  private readonly reach: number[] = [0];

  constructor(points: readonly (readonly [number, number, number])[]) {
    this.points = points.map((point) => new Vector3(...point));
    this.points.slice(1).forEach((point, index) => {
      this.reach.push(this.reach[index] + point.distanceTo(this.points[index]));
    });
  }

  get length(): number {
    return this.reach[this.reach.length - 1];
  }

  at(along: number, target: Vector3): Vector3 {
    const next = Math.max(
      1,
      this.reach.findIndex((value) => value >= along),
    );
    const span = this.reach[next] - this.reach[next - 1] || 1;
    return target.lerpVectors(
      this.points[next - 1],
      this.points[next],
      clamp((along - this.reach[next - 1]) / span, 0, 1),
    );
  }
}

interface Stream {
  route: Route;
  count: number;
  alpha: number;
  spread: number;
  fade: boolean;
}

function wobble(index: number, salt: number): number {
  return Math.sin(index * 12.9898 + salt * 78.233) * 0.5;
}

function branchRoute(pipe: RankPipe): Route {
  const x = pipe.x;
  const out = pipe.z + pipe.diameterM / 2;
  const speaks = pipe.stop === 'trumpet8' ? pipe.footM + 0.1 : pipe.footM;
  const exit: [number, number, number] =
    pipe.stop === 'trumpet8'
      ? [x, CHEST_TOP_Y + speaks, pipe.z]
      : [x, mouthY(pipe) + pipe.diameterM * 0.6, out + 0.07];
  return new Route([
    [x, BOX_Y, 0.46],
    [x, BOX_Y + 0.04, CHEST_BUILD.openingZ[1] + 0.012],
    [x, CHANNEL_Y, CHEST_BUILD.openingZ[1] - 0.05],
    [x, CHANNEL_Y, pipe.z],
    [x, CHEST_TOP_Y + 0.01, pipe.z],
    [x, mouthY(pipe), out * 0.3 + pipe.z * 0.7],
    exit,
  ]);
}

function streamsOf(state: AssemblyState): Stream[] {
  if (!state.blower) return [];
  const drawing = state.regulatorOpen;
  const base = RESTING + (1 - RESTING) * drawing;
  const trunk = (route: Route, count: number): Stream => ({
    route,
    count,
    alpha: base * SUPPLY_SHARE,
    spread: SPREAD_M * 1.4,
    fade: false,
  });
  const x = pipeX(state.note);
  const [, , , , , entry] = WIND_SYSTEM.delivery;
  const box = new Route([entry, [x, BOX_Y, 0.46]]);
  const streams = [
    trunk(new Route(WIND_SYSTEM.supply), COUNTS.supply),
    trunk(new Route(WIND_SYSTEM.delivery), COUNTS.delivery),
    trunk(box, COUNTS.box),
  ];
  const pipes = keyPipes(state.note);
  state.pipes.forEach((pipe, index) => {
    const open = state.stops.includes(pipe.stop);
    if (!open || state.channelWind <= 0) return;
    streams.push({
      route: branchRoute(pipes[index]),
      count: COUNTS.branch,
      alpha: state.channelWind,
      spread: Math.min(SPREAD_M, slotWidth(state.note) * 0.3),
      fade: pipe.fed < 1,
    });
  });
  if (state.stops.length === 0 && state.channelWind > 0) {
    streams.push({
      route: new Route([
        [x, BOX_Y, 0.46],
        [x, CHANNEL_Y, 0.58],
        [x, CHANNEL_Y, CHEST.z[0] + 0.05],
      ]),
      count: COUNTS.branch * 2,
      alpha: state.channelWind,
      spread: SPREAD_M * 0.6,
      fade: false,
    });
  }
  return streams;
}

export function buildAir(context: PartContext): SceneUnit {
  const root = namedGroup('air');
  const look = registered(
    context,
    AIR_GROUP,
    createPointMaterial(context.textures.dot, POINT_M, GLOW_BLENDING),
  );
  const cloud = context.tracker.track(new PointCloud(CAPACITY, look, 2));
  root.add(cloud.points);
  const tone = new Color(THEME.air).lerp(new Color('#ffffff'), WHITENED);
  const at = new Vector3();
  let streams: Stream[] = [];
  let pressure = 0;
  let speed = 0;
  let time = 0;
  let lift = 0;
  let blowing = false;
  let drawing = 0;

  const put = (index: number, point: Vector3, alpha: number) => {
    cloud.setPoint(index, point.x, point.y, point.z);
    cloud.setColor(index, tone.r, tone.g, tone.b, alpha);
  };

  const draw = () => {
    let index = 0;
    streams.forEach(({ route, count, alpha, spread, fade }) => {
      const travel = (time * speed) / route.length;
      for (let n = 0; n < count && index < CAPACITY; n += 1, index += 1) {
        const share = wrapInto((n + wobble(n, 3) * 0.6) / count + travel, 1);
        route.at(share * route.length, at);
        at.x += wobble(index, 1) * spread;
        at.y += wobble(index, 2) * spread * 0.6;
        at.z += wobble(index, 4) * spread;
        const tail = fade ? 1 - share * 0.8 : 1;
        put(index, at, alpha * tail);
      }
    });
    if (blowing) {
      const [x, , z] = RESERVOIR.centre;
      const base = WIND_SYSTEM.baseY[1] + 0.02;
      const height = WIND_SYSTEM.lidRestY + lift * RESERVOIR.riseM - base - 0.02;
      for (let n = 0; n < COUNTS.reservoir && index < CAPACITY; n += 1, index += 1) {
        const stir = time * speed * drawing * 3 + n;
        at.set(
          x + wobble(n, 5) * (RESERVOIR.widthM - 0.16) + Math.sin(stir) * 0.02,
          base + (wobble(n, 6) + 0.5) * height,
          z + wobble(n, 7) * (RESERVOIR.depthM - 0.14) + Math.cos(stir) * 0.02,
        );
        put(index, at, (0.35 + 0.4 * pressure) * SUPPLY_SHARE);
      }
    }
    for (; index < CAPACITY; index += 1) cloud.setColor(index, 0, 0, 0, 0);
    cloud.commit();
  };

  return {
    root,
    anchors: new Map<PartId, Object3D>(),
    setState(state: AssemblyState) {
      root.visible = state.view.wind;
      streams = streamsOf(state);
      speed = jetSpeed(state.windMm) * SPEED_SHARE;
      pressure = state.reservoirLift;
      lift = state.reservoirLift;
      blowing = state.blower;
      drawing = state.regulatorOpen;
      draw();
    },
    animate(seconds) {
      time = seconds;
      if (root.visible) draw();
    },
  };
}
