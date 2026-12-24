import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PatientLoad, RETRY_PAUSES_MS } from './patientLoad';

const LONG_MS = 10 * Math.max(...RETRY_PAUSES_MS);
const PART = { name: 'site' };

describe('patient load', () => {
  const load = vi.fn<() => Promise<typeof PART>>();
  const deliver = vi.fn();
  let part: PatientLoad<typeof PART>;

  beforeEach(() => {
    vi.useFakeTimers();
    load.mockReset().mockRejectedValue(new Error('offline'));
    deliver.mockReset();
    part = new PatientLoad(load, deliver);
  });

  afterEach(() => vi.useRealTimers());

  it('delivers once and never asks again', async () => {
    load.mockResolvedValue(PART);
    part.ask();
    part.ask();
    await vi.advanceTimersByTimeAsync(LONG_MS);
    part.ask();
    expect(load).toHaveBeenCalledOnce();
    expect(deliver.mock.calls).toEqual([[PART]]);
  });

  it('tries again after longer and longer pauses, then rests', async () => {
    part.ask();
    for (const [i, pause] of RETRY_PAUSES_MS.entries()) {
      await vi.advanceTimersByTimeAsync(pause - 1);
      expect(load).toHaveBeenCalledTimes(i + 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(load).toHaveBeenCalledTimes(i + 2);
    }
    await vi.advanceTimersByTimeAsync(LONG_MS);
    expect(load).toHaveBeenCalledTimes(RETRY_PAUSES_MS.length + 1);
    expect([...RETRY_PAUSES_MS]).toEqual([...RETRY_PAUSES_MS].sort((a, b) => a - b));
  });

  it('starts over when it is asked again, without a second try in the same pause', async () => {
    part.ask();
    await vi.advanceTimersByTimeAsync(RETRY_PAUSES_MS[0] / 2);
    load.mockResolvedValue(PART);
    part.ask();
    await vi.advanceTimersByTimeAsync(LONG_MS);
    expect(load).toHaveBeenCalledTimes(2);
    expect(deliver).toHaveBeenCalledOnce();
  });

  it('stops in a pause and while the file is on its way', async () => {
    part.ask();
    await vi.advanceTimersByTimeAsync(1);
    part.stop();
    await vi.advanceTimersByTimeAsync(LONG_MS);
    expect(load).toHaveBeenCalledOnce();

    load.mockResolvedValue(PART);
    const other = new PatientLoad(load, deliver);
    other.ask();
    other.stop();
    await vi.advanceTimersByTimeAsync(LONG_MS);
    expect(deliver).not.toHaveBeenCalled();
  });
});
