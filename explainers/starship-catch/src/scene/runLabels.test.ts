import { describe, expect, it } from 'vitest';
import { runAt } from '../model';
import { createAssemblyState, DEFAULT_VIEW } from '../state';
import { RunLabels } from './runLabels';

function stateAt(phase: number) {
  return createAssemblyState({ phase, playing: true, view: { ...DEFAULT_VIEW } });
}

describe('run labels', () => {
  it('hides the labels of the vehicle that is not flying', () => {
    let shown: string[] = [];
    const labels = new RunLabels({ setWanted: (wanted) => (shown = [...wanted]) });
    const wanted = new Set(['booster', 'gridFins', 'ship', 'shipFlaps', 'tower']);
    labels.follow(stateAt(40));
    labels.setWanted(wanted, wanted);
    expect(shown).toEqual(['booster', 'gridFins', 'tower']);
    labels.follow(stateAt(69));
    expect(shown).toEqual(['tower']);
    labels.follow(stateAt(90));
    expect(shown).toEqual(['ship', 'shipFlaps', 'tower']);
    expect(runAt(69).vehicle.visible).toBe(false);
  });
});
