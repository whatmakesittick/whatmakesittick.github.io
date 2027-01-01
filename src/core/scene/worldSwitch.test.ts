import { describe, expect, it } from 'vitest';
import { CURTAIN_S, WorldSwitch } from './worldSwitch';

describe('the way from one world to the next', () => {
  it('closes the curtain, changes the world, and opens it again', () => {
    const worlds = new WorldSwitch<string>('space', false);
    worlds.want('ground');
    expect(worlds.leaving).toBe(true);
    expect(worlds.advance(CURTAIN_S.close / 2, true)).toBe(false);
    expect(worlds.closed).toBeCloseTo(0.5);
    expect(worlds.advance(CURTAIN_S.close / 2, true)).toBe(true);
    expect(worlds).toMatchObject({ closed: 1, leaving: false, moving: true });
    expect(worlds.advance(CURTAIN_S.open, true)).toBe(false);
    expect(worlds).toMatchObject({ closed: 0, moving: false });
  });

  it('waits behind the curtain for a world that is still on its way', () => {
    const worlds = new WorldSwitch<string>('space', false);
    worlds.want('sun');
    expect(worlds.advance(5, false)).toBe(false);
    expect(worlds).toMatchObject({ closed: 1, leaving: true });
    expect(worlds.advance(0.01, true)).toBe(true);
    expect(worlds.leaving).toBe(false);
  });

  it('opens again without a change when the reader goes back at once', () => {
    const worlds = new WorldSwitch<string>('space', false);
    worlds.want('ground');
    worlds.advance(CURTAIN_S.close / 2, true);
    worlds.want('space');
    expect(worlds.leaving).toBe(false);
    expect(worlds.advance(CURTAIN_S.open, true)).toBe(false);
    expect(worlds.closed).toBe(0);
  });

  it('has no curtain with less motion, unless the world is not there yet', () => {
    const worlds = new WorldSwitch<string>('space', true);
    worlds.want('ground');
    expect(worlds.advance(0.01, false)).toBe(false);
    expect(worlds.closed).toBe(1);
    expect(worlds.advance(0.01, true)).toBe(true);
    worlds.advance(0.01, true);
    expect(worlds.moving).toBe(false);
    worlds.want('space');
    expect(worlds.advance(0.01, true)).toBe(true);
    expect(worlds.closed).toBe(0);
  });
});
