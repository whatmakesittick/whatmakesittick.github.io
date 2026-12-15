import { FULL_TURN, smoothstep } from '@core/math';
import { riverCentreZ } from './layout';

const BUTTRESSES = {
  broad: { amplitude: 2.4, wavelength: 53, phase: 1.3 },
  ribs: { amplitude: 1.5, wavelength: 23, phase: 0.4 },
  swell: { wavelength: 97, floor: 0.35 },
} as const;
const UNSHIFT_STEPS = 12;
const FACE = { lip: [-69, -63], foot: [-40, -35] } as const;

function wave(x: number, wavelength: number, phase = 0): number {
  return Math.sin((x / wavelength) * FULL_TURN + phase);
}

export function heelShift(x: number): number {
  const { broad, ribs, swell } = BUTTRESSES;
  const swelling = swell.floor + (1 - swell.floor) * Math.abs(wave(x, swell.wavelength));
  return (
    broad.amplitude * wave(x, broad.wavelength, broad.phase) +
    ribs.amplitude * swelling * wave(x, ribs.wavelength, ribs.phase)
  );
}

export function cliffFace(offset: number): number {
  return smoothstep(offset, ...FACE.lip) * (1 - smoothstep(offset, ...FACE.foot));
}

export function unshiftedZ(x: number, z: number): number {
  const centre = riverCentreZ(x);
  const shift = heelShift(x);
  let offset = z - centre;
  for (let step = 0; step < UNSHIFT_STEPS; step += 1) {
    offset = z - centre - shift * cliffFace(offset);
  }
  return centre + offset;
}
