import { describe, expect, it } from 'vitest';
import { AIR_IDS, BEAT_IDS, CAMERA_VIEW_IDS, PRESET_IDS } from '../ids';
import type { BeatId } from '../ids';
import { BEATS, BURST_FROM, CYCLE_UNITS, OPEN_FROM } from './phases';
import { SHOT_PLANS, areaShape, cutBetween, setOf, viewFor } from './shots';

const STARS_STILL_CLOSE = BURST_FROM + 0.7;
const STARS_GONE = OPEN_FROM - 0.5;

function startOf(beat: BeatId): number {
  return BEATS.find(({ id }) => id === beat)?.start ?? Number.NaN;
}

describe('shots', () => {
  it('plays every beat in the view of the plan', () => {
    PRESET_IDS.forEach((preset) =>
      BEAT_IDS.forEach((beat) =>
        expect(viewFor(preset, startOf(beat), 'on')).toBe(SHOT_PLANS[preset][beat]),
      ),
    );
  });

  it('ends every chapter on the sky, with or without air', () => {
    PRESET_IDS.forEach((preset) =>
      AIR_IDS.forEach((air) => expect(setOf(viewFor(preset, CYCLE_UNITS, air))).toBe('sky')),
    );
  });

  it('starts every run on the stand and in the tube', () => {
    PRESET_IDS.forEach((preset) => {
      expect(viewFor(preset, startOf('packed'), 'on')).toBe('bench');
      expect(viewFor(preset, startOf('launch'), 'off')).toBe('tube');
    });
  });

  it('steps back for the wide ball only while it burns', () => {
    PRESET_IDS.forEach((preset) => {
      expect(viewFor(preset, startOf('open'), 'off')).toBe('skyWide');
      expect(viewFor(preset, startOf('climb'), 'off')).toBe(SHOT_PLANS[preset].climb);
    });
  });

  it('flies beside the shell of the last chapter until it breaks, then shows its burst', () => {
    expect(BEAT_IDS.map((beat) => viewFor('pattern', startOf(beat), 'on'))).toEqual([
      'bench',
      'tube',
      'ride',
      'ride',
      'pair',
      'pair',
      'pair',
    ]);
  });

  it('cuts to the sky once the stars have left the close-up, in the last chapter only', () => {
    expect(viewFor('pattern', STARS_STILL_CLOSE, 'on')).toBe('ride');
    expect(viewFor('pattern', STARS_GONE, 'on')).toBe('pair');
    expect(viewFor('pattern', STARS_GONE, 'off')).toBe('skyWide');
    PRESET_IDS.filter((preset) => preset !== 'pattern').forEach((preset) =>
      expect(viewFor(preset, STARS_GONE, 'on')).toBe(SHOT_PLANS[preset].crack),
    );
  });

  it('hides every change of set behind the curtain', () => {
    CAMERA_VIEW_IDS.forEach((from) =>
      CAMERA_VIEW_IDS.forEach((to) => {
        const cut = cutBetween(from, to);
        expect(cut).toBe(cutBetween(to, from));
        if (from === to) expect(cut).toBe('stay');
        if (setOf(from) !== setOf(to)) expect(cut).toBe('curtain');
      }),
    );
    expect(cutBetween('shore', 'sky')).toBe('glide');
    expect(cutBetween('ride', 'sky')).toBe('curtain');
    expect(cutBetween('pair', 'skyWide')).toBe('glide');
    expect(cutBetween('sky', 'starPair')).toBe('curtain');
  });

  it('gives every beat of every chapter a view', () => {
    PRESET_IDS.forEach((preset) =>
      BEAT_IDS.forEach((beat) => expect(CAMERA_VIEW_IDS).toContain(SHOT_PLANS[preset][beat])),
    );
  });

  it('reads the shape of the free area', () => {
    expect(areaShape({ horizontal: 0.25, vertical: 0.32 })).toBe('tall');
    expect(areaShape({ horizontal: 0.38, vertical: 0.3 })).toBe('wide');
  });
});
