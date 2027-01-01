import { toDegrees, toRadians } from '@core/math';
import type { Site } from '../ids';
import { POLE } from './scale';

export interface MagneticPlace {
  readonly latitude: number;
  readonly turnDeg: number;
}

const POLE_SINE = Math.sin(toRadians(POLE.latitude));
const POLE_COSINE = Math.cos(toRadians(POLE.latitude));
const FIT = { shift: 7.75, perDegree: 0.3, at: 60, middle: 58, width: 37 } as const;
const ROUNDS = 6;

export function dipoleOf({ latitude, longitude }: Site): MagneticPlace {
  const [sine, cosine] = [Math.sin(toRadians(latitude)), Math.cos(toRadians(latitude))];
  const across = toRadians(longitude - POLE.longitude);
  return {
    latitude: toDegrees(Math.asin(sine * POLE_SINE + cosine * POLE_COSINE * Math.cos(across))),
    turnDeg: toDegrees(
      Math.atan2(
        cosine * Math.sin(across),
        POLE_SINE * cosine * Math.cos(across) - POLE_COSINE * sine,
      ),
    ),
  };
}

export function siteOfDipole({ latitude, turnDeg }: MagneticPlace): Site {
  const [sine, cosine] = [Math.sin(toRadians(latitude)), Math.cos(toRadians(latitude))];
  const turn = toRadians(turnDeg);
  const north = sine * POLE_SINE - cosine * POLE_COSINE * Math.cos(turn);
  const along = sine * POLE_COSINE + cosine * POLE_SINE * Math.cos(turn);
  const across = Math.atan2(cosine * Math.sin(turn), along);
  return {
    latitude: toDegrees(Math.asin(north)),
    longitude: POLE.longitude + toDegrees(across),
  };
}

function shiftAt({ latitude, turnDeg }: MagneticPlace): number {
  const { shift, perDegree, at, middle, width } = FIT;
  return (shift + perDegree * (at - latitude)) * Math.exp(-(((turnDeg - middle) / width) ** 2));
}

export function magneticOf(site: Site): MagneticPlace {
  const dipole = dipoleOf(site);
  return { latitude: dipole.latitude - shiftAt(dipole), turnDeg: dipole.turnDeg };
}

export function placeAt({ latitude, turnDeg }: MagneticPlace): Site {
  let dipole = latitude;
  for (let round = 0; round < ROUNDS; round += 1) {
    dipole = latitude + shiftAt({ latitude: dipole, turnDeg });
  }
  return siteOfDipole({ latitude: Math.min(dipole, 90), turnDeg });
}

export function twinOf({ latitude, turnDeg }: MagneticPlace): Site {
  return siteOfDipole({ latitude: -latitude, turnDeg });
}
