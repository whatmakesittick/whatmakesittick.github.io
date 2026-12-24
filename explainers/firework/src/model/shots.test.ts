import { describe, expect, it } from 'vitest';
import { AIR_IDS, BEAT_IDS, CAMERA_VIEW_IDS, PRESET_IDS } from '../ids';
import { SHOT_PLANS, areaShape, cutBetween, setOf, viewFor } from './shots';

describe('shots', () => {
  it('ends every chapter on the sky, with or without air', () => {
    PRESET_IDS.forEach((preset) =>
      AIR_IDS.forEach((air) => expect(setOf(viewFor(preset, 'fade', air))).toBe('sky')),
    );
  });

  it('starts every run on the stand and in the tube', () => {
    PRESET_IDS.forEach((preset) => {
      expect(viewFor(preset, 'packed', 'on')).toBe('bench');
      expect(viewFor(preset, 'launch', 'off')).toBe('tube');
    });
  });

  it('steps back for the wide ball only while it burns', () => {
    PRESET_IDS.forEach((preset) => {
      expect(viewFor(preset, 'open', 'off')).toBe('skyWide');
      expect(viewFor(preset, 'climb', 'off')).toBe(SHOT_PLANS[preset].climb);
    });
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
    expect(cutBetween('sky', 'pair')).toBe('curtain');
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
