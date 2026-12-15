import { describe, expect, it } from 'vitest';
import { G } from '../../../model/constants';
import { MOTORS_CHOICES, RIDER_KGS } from '../../../ids';
import { CYCLE_SECONDS, flightAt } from '../../../model/flight';
import { dragN } from '../../../model/forces';
import { totalMassKg } from '../../../model/hover';
import { WEIGHT_ARROW_M } from '../../../model/forces';
import { boardQuaternion } from '../../pose';
import { FORCES } from './constants';
import { shaftPieces } from './arrows';
import { forcePlans, ringLoads, systemCentre } from './forces';

const RIDER_KG = 75;
const SAMPLE_S = 0.1;

function plansAt(phase: number, motors: 'all' | 'oneOut' = 'all') {
  const flight = flightAt(phase, RIDER_KG, motors);
  const inverse = boardQuaternion(flight).invert();
  return { flight, plans: forcePlans(flight, RIDER_KG, inverse) };
}

describe('force arrows', () => {
  it('draws the weight 1.2 m down from the shifted centre of mass', () => {
    const { flight, plans } = plansAt(12);
    const [weight] = plans;
    expect(weight.length).toBeCloseTo(WEIGHT_ARROW_M, 6);
    expect(weight.origin).toEqual(systemCentre(flight, RIDER_KG));
    expect(weight.direction[1]).toBeCloseTo(-1, 6);
    expect(Math.abs(weight.origin[2])).toBeGreaterThan(0);
  });

  it('scales the motor arrows two times the difference from the mean', () => {
    const { flight, plans } = plansAt(13, 'oneOut');
    const motors = plans.filter((plan) => plan.style === 'motor');
    expect(motors).toHaveLength(9);
    const working = flight.motorThrustsN.filter((_, index) => index !== flight.stopped);
    const mean = working.reduce((sum, value) => sum + value, 0) / working.length;
    const busiest = Math.max(...working);
    const longest = Math.max(...motors.map((plan) => plan.length));
    expect(longest).toBeCloseTo(FORCES.motorMeanM * (1 + 2 * (busiest / mean - 1)), 6);
    expect(Math.min(...motors.map((plan) => plan.length))).toBeGreaterThan(0);
  });

  it.each(
    RIDER_KGS.flatMap((riderKg) => MOTORS_CHOICES.map((motors) => [riderKg, motors] as const)),
  )(
    'never draws a working motor arrow of zero or negative length for %i kg with %s',
    (riderKg, motors) => {
      for (let phase = 0; phase <= CYCLE_SECONDS; phase += SAMPLE_S) {
        const flight = flightAt(phase, riderKg, motors);
        const inverse = boardQuaternion(flight).invert();
        const arrows = forcePlans(flight, riderKg, inverse).filter(
          (plan) => plan.style === 'motor',
        );
        const working = flight.motorThrustsN.filter(
          (thrust, index) => index !== flight.stopped && thrust > 0,
        );
        expect(arrows).toHaveLength(working.length);
        arrows.forEach((arrow) => expect(arrow.length).toBeGreaterThan(0));
      }
    },
  );

  it('dashes horizontal thrust and drag ten times longer in the cruise', () => {
    const { flight, plans } = plansAt(30);
    const [, , sideways, drag] = plans;
    expect(sideways.dashed && drag.dashed).toBe(true);
    expect(sideways.length).toBeCloseTo(drag.length, 2);
    expect(drag.length).toBeCloseTo(
      (WEIGHT_ARROW_M * 10 * dragN(flight.speed)) / (totalMassKg(RIDER_KG) * G),
      6,
    );
    expect(sideways.direction[0]).toBeGreaterThan(0.99);
    expect(drag.direction[0]).toBeLessThan(-0.99);
  });

  it('cuts dashed shafts into gaps and leaves room for the head', () => {
    const style = { shaft: 0.01, head: 0.04, headLength: 0.1 };
    const pieces = shaftPieces(1, style, true);
    expect(pieces.length).toBeGreaterThan(5);
    expect(pieces[pieces.length - 1][1]).toBeLessThanOrEqual(0.9 + 1e-9);
    expect(shaftPieces(1, style, false)).toEqual([[0, 0.9]]);
  });

  it('brightens the tip-path rings of busy motors and darkens the stopped one', () => {
    const flight = flightAt(13, RIDER_KG, 'oneOut');
    const loads = ringLoads(flight);
    expect(loads[0]).toBe(0);
    const busiest = flight.motorThrustsN.indexOf(Math.max(...flight.motorThrustsN));
    expect(loads[busiest]).toBe(Math.max(...loads));
  });
});
