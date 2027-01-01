import type { Site } from '../../../ids';
import { CHURCHILL, SIDEREAL_DEG } from '../../../model';
import { readStars } from '../../geometry/starData';
import { starsData } from '../../geometry/stars.data';

export interface BrightStar {
  readonly over: Site;
  readonly magnitude: number;
  readonly colour: number;
}

const BRIGHTEST = 520;
const GREENWICH_DEG = SIDEREAL_DEG - CHURCHILL.longitude;

export function readBrightStars(): readonly BrightStar[] {
  const { rightAscensionDeg, declinationDeg, magnitude, colour } = readStars(starsData);
  return Array.from({ length: BRIGHTEST }, (_, star) => ({
    over: {
      latitude: declinationDeg[star],
      longitude: rightAscensionDeg[star] - GREENWICH_DEG,
    },
    magnitude: magnitude[star],
    colour: colour[star],
  }));
}
