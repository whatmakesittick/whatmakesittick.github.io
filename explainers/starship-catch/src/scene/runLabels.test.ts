import { describe, expect, it } from 'vitest';
import { runAt } from '../model';
import { createAssemblyState, DEFAULT_VIEW } from '../state';
import { RunLabels, labelLimit } from './runLabels';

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
    labels.follow(stateAt(69.5));
    expect(shown).toEqual(['tower']);
    labels.follow(stateAt(90));
    expect(shown).toEqual(['ship', 'shipFlaps', 'tower']);
    expect(runAt(69.5).vehicle.visible).toBe(false);
  });

  it('keeps the first labels of the preset, fewer on a phone', () => {
    let shown: string[] = [];
    const labels = new RunLabels({ setWanted: (wanted) => (shown = [...wanted]) });
    const wanted = new Set(['arms', 'booster', 'tower', 'carriage', 'launchMount']);
    labels.follow(stateAt(40));
    labels.setWanted(wanted, wanted);
    expect(shown).toEqual(['arms', 'booster', 'tower', 'carriage']);
    labels.setLimit(labelLimit(390));
    expect(shown).toEqual(['arms', 'booster', 'tower']);
    labels.setLimit(labelLimit(950));
    expect(shown).toHaveLength(4);
  });
});
