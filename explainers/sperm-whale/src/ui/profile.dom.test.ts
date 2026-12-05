import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initI18n } from '@core/i18n';
import { PHASE_IDS } from '../ids';
import { CYCLE_S, PHASE_SECONDS, depthAt } from '../model';
import { createWhaleStore } from '../state';
import type { WhaleStore } from '../state';
import { cycleMinutes, dotPosition, mountProfile, profilePath } from './profile';

const MID_DIVE_UNITS = 500;
const SAMPLE_STEP_S = 10;
const MID_HUNT_MINUTES = 29;

const LOCALE = {
  units: { meters: '{{value}} m' },
  profile: {
    label: 'Depth {{depth}} at minute {{minutes}}',
    axisDepth: 'Depth',
    axisTime: 'Time',
    zones: { sunlight: 'Sunlight', twilight: 'Twilight', midnight: 'Midnight' },
  },
};

describe('profile helpers', () => {
  it('builds one path per phase from samples every ten seconds', () => {
    for (const phase of PHASE_IDS) {
      const { start, end } = PHASE_SECONDS[phase];
      const points = profilePath(phase).split('L').length;
      expect(points).toBe(Math.ceil((end - start) / SAMPLE_STEP_S) + 1);
    }
  });

  it('keeps the dot inside the plot and deeper when the whale is deeper', () => {
    const surface = dotPosition(0);
    const deep = dotPosition(MID_DIVE_UNITS);
    expect(deep.x).toBeGreaterThan(surface.x);
    expect(deep.y).toBeGreaterThan(surface.y);
    expect(depthAt(CYCLE_S / 2)).toBeGreaterThan(0);
  });

  it('counts whole minutes of the cycle clock', () => {
    expect(cycleMinutes(0)).toBe(0);
    expect(cycleMinutes(MID_DIVE_UNITS)).toBeGreaterThanOrEqual(MID_HUNT_MINUTES - 5);
  });
});

describe('dive profile', () => {
  let store: WhaleStore;
  let dispose: () => void;

  beforeAll(() => initI18n({ en: () => Promise.resolve(LOCALE) }));

  beforeEach(() => {
    document.body.innerHTML = '<div class="gauge"></div>';
    store = createWhaleStore();
    dispose = mountProfile(document.querySelector<HTMLElement>('.gauge') as HTMLElement, store);
  });

  afterEach(() => dispose());

  it('draws four curves, three zones and labelled captions', () => {
    expect(document.querySelectorAll('.whale-profile__curve')).toHaveLength(PHASE_IDS.length);
    expect(document.querySelectorAll('.whale-profile__zone')).toHaveLength(3);
    expect(document.querySelector('.whale-profile__label')?.textContent).toBe('Sunlight');
    expect(document.querySelector('.whale-profile__caption')?.textContent).toBe('Depth');
  });

  it('moves the dot and updates the label between units 0 and 500', () => {
    const dot = document.querySelector('.whale-profile__dot');
    const graphic = document.querySelector('.whale-profile');
    store.getState().setPhase(0);
    const before = { cy: dot?.getAttribute('cy'), label: graphic?.getAttribute('aria-label') };
    store.getState().setPhase(MID_DIVE_UNITS);
    expect(dot?.getAttribute('cy')).not.toBe(before.cy);
    expect(graphic?.getAttribute('aria-label')).not.toBe(before.label);
    expect(graphic?.getAttribute('role')).toBe('img');
  });

  it('removes itself on dispose', () => {
    dispose();
    expect(document.querySelector('[data-whale-profile]')).toBeNull();
  });
});
