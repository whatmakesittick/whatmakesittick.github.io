import { describe, expect, it } from 'vitest';
import type { PartId } from '../ids';
import { openFirework } from './openFirework.testkit';

const RISING = 17.5;
const FRAME = 0.0125;
const STILL = 0.005;
const PARTS: readonly PartId[] = ['casing', 'stars', 'burstCharge', 'sheet', 'shell'];

describe('the camera beside the rising shell', () => {
  it.each(['fuse', 'round', 'pattern'] as const)(
    'keeps up with it in %s, so its labels have their place before the picture is drawn',
    async (preset) => {
      const { store, push, seenAt } = await openFirework(preset, RISING);
      const before = PARTS.map(seenAt);
      store.getState().setPhase(RISING + FRAME);
      push();
      PARTS.forEach((part, at) =>
        expect(seenAt(part).distanceTo(before[at]), part).toBeLessThan(STILL),
      );
    },
  );

  it('lets the shell rise past a camera that stands on the shore', async () => {
    const { store, push, seenAt } = await openFirework('launch', 13);
    const before = seenAt('shell');
    store.getState().setPhase(15);
    push();
    expect(seenAt('shell').y).toBeGreaterThan(before.y + 0.1);
  });
});
