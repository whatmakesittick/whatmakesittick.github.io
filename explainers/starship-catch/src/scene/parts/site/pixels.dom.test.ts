import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { paintSteps } from './paint';
import type { PaintJob, Painted } from './paint';
import { paintAway } from './pixels';

const TEST_TIMEOUT_MS = 60_000;
const LOOK = {
  ground: '#8a7a5c',
  sea: '#2f5670',
  sun: [-0.56, 0.19, 0.8],
  shade: 0.5,
  land: 1,
  scheme: 'dark',
} as const;
const JOBS: readonly PaintJob[] = [
  { id: 'detail', size: 16, ...LOOK },
  { id: 'tile', size: 24, ...LOOK },
  { id: 'disc', size: 24, ...LOOK },
];

function identical(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function workerLike(delivers: number): Worker {
  const worker = {
    onmessage: null as ((event: MessageEvent<Painted>) => void) | null,
    onerror: null as (() => void) | null,
    terminate: () => {},
    postMessage(jobs: readonly PaintJob[]) {
      queueMicrotask(() => {
        jobs.slice(0, delivers).forEach((job) => {
          const data: Painted = { id: job.id, size: job.size, pixels: runNow(paintSteps(job)) };
          worker.onmessage?.({ data } as MessageEvent<Painted>);
        });
        if (delivers < jobs.length) worker.onerror?.();
      });
    },
  };
  return worker as unknown as Worker;
}

function paintAll(open: () => Worker | null): Promise<Painted[]> {
  const painted: Painted[] = [];
  return new Promise((resolve) => {
    paintAway(
      JOBS,
      (done) => {
        painted.push(done);
        if (painted.length === JOBS.length) resolve(painted);
      },
      open,
    );
  });
}

function expectAllPainted(painted: readonly Painted[]): void {
  expect(painted.map(({ id }) => id)).toEqual(JOBS.map(({ id }) => id));
  painted.forEach(({ pixels }, index) =>
    expect(identical(pixels, runNow(paintSteps(JOBS[index])))).toBe(true),
  );
}

describe('site pixels', { timeout: TEST_TIMEOUT_MS }, () => {
  it('paints every texture on the main thread when no worker can be opened', async () => {
    expectAllPainted(await paintAll(() => null));
  });

  it('paints what a failing worker left on the main thread', async () => {
    expectAllPainted(await paintAll(() => workerLike(1)));
  });

  it('takes every texture from a working worker', async () => {
    expectAllPainted(await paintAll(() => workerLike(JOBS.length)));
  });

  it('stops painting once disposed', async () => {
    const painted: Painted[] = [];
    paintAway(
      JOBS,
      (done) => painted.push(done),
      () => null,
    )();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(painted).toEqual([]);
  });
});
