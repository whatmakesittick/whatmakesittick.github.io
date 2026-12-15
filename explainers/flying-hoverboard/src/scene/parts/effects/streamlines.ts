import { Vector3 } from 'three';
import type { Matrix4 } from 'three';
import { clamp, lerp } from '@core/math';
import { PROP_RADIUS_M } from '../../../model/constants';
import { MOTORS, PROP_Y } from '../../../model/layout';
import { FLOW } from './constants';

export interface FlowInput {
  board: Matrix4;
  surfaceY: number;
  speed: number;
  centre: readonly [x: number, z: number];
  induced: readonly number[];
}

export interface FlowLine {
  positions: Float32Array;
  speeds: Float32Array;
  times: Float32Array;
  discIndex: number;
}

const { inflow, wake, turn, wall } = FLOW.samples;
const XYZ = 3;
const QUARTER_TURN = Math.PI / 2;
const MIN_INDUCED = 0.5;
const MIN_UP = 0.2;
const TINY = 1e-6;

export const LINE_SAMPLES = inflow + wake + turn + wall;

const local = new Vector3();
const start = new Vector3();
const out = new Vector3();
const up = new Vector3();
const previous = new Vector3();

export function flowLine(): FlowLine {
  return {
    positions: new Float32Array(LINE_SAMPLES * XYZ),
    speeds: new Float32Array(LINE_SAMPLES),
    times: new Float32Array(LINE_SAMPLES),
    discIndex: inflow,
  };
}

class Tracer {
  private index = 0;
  private time = 0;
  private readonly line: FlowLine;
  private readonly floor: number;

  constructor(line: FlowLine, floor: number) {
    this.line = line;
    this.floor = floor;
  }

  get last(): Vector3 {
    return previous;
  }

  record(point: Vector3, speed: number): void {
    if (this.index > 0) this.time += point.distanceTo(previous) / Math.max(speed, this.floor);
    previous.copy(point);
    const offset = this.index * XYZ;
    this.line.positions[offset] = point.x;
    this.line.positions[offset + 1] = point.y;
    this.line.positions[offset + 2] = point.z;
    this.line.speeds[this.index] = speed;
    this.line.times[this.index] = this.time;
    this.index += 1;
  }
}

function lagBehind(line: FlowLine, speed: number): void {
  const discTime = line.times[line.discIndex];
  for (let index = 0; index < LINE_SAMPLES; index++) {
    const lag = (line.times[index] - discTime) * speed;
    line.positions[index * XYZ] -= Math.max(lag, -FLOW.inflowLeanMax);
  }
}

export function traceLine(
  input: FlowInput,
  motor: number,
  angle: number,
  line: FlowLine,
): FlowLine {
  const { x, z } = MOTORS[motor];
  const induced = Math.max(input.induced[motor], MIN_INDUCED);
  const radius = PROP_RADIUS_M;
  const disc = radius * FLOW.discShare;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const tracer = new Tracer(line, induced * FLOW.speedFloorShare);
  const place = (reach: number, y: number) =>
    local.set(x + reach * cos, y, z + reach * sin).applyMatrix4(input.board);
  for (let index = 0; index < inflow; index++) {
    const height = FLOW.inflowHeight * (1 - index / inflow);
    const speed = induced * (1 - height / Math.hypot(height, radius));
    const reach = disc * Math.min(Math.sqrt(induced / Math.max(speed, TINY)), FLOW.inflowMaxShare);
    tracer.record(place(reach, PROP_Y + height), speed);
  }
  up.setFromMatrixColumn(input.board, 1).normalize();
  const above = place(disc, PROP_Y).y - input.surfaceY;
  const bend = clamp(above - FLOW.skim, FLOW.turnMin, FLOW.turnRadius);
  const depth = Math.max(above - FLOW.skim - bend, 0) / Math.max(up.y, MIN_UP);
  for (let index = 0; index < wake; index++) {
    const drop = (depth * index) / (wake - 1);
    const speed = induced * (1 + drop / Math.hypot(drop, radius));
    tracer.record(place(disc * Math.sqrt(induced / speed), PROP_Y - drop), speed);
  }
  start.copy(tracer.last);
  out.set(start.x - input.centre[0], 0, start.z - input.centre[1]);
  if (out.lengthSq() < TINY) out.set(cos, 0, sin);
  out.normalize();
  const wakeSpeed = line.speeds[inflow + wake - 1];
  const wallSpeed = 2 * induced * FLOW.wallShare;
  for (let index = 1; index <= turn; index++) {
    const share = index / turn;
    const sweep = share * QUARTER_TURN;
    local.copy(start).addScaledVector(out, bend * (1 - Math.cos(sweep)));
    local.y -= bend * Math.sin(sweep);
    tracer.record(local, lerp(wakeSpeed, wallSpeed, share));
  }
  start.copy(tracer.last);
  for (let index = 1; index <= wall; index++) {
    const share = index / wall;
    const run = FLOW.wallRun * share;
    local.copy(start).addScaledVector(out, run);
    local.y += FLOW.wallRise * share * share;
    tracer.record(local, wallSpeed / (1 + run / FLOW.wallDecay));
  }
  lagBehind(line, input.speed);
  return line;
}
