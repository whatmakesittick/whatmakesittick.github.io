import { describe, expect, it } from 'vitest';
import type { AssemblyState, CameraView, Pose } from '../ids';
import { headHeightM } from '../model/funnel';
import { DESKTOP, seenIn, slopesOf } from '../model/stages.testkit';
import { viewPose } from '../model/views';
import { distanceOf } from './framing';
import { drawnIn, steepestPolar, towardsTheTornado } from './readerRoom';

const FLAT = () => 0;

function goalOf(view: CameraView): readonly [AssemblyState, Pose] {
  const state = seenIn(view);
  return [state, viewPose(state, slopesOf(DESKTOP), FLAT)];
}

function polarOf({ position, target }: Pose): number {
  return Math.acos((position[1] - target[1]) / distanceOf({ position, target, zoom: 1 }));
}

describe('the room that the reader has', () => {
  it.each(['funnel', 'beside', 'giant', 'rope', 'house'] as const)(
    'ends below the cloud in the view %s',
    (view) => {
      const [state, goal] = goalOf(view);
      const steepest = steepestPolar(state, goal);
      expect(steepest).toBeLessThan(polarOf(goal));
      const heightM = goal.target[1] + Math.cos(steepest) * distanceOf(goal);
      expect(heightM).toBeLessThan(headHeightM(state.storm.baseM));
    },
  );

  it('has no ceiling where the storm is seen from outside', () => {
    (['whole', 'radar', 'ring'] as const).forEach((view) =>
      expect(steepestPolar(...goalOf(view))).toBe(0),
    );
  });

  it('leads down to the tornado when the reader comes closer to the storm', () => {
    const [state, goal] = goalOf('whole');
    const closer = (share: number): Pose => ({
      ...goal,
      position: [0, 1, 2].map(
        (axis) => goal.target[axis] + (goal.position[axis] - goal.target[axis]) * share,
      ) as unknown as Pose['position'],
    });
    expect(drawnIn(state, goal, goal)).toBe(0);
    expect(drawnIn(state, goal, closer(0.4))).toBe(1);
    const shift = towardsTheTornado(state, goal);
    expect(goal.target[1] + shift[1]).toBeLessThan(headHeightM(state.storm.baseM));
    expect(drawnIn(...goalOf('funnel'), closer(0.4))).toBe(0);
  });
});
