import { describe, expect, it } from 'vitest';
import type { SpeechInputs } from '../model/speech';
import { pipeStage } from './pipeReadouts';

const HELD: SpeechInputs = { phase: 700, note: 48, stops: ['principal8'], blower: true };

describe('pipe stage', () => {
  it('walks through the life of the note', () => {
    const phases = [0, 150, 250, 305, 380, 700, 850, 880, 960];
    const stages = phases.map((phase) => pipeStage({ ...HELD, phase }));
    expect(stages).toEqual([
      'waiting',
      'waiting',
      'filling',
      'noisy',
      'building',
      'steady',
      'steady',
      'ending',
      'waiting',
    ]);
  });

  it('says when there is no flue pipe or no wind', () => {
    expect(pipeStage({ ...HELD, stops: ['trumpet8'] })).toBe('noFlue');
    expect(pipeStage({ ...HELD, blower: false })).toBe('noWind');
  });
});
