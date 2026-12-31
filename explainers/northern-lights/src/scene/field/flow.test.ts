import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { NOSE_RE, SHOCK_RE, edgeRe } from '../../model';
import { FLOW, buildFlow } from './flow';

const flow = runNow(buildFlow());
const FREE = Array.from({ length: 120 }, (_, step) => FLOW.from + (step / 119) * 12);

describe('the flow of the wind round the shield', () => {
  it('runs straight until the bow shock', () => {
    [0, 0.5, 1.5].forEach((impact) => {
      const [along, wide] = flow.place(-SHOCK_RE / NOSE_RE - 0.6, impact);
      expect(along).toBeCloseTo(-SHOCK_RE / NOSE_RE - 0.6, 2);
      expect(wide).toBeCloseTo(impact, 1);
    });
  });

  it('never enters the shield', () => {
    [0.05, 0.3, 0.8, 1.6].forEach((impact) =>
      FREE.forEach((free) => {
        const [along, wide] = flow.place(free, impact);
        const reach = edgeRe(1, Math.atan2(wide, -along));
        expect(Math.hypot(along, wide) / reach).toBeGreaterThan(0.97);
      }),
    );
  });

  it('is slowed behind the shock and always moves on', () => {
    [0.1, 0.4, 0.7].forEach((impact) => {
      const places = FREE.map((free) => flow.place(free, impact)[0]);
      places.slice(1).forEach((along, index) => expect(along).toBeGreaterThan(places[index]));
      const step = FREE[1] - FREE[0];
      const slowest = Math.min(...places.slice(1).map((along, at) => along - places[at]));
      expect(slowest / step).toBeLessThan(0.75);
    });
  });

  it('drapes a line of wind over the shield without steps', () => {
    const across = Array.from({ length: 200 }, (_, index) => flow.place(1.4, 0.02 + index * 0.01));
    const turns = across.slice(2).map(([along], index) => {
      const [before, middle] = [across[index][0], across[index + 1][0]];
      return Math.abs(along - 2 * middle + before);
    });
    expect(Math.max(...turns)).toBeLessThan(0.02);
  });
});
