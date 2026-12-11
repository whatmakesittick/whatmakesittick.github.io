import { describe, expect, it } from 'vitest';
import { MACHINE_PARTS } from '../ids';
import { PATH_STEP_IDS, PATH_STEP_PARTS } from './path';

describe('PATH_STEP_PARTS', () => {
  it('names only espresso parts for every step', () => {
    PATH_STEP_IDS.forEach((step) => {
      expect(PATH_STEP_PARTS[step].length).toBeGreaterThan(0);
      PATH_STEP_PARTS[step].forEach((part) => expect(MACHINE_PARTS.espresso).toContain(part));
    });
  });
});
