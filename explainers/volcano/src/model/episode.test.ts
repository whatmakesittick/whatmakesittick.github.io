import { describe, expect, it } from 'vitest';
import { MOMENTS, minutesAt, unitAt, unitOf } from './clock';
import {
  EPISODE_VOLUME_M3,
  LARGEST_COVER,
  floorAt,
  fountainM,
  lavaVolumeM3,
  outputM3s,
  plumeAt,
  risingAt,
  tallestM,
} from './episode';
import { tiltAt } from './tilt';

const MINUTES = Array.from({ length: 640 }, (_, minute) => minute - 45);

function floorOf(unit: number) {
  return floorAt(unit, minutesAt(unit));
}

describe('episode', () => {
  it('reaches the measured heights at the measured minutes', () => {
    expect(fountainM('south', MOMENTS.southTop)).toBe(395);
    expect(fountainM('north', MOMENTS.northTop)).toBe(335);
    expect(Math.max(...MINUTES.map(tallestM))).toBe(395);
    expect(fountainM('south', 587)).toBe(0);
    expect(fountainM('north', 587)).toBe(70);
    expect(tallestM(MOMENTS.firstOverflow)).toBe(0);
  });

  it('adds up to the published volume, peak and average', () => {
    expect(EPISODE_VOLUME_M3 / 1e6).toBeCloseTo(11.6, 1);
    expect(EPISODE_VOLUME_M3 / (MOMENTS.out * 60)).toBeCloseTo(329, 0);
    expect(Math.max(...MINUTES.map(outputM3s))).toBe(780);
    expect(outputM3s(MOMENTS.peak)).toBe(780);
    expect([-1, 600].map(outputM3s)).toEqual([0, 0]);
  });

  it('spends about a third of a million cubic metres for each microradian', () => {
    const [from, to] = [MOMENTS.peak, 550];
    const lava = lavaVolumeM3(to) - lavaVolumeM3(from);
    expect(lava / 1e6 / (tiltAt(from) - tiltAt(to))).toBeCloseTo(0.33, 1);
  });

  it('sends the cloud to 10,600 metres at the peak', () => {
    expect(plumeAt(unitOf('peak')).topM).toBe(10_600);
    expect(plumeAt(unitAt(90)).topM).toBeGreaterThan(6000);
  });

  it('closes the loop', () => {
    expect(plumeAt(100)).toEqual(plumeAt(0));
    expect(floorOf(100)).toEqual(floorOf(0));
    expect(risingAt(100)).toBe(risingAt(0));
  });

  it('covers half of the floor and hides the change to the next field under old crust', () => {
    expect(floorOf(100).covered).toBeCloseTo(LARGEST_COVER, 9);
    expect(floorOf(40).covered).toBe(0);
    expect(floorOf(41)).toMatchObject({ covered: 0, heat: 0 });
    expect(floorOf(35).age).toBe(1);
    expect(floorOf(60).age).toBe(0);
  });

  it('turns the channel at 16:20', () => {
    expect(floorOf(61.7).channel).toBe(0);
    expect(floorOf(unitOf('channelTurns')).channel).toBeGreaterThan(0);
    expect(floorOf(62.4).channel).toBe(1);
  });
});
