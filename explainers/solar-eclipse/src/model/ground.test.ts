import { describe, expect, it } from 'vitest';
import {
  STANDPOINT,
  brightnessFor,
  curveDropM,
  groundAt,
  heightAngleDeg,
  inTheDark,
  seaHorizonM,
} from './ground';
import { circumstancesOf } from './local';
import { spotAt } from './shadow';
import { cross } from './vectors';

const { c2, c3, max } = circumstancesOf('aug2', 'tarifa');
const [SECOND, THIRD] = [c2 ?? 0, c3 ?? 0];

describe('curve of the Earth', () => {
  it('lowers what is far away', () => {
    expect(curveDropM(20_000)).toBeCloseTo(26.9, 1);
    expect(curveDropM(120_000)).toBeCloseTo(968.7, 0);
  });

  it('puts the sea horizon about 14 km away, just under the level of the eye', () => {
    const away = seaHorizonM(STANDPOINT.eyeM);
    expect(away / 1000).toBeCloseTo(14.4, 1);
    expect(heightAngleDeg(0, away, STANDPOINT.eyeM)).toBeCloseTo(-0.11, 2);
  });

  it('shows Jebel Musa 2.2 degrees high', () => {
    expect(heightAngleDeg(842, 20_900, STANDPOINT.eyeM)).toBeCloseTo(2.2, 1);
  });
});

describe('groundAt', () => {
  it('places the Sun and the bodies of the facts sheet in the dark', () => {
    const { look, bodies } = groundAt(max, false);
    expect(look.dark).toBe(true);
    const venus = bodies.find(({ id }) => id === 'venus');
    expect(venus?.altitudeDeg).toBeCloseTo(41, 1);
    expect(venus?.azimuthDeg).toBeCloseTo(95, 1);
    expect(venus?.shown).toBe(1);
    expect(bodies.every(({ shown }) => shown > 0.9)).toBe(true);
  });

  it('hides the bodies in daylight and lets Venus come first', () => {
    expect(groundAt(SECOND - 600, false).bodies.every(({ shown }) => shown === 0)).toBe(true);
    const shown = Object.fromEntries(
      groundAt(SECOND - 20, false).bodies.map((body) => [body.id, body.shown]),
    );
    expect(shown.venus).toBeGreaterThan(0.9);
    expect(shown.saturn).toBe(0);
  });

  it('keeps the dark ramps even on both sides', () => {
    const ramp = { lead: 30, rise: 20 };
    expect(inTheDark(SECOND - 20, ramp)).toBeCloseTo(inTheDark(THIRD + 20, ramp), 9);
    expect(inTheDark(max, ramp)).toBe(1);
  });

  it('stands on the Earth with its own directions, the spot arriving from the west', () => {
    const { basis, stand } = groundAt(SECOND - 60, false);
    cross(basis.east, basis.north).forEach((value, index) =>
      expect(value).toBeCloseTo(basis.up[index], 12),
    );
    expect(Math.hypot(...stand)).toBeCloseTo(1, 2);
    expect(spotAt('aug2', SECOND - 60)?.longitude).toBeLessThan(-5.606);
  });

  it('opens the eye as the light goes', () => {
    expect(brightnessFor(1)).toBeCloseTo(1.25, 2);
    expect(brightnessFor(0)).toBeGreaterThan(600);
    const seen = [1, 0.5, 0.1, 0.01, 0].map((left) => (left + 5e-4) * brightnessFor(left));
    seen.slice(1).forEach((value, index) => expect(value).toBeLessThan(seen[index]));
  });
});
