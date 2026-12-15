import { runNow } from '@core/scene/pacing';
import { paintSteps } from './paint';
import type { PaintJob, Painted } from './paint';

const scope = self as unknown as Pick<Worker, 'postMessage'>;

self.onmessage = (event: MessageEvent<readonly PaintJob[]>) => {
  event.data.forEach((job) => {
    const painted: Painted = { id: job.id, size: job.size, pixels: runNow(paintSteps(job)) };
    scope.postMessage(painted, [painted.pixels.buffer]);
  });
};
