import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VoiceSpec } from '../model/voices';
import {
  LIMITER_SETTINGS,
  MASTER_GAIN,
  RELEASE_TIME_CONSTANT_S,
  SOUND_OFF_FADE_S,
  STOP_DELAY_S,
  UPPER_ATTACK_SHARE,
  VOICE_CAP,
  createOrganPlayer,
  upperPartials,
} from './player';
import type { SoundDocument } from './player';

interface ParamCall {
  method: string;
  value: number;
  time: number;
  timeConstant?: number;
}

class FakeParam {
  value: number;
  readonly calls: ParamCall[] = [];

  constructor(value = 0) {
    this.value = value;
  }

  setValueAtTime(value: number, time: number) {
    this.calls.push({ method: 'set', value, time });
  }

  linearRampToValueAtTime(value: number, time: number) {
    this.calls.push({ method: 'linear', value, time });
  }

  exponentialRampToValueAtTime(value: number, time: number) {
    this.calls.push({ method: 'exponential', value, time });
  }

  setTargetAtTime(value: number, time: number, timeConstant: number) {
    this.calls.push({ method: 'target', value, time, timeConstant });
  }

  cancelScheduledValues(time: number) {
    this.calls.push({ method: 'cancel', value: Number.NaN, time });
  }
}

class FakeNode {
  readonly targets: object[] = [];
  connect<T extends object>(target: T): T {
    this.targets.push(target);
    return target;
  }
  disconnect() {}
}

class FakeGain extends FakeNode {
  readonly gain = new FakeParam(1);
}

class FakeSource extends FakeNode {
  stopAt: number | undefined;
  onended: (() => void) | null = null;
  start(_when?: number, _offset?: number) {}
  stop(when: number) {
    this.stopAt = when;
  }
}

class FakeOscillator extends FakeSource {
  readonly frequency = new FakeParam();
  wave: object | undefined;
  setPeriodicWave(wave: object) {
    this.wave = wave;
  }
}

class FakeBufferSource extends FakeSource {
  buffer: object | null = null;
  loop = false;
  offset: number | undefined;
  override start(_when?: number, offset?: number) {
    this.offset = offset;
  }
}

class FakeFilter extends FakeNode {
  type = 'lowpass';
  readonly frequency = new FakeParam();
  readonly Q = new FakeParam();
}

class FakeCompressor extends FakeNode {
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
}

class FakeContext {
  currentTime = 0;
  state: AudioContextState;
  readonly sampleRate = 48000;
  readonly destination = new FakeNode();
  readonly gains: FakeGain[] = [];
  readonly oscillators: FakeOscillator[] = [];
  readonly bufferSources: FakeBufferSource[] = [];
  readonly compressors: FakeCompressor[] = [];
  readonly resume = vi.fn(async () => {
    if (!this.blocked) this.state = 'running';
  });
  readonly suspend = vi.fn(async () => {
    this.state = 'suspended';
  });
  readonly close = vi.fn(async () => {
    this.state = 'closed';
  });
  blocked: boolean;

  constructor(state: AudioContextState = 'running') {
    this.state = state;
    this.blocked = state === 'suspended';
  }

  createGain() {
    return this.track(this.gains, new FakeGain());
  }
  createOscillator() {
    return this.track(this.oscillators, new FakeOscillator());
  }
  createBufferSource() {
    return this.track(this.bufferSources, new FakeBufferSource());
  }
  createBiquadFilter() {
    return new FakeFilter();
  }
  createDynamicsCompressor() {
    return this.track(this.compressors, new FakeCompressor());
  }
  readonly createPeriodicWave = vi.fn(() => ({}));
  createBuffer(_channels: number, length: number) {
    const samples = new Float32Array(length);
    return { getChannelData: () => samples };
  }

  live(): FakeOscillator[] {
    return this.oscillators.filter((oscillator) => oscillator.stopAt === undefined);
  }

  private track<T>(list: T[], node: T): T {
    list.push(node);
    return node;
  }
}

function fakeRoot() {
  const target = new EventTarget();
  return Object.assign(target, { visibilityState: 'visible' as DocumentVisibilityState });
}

function setup(state: AudioContextState = 'running') {
  const context = new FakeContext(state);
  const root = fakeRoot();
  const createContext = vi.fn(() => context as unknown as AudioContext);
  const player = createOrganPlayer({ createContext, root: root as unknown as SoundDocument });
  return { context, root, player, createContext };
}

function spec(id: string, family: VoiceSpec['family'] = 'principal', hz = 130.81): VoiceSpec {
  return { id, family, hz, gain: 1, attackSeconds: 0.4 };
}

function outputs(context: FakeContext): FakeGain[] {
  const master = context.gains[0];
  return context.gains.filter((gain) => gain.targets.includes(master));
}

describe('organ player', () => {
  afterEach(() => vi.useRealTimers());

  it('creates nothing before it is turned on', () => {
    const { player, createContext } = setup();
    player.set([spec('a')]);
    player.off();
    expect(createContext).not.toHaveBeenCalled();
  });

  it('routes the master gain through a limiter', () => {
    const { player, context } = setup();
    player.on();
    expect(context.gains[0].gain.value).toBe(MASTER_GAIN);
    expect(context.compressors[0].threshold.value).toBe(LIMITER_SETTINGS.thresholdDb);
  });

  it('starts a new id, leaves a kept one and releases a missing one', () => {
    const { player, context } = setup();
    player.on();
    player.set([spec('a')]);
    const started = context.oscillators.length;
    player.set([spec('a'), spec('b')]);
    expect(context.oscillators.length).toBe(started * 2);
    context.currentTime = 2;
    player.set([spec('b')]);
    expect(context.oscillators.length).toBe(started * 2);
    expect(outputs(context)[0].gain.calls.at(-1)).toMatchObject({
      method: 'target',
      timeConstant: RELEASE_TIME_CONSTANT_S,
    });
    expect(context.oscillators[0].stopAt).toBe(2 + STOP_DELAY_S);
    expect(context.live()).toHaveLength(started);
  });

  it('holds a voice with no scheduled stop and builds the overtones first', () => {
    const { player, context } = setup();
    player.on();
    player.set([spec('a')]);
    expect(context.live()).toHaveLength(2);
    const levels = context.oscillators.map(
      (oscillator) => (oscillator.targets[0] as FakeGain).gain.calls.at(-1)?.time,
    );
    expect(levels).toEqual([0.4, 0.4 * UPPER_ATTACK_SHARE]);
  });

  it('adds breath noise to flue voices and none to reeds', () => {
    const { player, context } = setup();
    player.on();
    player.set([spec('reed', 'reed')]);
    expect(context.bufferSources).toHaveLength(0);
    player.set([spec('flute', 'flute')]);
    expect(context.bufferSources).toHaveLength(2);
    expect(context.bufferSources.filter((source) => source.stopAt === undefined)).toHaveLength(1);
  });

  it('drops partials above 16 kHz', () => {
    expect(upperPartials({ family: 'principal', hz: 100 })).toHaveLength(10);
    expect(upperPartials({ family: 'principal', hz: 4000 })).toHaveLength(3);
    expect(upperPartials({ family: 'principal', hz: 9000 })).toHaveLength(0);
  });

  it('never holds more than the cap', () => {
    const { player, context } = setup();
    player.on();
    player.set(Array.from({ length: VOICE_CAP + 4 }, (_, index) => spec(String(index), 'reed')));
    expect(outputs(context)).toHaveLength(VOICE_CAP);
  });

  it('fades out, clears and suspends when turned off', () => {
    vi.useFakeTimers();
    const { player, context } = setup();
    player.on();
    player.set([spec('a')]);
    player.off();
    expect(context.oscillators[0].stopAt).toBe(SOUND_OFF_FADE_S);
    vi.runAllTimers();
    expect(context.suspend).toHaveBeenCalled();
    const started = context.oscillators.length;
    player.set([spec('a')]);
    expect(context.oscillators).toHaveLength(started);
    player.on();
    player.set([spec('a')]);
    expect(context.oscillators.length).toBeGreaterThan(started);
  });

  it('suspends while the page is hidden and resumes after', () => {
    const { player, context, root } = setup();
    player.on();
    root.visibilityState = 'hidden';
    root.dispatchEvent(new Event('visibilitychange'));
    expect(context.state).toBe('suspended');
    root.visibilityState = 'visible';
    root.dispatchEvent(new Event('visibilitychange'));
    expect(context.state).toBe('running');
  });

  it('resumes on a gesture when the browser held the context back', () => {
    const { player, context, root } = setup('suspended');
    player.on();
    context.blocked = false;
    root.dispatchEvent(new Event('pointerdown'));
    expect(context.state).toBe('running');
  });

  it('builds one wave for each family and partial count', () => {
    const { player, context } = setup();
    player.on();
    player.set([spec('a'), spec('b'), spec('c', 'reed')]);
    player.set([spec('d')]);
    expect(context.createPeriodicWave).toHaveBeenCalledTimes(2);
  });

  it('also mutes the voices still dying away when turned off', () => {
    const { player, context } = setup();
    player.on();
    player.set([spec('a')]);
    player.set([]);
    context.currentTime = 0.1;
    player.off();
    expect(context.oscillators[0].stopAt).toBe(0.1 + SOUND_OFF_FADE_S);
    expect(outputs(context)[0].gain.calls.at(-1)).toMatchObject({ method: 'linear', value: 0 });
  });

  it('starts each noise at its own place in the buffer', () => {
    const { player, context } = setup();
    player.on();
    player.set([spec('a'), spec('b')]);
    const offsets = context.bufferSources.map((source) => source.offset);
    expect(new Set(offsets).size).toBe(offsets.length);
  });

  it('keeps waiting for a gesture until the context really runs', async () => {
    const { player, context, root } = setup('suspended');
    player.on();
    root.dispatchEvent(new Event('pointerdown'));
    await Promise.resolve();
    context.state = 'interrupted' as AudioContextState;
    context.blocked = false;
    root.dispatchEvent(new Event('keydown'));
    expect(context.state).toBe('running');
  });

  it('closes the context when disposed', () => {
    const { player, context } = setup();
    player.on();
    player.dispose();
    expect(context.close).toHaveBeenCalled();
  });
});
