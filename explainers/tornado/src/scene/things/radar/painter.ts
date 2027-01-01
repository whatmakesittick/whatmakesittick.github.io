import { clamp } from '@core/math';
import type { RadarReading } from '../../../ids';
import {
  RADAR_AREA,
  RAIN_CODE,
  WIND_CODE,
  beamAt,
  rainAt,
  weatherAt,
  windAlongBeam,
} from '../../../model';

export const FINEST_M = 400;
export const MOST_COLUMNS = Math.ceil(RADAR_AREA.sizeM / FINEST_M);

const SAMPLE_M = 600;
const MOST_SAMPLES = 6;
const LAYERS = [1 / 6, 1 / 2, 5 / 6] as const;
const MOST_CODE = 255;

export interface Painting {
  readonly cellM: number;
  readonly columns: number;
  readonly codes: Uint8Array;
}

export function* paintRows({
  signal,
  distanceKm,
  minute,
}: Pick<RadarReading, 'signal' | 'distanceKm' | 'minute'>): Generator<void, Painting, void> {
  const { bottomM, topM, widthM } = beamAt(distanceKm);
  const cellM = Math.max(FINEST_M, widthM);
  const columns = Math.ceil(RADAR_AREA.sizeM / cellM);
  const samples = clamp(Math.round(cellM / SAMPLE_M), 1, MOST_SAMPLES);
  const heights = LAYERS.map((share) => bottomM + (topM - bottomM) * share);
  const count = samples ** 2 * heights.length;
  const weather = weatherAt(minute);
  const codes = new Uint8Array(columns ** 2);
  const isWind = signal === 'wind';
  for (let cell = 0; cell < codes.length; cell += 1) {
    const west = RADAR_AREA.west + (cell % columns) * cellM;
    const north = RADAR_AREA.north + Math.floor(cell / columns) * cellM;
    let [rain, wind] = [0, 0];
    for (let sample = 0; sample < samples ** 2; sample += 1) {
      const x = west + (((sample % samples) + 0.5) / samples) * cellM;
      const z = north + ((Math.floor(sample / samples) + 0.5) / samples) * cellM;
      for (const heightM of heights) {
        rain += rainAt(x, z, heightM, weather);
        if (isWind) wind += windAlongBeam(x, z, heightM, weather);
      }
    }
    const code = isWind
      ? WIND_CODE.middle + wind / count / WIND_CODE.step
      : rain / count / RAIN_CODE.step;
    codes[cell] = rain / count < RAIN_CODE.silent ? 0 : clamp(Math.round(code), 1, MOST_CODE);
    if (cell % columns === columns - 1) yield;
  }
  return { cellM, columns, codes };
}
