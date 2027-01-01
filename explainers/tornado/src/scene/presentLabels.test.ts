import { describe, expect, it, vi } from 'vitest';
import type { PresetId, TornadoInputs } from '../ids';
import { OPENING, assemblyStateOf } from '../model/assemblyState';
import { unitOf } from '../model/clock';
import { labelsOf } from '../model/marks';
import { PresentLabels } from './presentLabels';
import type { ShownPicture } from './presentLabels';

const ON: ReadonlySet<string> = new Set(['tornado']);
const OFF: ReadonlySet<string> = new Set();

function picture(
  preset: PresetId,
  change: Partial<TornadoInputs> = {},
  unit = unitOf('cone'),
): ShownPicture {
  return { state: assemblyStateOf({ ...OPENING, preset, ...change }, unit), small: true };
}

function shownBy(policy: { setWanted: ReturnType<typeof vi.fn> }): string[] {
  return [...(policy.setWanted.mock.lastCall?.[0] ?? [])];
}

describe('the labels of the stage', () => {
  it('follow what is on the stage, not the chapter', () => {
    const policy = { setWanted: vi.fn() };
    const labels = new PresentLabels(policy);
    const shown = picture('funnel');
    labels.setWanted(ON);
    expect(shownBy(policy)).toEqual([]);
    labels.refresh(shown);
    expect(shownBy(policy)).toEqual([...labelsOf(shown.state, true)]);
    expect(shownBy(policy)).toContain('funnel');
    labels.refresh(picture('funnel', {}, 0));
    expect(shownBy(policy)).not.toContain('funnel');
    labels.refresh(null);
    expect(shownBy(policy)).toEqual([]);
  });

  it('are touched only when they change', () => {
    const policy = { setWanted: vi.fn() };
    const labels = new PresentLabels(policy);
    labels.refresh(picture('funnel'));
    labels.refresh(picture('funnel'));
    expect(policy.setWanted).toHaveBeenCalledOnce();
  });

  it('go with their toggle and come back as those of the picture', () => {
    const policy = { setWanted: vi.fn() };
    const labels = new PresentLabels(policy);
    labels.refresh(picture('radar', { signal: 'wind' }, unitOf('hook')));
    labels.setWanted(ON);
    const before = shownBy(policy);
    labels.setWanted(OFF);
    expect(shownBy(policy)).toEqual([]);
    labels.setWanted(ON);
    expect(shownBy(policy)).toEqual(before);
    expect(before).toContain('couplet');
  });
});
