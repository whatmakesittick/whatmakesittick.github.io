import { describe, expect, it } from 'vitest';
import type { Point } from '../../ids';
import {
  FULL_POWER,
  HELIUM_RADIUS_M,
  HELIUM_TO_NEUTRON_SPEED,
  MEETING_POINT,
  NEUTRON_FLIGHT_M,
  axisDistance,
  reactionAt,
} from '../../model';
import { flownAt, heliumTrack, neutronDistance } from './reactionTracks';
import { NUCLEON_IDS, NUCLEON_RADIUS_M, nucleonPlace } from './nucleons';
import type { NucleonId } from './nucleons';

const BURN_START = 21;
const HELIUM_IDS = NUCLEON_IDS.filter((id) => id !== 'deuteronNeutron');

function reactionWith(share: number) {
  return reactionAt(BURN_START + share * 2, FULL_POWER.fusion);
}

function between(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function closest(ids: readonly NucleonId[], share: number): number {
  const places = ids.map((id) => nucleonPlace(id, reactionWith(share)));
  return Math.min(
    ...places.flatMap((a, index) => places.slice(index + 1).map((b) => between(a, b))),
  );
}

describe('nucleons', () => {
  it('starts as a pair and a triplet, apart from each other', () => {
    const reaction = reactionWith(0);
    NUCLEON_IDS.forEach((id) => {
      const home = id.startsWith('deuteron') ? reaction.deuteron : reaction.triton;
      expect(between(nucleonPlace(id, reaction), home)).toBeLessThan(2 * NUCLEON_RADIUS_M);
    });
  });

  it('ends as four together and one that left with the neutron', () => {
    const reaction = reactionWith(0.9);
    HELIUM_IDS.forEach((id) =>
      expect(between(nucleonPlace(id, reaction), reaction.helium)).toBeLessThan(
        2 * NUCLEON_RADIUS_M,
      ),
    );
    expect(between(nucleonPlace('deuteronNeutron', reaction), reaction.neutron)).toBeCloseTo(0);
  });

  it('keeps the balls countable before and after the merge', () => {
    expect(closest(NUCLEON_IDS, 0.1)).toBeGreaterThan(1.8 * NUCLEON_RADIUS_M);
    expect(closest(HELIUM_IDS, 0.6)).toBeGreaterThan(1.8 * NUCLEON_RADIUS_M);
  });

  it('never jumps from one frame to the next', () => {
    const step = 0.002;
    for (let share = 0; share < 1 - step; share += step) {
      NUCLEON_IDS.forEach((id) => {
        const moved = between(
          nucleonPlace(id, reactionWith(share)),
          nucleonPlace(id, reactionWith(share + step)),
        );
        expect(moved).toBeLessThan(0.02);
      });
    }
  });
});

describe('reaction tracks', () => {
  it('flies the neutron from the merge to the end', () => {
    expect(flownAt(0.4)).toBe(0);
    expect(neutronDistance(1)).toBeCloseTo(NEUTRON_FLIGHT_M);
    const { neutron } = reactionWith(0.7);
    expect(axisDistance(neutron) - axisDistance(MEETING_POINT)).toBeCloseTo(neutronDistance(0.7));
  });

  it('draws the helium track close to the field line, 13 parts long for 51', () => {
    const track = heliumTrack();
    track.computeBoundingBox();
    const height = track.boundingBox?.max.y ?? 0;
    expect(height).toBeGreaterThan(HELIUM_RADIUS_M * 0.9);
    expect(height).toBeLessThan(HELIUM_RADIUS_M * 1.6);
    const reach = (track.boundingBox?.max.x ?? 0) - MEETING_POINT[0];
    expect(reach).toBeLessThan(NEUTRON_FLIGHT_M * HELIUM_TO_NEUTRON_SPEED);
    track.dispose();
  });
});
