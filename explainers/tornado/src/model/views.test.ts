import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { CAMERA_VIEW_IDS, PRESET_IDS } from '../ids';
import type { CameraView, LandAt, Plan, Pose, TornadoInputs } from '../ids';
import { OPENING } from './assemblyState';
import { MOMENTS, REST_UNITS, unitAt, unitOf } from './clock';
import { glideAt, planGlide } from './glide';
import { ROADSIDE_AT, landCeilingM } from './layout';
import { isSeen, minus, overHills, seenAt } from './pose';
import { DESKTOP, EVERY_STAGE, LANDS, PHONE_PAGE, seenIn, slopesOf } from './stages.testkit';
import { towardsBearing } from './scale';
import { coverBox, paceOf, reachOf, regionBox, shapeOf, viewOf, viewPose } from './views';
import { RING_RANGE } from './vortex';

const FLAT = () => 0;
const STEPS = 240;
const LEAST_CLEAR_M = 1;
const FAR_M = 150_000;

function viewAt(change: Partial<TornadoInputs>, unit?: number): CameraView {
  const inputs = { ...OPENING, ...change };
  return viewOf(inputs, unit ?? REST_UNITS[inputs.preset]);
}

describe('the choice of the view', () => {
  it('gives every chapter its own picture while the clock is held', () => {
    expect(PRESET_IDS.map((preset) => viewAt({ preset }))).toEqual([
      'whole',
      'ring',
      'funnel',
      'inside',
      'house',
      'rope',
      'radar',
    ]);
    expect(viewAt({ preset: 'inside', stand: 'outside' })).toBe('beside');
    expect(viewAt({ preset: 'inside', stand: 'compare' })).toBe('giant');
  });

  it('goes down to the tornado when the clock runs', () => {
    expect(
      PRESET_IDS.map((preset) => viewAt({ preset, held: false }, unitOf('strongest'))),
    ).toEqual(['funnel', 'funnel', 'funnel', 'inside', 'funnel', 'rope', 'radar']);
    expect(viewAt({ preset: 'inside', held: false }, unitOf('birth'))).toBe('funnel');
    expect(viewAt({ preset: 'inside', held: false }, unitAt(MOMENTS.gone + 1))).toBe('funnel');
  });

  it('speeds up the slow storm only where the picture is wide', () => {
    expect(CAMERA_VIEW_IDS.filter((view) => paceOf(view).storm > 1)).toEqual([
      'whole',
      'ring',
      'radar',
    ]);
    CAMERA_VIEW_IDS.forEach((view) => expect(paceOf(view).tornado).toBe(1));
  });
});

describe('standing on the land', () => {
  const RIDGE: LandAt = (_x, z) => 60 * Math.exp(-(((z - 1000) / 200) ** 2));

  it('lifts the eye until the foot of the tornado shows over a ridge', () => {
    const low: Pose = { position: [0, 2, 2000], target: [0, 400, 0], zoom: 1 };
    const { position } = overHills(low, [0, 0], RIDGE);
    expect(position[1]).toBeGreaterThan(90);
    expect(overHills(low, [0, 0], FLAT)).toEqual(low);
  });

  it('stays on the highway and opens the lens as far as the tornado needs', () => {
    [PHONE_PAGE, DESKTOP].forEach((size) => {
      const state = seenIn('beside');
      const { position, zoom } = viewPose(state, slopesOf(size), FLAT);
      expect([position[0], position[2]]).toEqual([...ROADSIDE_AT]);
      expect(zoom).toBeGreaterThan(0.7);
      expect(zoom).toBeLessThan(1.1);
    });
  });

  it('puts the house on its own ground', () => {
    const hill: LandAt = () => 17;
    const [low] = regionBox(seenIn('house'), 'wide', FLAT).y;
    expect(regionBox(seenIn('house'), 'wide', hill).y[0]).toBeCloseTo(low + 17, 9);
    expect(coverBox(seenIn('house'), hill)?.y[0]).toBe(17);
  });
});

describe.each(EVERY_STAGE)('the views on %s', (_name, size) => {
  const slopes = slopesOf(size);

  it.each(LANDS)('stand over %s', (_land, landAt) => {
    CAMERA_VIEW_IDS.forEach((view) => {
      const { position } = viewPose(seenIn(view), slopes, landAt);
      expect(position[1] - landAt(position[0], position[2]), view).toBeGreaterThan(1.7);
    });
  });

  it.each(LANDS)('are joined by ways over %s', (_land, landAt) => {
    const poses = CAMERA_VIEW_IDS.map((view): readonly [CameraView, Pose] => [
      view,
      viewPose(seenIn(view), slopes, landAt),
    ]);
    const buried = poses.flatMap(([fromView, from]) =>
      poses.flatMap(([toView, to]) => {
        if (fromView === toView) return [];
        const plan = planGlide(from, to, landAt);
        const clear = Array.from({ length: STEPS + 1 }, (_, step) => {
          const [x, y, z] = glideAt(plan, to, step / STEPS).position;
          return y - landAt(x, z);
        });
        const least = Math.min(...clear);
        return least < LEAST_CLEAR_M ? [`${fromView} to ${toView}: ${least}`] : [];
      }),
    );
    expect(buried).toEqual([]);
  });
});

describe('the framing', () => {
  it('follows the cloud base when the air gets drier, and shows the tip of the funnel', () => {
    [PHONE_PAGE, DESKTOP].forEach((size) => {
      const slopes = slopesOf(size);
      const far = [8, 12, 16].map((spreadC) => {
        const state = seenIn('funnel', { spreadC });
        const pose = viewPose(state, slopes, FLAT);
        expect(isSeen(pose, [0, state.storm.baseM, 0], slopes)).toBe(true);
        expect(isSeen(pose, [0, state.tornado.tipM, 0], slopes)).toBe(true);
        return Math.hypot(...minus(pose.position, pose.target));
      });
      expect(far[0]).toBeLessThan(far[1]);
      expect(far[1]).toBeLessThan(far[2]);
    });
  });

  it('looks up the inside of the funnel from its foot', () => {
    const state = seenIn('inside');
    const { position, target } = viewPose(state, slopesOf(PHONE_PAGE), FLAT);
    const foot: Plan = state.tornado.foot;
    expect(Math.hypot(position[0] - foot[0], position[2] - foot[1])).toBeLessThan(
      state.tornado.footM / 2,
    );
    expect(target[1]).toBeGreaterThan(600);
    expect(Math.hypot(target[0] - position[0], target[2] - position[2])).toBeGreaterThan(60);
  });

  it('shows the whole width of El Reno, and the tornado of the day small in the same picture', () => {
    const slopes = slopesOf(DESKTOP);
    const [giant, goshen] = (['elReno', 'goshen'] as const).map((record) =>
      seenIn('giant', { record }),
    );
    const pose = viewPose(giant, slopes, FLAT);
    expect(viewPose(goshen, slopes, FLAT)).toEqual(pose);
    const half = giant.tornado.dustM / 2;
    [-1, 1].forEach((side) =>
      expect(isSeen(pose, [giant.tornado.foot[0] + side * half, 20, 0], slopes)).toBe(true),
    );
    expect(goshen.tornado.footM).toBeLessThan(giant.tornado.dustM / 20);
  });

  it('looks down on the whole ring of air, with the horizon and the cloud base above it', () => {
    EVERY_STAGE.forEach(([name, size]) => {
      const slopes = slopesOf(size);
      const state = seenIn('ring', { ringM: RING_RANGE.max });
      const pose = viewPose(state, slopes, FLAT);
      const [east, south] = towardsBearing(150);
      const rim = [0, 90, 180, 270].map(towardsBearing);
      rim.forEach(([x, z]) =>
        expect(isSeen(pose, [x * RING_RANGE.max, 0, z * RING_RANGE.max], slopes), name).toBe(true),
      );
      expect(isSeen(pose, [0, state.storm.baseM, 0], slopes), name).toBe(true);
      expect(isSeen(pose, [-east * FAR_M, 0, -south * FAR_M], slopes), name).toBe(true);
      const [x, y, z] = pose.position;
      expect(y / Math.hypot(x, z), name).toBeGreaterThan(Math.tan(toRadians(27)));
    });
  });

  it('puts the house in front and the tornado behind it', () => {
    const state = seenIn('house');
    const slopes = slopesOf(DESKTOP);
    const pose = viewPose(state, slopes, FLAT);
    const [x, z] = state.tornado.foot;
    expect(isSeen(pose, [x, 60, z], slopes)).toBe(true);
    expect(seenAt(pose, [x, 60, z])[2]).toBeGreaterThan(300);
  });

  it('knows wide from tall, its zoom limits and what the labels must leave free', () => {
    expect([PHONE_PAGE, DESKTOP].map((size) => shapeOf(slopesOf(size)))).toEqual(['wide', 'tall']);
    CAMERA_VIEW_IDS.forEach((view) => {
      const { least, most } = reachOf(view);
      expect(least).toBeLessThan(1);
      expect(most).toBeGreaterThan(1);
      const box = regionBox(seenIn(view), 'wide', FLAT);
      const cover = coverBox(seenIn(view), FLAT);
      [box, ...(cover ? [cover] : [])].forEach((region) =>
        Object.values(region).forEach(([low, high]) => expect(low).toBeLessThan(high)),
      );
    });
    expect(landCeilingM(300, 300)).toBeLessThan(35);
  });
});
