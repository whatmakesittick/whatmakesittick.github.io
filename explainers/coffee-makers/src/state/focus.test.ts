import { describe, expect, it } from 'vitest';
import { MACHINE_NAME_PARTS, MACHINE_PARTS, PART_IDS } from '../ids';
import { PATH_STEP_PARTS } from '../model/path';
import { focusParts, labelsFor } from './focus';

describe('focusParts', () => {
  it('keeps an empty highlight empty', () => {
    expect(focusParts({ highlight: [] }, { machine: 'moka', pathStep: null })).toEqual([]);
  });

  it('keeps the parts of the chosen machine', () => {
    const result = focusParts({ highlight: PART_IDS }, { machine: 'drip', pathStep: null });
    expect([...result]).toEqual([...MACHINE_PARTS.drip]);
  });

  it('falls back to the machine parts when none match', () => {
    const result = focusParts(
      { highlight: ['espressoTank', 'espressoPump'] },
      { machine: 'moka', pathStep: null },
    );
    expect(result).toBe(MACHINE_PARTS.moka);
  });

  it('lets the path step override the highlight', () => {
    const result = focusParts({ highlight: [] }, { machine: 'espresso', pathStep: 'pump' });
    expect(result).toBe(PATH_STEP_PARTS.pump);
  });
});

describe('labelsFor', () => {
  it('keeps the chosen machine parts and the three machine names', () => {
    const result = labelsFor(
      ['mokaPot', 'dripMachine', 'espressoMachine', 'mokaBoiler', 'dripRiser', 'espressoPump'],
      'moka',
    );
    expect(result).toEqual(['mokaPot', 'dripMachine', 'espressoMachine', 'mokaBoiler']);
  });

  it('drops other machines parts that are not names', () => {
    const result = labelsFor(['dripRiser', 'espressoPump', MACHINE_NAME_PARTS.moka], 'drip');
    expect(result).toEqual(['dripRiser', 'mokaPot']);
  });
});
