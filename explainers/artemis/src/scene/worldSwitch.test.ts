import { describe, expect, it } from 'vitest';
import { CURTAIN_S, WorldSwitch, worldOf } from './worldSwitch';

describe('the way between the flight and the map', () => {
  it('has the map as the only other world', () => {
    expect(worldOf('path')).toBe('map');
    expect(worldOf('moon')).toBe('flight');
  });

  it('closes the curtain, changes the world, and opens it again', () => {
    const worlds = new WorldSwitch('moon', false);
    worlds.want('path');
    expect(worlds.leaving).toBe(true);
    expect(worlds.advance(CURTAIN_S.close / 2)).toBe(false);
    expect(worlds.closed).toBeCloseTo(0.5);
    expect(worlds.advance(CURTAIN_S.close / 2)).toBe(true);
    expect(worlds).toMatchObject({ closed: 1, leaving: false, moving: true });
    expect(worlds.advance(CURTAIN_S.open)).toBe(false);
    expect(worlds).toMatchObject({ closed: 0, moving: false });
  });

  it('opens again without a change when the reader goes back at once', () => {
    const worlds = new WorldSwitch('moon', false);
    worlds.want('path');
    worlds.advance(CURTAIN_S.close / 2);
    worlds.want('capsule');
    expect(worlds.leaving).toBe(false);
    expect(worlds.advance(CURTAIN_S.open)).toBe(false);
    expect(worlds.closed).toBe(0);
  });

  it('stays open between two views of the flight', () => {
    const worlds = new WorldSwitch('moon', false);
    worlds.want('orbit');
    expect(worlds.advance(1)).toBe(false);
    expect(worlds.moving).toBe(false);
  });

  it('jumps with less motion', () => {
    const worlds = new WorldSwitch('moon', true);
    worlds.want('path');
    expect(worlds.leaving).toBe(false);
    expect(worlds.moving).toBe(false);
  });
});
