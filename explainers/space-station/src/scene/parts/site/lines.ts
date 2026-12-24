import { Matrix4, Vector3 } from 'three';
import { clamp, smoothstep } from '@core/math';
import type { RepairReading } from '../../../ids';
import {
  HOSE_FREE,
  HOSE_ON_BOX,
  HOSE_ON_PUMP,
  JUMPER_BOX,
  PLUG_FREE,
  PLUG_ON_PUMP,
} from '../repair/bay/places';
import { mixFrames, shifted } from './frames';

export const LINE_ORDER = [3, 2, 1, 0] as const;
export const JUMPER_ORDER = [0, 1] as const;

const PULL = { lever: 0.3, clear: 0.55, reach: 0.17 } as const;
const PLUG_PULL = { clear: 0.4, reach: 0.08 } as const;
const HAND_COMES_OVER = 0.35;
const BOX_LIFT = 0.16;
const BOX_AWAY = new Vector3(0, 1.1, -0.25);
export const BOX_WAY_IN = new Vector3(1.3, 1.3, 0.9);
export const BOX_SEATED = 0.68;
const CAPPED = { from: 0.75, to: 0.95 } as const;
const OPEN_LEVER = 1.75;

export interface LineEnd {
  readonly at: Matrix4;
  readonly leverTurn: number;
  readonly capShare: number;
}

const share = (value: number, index: number): number => clamp(value - index, 0, 1);

const along = (frame: Matrix4, reach: number): Matrix4 =>
  shifted(frame, new Vector3(0, 1, 0).transformDirection(frame).multiplyScalar(reach));

function pulled(
  seat: Matrix4,
  free: Matrix4,
  off: number,
  { clear, reach }: { clear: number; reach: number },
): Matrix4 {
  const out = along(seat, reach);
  if (off <= clear) return mixFrames(seat, out, smoothstep(off, 0, clear));
  return mixFrames(out, free, smoothstep(off, clear, 1));
}

export const HAND_TIME = { before: 0.28, after: 0.22 } as const;
const handled = (value: number): number =>
  clamp((value - HAND_TIME.before) / (1 - HAND_TIME.before - HAND_TIME.after), 0, 1);

function lineShares({ linesOn, jumperLines }: RepairReading, line: number) {
  const jumper = (JUMPER_ORDER as readonly number[]).indexOf(line);
  return {
    on: handled(share(linesOn, (LINE_ORDER as readonly number[]).indexOf(line))),
    boxed: jumper < 0 ? 0 : handled(share(jumperLines, jumper)),
  };
}

export function lineEndAt(repair: RepairReading, line: number): LineEnd {
  const { on, boxed } = lineShares(repair, line);
  const off = 1 - on;
  const lever = OPEN_LEVER * smoothstep(off, 0, PULL.lever);
  const loose = { clear: PULL.clear, reach: PULL.reach };
  const free = pulled(
    HOSE_ON_PUMP[line],
    HOSE_FREE[line],
    Math.max(0, (off - PULL.lever) / (1 - PULL.lever)),
    loose,
  );
  if (boxed <= 0)
    return { at: free, leverTurn: lever, capShare: smoothstep(off, CAPPED.from, CAPPED.to) };
  const seat = HOSE_ON_BOX[line];
  const over = along(seat, BOX_LIFT);
  const at =
    boxed < PULL.clear
      ? mixFrames(free, over, smoothstep(boxed, 0, PULL.clear))
      : mixFrames(over, seat, smoothstep(boxed, PULL.clear, 1));
  return { at, leverTurn: OPEN_LEVER * (1 - smoothstep(boxed, 0.8, 1)), capShare: 0 };
}

const plugWith = (on: number, plug: number): Matrix4 =>
  pulled(
    PLUG_ON_PUMP[plug],
    PLUG_FREE[plug],
    1 - clamp((on - HAND_COMES_OVER) / (1 - HAND_COMES_OVER), 0, 1),
    PLUG_PULL,
  );

export const plugAt = ({ cablesOn }: RepairReading, plug: number): Matrix4 =>
  plugWith(share(cablesOn, plug), plug);

export function plugAtHand({ cablesOn }: RepairReading): Matrix4 {
  const plug = clamp(Math.floor(cablesOn), 0, PLUG_ON_PUMP.length - 1);
  const on = cablesOn - plug;
  if (on >= HAND_COMES_OVER || plug === 0) return plugWith(on, plug);
  return mixFrames(PLUG_ON_PUMP[plug - 1], PLUG_FREE[plug], smoothstep(on, 0, HAND_COMES_OVER));
}

export function jumperBoxAt({ jumperBox, walkers }: RepairReading): Matrix4 {
  const off = 1 - smoothstep(jumperBox, 0, BOX_SEATED);
  return new Matrix4().setPosition(
    new Vector3(...JUMPER_BOX)
      .addScaledVector(BOX_AWAY, off)
      .addScaledVector(BOX_WAY_IN, off * (1 - smoothstep(walkers))),
  );
}
