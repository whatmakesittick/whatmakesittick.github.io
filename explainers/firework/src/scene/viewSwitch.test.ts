import { describe, expect, it } from 'vitest';
import type { CameraView } from '../ids';
import { CURTAIN_S, LEAST_BETWEEN_CUTS_S, ViewSwitch } from './viewSwitch';

const FRAME_S = 0.01;

interface Change {
  at: number;
  view: CameraView;
  closed: number;
}

function clockwork(start: CameraView, still = false) {
  const viewSwitch = new ViewSwitch(start, still);
  const changes: Change[] = [];
  let at = 0;
  const run = (seconds: number, wantedAt?: (time: number) => CameraView) => {
    const until = at + seconds;
    while (at < until - FRAME_S / 2) {
      at += FRAME_S;
      if (wantedAt) viewSwitch.want(wantedAt(at));
      const cut = viewSwitch.advance(FRAME_S);
      if (cut !== 'stay') changes.push({ at, view: viewSwitch.view, closed: viewSwitch.closed });
    }
  };
  return { viewSwitch, changes, run };
}

describe('firework view switch', () => {
  it('starts open on its first view', () => {
    const { viewSwitch } = clockwork('pair');
    expect(viewSwitch).toMatchObject({ view: 'pair', closed: 0, moving: false });
  });

  it('changes the view behind a closed curtain, then always ends lit', () => {
    const { viewSwitch, changes, run } = clockwork('tube');
    viewSwitch.want('shore');
    run(CURTAIN_S.close - FRAME_S);
    expect(viewSwitch.view).toBe('tube');
    expect(viewSwitch.moving).toBe(true);
    run(2 * FRAME_S);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ view: 'shore', closed: 1 });
    run(CURTAIN_S.open);
    expect(viewSwitch).toMatchObject({ view: 'shore', closed: 0, moving: false });
  });

  it('opens on the old view when the boundary is crossed back in time', () => {
    const { viewSwitch, changes, run } = clockwork('tube');
    viewSwitch.want('ride');
    run(CURTAIN_S.close / 2);
    viewSwitch.want('tube');
    run(CURTAIN_S.open);
    expect(changes).toEqual([]);
    expect(viewSwitch).toMatchObject({ view: 'tube', closed: 0, moving: false });
  });

  it('opens on the latest view when the scrubber runs through several', () => {
    const { viewSwitch, changes, run } = clockwork('bench');
    viewSwitch.want('tube');
    run(CURTAIN_S.close / 2);
    viewSwitch.want('pair');
    run(1);
    expect(changes.map(({ view }) => view)).toEqual(['pair']);
  });

  it('glides between the far views without closing', () => {
    const { viewSwitch, changes, run } = clockwork('shore');
    viewSwitch.want('sky');
    run(FRAME_S);
    expect(changes).toMatchObject([{ view: 'sky', closed: 0 }]);
    expect(viewSwitch.moving).toBe(false);
  });

  it('keeps the least time between two cuts however fast the reader scrubs', () => {
    const { viewSwitch, changes, run } = clockwork('tube');
    run(5, (time) => (Math.floor(time / 0.07) % 2 === 0 ? 'bench' : 'tube'));
    run(4, (time) => (Math.floor(time / 0.19) % 2 === 0 ? 'bench' : 'ride'));
    expect(changes.length).toBeGreaterThan(3);
    changes.slice(1).forEach(({ at }, index) => {
      expect(at - changes[index].at).toBeGreaterThanOrEqual(LEAST_BETWEEN_CUTS_S - FRAME_S);
    });
    run(1);
    expect(viewSwitch).toMatchObject({ closed: 0, moving: false });
  });

  it('waits in the light, not in the dark, for the next cut', () => {
    const { viewSwitch, changes, run } = clockwork('bench');
    viewSwitch.want('tube');
    run(CURTAIN_S.close + CURTAIN_S.open / 2);
    expect(changes).toHaveLength(1);
    viewSwitch.want('shore');
    const before = viewSwitch.closed;
    run(FRAME_S);
    expect(viewSwitch.closed).toBeLessThan(before);
    run(1);
    expect(viewSwitch).toMatchObject({ view: 'shore', closed: 0, moving: false });
  });

  it('cuts plainly for readers who asked for less motion', () => {
    const { viewSwitch, changes, run } = clockwork('bench', true);
    viewSwitch.want('tube');
    run(FRAME_S);
    viewSwitch.want('shore');
    run(FRAME_S);
    expect(changes).toMatchObject([
      { view: 'tube', closed: 0 },
      { view: 'shore', closed: 0 },
    ]);
    expect(viewSwitch.moving).toBe(false);
  });
});
