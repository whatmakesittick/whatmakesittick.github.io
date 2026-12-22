import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mountActions } from '@core/ui/actions';
import { isFilled } from '@core/ui/page.testkit';
import { CHAPTER_ACTION_IDS, MACHINE_IDS, PATH_STEP_IDS, PRESET_IDS } from '../ids';
import type { PresetId } from '../ids';
import { createCoffeeStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { mountCoffeeUi } from './mountChapters';
import { initTestLocale } from './testing';
import PAGE from '../../chapters.html?raw';

const EXPECTED_READOUTS: Readonly<Record<PresetId, readonly string[]>> = {
  job: [],
  moka: ['mokaVapour', 'mokaAir', 'mokaTotal', 'mokaPush'],
  drip: ['dripFlow', 'dripPotTime'],
  espresso: ['pathCaption'],
  puck: ['grindFlow', 'grindShotTime', 'grindVerdict'],
  cup: [
    'comparePressure',
    'compareTime',
    'compareRatio',
    'compareStrength',
    'compareYield',
    'compareCaffeine',
  ],
};

const EXPECTED_ACTION_VALUES: Readonly<Record<string, readonly string[]>> = {
  machine: MACHINE_IDS,
  pathStep: PATH_STEP_IDS,
};

const EXPECTED_CONTROLS: Readonly<Record<string, PresetId>> = {
  'boiler-temp': 'moka',
  'heater-power': 'drip',
  grind: 'puck',
};

function chapterNode(preset: PresetId): HTMLElement {
  const node = document.querySelector<HTMLElement>(`.chapter[data-preset="${preset}"]`);
  if (!node) throw new Error(`No chapter ${preset}`);
  return node;
}

function attributesOf(root: ParentNode, selector: string, attribute: string): string[] {
  return [...root.querySelectorAll(selector)].map((node) => node.getAttribute(attribute) ?? '');
}

describe('chapters.html', () => {
  beforeAll(() => initTestLocale());

  beforeEach(() => {
    document.body.innerHTML = PAGE;
  });

  it('has one chapter for every preset, in order', () => {
    expect(attributesOf(document, '.chapter', 'data-preset')).toEqual([...PRESET_IDS]);
  });

  it.each(PRESET_IDS)('holds exactly the readouts the code fills in %s', (preset) => {
    expect(attributesOf(chapterNode(preset), '[data-readout]', 'data-readout').sort()).toEqual(
      [...EXPECTED_READOUTS[preset]].sort(),
    );
  });

  it('uses only known actions with every value once per chip row', () => {
    const actions = new Set(attributesOf(document, '[data-action]', 'data-action'));
    expect([...actions].sort()).toEqual([...CHAPTER_ACTION_IDS].sort());
    actions.forEach((action) => {
      const values = attributesOf(document, `[data-action="${action}"]`, 'data-value');
      const rows = values.length / EXPECTED_ACTION_VALUES[action].length;
      expect(Number.isInteger(rows), action).toBe(true);
      expect([...new Set(values)].sort()).toEqual([...EXPECTED_ACTION_VALUES[action]].sort());
    });
  });

  it('puts every control in its own chapter', () => {
    expect(attributesOf(document, '[data-control]', 'data-control').sort()).toEqual(
      Object.keys(EXPECTED_CONTROLS).sort(),
    );
    Object.entries(EXPECTED_CONTROLS).forEach(([control, preset]) => {
      expect(chapterNode(preset).querySelector(`[data-control="${control}"]`)).not.toBeNull();
    });
  });

  it('pairs every label and output with an input id', () => {
    Object.keys(EXPECTED_CONTROLS).forEach((control) => {
      const input = document.querySelector(`[data-control="${control}"]`);
      expect(input?.id).toBe(control);
      expect(document.querySelectorAll(`label[for="${control}"]`)).toHaveLength(1);
      expect(document.querySelectorAll(`output[for="${control}"]`)).toHaveLength(1);
    });
    document.querySelectorAll('[for]').forEach((node) => {
      expect(
        document.getElementById(node.getAttribute('for') ?? ''),
        node.outerHTML,
      ).not.toBeNull();
    });
  });

  it('keeps ids unique and every section labelled by a heading', () => {
    const ids = attributesOf(document, '[id]', 'id');
    expect(new Set(ids).size).toBe(ids.length);
    document.querySelectorAll('.chapter').forEach((node) => {
      const heading = document.getElementById(node.getAttribute('aria-labelledby') ?? '');
      expect(heading, node.getAttribute('data-preset') ?? '').not.toBeNull();
    });
  });

  describe('when mounted', () => {
    let dispose: () => void;

    beforeEach(() => {
      const store = createCoffeeStore({ playing: false });
      dispose = mountCoffeeUi(document, store) as () => void;
      mountActions(document, store, CHAPTER_ACTIONS);
    });

    afterEach(() => dispose());

    it('fills every readout with a finished text', () => {
      document.querySelectorAll('[data-readout]').forEach((node) => {
        expect(isFilled(node.textContent), node.getAttribute('data-readout') ?? '').toBe(true);
      });
    });

    it('marks the current machine chip as pressed', () => {
      const pressed = document.querySelectorAll('[data-action="machine"][aria-pressed="true"]');
      expect(pressed.length).toBeGreaterThan(0);
    });
  });
});
