import { describe, expect, it } from 'vitest';
import { runAt } from '../model';
import {
  createAssemblyState,
  createRunReader,
  sliderTemperature,
  writeAssemblyState,
} from './derived';
import { createStationStore } from './store';

const STORY = { radiatorTemperature: null, turning: 'story' } as const;

describe('space station derived state', () => {
  it('reads the run once per phase and choice', () => {
    const read = createRunReader();
    const first = read({ phase: 22, ...STORY });
    expect(read({ phase: 22, ...STORY })).toBe(first);
    expect(read({ phase: 22, ...STORY, turning: 'on' })).not.toBe(first);
    expect(read({ phase: 22, ...STORY, radiatorTemperature: 0 })).not.toBe(first);
    expect(first).toEqual(runAt(22, STORY));
  });

  it('puts the slider on the wing of loop A until the reader moves it', () => {
    expect(sliderTemperature({ phase: 2, ...STORY })).toBe(-40);
    expect(sliderTemperature({ phase: 80, ...STORY })).toBe(-35);
    expect(sliderTemperature({ phase: 2, ...STORY, radiatorTemperature: 5 })).toBe(5);
  });

  it('writes into the buffer and copies the view', () => {
    const store = createStationStore();
    const buffer = createAssemblyState(store.getState());
    const { view } = buffer;
    store.getState().applyPreset('down');
    expect(writeAssemblyState(buffer, store.getState())).toBe(buffer);
    expect(buffer.view).toBe(view);
    expect(buffer.view).toEqual(store.getState().view);
    expect(buffer).toMatchObject({ look: 'infrared', run: { phase: 46.5 } });
  });
});
