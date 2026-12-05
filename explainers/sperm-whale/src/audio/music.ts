import { lerp, smoothstep } from '@core/math';
import type { PhaseId, SoundId } from '../ids';

export const SURFACE_CHORD = [73.42, 110, 146.83, 185] as const;
export const DEEP_CHORD = [73.42, 110, 164.81, 196] as const;
export const OPEN_CUTOFF_HZ = 1400;
export const DEEP_CUTOFF_HZ = 180;
export const SILENT_LEVEL = 0.08;
export const DUCK_LEVEL = 0.5;
export const DRONE_HZ = 36.71;
export const REUNION_DEPTH_M = 40;
export const MUSIC_GAIN = 0.04;
export const FADE_IN_S = 0.6;
export const FADE_OUT_S = 0.25;
export const TEARDOWN_S = 1.6;

const SURFACE_VOICE_GAINS = [0.5, 0.4, 0.3, 0.22];
const DEEP_VOICE_GAINS = [0.5, 0.35, 0.12, 0.05];
const VOICE_TYPES: readonly OscillatorType[] = ['sine', 'triangle', 'sine', 'triangle'];
const VOICE_DETUNE_CENTS = [-4, 3, -2, 5];
const DRONE_DETUNE_CENTS = 5;
const DRONE_GAIN = 0.6;
const DEEP_CHORD_DEPTH_M = 300;
const CUTOFF_DEPTH_M = 500;
const MIX_DEPTH_M = [0, 300] as const;
const DRONE_DEPTH_M = [20, 250] as const;
const CHORD_GLIDE_S = 2.5;
const MIX_GLIDE_S = 2;
const LEVEL_GLIDE_S = 3;
const DUCK_GLIDE_S = 0.4;
const DETUNE_LFO_HZ = 0.07;
const DETUNE_LFO_CENTS = 7;
const GAIN_LFO_HZ = 0.045;
const GAIN_LFO_DEPTH = 0.06;
const DRIFTING_VOICES = [1, 3];
const FILTER_Q = 0.5;
const DRY_GAIN = 0.55;
const WET_GAIN = 0.9;
const IMPULSE_S = 3.5;
const IMPULSE_ATTACK_S = 0.03;
const IMPULSE_DECAY = 5;
const IMPULSE_DAMPING = 0.35;
const IMPULSE_CHANNELS = 2;
const MS_PER_SECOND = 1000;

export interface MusicInput {
  phase: PhaseId;
  depthM: number;
  sound: SoundId;
}

export interface MusicTarget {
  chord: readonly number[];
  voiceGains: readonly number[];
  droneGain: number;
  cutoffHz: number;
  level: number;
  duck: number;
}

export interface MusicBed {
  follow(input: MusicInput): void;
  stop(): void;
  dispose(): void;
}

export type MusicFactory = (context: AudioContext, destination: AudioNode) => MusicBed;

function isSilentClimb({ phase, sound }: MusicInput): boolean {
  return phase === 'ascend' && sound === 'silent';
}

function wantsDeepChord(input: MusicInput): boolean {
  const holding = isSilentClimb(input) && input.depthM > REUNION_DEPTH_M;
  return input.phase === 'hunt' || input.depthM >= DEEP_CHORD_DEPTH_M || holding;
}

export function musicTarget(input: MusicInput): MusicTarget {
  const { depthM } = input;
  const depthMix = smoothstep(depthM, ...MIX_DEPTH_M);
  const depthShare = Math.min(depthM / CUTOFF_DEPTH_M, 1);
  const climbing = isSilentClimb(input) ? smoothstep(depthM, 0, REUNION_DEPTH_M) : 0;
  return {
    chord: wantsDeepChord(input) ? DEEP_CHORD : SURFACE_CHORD,
    voiceGains: SURFACE_VOICE_GAINS.map((gain, index) =>
      lerp(gain, DEEP_VOICE_GAINS[index], depthMix),
    ),
    droneGain: DRONE_GAIN * smoothstep(depthM, ...DRONE_DEPTH_M),
    cutoffHz: OPEN_CUTOFF_HZ * (DEEP_CUTOFF_HZ / OPEN_CUTOFF_HZ) ** depthShare,
    level: lerp(1, SILENT_LEVEL, climbing),
    duck: input.sound === 'silent' ? 1 : DUCK_LEVEL,
  };
}

function createImpulse(context: BaseAudioContext): AudioBuffer {
  const length = Math.ceil(context.sampleRate * IMPULSE_S);
  const buffer = context.createBuffer(IMPULSE_CHANNELS, length, context.sampleRate);
  for (let channel = 0; channel < IMPULSE_CHANNELS; channel += 1) {
    const samples = buffer.getChannelData(channel);
    let smooth = 0;
    for (let index = 0; index < length; index += 1) {
      const seconds = index / context.sampleRate;
      const envelope =
        (1 - Math.exp(-seconds / IMPULSE_ATTACK_S)) *
        Math.exp((-IMPULSE_DECAY * seconds) / IMPULSE_S);
      smooth = lerp(smooth, Math.random() * 2 - 1, IMPULSE_DAMPING);
      samples[index] = smooth * envelope;
    }
  }
  return buffer;
}

interface Pad {
  nodes: AudioNode[];
  sources: OscillatorNode[];
  voices: OscillatorNode[];
  voiceGains: GainNode[];
  drone: GainNode;
  filter: BiquadFilterNode;
  swell: GainNode;
  duck: GainNode;
  fade: GainNode;
}

type ParamChange = readonly [AudioParam, number, number];

export class Music implements MusicBed {
  private readonly context: AudioContext;
  private readonly destination: AudioNode;
  private impulse: AudioBuffer | undefined;
  private pad: Pad | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(context: AudioContext, destination: AudioNode) {
    this.context = context;
    this.destination = destination;
  }

  follow(input: MusicInput): void {
    this.cancelTeardown();
    const target = musicTarget(input);
    const fresh = this.pad === undefined;
    const pad = (this.pad ??= this.build());
    const now = this.context.currentTime;
    this.changes(pad, target).forEach(([param, value, constant]) => {
      if (fresh) param.value = value;
      else param.setTargetAtTime(value, now, constant);
    });
    pad.fade.gain.setTargetAtTime(MUSIC_GAIN, now, FADE_IN_S);
  }

  stop(): void {
    const { pad } = this;
    if (!pad || this.timer !== undefined) return;
    pad.fade.gain.setTargetAtTime(0, this.context.currentTime, FADE_OUT_S);
    this.timer = setTimeout(() => this.teardown(), TEARDOWN_S * MS_PER_SECOND);
  }

  dispose(): void {
    this.cancelTeardown();
    this.teardown();
  }

  private changes(pad: Pad, target: MusicTarget): ParamChange[] {
    return [
      ...pad.voices.map((voice, index): ParamChange => [
        voice.frequency,
        target.chord[index],
        CHORD_GLIDE_S,
      ]),
      ...pad.voiceGains.map((gain, index): ParamChange => [
        gain.gain,
        target.voiceGains[index],
        MIX_GLIDE_S,
      ]),
      [pad.drone.gain, target.droneGain, MIX_GLIDE_S],
      [pad.filter.frequency, target.cutoffHz, MIX_GLIDE_S],
      [pad.swell.gain, target.level, LEVEL_GLIDE_S],
      [pad.duck.gain, target.duck, DUCK_GLIDE_S],
    ];
  }

  private build(): Pad {
    const { context } = this;
    this.impulse ??= createImpulse(context);
    const nodes: AudioNode[] = [];
    const sources: OscillatorNode[] = [];
    const add = <T extends AudioNode>(node: T): T => {
      nodes.push(node);
      return node;
    };
    const oscillator = (type: OscillatorType, hz: number, cents = 0) => {
      const node = add(context.createOscillator());
      node.type = type;
      node.frequency.value = hz;
      node.detune.value = cents;
      sources.push(node);
      return node;
    };
    const gain = (value = 0) => {
      const node = add(context.createGain());
      node.gain.value = value;
      return node;
    };
    const bus = gain(1);
    const filter = add(context.createBiquadFilter());
    filter.type = 'lowpass';
    filter.Q.value = FILTER_Q;
    const reverb = add(context.createConvolver());
    reverb.buffer = this.impulse;
    const dry = gain(DRY_GAIN);
    const wet = gain(WET_GAIN);
    const swell = gain();
    const duck = gain();
    const fade = gain();
    bus.connect(filter);
    filter.connect(dry).connect(swell);
    filter.connect(reverb).connect(wet).connect(swell);
    swell.connect(duck).connect(fade).connect(this.destination);

    const voices = VOICE_TYPES.map((type, index) =>
      oscillator(type, SURFACE_CHORD[index], VOICE_DETUNE_CENTS[index]),
    );
    const voiceGains = voices.map((voice) => voice.connect(gain()) as GainNode);
    voiceGains.forEach((node) => node.connect(bus));
    const droneSource = oscillator('triangle', DRONE_HZ, DRONE_DETUNE_CENTS);
    const drone = droneSource.connect(gain()) as GainNode;
    drone.connect(bus);

    const detuneLfo = oscillator('sine', DETUNE_LFO_HZ);
    const detuneDepth = gain(DETUNE_LFO_CENTS);
    detuneLfo.connect(detuneDepth);
    voices.forEach((voice) => detuneDepth.connect(voice.detune));
    const gainLfo = oscillator('sine', GAIN_LFO_HZ);
    const gainDepth = gain(GAIN_LFO_DEPTH);
    gainLfo.connect(gainDepth);
    DRIFTING_VOICES.forEach((index) => gainDepth.connect(voiceGains[index].gain));

    const now = this.context.currentTime;
    sources.forEach((source) => source.start(now));
    return { nodes, sources, voices, voiceGains, drone, filter, swell, duck, fade };
  }

  private cancelTeardown(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private teardown(): void {
    this.timer = undefined;
    const { pad } = this;
    this.pad = undefined;
    if (!pad) return;
    const now = this.context.currentTime;
    pad.sources.forEach((source) => source.stop(now));
    pad.nodes.forEach((node) => node.disconnect());
  }
}

export function createMusic(context: AudioContext, destination: AudioNode): MusicBed {
  return new Music(context, destination);
}
