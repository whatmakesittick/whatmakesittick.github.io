import { describe, expect, it } from 'vitest';
import { USUAL_CLICK_GAP_S } from '../model/physics';
import { BUZZ_PULSE_GAP_S } from '../model/sound';
import { PAUSED_RESET_CLOCK_S, PulseClock, clicksToPlay, pulseBorn } from './pulses';

describe('pulseBorn', () => {
  it('counts a pulse when the clock crosses a gap boundary', () => {
    expect(pulseBorn(USUAL_CLICK_GAP_S - 0.01, USUAL_CLICK_GAP_S + 0.01, 'clicks')).toBe(1);
  });

  it('counts none inside a gap', () => {
    expect(pulseBorn(0.2, 0.9, 'clicks')).toBe(0);
  });

  it('counts several after a long step in buzz', () => {
    expect(pulseBorn(0, BUZZ_PULSE_GAP_S * 3.5, 'buzz')).toBe(3);
  });

  it('counts none in silence', () => {
    expect(pulseBorn(0, 10, 'silent')).toBe(0);
  });
});

describe('clicksToPlay', () => {
  it('plays one click per step at most and none for buzz or silence', () => {
    expect(clicksToPlay(0, 5, 'clicks')).toBe(1);
    expect(clicksToPlay(0, 5, 'buzz')).toBe(0);
    expect(clicksToPlay(0, 5, 'silent')).toBe(0);
  });
});

describe('PulseClock', () => {
  it('starts at the reset value and fires on the first boundary', () => {
    const clock = new PulseClock();
    expect(clock.now).toBe(PAUSED_RESET_CLOCK_S);
    expect(clock.advance(0.5, 'clicks')).toBe(0);
    expect(clock.advance(0.2, 'clicks')).toBe(1);
    expect(clock.advance(0.2, 'clicks')).toBe(0);
  });

  it('fires again after a reset', () => {
    const clock = new PulseClock();
    clock.advance(0.9, 'clicks');
    clock.reset();
    expect(clock.now).toBe(PAUSED_RESET_CLOCK_S);
    expect(clock.advance(0.7, 'clicks')).toBe(1);
  });
});
