import { describe, expect, it, vi } from 'vitest';
import { CAMERA_VIEW_IDS } from '../ids';
import type { CameraView, LookId, PartId, Run } from '../ids';
import { FLIGHT, KEPT, massAt, secondsAt } from '../model';
import { PresentLabels, isSmall, labelsOf } from './presentLabels';
import type { LabelSource } from './presentLabels';
import { DESKTOP, LAPTOP, PHONE_EXPANDED, PHONE_PAGE } from './stages.testkit';

interface Moment {
  readonly unit?: number;
  readonly run?: Run;
  readonly look?: LookId;
  readonly gone?: boolean;
}

function source(view: CameraView, moment: Moment = {}): LabelSource {
  const { unit = 7, run = FLIGHT, look = 'outside', gone = false } = moment;
  return {
    view,
    look,
    show: { path: false, gone, labels: true },
    mass: massAt(secondsAt(unit, run), run),
  };
}

describe('the labels of a view', () => {
  it('name the big parts on the pad, and the tanks once it is cut open', () => {
    expect(labelsOf(source('pad'), true)).toEqual(['orion', 'coreStage', 'boosters']);
    expect(labelsOf(source('pad', { look: 'cut' }), true)).toEqual(['hydrogenTank', 'oxygenTank']);
    expect(labelsOf(source('pad'), false)).toHaveLength(6);
    expect(labelsOf(source('pad', { look: 'cut' }), false)).toHaveLength(8);
  });

  it('are never more on a small stage', () => {
    CAMERA_VIEW_IDS.forEach((view) =>
      (['outside', 'cut'] as const).forEach((look) => {
        const state = source(view, { unit: 100, look });
        const small = labelsOf(state, true);
        expect(small.length).toBeGreaterThan(0);
        expect(small.length).toBeLessThanOrEqual(labelsOf(state, false).length);
      }),
    );
  });

  it('name in the climb what has gone, when the ghosts are on', () => {
    const labels = (unit: number, moment: Moment = {}): readonly PartId[] =>
      labelsOf(source('climb', { unit, gone: true, ...moment }), false).slice(0, 2);
    expect(labels(28)).toEqual(['boosters', 'escapeTower']);
    expect(labels(33)).toEqual(['goneBoosters', 'escapeTower']);
    expect(labels(40)).toEqual(['goneBoosters', 'goneTower']);
    expect(labels(40, { gone: false })).toEqual(['boosters', 'escapeTower']);
    expect(labels(40, { run: KEPT })).toEqual(['boosters', 'escapeTower']);
  });

  it('name only those ghosts that are there', () => {
    expect(labelsOf(source('whole', { unit: 50 }), false)).toEqual([
      'goneBoosters',
      'goneTower',
      'goneCore',
      'cabin',
    ]);
    expect(labelsOf(source('standing', { unit: 100 }), false)).toHaveLength(6);
  });

  it('leave out the long name of the tower on a small stage', () => {
    expect(labelsOf(source('whole', { unit: 100 }), true)).toEqual([
      'goneBoosters',
      'goneCore',
      'goneUpper',
      'goneModule',
      'cabin',
    ]);
    expect(labelsOf(source('standing', { unit: 100 }), true)).toEqual([
      'cabin',
      'goneCore',
      'goneBoosters',
    ]);
  });
});

describe('a small stage', () => {
  it('is one with a clear side of at most 400 pixels', () => {
    expect([PHONE_PAGE, PHONE_EXPANDED].map(isSmall)).toEqual([true, true]);
    expect([LAPTOP, DESKTOP].map(isSmall)).toEqual([false, false]);
  });
});

describe('the labels on the stage', () => {
  function presented() {
    const setWanted = vi.fn<(wanted: ReadonlySet<string>) => void>();
    const labels = new PresentLabels({ setWanted });
    const last = () => [...(setWanted.mock.lastCall?.[0] ?? [])];
    return { labels, setWanted, last };
  }

  it('follow the picture, and wait behind the curtain', () => {
    const { labels, setWanted, last } = presented();
    labels.setWanted(new Set(['orion']));
    labels.refresh({ state: source('core'), small: true, closed: 0 });
    expect(last()).toEqual(['oxygenTank', 'hydrogenTank', 'oxygenPipe', 'engines']);
    const calls = setWanted.mock.calls.length;
    labels.refresh({ state: source('core'), small: true, closed: 0 });
    expect(setWanted).toHaveBeenCalledTimes(calls);
    labels.refresh({ state: source('core'), small: true, closed: 0.4 });
    expect(last()).toEqual([]);
    labels.refresh({ state: source('path'), small: true, closed: 0 });
    expect(last()).toEqual(['earth', 'moon', 'orion']);
  });

  it('go when the reader turns them off, and before there is a picture', () => {
    const { labels, last } = presented();
    labels.refresh(null);
    labels.setWanted(new Set(['orion']));
    expect(last()).toEqual([]);
    labels.refresh({ state: source('core'), small: true, closed: 0 });
    labels.setWanted(new Set());
    expect(last()).toEqual([]);
  });
});
