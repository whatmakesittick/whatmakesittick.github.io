import { describe, expect, it } from 'vitest';
import { CHASES } from './chases';
import {
  FIRST_CLICK_S,
  LAST_CLICK_S,
  PULSE_LIFE_S,
  PULSE_SPEED_MS,
  SILENT_BEFORE_SURFACE_S,
  clickGapAt,
  echoAges,
  pulseAges,
  soundAt,
} from './sound';
import { CYCLE_S, PHASE_SECONDS } from './timeMap';

describe('sound state', () => {
  it('is silent at the surface and until about a minute after the fluke-up', () => {
    expect(soundAt(0)).toBe('silent');
    expect(soundAt(PHASE_SECONDS.descend.start + 30)).toBe('silent');
    expect(FIRST_CLICK_S - PHASE_SECONDS.descend.start).toBeGreaterThan(60);
    expect(FIRST_CLICK_S - PHASE_SECONDS.descend.start).toBeLessThan(120);
    expect(soundAt(FIRST_CLICK_S + 1)).toBe('clicks');
  });

  it('buzzes during a chase buzz and clicks otherwise in the hunt', () => {
    expect(soundAt(CHASES[0].buzzStartS + 1)).toBe('buzz');
    expect(soundAt(CHASES[0].approachStartS + 1)).toBe('clicks');
  });

  it('goes silent for the last 6 minutes before surfacing', () => {
    expect(CYCLE_S - LAST_CLICK_S).toBe(SILENT_BEFORE_SURFACE_S);
    expect(soundAt(LAST_CLICK_S - 1)).toBe('clicks');
    expect(soundAt(LAST_CLICK_S)).toBe('silent');
    expect(soundAt(CYCLE_S - 1)).toBe('silent');
  });

  it('has no buzz after the last chase and none in the ascent', () => {
    expect(soundAt(PHASE_SECONDS.ascend.start + 5)).toBe('clicks');
  });

  it('gaps clicks a second apart and buzz clicks 20 ms apart', () => {
    expect(clickGapAt('silent')).toBeNull();
    expect(clickGapAt('clicks')).toBe(1);
    expect(clickGapAt('buzz')).toBe(0.02);
  });

  it('draws live pulses by age and none when silent', () => {
    expect(pulseAges('silent', 3)).toEqual([]);
    const ages = pulseAges('clicks', 0.4);
    expect(ages[0]).toBeCloseTo(0.4);
    expect(ages.every((age) => age < PULSE_LIFE_S)).toBe(true);
    expect(pulseAges('buzz', 0.01).length).toBeGreaterThan(ages.length);
  });

  it('sends an echo back once each pulse reaches the squid, even after the pulse faded', () => {
    const distanceM = 12;
    const delay = distanceM / PULSE_SPEED_MS;
    const echoes = echoAges('clicks', 0.1, distanceM);
    expect(delay).toBeGreaterThan(PULSE_LIFE_S - delay);
    expect(echoes.length).toBeGreaterThanOrEqual(3);
    echoes.forEach((age) => {
      expect(age).toBeGreaterThanOrEqual(0);
      expect(age).toBeLessThan(PULSE_LIFE_S);
      const sent = age + delay - 0.1;
      expect(sent - Math.round(sent)).toBeCloseTo(0, 6);
    });
    expect(echoAges('silent', 0.1, distanceM)).toEqual([]);
  });
});
