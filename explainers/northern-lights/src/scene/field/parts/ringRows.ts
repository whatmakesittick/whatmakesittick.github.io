import { Vector3 } from 'three';
import { FULL_TURN, smoothstep } from '@core/math';
import type { AssemblyState } from '../../../ids';
import { placeAt, ringPlace, twinOf } from '../../../model';
import { POINTS } from '../constants';
import { earthToField } from '../frame';
import type { LineSheet } from '../lineSheet';
import { toneOf } from '../lineSheet';
import { siteOn } from '../../stage';

const SHARES = [0.12, 0.45, 0.85] as const;
export const RING_ROWS = SHARES.length * 2;

const TONE = toneOf('#5cf0a0');
const PALE = toneOf('#b9ffd9');
const HEIGHT = 1.035;
const REST = 0.16;
const FLARE = { from: 4, to: 320, gain: 4.6, narrow: 1.1 } as const;

export function flareOf({ burst }: Pick<AssemblyState, 'burst'>): number {
  return smoothstep(Math.log(burst.kilorayleigh), Math.log(FLARE.from), Math.log(FLARE.to)) ** 1.6;
}

export function glowSpots({ ring, sun }: Pick<AssemblyState, 'ring' | 'sun'>): readonly Vector3[] {
  const toField = earthToField(sun);
  const spot = ringPlace(ring, 0.4, 0);
  return [placeAt(spot), twinOf(spot)].map((site) => siteOn(site, 1.06).applyMatrix3(toField));
}

export function drawRing(sheet: LineSheet, first: number, state: AssemblyState): void {
  const { ring, sun } = state;
  const toField = earthToField(sun);
  const flare = flareOf(state);
  const place = new Vector3();
  SHARES.forEach((share, circle) => {
    ([1, -1] as const).forEach((way, half) => {
      const row = first + circle * 2 + half;
      for (let point = 0; point < POINTS; point += 1) {
        const hour = (point / (POINTS - 1)) * FULL_TURN - Math.PI;
        const spot = ringPlace(ring, share, hour);
        const site = way === 1 ? placeAt(spot) : twinOf(spot);
        place.copy(siteOn(site, HEIGHT)).applyMatrix3(toField);
        const midnight = Math.exp(-((hour / FLARE.narrow) ** 2));
        const own = 1 - 0.45 * Math.abs(share - 0.45);
        sheet.place(row, point, place.x, place.y, place.z, -1);
        sheet.paint(
          row,
          point,
          flare * midnight > 0.4 ? PALE : TONE,
          own * (REST * (0.6 + 0.6 * midnight) + flare * FLARE.gain * (0.08 + midnight)),
        );
      }
    });
  });
}
