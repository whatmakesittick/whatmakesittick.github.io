import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '@core/i18n';
import { bindPhaseButtons, bindPhaseStatus, createPhaseButtons } from '@core/ui/scrubber';
import { TEXT_REFRESH_INTERVAL_MS } from '@core/ui/throttle';
import firework from '..';
import { MOMENTS } from '../model/phases';
import { initTestLocale } from './testing';

const { timeline } = firework;

function mountDockStatus() {
  const store = firework.createStore();
  const buttons = createPhaseButtons(timeline);
  const [value, name] = [document.createElement('span'), document.createElement('span')];
  bindPhaseButtons(buttons, store, timeline);
  bindPhaseStatus(value, name, store, timeline);
  store.getState().applyPreset('pattern');
  store.getState().setPhase(MOMENTS.ballOpen);
  return {
    store,
    lit: () =>
      buttons.flatMap((button) =>
        button.getAttribute('aria-pressed') === 'true' ? [button.dataset.phase] : [],
      ),
    line: () => {
      vi.advanceTimersByTime(TEXT_REFRESH_INTERVAL_MS + 1);
      return [value.textContent, name.textContent];
    },
  };
}

describe('the dock during the finale', () => {
  beforeAll(() => initTestLocale());
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([false, true])('names the finale and lights no phase (less motion: %s)', (matches) => {
    vi.stubGlobal('matchMedia', () => ({ matches }));
    const { store, lit, line } = mountDockStatus();
    expect(lit()).toEqual(['burst']);
    expect(line()[1]).toBe(t('timeline.phase.burst'));
    store.getState().toggleFinale();
    store.getState().tick(1);
    expect(lit()).toEqual([]);
    expect(line()).toEqual([t('timeline.finale'), '']);
    store.getState().toggleFinale();
    expect(lit()).toEqual(['burst']);
    expect(line()[1]).toBe(t('timeline.phase.burst'));
  });

  it('still jumps to a phase from the finale', () => {
    const { store, lit } = mountDockStatus();
    store.getState().toggleFinale();
    store.getState().jumpToPhase('launch');
    expect(store.getState().finale).toBeNull();
    expect(lit()).toEqual(['launch']);
  });
});
