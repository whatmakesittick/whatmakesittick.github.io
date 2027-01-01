import { describe, expect, it } from 'vitest';
import type { Pose } from '../ids';
import { DESKTOP, PHONE_EXPANDED, PHONE_PAGE } from '../model/stages.testkit';
import { GLIDE_S, closerTo, distanceOf, glideSeconds, isSmall } from './framing';

const NEAR: Pose = { position: [0, 10, 100], target: [0, 10, 0], zoom: 1 };
const GOAL: Pose = { position: [40, 30, 90], target: [5, 12, 0], zoom: 0.8 };

describe('the framing', () => {
  it('takes its time on the long ways', () => {
    expect(glideSeconds('whole', 'ring')).toBe(GLIDE_S.far);
    expect(glideSeconds('rope', 'radar')).toBe(GLIDE_S.far);
    expect(glideSeconds('funnel', 'inside')).toBe(GLIDE_S.near);
    expect(glideSeconds('funnel', 'funnel')).toBe(GLIDE_S.back);
  });

  it('calls the stage of every phone small', () => {
    expect([PHONE_PAGE, PHONE_EXPANDED, DESKTOP].map(isSmall)).toEqual([true, true, false]);
  });

  it('comes closer to the goal without a step and arrives', () => {
    let pose = NEAR;
    let away = distanceOf({ ...GOAL, target: pose.position });
    for (let frame = 0; frame < 400 && pose !== GOAL; frame += 1) {
      pose = closerTo(GOAL, pose, 1 / 60);
      const now = distanceOf({ ...GOAL, target: pose.position });
      expect(now).toBeLessThanOrEqual(away);
      away = now;
    }
    expect(pose).toBe(GOAL);
  });
});
