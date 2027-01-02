import { describe, expect, it, vi } from 'vitest';
import { GpuFrames } from './gpuFrames';

function fakeContext() {
  const done = new Set<number>();
  let next = 0;
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1,
    SYNC_STATUS: 2,
    SIGNALED: 3,
    fenceSync: () => (next += 1),
    getSyncParameter: (fence: number) => (done.has(fence) ? 3 : 0),
    deleteSync: vi.fn(),
    flush: vi.fn(),
  };
  const renderer = { getContext: () => gl } as unknown as ConstructorParameters<
    typeof GpuFrames
  >[0];
  return { gl, done, renderer };
}

describe('the frames that the graphics card has finished', () => {
  it('counts a frame only when it is drawn, however many were asked for', () => {
    const { done, renderer } = fakeContext();
    const frames = new GpuFrames(renderer);
    expect([frames.next(), frames.next(), frames.next()]).toEqual([0, 0, 0]);
    done.add(1).add(2);
    expect(frames.next()).toBe(2);
    expect(frames.next()).toBe(2);
  });

  it('is crowded while too many frames wait to be drawn', () => {
    const { done, renderer } = fakeContext();
    const frames = new GpuFrames(renderer);
    for (let asked = 0; asked < 5; asked += 1) frames.next();
    expect(frames.isCrowded()).toBe(false);
    frames.next();
    expect(frames.isCrowded()).toBe(true);
    done.add(1);
    expect(frames.isCrowded()).toBe(false);
  });

  it('gives its fences back', () => {
    const { gl, renderer } = fakeContext();
    const frames = new GpuFrames(renderer);
    frames.next();
    frames.next();
    frames.dispose();
    expect(gl.deleteSync).toHaveBeenCalledTimes(2);
  });
});
