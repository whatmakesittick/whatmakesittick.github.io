import { Group, Object3D, Vector3 } from 'three';
import { smoothstep } from '@core/math';
import type { FlightReading, ForceReading, PodKind, StationId } from '../../../ids';
import { FORCE_M_PER_WEIGHT } from '../../../model/forces';
import { MOTOR_UNIT, STATIONS, TAIL_POD, TIP_POD } from '../../../model/layout';
import type { PartContext } from '../context';
import type { DiscFrame } from '../types';
import { ArrowBatch } from './arrows';
import { ARROW_STYLES, FORCES } from './constants';
import type { ArrowStyle } from './constants';
import type { EffectsPalette } from './palette';

const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const CENTRE = new Vector3();
const NOSE_M: Readonly<Record<PodKind, number>> = {
  tip: TIP_POD.noseAhead,
  inboard: MOTOR_UNIT.noseAhead,
  tail: TAIL_POD.noseAhead,
};
const SHAFT_CAPACITY = 64;
const HEAD_CAPACITY = 12;

export interface UpArrow {
  pad: number;
  wing: number;
  held: number;
  missing: number;
}

export function emptyUpArrow(): UpArrow {
  return { pad: 0, wing: 0, held: 0, missing: 0 };
}

export function upArrow(forces: ForceReading, target: UpArrow = emptyUpArrow()): UpArrow {
  target.pad = FORCE_M_PER_WEIGHT * forces.ground;
  target.wing = target.pad + FORCE_M_PER_WEIGHT * forces.wing;
  target.held = FORCE_M_PER_WEIGHT * forces.heldUp;
  target.missing =
    forces.shortfall > FORCES.minShortfall ? FORCE_M_PER_WEIGHT * forces.shortfall : 0;
  return target;
}

export function spinnerTipM(station: StationId): number {
  return NOSE_M[STATIONS[station].kind] + FORCES.spinnerStretchM;
}

export function propellerArrowM(disc: DiscFrame, propTotal: number): number {
  if (disc.stopped) return 0;
  return FORCES.propellerGain * FORCE_M_PER_WEIGHT * disc.share * propTotal;
}

export class ForceArrows {
  readonly group = new Group();
  readonly anchor = new Object3D();
  private readonly batch: ArrowBatch;
  private readonly palette: EffectsPalette;
  private readonly up = emptyUpArrow();
  private readonly origin = new Vector3();
  private readonly axis = new Vector3();
  private readonly ahead = new Vector3();
  private readonly corner = new Vector3();
  private readonly part: ArrowStyle = { ...ARROW_STYLES.part };

  constructor(context: PartContext, palette: EffectsPalette) {
    this.palette = palette;
    this.batch = new ArrowBatch(context, SHAFT_CAPACITY, HEAD_CAPACITY, palette.weight);
    this.group.add(this.batch.shafts, this.batch.heads, this.anchor);
  }

  update(flight: FlightReading, discs: readonly DiscFrame[]): void {
    this.batch.begin();
    this.drawBalance(flight.forces);
    for (let index = 0; index < discs.length; index++) {
      this.drawPropeller(discs[index], flight.forces.propTotal);
    }
    this.batch.end();
  }

  private drawBalance(forces: ForceReading): void {
    const { main, propeller } = ARROW_STYLES;
    const { weight, wingLift, propLift, shortfall } = this.palette;
    const up = upArrow(forces, this.up);
    const shaftEnd = up.held - main.headLength;
    this.batch.arrow(CENTRE, DOWN, FORCE_M_PER_WEIGHT, main, weight);
    this.batch.shaft(CENTRE, UP, 0, Math.min(up.pad, shaftEnd), main, weight);
    this.batch.shaft(CENTRE, UP, up.pad, Math.min(up.wing, shaftEnd), main, wingLift);
    this.batch.shaft(CENTRE, UP, up.wing, shaftEnd, main, propLift);
    const propellersOnTop = up.held - up.wing > main.headLength / 2;
    this.batch.head(CENTRE, UP, up.held, main, propellersOnTop ? propLift : wingLift);
    this.batch.shaft(CENTRE, UP, up.held, up.held + up.missing, propeller, shortfall, true);
    this.anchor.position.set(0, up.held - main.headLength, 0);
  }

  private drawPropeller(disc: DiscFrame, propTotal: number): void {
    const length = propellerArrowM(disc, propTotal);
    if (length <= FORCES.shown) return;
    const { propeller } = ARROW_STYLES;
    const tone = this.palette.propLift;
    this.axis.set(...disc.axis).normalize();
    this.origin.set(...disc.centre).addScaledVector(this.axis, spinnerTipM(disc.station));
    this.batch.arrow(this.origin, this.axis, length, propeller, tone);
    if (disc.station !== FORCES.partStation) return;
    const lift = this.axis.y * length;
    this.ahead.set(this.axis.x, 0, this.axis.z);
    const forward = this.ahead.length() * length;
    const grown = smoothstep(Math.min(forward, lift), FORCES.partFadeM.from, FORCES.partFadeM.to);
    if (grown <= 0) return;
    this.part.shaft = ARROW_STYLES.part.shaft * grown;
    this.part.head = ARROW_STYLES.part.head * grown;
    this.ahead.normalize();
    this.batch.arrow(this.origin, this.ahead, forward, this.part, tone, true);
    this.corner.copy(this.origin).addScaledVector(this.ahead, forward);
    this.batch.arrow(this.corner, UP, lift, this.part, tone, true);
  }
}
