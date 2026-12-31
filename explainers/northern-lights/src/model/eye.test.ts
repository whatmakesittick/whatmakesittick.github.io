import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EXPOSURE_STEP,
  EXPOSURE_STEPS,
  captureAt,
  colourShare,
  eyeSees,
  motionShows,
  pictureShows,
  smearOf,
} from './eye';
import type { CaptureInputs } from './eye';

const WATCH: CaptureInputs = {
  sight: 'ground',
  preset: 'watch',
  capture: 'camera',
  exposureStep: null,
};

describe('the eye', () => {
  it('follows the four classes of brightness', () => {
    expect(colourShare(1)).toBe(0);
    expect(colourShare(10)).toBeGreaterThan(0.2);
    expect(colourShare(10)).toBeLessThan(0.8);
    expect(colourShare(100)).toBe(1);
    expect([1, 10, 100].map(eyeSees)).toEqual(['grey', 'hint', 'green']);
  });
});

describe('the camera', () => {
  it('collects light for eight seconds unless the reader changes it', () => {
    expect(EXPOSURE_STEPS[DEFAULT_EXPOSURE_STEP]).toBe(8);
    expect(captureAt(WATCH, 26)).toMatchObject({ mode: 'camera', seconds: 8 });
  });

  it('shows rich colour where the eye sees a hint', () => {
    expect([eyeSees(26), pictureShows(26, 8)]).toEqual(['hint', 'rich']);
    expect(pictureShows(26, 0.5)).toBe('faint');
    expect(pictureShows(300, 15)).toBe('tooBright');
  });

  it('smears moving light in a long exposure', () => {
    expect([0.5, 2, 8, 15].map(motionShows)).toEqual(['sharp', 'sharp', 'soft', 'smeared']);
    expect(smearOf(0.5)).toBe(0);
    expect(smearOf(25)).toBe(1);
  });

  it('gives more light than the eye, and more with every second', () => {
    const eye = captureAt({ ...WATCH, capture: 'eye' }, 26);
    expect(eye).toMatchObject({ mode: 'eye', smear: 0 });
    expect(captureAt(WATCH, 26).gain).toBeGreaterThan(eye.gain);
    const gains = EXPOSURE_STEPS.map((_, step) => captureAt({ ...WATCH, exposureStep: step }, 26));
    gains.slice(1).forEach(({ gain }, index) => expect(gain).toBeGreaterThan(gains[index].gain));
  });
});

describe('the fitted picture of every other chapter', () => {
  it('keeps the quiet arc visible and the breakup within reach', () => {
    const light = (kilorayleigh: number) =>
      kilorayleigh * captureAt({ ...WATCH, preset: 'curtains' }, kilorayleigh).gain;
    expect(light(2)).toBeGreaterThan(0.2);
    expect(light(300)).toBeGreaterThan(light(40) * 2);
    expect(light(300)).toBeLessThan(2.5);
  });

  it('is used in space too, and gives way when the reader sets the time', () => {
    expect(captureAt({ ...WATCH, sight: 'orbit' }, 40).mode).toBe('fitted');
    expect(captureAt({ ...WATCH, preset: 'curtains', exposureStep: 2 }, 40)).toMatchObject({
      mode: 'camera',
      seconds: 2,
    });
  });
});
