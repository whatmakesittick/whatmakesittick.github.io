import { beforeEach, describe, expect, it } from 'vitest';
import {
  CHAPTER_ACTION_IDS,
  KEY_OPTION_IDS,
  PIPE_STOP_IDS,
  PRESET_IDS,
  STOP_ACTION_IDS,
  STOP_IDS,
  SWITCH_OPTION_IDS,
} from '../ids';
import type { PresetId } from '../ids';
import PAGE from '../../chapters.html?raw';

const EXPECTED_ACTION_VALUES: Readonly<Record<string, readonly string[]>> = {
  key: KEY_OPTION_IDS,
  sound: SWITCH_OPTION_IDS,
  blower: SWITCH_OPTION_IDS,
  pipe: PIPE_STOP_IDS,
  ...Object.fromEntries(STOP_IDS.map((stop) => [STOP_ACTION_IDS[stop], [stop]])),
};

const EXPECTED_CONTROLS: Readonly<Record<string, PresetId>> = {
  'wind-pressure': 'wind',
  'organ-note': 'length',
};

function attributesOf(selector: string, attribute: string): string[] {
  return [...document.querySelectorAll(selector)].map((node) => node.getAttribute(attribute) ?? '');
}

describe('chapters.html', () => {
  beforeEach(() => {
    document.body.innerHTML = PAGE;
  });

  it('has one chapter for every preset, in order, each labelled by a heading', () => {
    expect(attributesOf('.chapter', 'data-preset')).toEqual([...PRESET_IDS]);
    document.querySelectorAll('.chapter').forEach((node) => {
      const heading = document.getElementById(node.getAttribute('aria-labelledby') ?? '');
      expect(heading, node.getAttribute('data-preset') ?? '').not.toBeNull();
    });
  });

  it('uses every action with its values and no others', () => {
    const actions = new Set(attributesOf('[data-action]', 'data-action'));
    expect([...actions].sort()).toEqual([...CHAPTER_ACTION_IDS].sort());
    actions.forEach((action) => {
      const values = attributesOf(`[data-action="${action}"]`, 'data-value');
      expect([...new Set(values)].sort()).toEqual([...EXPECTED_ACTION_VALUES[action]].sort());
    });
  });

  it('puts every control in its own chapter with a label and an output', () => {
    expect(attributesOf('[data-control]', 'data-control').sort()).toEqual(
      Object.keys(EXPECTED_CONTROLS).sort(),
    );
    Object.entries(EXPECTED_CONTROLS).forEach(([control, preset]) => {
      const chapter = `.chapter[data-preset="${preset}"]`;
      expect(document.querySelector(`${chapter} [data-control="${control}"]`)?.id).toBe(control);
      expect(document.querySelectorAll(`label[for="${control}"]`)).toHaveLength(1);
      expect(document.querySelectorAll(`output[for="${control}"]`)).toHaveLength(1);
    });
  });

  it('keeps ids unique', () => {
    const ids = attributesOf('[id]', 'id');
    expect(new Set(ids).size).toBe(ids.length);
  });
});
