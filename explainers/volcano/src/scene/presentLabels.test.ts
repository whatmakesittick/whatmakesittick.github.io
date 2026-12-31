import { describe, expect, it, vi } from 'vitest';
import { CAMERA_VIEW_IDS } from '../ids';
import { VIEW_LABELS } from '../state';
import { PresentLabels, isSmall, labelsOf } from './presentLabels';
import { DESKTOP, LAPTOP, PHONE_EXPANDED, PHONE_PAGE } from './stages.testkit';

const ON: ReadonlySet<string> = new Set(['conduit']);
const OFF: ReadonlySet<string> = new Set();

function shownBy(policy: { setWanted: ReturnType<typeof vi.fn> }): string[] {
  return [...(policy.setWanted.mock.lastCall?.[0] ?? [])];
}

describe('the labels of the stage', () => {
  it('are few on every phone and more on a wide stage', () => {
    expect([PHONE_PAGE, PHONE_EXPANDED, LAPTOP, DESKTOP].map(isSmall)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    CAMERA_VIEW_IDS.forEach((view) => {
      expect(labelsOf({ view, small: true })).toBe(VIEW_LABELS[view].small);
      expect(labelsOf({ view, small: false })).toBe(VIEW_LABELS[view].wide);
    });
  });

  it('follow the view that is on the stage, not the chapter', () => {
    const policy = { setWanted: vi.fn() };
    const labels = new PresentLabels(policy);
    labels.setWanted(ON);
    expect(shownBy(policy)).toEqual([]);
    labels.refresh({ view: 'pipe', small: true });
    expect(shownBy(policy)).toEqual([...VIEW_LABELS.pipe.small]);
    labels.refresh({ view: 'upper', small: true });
    expect(shownBy(policy)).toEqual([...VIEW_LABELS.upper.small]);
    labels.refresh(null);
    expect(shownBy(policy)).toEqual([]);
  });

  it('are touched only when the view changes', () => {
    const policy = { setWanted: vi.fn() };
    const labels = new PresentLabels(policy);
    labels.refresh({ view: 'pipe', small: true });
    labels.refresh({ view: 'pipe', small: true });
    expect(policy.setWanted).toHaveBeenCalledOnce();
  });

  it('go with their toggle and come back as those of the view', () => {
    const policy = { setWanted: vi.fn() };
    const labels = new PresentLabels(policy);
    labels.refresh({ view: 'vents', small: false });
    labels.setWanted(ON);
    labels.setWanted(OFF);
    expect(shownBy(policy)).toEqual([]);
    labels.setWanted(ON);
    expect(shownBy(policy)).toEqual([...VIEW_LABELS.vents.wide]);
  });
});
