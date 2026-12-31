import type { Vector3 } from 'three';
import { Group } from 'three';
import { clamp } from '@core/math';
import type { ArcReading, AssemblyState, LightReading } from '../../ids';
import {
  ARC_COUNT,
  CHANNELS,
  COLOURS,
  FILTER_WEIGHTS,
  emissionAt,
  kmOfRow,
  placeAt,
  ringPlace,
  rowOfKm,
} from '../../model';
import { auroraPlace, radiiAt, siteOn } from '../stage';
import { Ribbon } from './shared';

const STEPS = 140;
const ROWS_KM = [84, 92, 100, 106, 112, 122, 140, 175, 220, 290, 380] as const;
const FOLDS = [
  { km: 16, length: 41, seconds: 70 },
  { km: 8, length: 15, seconds: 31 },
] as const;
const BRIGHTEST = 0.8;
const DIM = 0.55;
const GLOW_POWER = 0.7;
const FULL_GREEN = emissionAt(5, 114)[0];

type Place = (point: Vector3) => Vector3;

export interface Glow {
  readonly color: readonly [number, number, number];
  readonly light: number;
}

export function glowAt(keV: number, km: number, filter: LightReading['filter']): Glow {
  const channels = emissionAt(keV, kmOfRow(rowOfKm(km)));
  const weights = FILTER_WEIGHTS[filter];
  const sum = [0, 0, 0];
  CHANNELS.forEach((channel, index) =>
    COLOURS[channel].forEach((part, place) => {
      sum[place] += (part * channels[index] * weights[index]) / FULL_GREEN;
    }),
  );
  const light = Math.max(...sum, 1e-6);
  return { color: [sum[0] / light, sum[1] / light, sum[2] / light], light: light ** GLOW_POWER };
}

export function foldKm({ fold, seed }: ArcReading, eastKm: number, seconds: number): number {
  return FOLDS.reduce(
    (sum, { km, length, seconds: period }) =>
      sum + fold * km * Math.sin(eastKm / length + seed + seconds / period),
    0,
  );
}

export class Curtains {
  readonly group = new Group();
  private readonly arcs = Array.from(
    { length: ARC_COUNT },
    () => new Ribbon(STEPS, ROWS_KM.length),
  );
  private readonly place: Place;

  constructor(place: Place) {
    this.place = place;
    this.group.add(...this.arcs.map(({ mesh }) => mesh));
  }

  show({ arcs, burst, capture, light, seconds }: AssemblyState): void {
    const shown = burst.kilorayleigh * capture.gain * light.gain ** GLOW_POWER;
    arcs.forEach((arc, index) => {
      const keV = light.energyKeV ?? arc.energyKeV;
      const glows = ROWS_KM.map((km) => glowAt(keV, km, light.filter));
      for (let step = 0; step < STEPS; step += 1) {
        const share = step / (STEPS - 1);
        const east = -arc.westKm + (arc.westKm + arc.eastKm) * share;
        const north = arc.northKm + foldKm(arc, east, seconds);
        const ends = Math.min(1, 6 * share, 6 * (1 - share));
        glows.forEach((glow, row) => {
          const place = this.place(auroraPlace(east, north, ROWS_KM[row]));
          const alpha = clamp(glow.light * arc.weight * shown * ends * DIM, 0, BRIGHTEST);
          this.arcs[index].set(step, row, place, glow.color, alpha);
        });
      }
      this.arcs[index].commit();
    });
  }
}

const RING_STEPS = 181;
const RING_KM = [100, 112, 160, 260] as const;
const RING_SHARES = [0.12, 0.5, 0.85] as const;
const RING_KEV = 5;
const NIGHT_SHARE = 0.45;
const BAND = [0, 0.2, 0.5, 0.8, 1] as const;
const BAND_LIGHT = [0, 0.5, 0.7, 0.5, 0] as const;
const BAND_KM = 112;

export class Ring {
  readonly group = new Group();
  private readonly ribbons = RING_SHARES.map(() => new Ribbon(RING_STEPS, RING_KM.length));

  private readonly band = new Ribbon(RING_STEPS, BAND.length);

  constructor() {
    this.group.add(this.band.mesh, ...this.ribbons.map(({ mesh }) => mesh));
  }

  show({ ring, light }: AssemblyState): void {
    const strength = ring.night ? ring.strength * NIGHT_SHARE : ring.strength;
    const keV = light.energyKeV ?? RING_KEV;
    const glows = RING_KM.map((km) => glowAt(keV, km, light.filter));
    const seen = glowAt(keV, BAND_KM, light.filter);
    for (let step = 0; step < RING_STEPS; step += 1) {
      const hour = ((step / (RING_STEPS - 1)) * 2 - 1) * Math.PI;
      const shown = strength * (0.35 + 0.65 * Math.cos(hour / 2) ** 2);
      const at = (share: number, km: number) =>
        siteOn(placeAt(ringPlace(ring, share, hour)), radiiAt(km));
      BAND.forEach((share, row) => {
        const glow = seen.light * shown * BAND_LIGHT[row];
        this.band.set(step, row, at(share, BAND_KM), seen.color, glow);
      });
      RING_SHARES.forEach((share, index) =>
        glows.forEach((glow, row) =>
          this.ribbons[index].set(
            step,
            row,
            at(share, RING_KM[row]),
            glow.color,
            glow.light * shown,
          ),
        ),
      );
    }
    [this.band, ...this.ribbons].forEach((ribbon) => ribbon.commit());
  }
}
