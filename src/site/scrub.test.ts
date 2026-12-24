import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createScrubber, easeToward, nearestStart, scrubTime } from './scrub';

const LOOP = { left: 200, width: 1000 };
const DURATION = 10;
const FRAME_MS = 16;
const MANY_FRAMES = 200;

describe('scrubTime', () => {
  it('reaches both ends before the edges of the loop', () => {
    expect(scrubTime(200, LOOP)).toBe(0);
    expect(scrubTime(300, LOOP)).toBe(0);
    expect(scrubTime(980, LOOP)).toBeCloseTo(7.6);
    expect(scrubTime(1200, LOOP)).toBe(7.6);
  });

  it('stays within the ends when the pointer is outside the loop', () => {
    expect(scrubTime(0, LOOP)).toBe(0);
    expect(scrubTime(5000, LOOP)).toBe(7.6);
  });

  it.each([
    ['fan', 580, 2.9, 4],
    ['compressor', 720, 4.2, 5.2],
    ['combustor', 800, 5.4, 6.3],
    ['turbine', 900, 6.6, 7.6],
  ])('lights the %s under the pointer', (_stage, pointerX, litFrom, litUntil) => {
    const time = scrubTime(pointerX, LOOP);
    expect(time).toBeGreaterThan(litFrom);
    expect(time).toBeLessThan(litUntil);
  });
});

describe('nearestStart', () => {
  it('starts from the time on screen', () => {
    expect(nearestStart(5, 3, DURATION)).toBe(5);
  });

  it('goes on through the end of the loop when that is the shorter way', () => {
    expect(nearestStart(9, 0, DURATION)).toBe(-1);
    expect(nearestStart(8, 7.6, DURATION)).toBe(8);
  });
});

describe('easeToward', () => {
  it('covers more of the way the longer the frame took', () => {
    const quick = easeToward(0, 6, FRAME_MS);
    const slow = easeToward(0, 6, 2 * FRAME_MS);
    expect(quick).toBeGreaterThan(0);
    expect(slow).toBeGreaterThan(quick);
    expect(slow).toBeLessThan(6);
  });

  it('settles on the target once it is less than half a frame away', () => {
    expect(easeToward(5.99, 6, 1)).toBe(6);
  });
});

describe('scrubber', () => {
  let frames: FrameRequestCallback[];
  let now: number;

  const flush = (count = 1) => {
    for (let index = 0; index < count; index++) {
      now += FRAME_MS;
      frames.splice(0).forEach((callback) => callback(now));
    }
  };

  function scrub(currentTime: number) {
    const video = { currentTime, duration: DURATION, seeking: false, pause: vi.fn() };
    return { video, scrubber: createScrubber(video as unknown as HTMLVideoElement) };
  }

  beforeEach(() => {
    frames = [];
    now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      frames.push(callback),
    );
    vi.stubGlobal('cancelAnimationFrame', () => (frames = []));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('pauses the video and eases it to the pointer, then rests', () => {
    const { video, scrubber } = scrub(1);
    scrubber.follow(6);
    expect(video.pause).toHaveBeenCalledOnce();
    expect(scrubber.active).toBe(true);
    flush();
    expect(video.currentTime).toBeGreaterThan(1);
    expect(video.currentTime).toBeLessThan(6);
    flush(MANY_FRAMES);
    expect(video.currentTime).toBe(6);
    expect(frames).toEqual([]);
  });

  it('asks for one frame at a time however often the pointer moves', () => {
    const { scrubber } = scrub(1);
    scrubber.follow(2);
    scrubber.follow(3);
    scrubber.follow(4);
    expect(frames).toHaveLength(1);
  });

  it('seeks only when the picture changes', () => {
    const { video, scrubber } = scrub(1);
    scrubber.follow(1.1);
    flush();
    expect(video.currentTime).toBe(1);
    flush(MANY_FRAMES);
    expect(video.currentTime).toBe(1.1);
  });

  it('waits for the running seek before the next one', () => {
    const { video, scrubber } = scrub(1);
    scrubber.follow(6);
    video.seeking = true;
    flush(MANY_FRAMES);
    expect(video.currentTime).toBe(1);
    video.seeking = false;
    flush();
    expect(video.currentTime).toBe(6);
    expect(frames).toEqual([]);
  });

  it('closes through the end of the loop when the pointer enters late in it', () => {
    const { video, scrubber } = scrub(9);
    scrubber.follow(0);
    flush();
    expect(video.currentTime).toBeGreaterThan(9);
    flush(MANY_FRAMES);
    expect(video.currentTime).toBe(0);
  });

  it('leaves the video where it is when the pointer leaves', () => {
    const { video, scrubber } = scrub(1);
    scrubber.follow(6);
    flush();
    const left = video.currentTime;
    scrubber.release();
    flush(MANY_FRAMES);
    expect(scrubber.active).toBe(false);
    expect(video.currentTime).toBe(left);
  });
});
