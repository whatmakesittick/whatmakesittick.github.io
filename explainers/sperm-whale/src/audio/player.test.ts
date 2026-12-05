import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BED_DEEP,
  BED_SHALLOW,
  BUZZ_LOOP_PERIOD_S,
  SUSPEND_DELAY_S,
  bedSettings,
  createWhalePlayer,
} from './player';
import type { MusicInput } from './music';
import type { Mix, SoundDocument } from './player';
import { SLICE_SECONDS } from './sprite';

class FakeParam {
  value: number;
  readonly targets: number[] = [];
  constructor(value = 0) {
    this.value = value;
  }
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  cancelScheduledValues() {}
  setTargetAtTime(value: number) {
    this.targets.push(value);
  }
}

class FakeNode {
  disconnected = false;
  connect<T extends object>(target: T): T {
    return target;
  }
  disconnect() {
    this.disconnected = true;
  }
}

class FakeGain extends FakeNode {
  readonly gain = new FakeParam(1);
}

class FakeFilter extends FakeNode {
  type = 'lowpass';
  readonly frequency = new FakeParam();
}

class FakeCompressor extends FakeNode {
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
}

class FakeSource extends FakeNode {
  buffer: object | null = null;
  loop = false;
  starts: number[][] = [];
  stops: number[] = [];
  onended: (() => void) | null = null;
  start(...args: number[]) {
    this.starts.push(args);
  }
  stop(when: number) {
    this.stops.push(when);
  }
}

class FakeContext {
  currentTime = 0;
  state: AudioContextState = 'running';
  readonly sampleRate = 8000;
  readonly destination = new FakeNode();
  readonly sources: FakeSource[] = [];
  readonly filters: FakeFilter[] = [];
  readonly resume = vi.fn(async () => undefined);
  readonly suspend = vi.fn(async () => {
    this.state = 'suspended';
  });
  readonly close = vi.fn(async () => {
    this.state = 'closed';
  });
  createGain() {
    return new FakeGain();
  }
  createBiquadFilter() {
    const filter = new FakeFilter();
    this.filters.push(filter);
    return filter;
  }
  createDynamicsCompressor() {
    return new FakeCompressor();
  }
  createBufferSource() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
}

function fakeRoot(): SoundDocument {
  return { addEventListener: vi.fn(), removeEventListener: vi.fn(), visibilityState: 'visible' };
}

const FILE_BUFFERS = { clicks: { id: 'clicks' }, coda: { id: 'coda' }, buzz: { id: 'buzz' } };
const RUNNING: Mix = { active: true, buzz: false, daylight: 1, music: null };

const INPUT: MusicInput = { phase: 'hunt', depthM: 800, sound: 'clicks' };

function fakeBed() {
  return { follow: vi.fn(), stop: vi.fn(), dispose: vi.fn() };
}

async function ready(
  load = async (_: unknown, file: keyof typeof FILE_BUFFERS) => FILE_BUFFERS[file],
  bed = fakeBed(),
) {
  const context = new FakeContext();
  const root = fakeRoot();
  const player = createWhalePlayer({
    createContext: () => context as unknown as AudioContext,
    root,
    load: load as never,
    createMusicBed: () => bed,
  });
  player.on();
  await vi.waitFor(() => expect(load).toBeDefined());
  await Promise.resolve();
  await Promise.resolve();
  return { context, root, player };
}

afterEach(() => vi.useRealTimers());

describe('bedSettings', () => {
  it('gets darker and a little louder with depth', () => {
    const shallow = bedSettings(1);
    const deep = bedSettings(0);
    expect(shallow.cutoffHz).toBe(BED_SHALLOW.cutoffHz);
    expect(deep.cutoffHz).toBe(BED_DEEP.cutoffHz);
    expect(deep.gain).toBeGreaterThan(shallow.gain);
  });
});

describe('whale player', () => {
  it('creates no context before on()', () => {
    const createContext = vi.fn();
    createWhalePlayer({ createContext, root: fakeRoot() });
    expect(createContext).not.toHaveBeenCalled();
  });

  it('loads each file once on first on()', async () => {
    const load = vi.fn(async (_: unknown, file: keyof typeof FILE_BUFFERS) => FILE_BUFFERS[file]);
    const { player } = await ready(load);
    player.on();
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('plays click slices in rotation and resets it', async () => {
    const { context, player } = await ready();
    player.follow(RUNNING);
    const before = context.sources.length;
    for (let index = 0; index < 4; index += 1) player.click();
    player.resetRotation();
    player.click();
    const offsets = context.sources.slice(before).map((source) => source.starts[0][1]);
    expect(offsets.map((offset) => Math.round(offset / SLICE_SECONDS))).toEqual([0, 1, 2, 3, 0]);
    expect(context.sources[before].starts[0][2]).toBe(SLICE_SECONDS);
  });

  it('skips a sound whose file is missing without throwing', async () => {
    const { context, player } = await ready(async () => null as never);
    const before = context.sources.length;
    player.click();
    player.coda();
    player.follow({ ...RUNNING, buzz: true });
    expect(context.sources.length).toBe(before + 1);
  });

  it('runs the bed while active and stops it when paused', async () => {
    const { context, player } = await ready();
    player.follow(RUNNING);
    const bed = context.sources.find((source) => source.loop);
    expect(bed?.starts).toHaveLength(1);
    expect(bed?.stops).toHaveLength(0);
    player.follow({ ...RUNNING, active: false });
    expect(bed?.stops).toHaveLength(1);
  });

  it('moves the bed filter with depth', async () => {
    const { context, player } = await ready();
    player.follow(RUNNING);
    player.follow({ ...RUNNING, daylight: 0 });
    expect(context.filters[0].frequency.targets.at(-1)).toBe(BED_DEEP.cutoffHz);
  });

  it('loops the buzz with overlapping segments', async () => {
    vi.useFakeTimers();
    const { context, player } = await ready();
    player.follow({ ...RUNNING, buzz: true });
    const segments = () => context.sources.filter((source) => source.buffer === FILE_BUFFERS.buzz);
    expect(segments()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(BUZZ_LOOP_PERIOD_S * 1000);
    expect(segments().length).toBeGreaterThan(1);
    expect(segments()[1].starts[0][0]).toBeCloseTo(BUZZ_LOOP_PERIOD_S);
    player.follow(RUNNING);
    const count = segments().length;
    await vi.advanceTimersByTimeAsync(BUZZ_LOOP_PERIOD_S * 2000);
    expect(segments()).toHaveLength(count);
  });

  it('plays the music only while active and disposes it', async () => {
    const bed = fakeBed();
    const { player } = await ready(undefined, bed);
    player.follow({ ...RUNNING, music: INPUT });
    expect(bed.follow).toHaveBeenCalledWith(INPUT);
    player.follow({ ...RUNNING, active: false, music: INPUT });
    expect(bed.stop).toHaveBeenCalledTimes(1);
    player.follow(RUNNING);
    expect(bed.follow).toHaveBeenCalledTimes(1);
    player.dispose();
    expect(bed.dispose).toHaveBeenCalledTimes(1);
  });

  it('fires a blow only while wanted', async () => {
    const { context, player } = await ready();
    const before = context.sources.length;
    player.blow();
    expect(context.sources.length).toBe(before + 1);
    player.off();
    player.blow();
    expect(context.sources.length).toBe(before + 1);
  });

  it('suspends after off and disposes everything', async () => {
    vi.useFakeTimers();
    const { context, root, player } = await ready();
    player.follow(RUNNING);
    player.off();
    await vi.advanceTimersByTimeAsync(SUSPEND_DELAY_S * 1000);
    expect(context.suspend).toHaveBeenCalled();
    player.dispose();
    expect(context.close).toHaveBeenCalled();
    expect(root.removeEventListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
  });
});
