import type { ColorRepresentation } from 'three';
import type { Direction, Point } from '../../ids';

export interface CloudCap {
  readonly atM: number;
  readonly thickM: number;
  readonly spreadM: number;
  readonly settled: number;
}

export interface CloudShape {
  readonly from: Point;
  readonly foot: readonly [east: number, south: number];
  readonly span: readonly [east: number, south: number];
  readonly startM: number;
  readonly topM: number;
  readonly growth: number;
  readonly bend: number;
  readonly seed: number;
  readonly cap: CloudCap | null;
}

export interface AshVeil {
  readonly amount: number;
  readonly fromM: number;
  readonly reachM: number;
  readonly wideM: number;
}

export interface DustRoll {
  readonly amount: number;
  readonly fromM: number;
  readonly reachM: number;
  readonly highM: number;
  readonly wideM: number;
}

export interface CloudLook {
  readonly amount: number;
  readonly density: number;
  readonly thinStart: number;
  readonly thinEnd: number;
  readonly fade: number;
  readonly yields: boolean;
  readonly key: Direction;
  readonly pace: number;
  readonly grain: number;
  readonly curl: number;
  readonly wisp: number;
  readonly tone: ColorRepresentation;
  readonly footTone: ColorRepresentation;
  readonly ashTone: ColorRepresentation;
  readonly dustTone: ColorRepresentation;
  readonly ash: AshVeil;
  readonly dust: DustRoll;
}

export interface CloudRoom {
  readonly low: Point;
  readonly high: Point;
}

export const CAP_DRIFT = 0.24;
const PUFF_ROOM = 1.45;
const BEND_ROOM = 1.3;
const TOP_ROOM = 1.05;
const BELOW_M = 500;
const ASH = { reach: 2, spread: 0.3 } as const;
const DUST_ROOM = 2.6;

export function cloudRoom(
  { from, span, startM, topM, growth, bend, cap }: CloudShape,
  { ash, dust }: Pick<CloudLook, 'ash' | 'dust'>,
  way: readonly [east: number, south: number],
): CloudRoom {
  const ashReach = ash.amount > 0 ? ash.reachM * ASH.reach : 0;
  const dustReach = dust.amount > 0 ? dust.fromM + dust.reachM : 0;
  const lean = bend * topM * BEND_ROOM + (cap ? cap.spreadM * CAP_DRIFT : 0);
  const reach = Math.max(lean, ashReach, dustReach);
  const side =
    Math.hypot(...span) +
    Math.max(
      (startM + growth * topM) * PUFF_ROOM,
      ash.wideM + ASH.spread * reach,
      dust.wideM * DUST_ROOM,
    );
  const pad = Math.max(side, cap ? cap.spreadM * PUFF_ROOM : 0);
  const [east, south] = way.map((share) => share * reach);
  return {
    low: [from[0] + Math.min(east, 0) - pad, from[1] - BELOW_M, from[2] + Math.min(south, 0) - pad],
    high: [
      from[0] + Math.max(east, 0) + pad,
      from[1] + topM * TOP_ROOM + (cap ? cap.thickM * PUFF_ROOM : 0),
      from[2] + Math.max(south, 0) + pad,
    ],
  };
}
