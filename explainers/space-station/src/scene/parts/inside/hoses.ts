import { Matrix4, Vector3 } from 'three';
import type { ScenePoint } from '../../../model/frame';
import { ROW_Y } from '../cut';
import type { CabinPen } from './cabinBin';
import type { FlowLine } from './flowMaterial';
import { coupling } from './pipes';
import { HOSE_ROOTS, PIPE, WALL_PORTS } from './places';
import type { WaterPair } from './places';
import { pipeGeometry } from './route';
import { GEAR } from './tones';

type HoseEnd = keyof WaterPair<unknown>;

const HOSE_ENDS: readonly HoseEnd[] = ['cold', 'warm'];
const AHEAD = new Vector3(1, 0, 0);
const TO_ROOM = new Matrix4().makeTranslation(0, -ROW_Y, 0);
const SLACK: WaterPair<number> = { cold: 0.16, warm: 0.1 };
const REACH = 0.2;
const STEM = 0.05;
const STEPS = 48;
const SIDES = 10;
const RIDGES_PER_METRE = 36;
const RIDGE_HEIGHT = 0.1;

const vector = ([x, y, z]: ScenePoint): Vector3 => new Vector3(x, y, z);

const ridged =
  (radius: number) =>
  (along: number): number =>
    radius * (1 + RIDGE_HEIGHT * Math.sin(along * RIDGES_PER_METRE * Math.PI * 2));

function plugOf(end: HoseEnd): Vector3 {
  const plug = vector(WALL_PORTS.port[end]);
  plug.x += STEM;
  return plug;
}

export function hoseRoute(end: HoseEnd): Vector3[] {
  const root = vector(HOSE_ROOTS[end]);
  root.x -= STEM;
  const plug = plugOf(end);
  const leave = new Vector3(root.x - REACH, root.y - SLACK[end], root.z);
  const arrive = new Vector3(plug.x + REACH, plug.y - SLACK[end], plug.z);
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS;
    const rest = 1 - t;
    return root
      .clone()
      .multiplyScalar(rest ** 3)
      .addScaledVector(leave, 3 * rest * rest * t)
      .addScaledVector(arrive, 3 * rest * t * t)
      .addScaledVector(plug, t ** 3);
  });
}

export function hoseLine(end: HoseEnd): FlowLine {
  const route = hoseRoute(end);
  return end === 'cold'
    ? { route: route.reverse(), radius: ridged(PIPE.hose + PIPE.drawn / 2), warmth: [0, 0] }
    : { route, radius: ridged(PIPE.hose + PIPE.drawn / 2), warmth: [1, 1] };
}

export function hoses(room: CabinPen): void {
  const bin = room.at(TO_ROOM).lit();
  HOSE_ENDS.forEach((end) => {
    const body = pipeGeometry(hoseRoute(end), ridged(PIPE.hose), SIDES);
    bin.add(body, GEAR.braid);
    body.dispose();
    const { x, y, z } = plugOf(end);
    coupling(bin, [x, y, z], AHEAD, PIPE.hose);
  });
}
