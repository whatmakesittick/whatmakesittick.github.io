import type { Inputs, SunReading } from '../ids';
import { circumstancesOf, lookAt } from './local';
import type { Circumstances } from './local';
import { angleOf } from './rim';

export const FILTER_OFF_S = 20;

function contactsOf(
  { event, place, moonKm }: Inputs,
  { kind, c2, c3 }: Circumstances,
): SunReading['contacts'] {
  if (kind !== 'total' || c2 === null || c3 === null) return null;
  const opposite = (ut: number) => {
    const [right, up] = lookAt(event, place, ut, moonKm).offset;
    return angleOf([-right, -up]);
  };
  return { second: opposite(c2), third: opposite(c3) };
}

function needsFilter(ut: number, { kind, c2, c3 }: Circumstances): boolean {
  if (kind !== 'total' || c2 === null || c3 === null) return true;
  return ut < c2 - FILTER_OFF_S || ut > c3 + FILTER_OFF_S;
}

export function sunAt(inputs: Inputs, ut: number): SunReading {
  const { event, place, moonKm, exposure, preset, view } = inputs;
  const circumstances = circumstancesOf(event, place, moonKm);
  return {
    look: lookAt(event, place, ut, moonKm),
    zenithAngle: circumstances.zenithAngle,
    contacts: contactsOf(inputs, circumstances),
    filter: view.glasses || needsFilter(ut, circumstances),
    exposure,
    outline: preset === 'discs',
  };
}
