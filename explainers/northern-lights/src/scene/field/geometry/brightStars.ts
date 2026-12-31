import type { Site } from '../../../ids';
import { CHURCHILL, SIDEREAL_DEG } from '../../../model';
import { BRIGHT_STARS } from './brightStars.data';

export interface BrightStar {
  readonly over: Site;
  readonly magnitude: number;
  readonly colour: number;
}

const BYTES = 4;
const FIELDS = {
  colour: { shift: 0, most: 15, from: -0.4, to: 2 },
  magnitude: { shift: 4, most: 31, from: -1.5, to: 5 },
  declination: { shift: 9, most: 2047, from: -90, to: 90 },
  rightAscension: { shift: 20, most: 4095, from: 0, to: 360 },
} as const;
const GREENWICH_DEG = SIDEREAL_DEG - CHURCHILL.longitude;

export function readBrightStars(): readonly BrightStar[] {
  const bytes = Uint8Array.from(atob(BRIGHT_STARS), (letter) => letter.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  return Array.from({ length: bytes.length / BYTES }, (_, star) => {
    const packed = view.getUint32(star * BYTES, true);
    const read = ({ shift, most, from, to }: (typeof FIELDS)[keyof typeof FIELDS]) =>
      from + (((packed >>> shift) & most) / most) * (to - from);
    return {
      over: {
        latitude: read(FIELDS.declination),
        longitude: read(FIELDS.rightAscension) - GREENWICH_DEG,
      },
      magnitude: read(FIELDS.magnitude),
      colour: read(FIELDS.colour),
    };
  });
}
