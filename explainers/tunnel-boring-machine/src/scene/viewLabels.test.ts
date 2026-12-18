import { describe, expect, it } from 'vitest';
import type { ViewOptions } from '../ids';
import { createAssemblyState, DEFAULT_VIEW } from '../state';
import { LABEL_LIMIT, ViewLabels, keptLabels } from './viewLabels';

const UNDER_RIVER_S = 8;
const UNDER_LAND_S = 100;

function stateAt(phase: number, view: Partial<ViewOptions> = {}) {
  return createAssemblyState({
    phase,
    playing: true,
    view: { ...DEFAULT_VIEW, ...view },
    preset: 'push',
    soil: 'sand',
    supportShare: 0.3,
  });
}

function recorder() {
  const record = { shown: [] as string[] };
  const labels = new ViewLabels({ setWanted: (wanted) => (record.shown = [...wanted]) });
  return { record, labels };
}

describe('view labels', () => {
  it('drops the labels of parts the view toggles hide', () => {
    const { record, labels } = recorder();
    const wanted = new Set(['jacks', 'ring', 'forceArrows', 'ground']);
    labels.follow(stateAt(UNDER_RIVER_S, { forces: true }));
    labels.setWanted(wanted, wanted);
    expect(record.shown).toEqual(['jacks', 'forceArrows', 'ring', 'ground']);
    labels.follow(stateAt(UNDER_RIVER_S, { forces: false, ground: false }));
    expect(record.shown).toEqual(['jacks', 'ring']);
  });

  it('names the river only while there is water above the machine', () => {
    const { record, labels } = recorder();
    const wanted = new Set(['river', 'gantries']);
    labels.follow(stateAt(UNDER_RIVER_S));
    labels.setWanted(wanted, wanted);
    expect(record.shown).toEqual(['gantries', 'river']);
    labels.follow(stateAt(UNDER_LAND_S));
    expect(record.shown).toEqual(['gantries']);
  });

  it('keeps at most four labels, in priority order', () => {
    const many = new Set(['ground', 'shield', 'ring', 'jacks', 'keySegment', 'erector']);
    expect([...keptLabels(many, null)]).toEqual(['keySegment', 'jacks', 'erector', 'ring']);
    expect(keptLabels(many, null).size).toBe(LABEL_LIMIT);
  });
});
