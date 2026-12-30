import { describe, expect, it, vi } from 'vitest';
import { CAMERA_VIEW_IDS } from '../ids';
import type { CameraView, EngineId, LookId, PartId, Run } from '../ids';
import { FLIGHT, KEPT, massAt, secondsAt, skyAt } from '../model';
import { PresentLabels, isSmall, labelsOf } from './presentLabels';
import type { LabelSource } from './presentLabels';
import { DESKTOP, LAPTOP, PHONE_EXPANDED, PHONE_PAGE } from './stages.testkit';

interface Moment {
  readonly unit?: number;
  readonly run?: Run;
  readonly look?: LookId;
  readonly gone?: boolean;
  readonly engine?: EngineId | null;
}

function source(view: CameraView, moment: Moment = {}): LabelSource {
  const { unit = 7, run = FLIGHT, look = 'outside', gone = false, engine = null } = moment;
  const seconds = secondsAt(unit, run);
  return {
    view,
    look,
    show: { path: false, gone, labels: true },
    mass: massAt(seconds, run),
    sky: skyAt(seconds, run),
    engine,
  };
}

describe('the labels of a view', () => {
  it('name the big parts on the pad, and the tanks once it is cut open', () => {
    expect(labelsOf(source('pad'), true)).toEqual(['orion', 'coreStage', 'boosters']);
    expect(labelsOf(source('pad', { look: 'cut' }), true)).toEqual(['hydrogenTank', 'oxygenTank']);
    expect(labelsOf(source('pad'), false)).toHaveLength(6);
    expect(labelsOf(source('pad', { look: 'cut' }), false)).toHaveLength(6);
  });

  it('are at most three on a small stage, and never more than on a wide one', () => {
    CAMERA_VIEW_IDS.forEach((view) =>
      (['outside', 'cut'] as const).forEach((look) => {
        const state = source(view, { unit: 100, look, engine: 'e2061' });
        const small = labelsOf(state, true);
        expect(small.length).toBeGreaterThan(0);
        expect(small.length).toBeLessThanOrEqual(3);
        expect(small.length).toBeLessThanOrEqual(labelsOf(state, false).length);
      }),
    );
  });

  it('name only the chosen engine on a small stage', () => {
    expect(labelsOf(source('engines', { engine: 'e2059' }), true)).toEqual(['engine2059']);
    expect(labelsOf(source('engines', { engine: 'e2059' }), false)).toHaveLength(4);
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

  it('name the upper stage in the climb once the tip is free', () => {
    const named = (unit: number, moment: Moment = {}) =>
      labelsOf(source('climb', { unit, ...moment }), false).includes('upperStage');
    expect([28, 33, 40].map((unit) => named(unit))).toEqual([false, false, true]);
    expect(named(40, { gone: true })).toBe(false);
    expect(named(90, { run: KEPT })).toBe(false);
  });

  it('drop the Earth while the Moon hides it, but not on the map', () => {
    const named = (view: CameraView, unit: number, small: boolean) =>
      labelsOf(source(view, { unit }), small).includes('earth');
    [true, false].forEach((small) => {
      expect([70.4, 71.2, 72, 72.6].map((unit) => named('moon', unit, small))).toEqual([
        true,
        true,
        false,
        false,
      ]);
      expect(named('moon', 73.5, small)).toBe(true);
      expect(named('path', 72, small)).toBe(true);
    });
  });

  it('name the Earth beside Orion only while it is small', () => {
    const named = (unit: number) => labelsOf(source('orbit', { unit }), false).includes('earth');
    expect([58, 62, 66, 81, 82.6].map(named)).toEqual([true, false, true, false, false]);
  });

  it('name only those ghosts that are there', () => {
    expect(labelsOf(source('whole', { unit: 50 }), false)).toEqual([
      'goneBoosters',
      'goneCore',
      'cabin',
    ]);
    expect(labelsOf(source('standing', { unit: 100 }), false)).toHaveLength(6);
  });

  it('keep to the two big ghosts and the capsule on a small stage', () => {
    (['whole', 'standing'] as const).forEach((view) =>
      expect(labelsOf(source(view, { unit: 100 }), true)).toEqual([
        'goneCore',
        'goneBoosters',
        'cabin',
      ]),
    );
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
    expect(last()).toEqual(['oxygenTank', 'hydrogenTank', 'oxygenPipe']);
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
