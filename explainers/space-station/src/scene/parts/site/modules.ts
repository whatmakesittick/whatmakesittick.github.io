import { Matrix4, Vector3 } from 'three';
import { smoothstep } from '@core/math';
import type { RepairReading } from '../../../ids';
import { mixFrames, placeOf } from './frames';
import { PUMP_SLIDE_LENGTH } from '../../../model/site';
import { PARKED_OLD, STOWED_SPARE } from './place';

const SWEEP = new Vector3(-0.4, 1.5, -0.3);

const slidOut = (share: number): Matrix4 =>
  new Matrix4().makeTranslation(0, PUMP_SLIDE_LENGTH * share, 0);

function carried(from: Matrix4, to: Matrix4, share: number): Matrix4 {
  const eased = smoothstep(share);
  const frame = mixFrames(from, to, eased);
  const bow = Math.sin(eased * Math.PI);
  return frame.setPosition(placeOf(frame).addScaledVector(SWEEP, bow));
}

export const oldSlideOf = ({ oldSlide }: RepairReading): number => smoothstep(oldSlide);
export const spareSlideOf = ({ spareSlide }: RepairReading): number => 1 - smoothstep(spareSlide);

export function oldModuleAt(repair: RepairReading): Matrix4 {
  if (repair.oldCarry <= 0) return slidOut(oldSlideOf(repair));
  return carried(slidOut(1), PARKED_OLD, repair.oldCarry);
}

export function spareModuleAt(repair: RepairReading): Matrix4 {
  if (repair.spareCarry >= 1) return slidOut(spareSlideOf(repair));
  return carried(STOWED_SPARE, slidOut(1), repair.spareCarry);
}
