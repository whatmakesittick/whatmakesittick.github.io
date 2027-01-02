import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS, PART_IDS } from '../ids';
import type { AssemblyState } from '../ids';
import { OPENING, assemblyStateOf } from './assemblyState';
import { unitOf } from './clock';
import { VIEW_LABELS, isPresent, labelsOf, markPlace, subvortexAt } from './marks';
import { isSeen, seenAt } from './pose';
import { DESKTOP, LAPTOP, PHONE_PAGE, TALL_PHONE_PAGE, seenIn, slopesOf } from './stages.testkit';
import { viewPose } from './views';

const FLAT = () => 0;
const ONLY_AIR = { ...OPENING.view, clouds: false, air: true };
const MOST = { wide: 5, small: 3 } as const;
const STATES: readonly AssemblyState[] = [
  ...CAMERA_VIEW_IDS.map((view) => seenIn(view)),
  seenIn('house', { gustKmh: 245 }),
  seenIn('giant', { record: 'goshen' }),
  seenIn('radar', { signal: 'wind' }),
  seenIn('funnel', { spreadC: 16 }),
  seenIn('ring', { ringM: 230, view: ONLY_AIR }),
  seenIn('ring', { ringM: 1000, view: ONLY_AIR }),
  seenIn('beside', { swirl: 100 }),
  seenIn('whole', { shearMs: 5 }),
  seenIn('radar', { radarKm: 20 }),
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
      expect(labelsOf(state, false).length).toBeGreaterThan(0);
    });
  });

  it('use every part in some view', () => {
    const used = new Set(CAMERA_VIEW_IDS.flatMap((view) => VIEW_LABELS[view].wide));
    expect(PART_IDS.filter((part) => !used.has(part))).toEqual([]);
  });

  it('name only what is there', () => {
    const before = assemblyStateOf({ ...OPENING, held: false }, unitOf('hook'));
    const rope = assemblyStateOf({ ...OPENING, held: false }, unitOf('rope'));
    expect([isPresent('funnel', before), isPresent('tornado', before)]).toEqual([false, false]);
    expect([isPresent('funnel', rope), isPresent('rope', rope)]).toEqual([false, true]);
    expect(isPresent('innerRoom', seenIn('house', { gustKmh: 245 }))).toBe(true);
    expect(isPresent('hook', seenIn('radar', { radarKm: 200 }))).toBe(false);
    expect(isPresent('subvortex', seenIn('beside', { swirl: 45 }))).toBe(false);
    const onTheRoad = (swirl: number) => isPresent('highway', seenIn('beside', { swirl }));
    expect([45, 85].map(onTheRoad)).toEqual([true, false]);
  });

  it('wait with "funnel" until the funnel hangs well below the cloud', () => {
    const at = (unit: number) => assemblyStateOf({ ...OPENING, held: false }, unit);
    expect([18, 36, 38].map((unit) => isPresent('funnel', at(unit)))).toEqual([false, false, true]);
  });

  it('name warm and cool air only while the air is shown', () => {
    const [shown, hidden] = [true, false].map((air) =>
      seenIn('ring', { view: { ...OPENING.view, clouds: false, air } }),
    );
    expect(labelsOf(shown, false)).toEqual(['airRing', 'inflow', 'coolAir', 'updraft']);
    expect(labelsOf(hidden, false)).toEqual(['airRing']);
  });

  it('stand on the wall of the funnel, not in its opening', () => {
    const inside = seenIn('inside');
    const pose = viewPose(inside, slopesOf(DESKTOP), FLAT);
    const [[coreX], [wallX]] = (['sinkingCore', 'funnel'] as const).map((part) =>
      seenAt(pose, markPlace(part, inside, FLAT)),
    );
    expect(wallX - coreX).toBeGreaterThan(0.1);
  });

  it('follow the smaller vortices round', () => {
    const state = seenIn('beside', { swirl: 100 });
    const near = subvortexAt(state, 0);
    const across = subvortexAt(state, Math.PI);
    expect(Math.hypot(near[0] - across[0], near[2] - across[2])).toBeGreaterThan(
      state.tornado.footM / 2,
    );
  });
});
