import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS, PART_IDS } from '../ids';
import type { AssemblyState } from '../ids';
import { OPENING, assemblyStateOf } from './assemblyState';
import { unitOf } from './clock';
import { VIEW_LABELS, isPresent, labelsOf, markPlace } from './marks';
import { isSeen } from './pose';
import { DESKTOP, LAPTOP, PHONE_PAGE, TALL_PHONE_PAGE, seenIn, slopesOf } from './stages.testkit';
import { viewPose } from './views';

const FLAT = () => 0;
const MOST = { wide: 5, small: 3 } as const;
const STATES: readonly AssemblyState[] = [
  ...CAMERA_VIEW_IDS.map((view) => seenIn(view)),
  seenIn('house', { gustKmh: 245 }),
  seenIn('giant', { record: 'goshen' }),
  seenIn('radar', { signal: 'wind' }),
  seenIn('funnel', { spreadC: 16 }),
  seenIn('ring', { ringM: 230 }),
  seenIn('ring', { ringM: 1000 }),
];

describe('the labels', () => {
  it.each([
    ['a phone', PHONE_PAGE, true],
    ['a tall phone', TALL_PHONE_PAGE, true],
    ['a laptop', LAPTOP, false],
    ['a desktop', DESKTOP, false],
  ])('point at things inside the picture on %s', (_name, size, small) => {
    const slopes = slopesOf(size);
    STATES.forEach((state) => {
      const pose = viewPose(state, slopes, FLAT);
      const outside = labelsOf(state, small).filter(
        (part) => !isSeen(pose, markPlace(part, state, FLAT), slopes),
      );
      expect(outside, state.view).toEqual([]);
    });
  });

  it('are few, more so on a phone', () => {
    STATES.forEach((state) => {
      expect(labelsOf(state, false).length).toBeLessThanOrEqual(MOST.wide);
      expect(labelsOf(state, true).length).toBeLessThanOrEqual(MOST.small);
      expect(labelsOf(state, true).length).toBeGreaterThan(0);
    });
  });

  it('use every part in some view', () => {
    const used = new Set(CAMERA_VIEW_IDS.flatMap((view) => VIEW_LABELS[view].wide));
    const spare = PART_IDS.filter((part) => !used.has(part));
    expect(spare).toEqual(['flankingLine', 'cloudBase', 'dust']);
  });

  it('name only what is there', () => {
    const before = assemblyStateOf({ ...OPENING, held: false }, unitOf('hook'));
    const rope = assemblyStateOf({ ...OPENING, held: false }, unitOf('rope'));
    expect([isPresent('funnel', before), isPresent('tornado', before)]).toEqual([false, false]);
    expect([isPresent('funnel', rope), isPresent('rope', rope)]).toEqual([false, true]);
    expect(isPresent('innerRoom', seenIn('house', { gustKmh: 245 }))).toBe(true);
    expect(isPresent('hook', seenIn('radar', { radarKm: 200 }))).toBe(false);
    expect(isPresent('subvortex', seenIn('beside', { swirl: 45 }))).toBe(false);
  });
});
