import { clamp } from '@core/math';
import type { StopId } from '../../ids';
import { CHEST_TOP_Y, KEY_NOTES, pipeX, pipeZ } from '../../model/layout';
import { pipeSize } from '../../model/scale';
import { STOP_FAMILY, pipesOfKey } from '../../model/stops';
import { HOLE } from '../constants';

export interface RankPipe {
  stop: StopId;
  note: number;
  rank: number;
  x: number;
  z: number;
  diameterM: number;
  footM: number;
  lengthM: number;
}

export function keyPipes(note: number): readonly RankPipe[] {
  return pipesOfKey(note).map(({ stop, rank, hz }) => ({
    stop,
    note,
    rank,
    x: pipeX(note),
    z: pipeZ(stop, rank),
    ...pipeSize(STOP_FAMILY[stop], hz),
  }));
}

export const ALL_PIPES: readonly RankPipe[] = KEY_NOTES.flatMap(keyPipes);

export function mouthY(pipe: Pick<RankPipe, 'footM'>): number {
  return CHEST_TOP_Y + pipe.footM;
}

export function topY(pipe: Pick<RankPipe, 'footM' | 'lengthM'>): number {
  return CHEST_TOP_Y + pipe.footM + pipe.lengthM;
}

export function holeRadius(diameterM: number): number {
  return clamp(diameterM * HOLE.share, HOLE.minM, HOLE.maxM);
}
