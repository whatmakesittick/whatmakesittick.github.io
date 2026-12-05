import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEEP_CHORD,
  DEEP_CUTOFF_HZ,
  DUCK_LEVEL,
  FADE_OUT_S,
  MUSIC_GAIN,
  Music,
  OPEN_CUTOFF_HZ,
  SILENT_LEVEL,
  SURFACE_CHORD,
  TEARDOWN_S,
  musicTarget,
} from './music';
import type { MusicInput } from './music';

class FakeParam {
  value = 0;
  readonly targets: [number, number][] = [];
  setTargetAtTime(value: number, _start: number, constant: number) {
    this.targets.push([value, constant]);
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
  readonly gain = new FakeParam();
}

class FakeFilter extends FakeNode {
  type = '';
  readonly frequency = new FakeParam();
  readonly Q = new FakeParam();
}

class FakeOscillator extends FakeNode {
  type = '';
  readonly frequency = new FakeParam();
  readonly detune = new FakeParam();
  starts = 0;
  stops = 0;
  start() {
    this.starts += 1;
  }
  stop() {
    this.stops += 1;
  }
}

class FakeConvolver extends FakeNode {
  buffer: object | null = null;
}

class FakeContext {
  currentTime = 0;
  readonly sampleRate = 1000;
  readonly nodes: FakeNode[] = [];
  readonly oscillators: FakeOscillator[] = [];
  readonly gains: FakeGain[] = [];
  private track<T extends FakeNode>(node: T): T {
    this.nodes.push(node);
    return node;
  }
  createGain() {
    const gain = this.track(new FakeGain());
    this.gains.push(gain);
    return gain;
  }
  createBiquadFilter() {
    return this.track(new FakeFilter());
  }
  createConvolver() {
    return this.track(new FakeConvolver());
  }
  createOscillator() {
    const oscillator = this.track(new FakeOscillator());
    this.oscillators.push(oscillator);
    return oscillator;
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
}

const SURFACE: MusicInput = { phase: 'breathe', depthM: 0, sound: 'silent' };
const DESCENT_100: MusicInput = { phase: 'descend', depthM: 100, sound: 'silent' };
const HUNT_800: MusicInput = { phase: 'hunt', depthM: 800, sound: 'silent' };
const SILENT_CLIMB: MusicInput = { phase: 'ascend', depthM: 200, sound: 'silent' };
const REUNION: MusicInput = { phase: 'ascend', depthM: 20, sound: 'silent' };

function started(input: MusicInput = SURFACE) {
  const context = new FakeContext();
  const music = new Music(
    context as unknown as AudioContext,
    new FakeNode() as unknown as AudioNode,
  );
  music.follow(input);
  return { context, music };
}

afterEach(() => vi.useRealTimers());

describe('musicTarget', () => {
  it('is open and calm at the surface', () => {
    const target = musicTarget(SURFACE);
    expect(target.chord).toBe(SURFACE_CHORD);
    expect(target.cutoffHz).toBeCloseTo(OPEN_CUTOFF_HZ);
    expect(target.droneGain).toBe(0);
    expect(target.level).toBe(1);
    expect(target.duck).toBe(1);
  });

  it('closes the filter and thins the upper voices by 100 m', () => {
    const surface = musicTarget(SURFACE);
    const target = musicTarget(DESCENT_100);
    expect(target.cutoffHz).toBeLessThan(surface.cutoffHz);
    expect(target.voiceGains[3]).toBeLessThan(surface.voiceGains[3]);
    expect(target.droneGain).toBeGreaterThan(0);
  });

  it('is dark and sparse over a drone at 800 m in the hunt', () => {
    const target = musicTarget(HUNT_800);
    expect(target.chord).toBe(DEEP_CHORD);
    expect(target.cutoffHz).toBeCloseTo(DEEP_CUTOFF_HZ);
    expect(target.voiceGains[3]).toBeLessThan(0.1);
    expect(target.droneGain).toBeGreaterThan(0.5);
  });

  it('ducks by about 6 dB while clicks or a buzz play', () => {
    expect(musicTarget({ ...HUNT_800, sound: 'clicks' }).duck).toBe(DUCK_LEVEL);
    expect(musicTarget({ ...HUNT_800, sound: 'buzz' }).duck).toBe(DUCK_LEVEL);
    expect(20 * Math.log10(DUCK_LEVEL)).toBeCloseTo(-6, 0);
  });

  it('almost vanishes and keeps the dark chord during the silent climb', () => {
    const target = musicTarget(SILENT_CLIMB);
    expect(target.level).toBe(SILENT_LEVEL);
    expect(target.chord).toBe(DEEP_CHORD);
  });

  it('brings the surface chord back and swells in the last 40 m', () => {
    const near = musicTarget(REUNION);
    expect(near.chord).toBe(SURFACE_CHORD);
    expect(near.level).toBeGreaterThan(SILENT_LEVEL);
    expect(near.level).toBeLessThan(1);
    expect(musicTarget({ ...REUNION, depthM: 0 }).level).toBe(1);
  });
});

describe('Music', () => {
  it('builds and starts every oscillator on the first follow, silent until the fade', () => {
    const { context } = started();
    expect(context.oscillators.length).toBeGreaterThan(4);
    context.oscillators.forEach((oscillator) => expect(oscillator.starts).toBe(1));
    const fades = context.gains.map((gain) => gain.gain.targets).filter((list) => list.length > 0);
    expect(fades.flat().some(([value]) => value === MUSIC_GAIN)).toBe(true);
  });

  it('glides to a new chord instead of jumping', () => {
    const { context, music } = started();
    music.follow(HUNT_800);
    const voice = context.oscillators[0];
    expect(voice.frequency.targets.at(-1)?.[0]).toBe(DEEP_CHORD[0]);
    const upper = context.oscillators[2];
    expect(upper.frequency.targets.at(-1)).toEqual([DEEP_CHORD[2], expect.any(Number)]);
    expect(upper.frequency.value).toBe(SURFACE_CHORD[2]);
  });

  it('fades out on stop and tears down after the fade', () => {
    vi.useFakeTimers();
    const { context, music } = started();
    music.stop();
    const fade = context.gains.find((gain) => gain.gain.targets.some(([, c]) => c === FADE_OUT_S));
    expect(fade?.gain.targets.at(-1)?.[0]).toBe(0);
    expect(context.oscillators.every((oscillator) => oscillator.stops === 0)).toBe(true);
    vi.advanceTimersByTime(TEARDOWN_S * 1000);
    expect(context.oscillators.every((oscillator) => oscillator.stops === 1)).toBe(true);
    expect(context.nodes.every((node) => node.disconnected)).toBe(true);
  });

  it('keeps playing when follow comes back before the fade ends', () => {
    vi.useFakeTimers();
    const { context, music } = started();
    music.stop();
    music.follow(SURFACE);
    vi.advanceTimersByTime(TEARDOWN_S * 2000);
    expect(context.oscillators.every((oscillator) => oscillator.stops === 0)).toBe(true);
  });

  it('builds a fresh set of nodes on play after a stop', () => {
    vi.useFakeTimers();
    const { context, music } = started();
    music.stop();
    vi.advanceTimersByTime(TEARDOWN_S * 1000);
    const before = context.oscillators.length;
    music.follow(SURFACE);
    expect(context.oscillators.length).toBe(before * 2);
  });

  it('disposes every node at once and ignores later stops', () => {
    vi.useFakeTimers();
    const { context, music } = started();
    music.dispose();
    expect(context.nodes.every((node) => node.disconnected)).toBe(true);
    music.stop();
    vi.advanceTimersByTime(TEARDOWN_S * 1000);
    expect(context.oscillators.every((oscillator) => oscillator.stops === 1)).toBe(true);
  });
});
