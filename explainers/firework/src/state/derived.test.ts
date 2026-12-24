import { describe, expect, it } from 'vitest';
import { readShow } from '../model/reading';
import { createAssemblyState, createShowReader, viewOf, writeAssemblyState } from './derived';
import { createFireworkStore } from './store';

const CHOICES = { packing: 'ball', fuse: 5.5, air: 'on' } as const;

describe('firework derived state', () => {
  it('reads the show once per phase and choice', () => {
    const read = createShowReader();
    const first = read({ phase: 25, ...CHOICES });
    expect(read({ phase: 25, ...CHOICES })).toBe(first);
    expect(first).toEqual(readShow(25, CHOICES));
    expect(read({ phase: 25, ...CHOICES, fuse: 3 })).not.toBe(first);
    expect(read({ phase: 25, ...CHOICES, packing: 'heart' }).burst.width).toBeLessThan(
      first.burst.width,
    );
  });

  it('looks for the view of the chapter, the beat and the air', () => {
    expect(viewOf({ preset: 'box', phase: 3, air: 'off', finale: null })).toBe('bench');
    expect(viewOf({ preset: 'fuse', phase: 19.5, air: 'on', finale: null })).toBe('ride');
    expect(viewOf({ preset: 'pattern', phase: 18, air: 'on', finale: null })).toBe('ride');
    expect(viewOf({ preset: 'pattern', phase: 25, air: 'on', finale: null })).toBe('pair');
    expect(viewOf({ preset: 'pattern', phase: 35, air: 'on', finale: 0 })).toBe('finale');
    expect(viewOf({ preset: 'pattern', phase: 25, air: 'off', finale: null })).toBe('skyWide');
  });

  it('writes into the buffer and copies the view', () => {
    const store = createFireworkStore();
    const buffer = createAssemblyState(store.getState());
    const { view } = buffer;
    store.getState().applyPreset('pattern');
    expect(writeAssemblyState(buffer, store.getState())).toBe(buffer);
    expect(buffer.view).toBe(view);
    expect(buffer).toMatchObject({ phase: 17.5, packing: 'heart', angle: 'front' });
    expect(buffer.view).toEqual(store.getState().view);
    expect(buffer.reading.beat).toBe('climb');
  });
});
