import { describe, expect, it } from 'vitest';
import { DEFAULT_VIEW, liveReading } from '../state';
import { DrawnLabels } from './drawnLabels';

function recorder() {
  const calls: string[][] = [];
  return { calls, setWanted: (wanted: ReadonlySet<string>) => calls.push([...wanted]) };
}

const WANTED = new Set(['stoppedMotor', 'forceArrows', 'centreOfMass', 'deck']);

describe('drawn labels', () => {
  it('labels the stopped motor only once it has stopped', () => {
    const policy = recorder();
    const labels = new DrawnLabels(policy);
    labels.setWanted(WANTED, new Set());
    const view = { ...DEFAULT_VIEW, forces: true };
    labels.follow({
      view,
      motors: 'oneOut',
      ...liveReading({ phase: 9.5, riderKg: 75, motors: 'oneOut' }),
    });
    expect(policy.calls.at(-1)).toEqual(['forceArrows', 'deck']);
    labels.follow({
      view,
      motors: 'oneOut',
      ...liveReading({ phase: 12, riderKg: 75, motors: 'oneOut' }),
    });
    expect(policy.calls.at(-1)).toEqual(['stoppedMotor', 'forceArrows', 'deck']);
  });

  it('hides the labels of overlays that are off', () => {
    const policy = recorder();
    const labels = new DrawnLabels(policy);
    labels.setWanted(WANTED, new Set());
    const reading = liveReading({ phase: 12, riderKg: 75, motors: 'all' });
    labels.follow({ view: DEFAULT_VIEW, motors: 'all', ...reading });
    expect(policy.calls.at(-1)).toEqual(['deck']);
  });
});
