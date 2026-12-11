import { describe, expect, it } from 'vitest';
import { STOP_IDS } from '../ids';
import { createPipeOrganStore } from '../state';
import { ORGAN_CHOICES, VIEW_TOGGLES } from './dock';

const [note, stops] = ORGAN_CHOICES;

describe('dock', () => {
  it('offers five Cs on N and four registrations on P', () => {
    expect(ORGAN_CHOICES.map(({ id, shortcut }) => [id, shortcut])).toEqual([
      ['note', 'N'],
      ['stops', 'P'],
    ]);
    expect(note.options.map((option) => option.labelKey)).toEqual(
      ['c2', 'c3', 'c4', 'c5', 'c6'].map((id) => `controls.noteOptions.${id}`),
    );
    expect(stops.options.map((option) => option.value)).toEqual([
      'principal8',
      'gedackt8',
      'trumpet8',
      'full',
    ]);
  });

  it('applies and selects the note and the registration', () => {
    const store = createPipeOrganStore();
    note.apply(store.getState(), '72');
    expect(note.select(store.getState())).toBe('72');
    stops.apply(store.getState(), 'full');
    expect(store.getState().stops).toEqual(STOP_IDS);
    expect(stops.select(store.getState())).toBe('full');
    store.getState().setStops(['octave4']);
    expect(stops.select(store.getState())).toBe('');
  });

  it('toggles sound, wind, cutaway and labels', () => {
    expect(VIEW_TOGGLES.map(({ view, shortcut }) => [view, shortcut])).toEqual([
      ['sound', 'S'],
      ['wind', 'W'],
      ['cutaway', 'C'],
      ['labels', 'L'],
    ]);
  });
});
