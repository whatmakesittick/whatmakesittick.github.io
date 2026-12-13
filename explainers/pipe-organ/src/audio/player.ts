import { lerp } from '@core/math';
import { amplitudes } from '../model/tone';
import type { VoiceSpec } from '../model/voices';

export const MASTER_GAIN = 0.2;
export const VOICE_CAP = 16;
export const SOUND_OFF_FADE_S = 0.05;
export const RELEASE_TIME_CONSTANT_S = 0.05;
export const STOP_DELAY_S = 0.3;
export const MAX_PARTIAL_HZ = 16000;
export const UPPER_ATTACK_SHARE = 0.6;
export const CHIFF = {
  gain: 0.12,
  maxSeconds: 0.12,
  riseSeconds: 0.005,
  harmonic: 4,
  q: 1.5,
} as const;
export const BREATH = { gain: 0.012, harmonic: 2, q: 1.5 } as const;
export const LIMITER_SETTINGS = {
  thresholdDb: -6,
  kneeDb: 0,
  ratio: 20,
  attackSeconds: 0.003,
  releaseSeconds: 0.25,
} as const;

const SILENT = 0;
const FLOOR_GAIN = 0.0001;
const NOISE_SECONDS = 1;
const MONO = 1;
const MS_PER_SECOND = 1000;
const ignore = () => undefined;
const GESTURE_EVENTS = ['pointerdown', 'keydown'] as const;

export type SoundDocument = Pick<
  Document,
  'addEventListener' | 'removeEventListener' | 'visibilityState'
>;

export interface PlayerOptions {
  createContext?: () => AudioContext;
  root?: SoundDocument;
}

export interface OrganPlayer {
  on(): void;
  off(): void;
  set(voices: readonly VoiceSpec[]): void;
  dispose(): void;
}

interface Graph {
  context: AudioContext;
  master: GainNode;
  noise: AudioBuffer;
  waves: Map<string, PeriodicWave>;
}

interface Voice {
  output: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
}

function createLimiter(context: AudioContext): DynamicsCompressorNode {
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = LIMITER_SETTINGS.thresholdDb;
  limiter.knee.value = LIMITER_SETTINGS.kneeDb;
  limiter.ratio.value = LIMITER_SETTINGS.ratio;
  limiter.attack.value = LIMITER_SETTINGS.attackSeconds;
  limiter.release.value = LIMITER_SETTINGS.releaseSeconds;
  return limiter;
}

function noiseBuffer(context: AudioContext): AudioBuffer {
  const length = Math.ceil(context.sampleRate * NOISE_SECONDS);
  const buffer = context.createBuffer(MONO, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) samples[index] = lerp(-1, 1, Math.random());
  return buffer;
}

function createGraph(context: AudioContext): Graph {
  const limiter = createLimiter(context);
  limiter.connect(context.destination);
  const master = context.createGain();
  master.gain.value = MASTER_GAIN;
  master.connect(limiter);
  return { context, master, noise: noiseBuffer(context), waves: new Map() };
}

export function upperPartials(spec: Pick<VoiceSpec, 'family' | 'hz'>): number[] {
  const levels = amplitudes(spec.family);
  const audible = Math.floor(MAX_PARTIAL_HZ / spec.hz);
  return levels.slice(1, Math.max(1, audible));
}

function upperWave(
  { context, waves }: Graph,
  family: VoiceSpec['family'],
  upper: readonly number[],
): PeriodicWave {
  const key = `${family}:${upper.length}`;
  const cached = waves.get(key);
  if (cached) return cached;
  const imag = new Float32Array([0, 0, ...upper]);
  const real = new Float32Array(imag.length);
  const wave = context.createPeriodicWave(real, imag, { disableNormalization: true });
  waves.set(key, wave);
  return wave;
}

function rise(param: AudioParam, peak: number, now: number, seconds: number): void {
  param.setValueAtTime(SILENT, now);
  param.linearRampToValueAtTime(peak, now + seconds);
}

function connectSource(
  voice: Voice,
  source: AudioScheduledSourceNode,
  chain: readonly AudioNode[],
): void {
  const path = [source, ...chain, voice.output];
  path.slice(1).forEach((node, index) => path[index].connect(node));
  voice.sources.push(source);
  voice.nodes.push(source, ...chain);
}

function startTone(graph: Graph, voice: Voice, spec: VoiceSpec, now: number): void {
  const { context } = graph;
  const fundamental = context.createOscillator();
  fundamental.frequency.value = spec.hz;
  const level = context.createGain();
  rise(level.gain, amplitudes(spec.family)[0], now, spec.attackSeconds);
  connectSource(voice, fundamental, [level]);
  fundamental.start(now);
  const upper = upperPartials(spec);
  if (upper.length === 0) return;
  const overtones = context.createOscillator();
  overtones.setPeriodicWave(upperWave(graph, spec.family, upper));
  overtones.frequency.value = spec.hz;
  const gain = context.createGain();
  rise(gain.gain, 1, now, spec.attackSeconds * UPPER_ATTACK_SHARE);
  connectSource(voice, overtones, [gain]);
  overtones.start(now);
}

function noisePath(
  { context, noise }: Graph,
  hz: number,
  { harmonic, q }: { harmonic: number; q: number },
): { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode } {
  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = Math.min(hz * harmonic, MAX_PARTIAL_HZ);
  filter.Q.value = q;
  return { source, filter, gain: context.createGain() };
}

function startNoise(source: AudioBufferSourceNode, now: number): void {
  source.start(now, Math.random() * NOISE_SECONDS);
}

function startChiff(graph: Graph, voice: Voice, spec: VoiceSpec, now: number): void {
  const { source, filter, gain } = noisePath(graph, spec.hz, CHIFF);
  const seconds = Math.min(spec.attackSeconds, CHIFF.maxSeconds);
  rise(gain.gain, CHIFF.gain, now, CHIFF.riseSeconds);
  gain.gain.exponentialRampToValueAtTime(FLOOR_GAIN, now + CHIFF.riseSeconds + seconds);
  connectSource(voice, source, [filter, gain]);
  startNoise(source, now);
  source.stop(now + CHIFF.riseSeconds + seconds);
}

function startBreath(graph: Graph, voice: Voice, spec: VoiceSpec, now: number): void {
  const { source, filter, gain } = noisePath(graph, spec.hz, BREATH);
  rise(gain.gain, BREATH.gain, now, spec.attackSeconds);
  connectSource(voice, source, [filter, gain]);
  startNoise(source, now);
}

function startVoice(graph: Graph, spec: VoiceSpec): Voice {
  const now = graph.context.currentTime;
  const output = graph.context.createGain();
  output.gain.value = spec.gain;
  output.connect(graph.master);
  const voice: Voice = { output, sources: [], nodes: [output] };
  startTone(graph, voice, spec, now);
  if (spec.family !== 'reed') {
    startChiff(graph, voice, spec, now);
    startBreath(graph, voice, spec, now);
  }
  return voice;
}

function stopVoice(voice: Voice, when: number, onStopped: () => void = ignore): void {
  voice.sources.forEach((source) => source.stop(when));
  const [last] = voice.sources;
  last.onended = () => {
    voice.nodes.forEach((node) => node.disconnect());
    onStopped();
  };
}

function releaseVoice(voice: Voice, now: number, onStopped: () => void): void {
  const gain = voice.output.gain;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(gain.value, now);
  gain.setTargetAtTime(SILENT, now, RELEASE_TIME_CONSTANT_S);
  stopVoice(voice, now + STOP_DELAY_S, onStopped);
}

function muteVoice(voice: Voice, now: number): void {
  const gain = voice.output.gain;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(gain.value, now);
  gain.linearRampToValueAtTime(SILENT, now + SOUND_OFF_FADE_S);
  stopVoice(voice, now + SOUND_OFF_FADE_S);
}

class WebAudioOrganPlayer implements OrganPlayer {
  private readonly createContext: () => AudioContext;
  private readonly root: SoundDocument;
  private graph: Graph | undefined;
  private readonly voices = new Map<string, Voice>();
  private readonly releasing = new Set<Voice>();
  private wanted = false;
  private gestureArmed = false;
  private suspendTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(createContext: () => AudioContext, root: SoundDocument) {
    this.createContext = createContext;
    this.root = root;
  }

  on(): void {
    this.wanted = true;
    this.cancelSuspend();
    this.resume(this.ensureGraph().context);
  }

  off(): void {
    this.wanted = false;
    if (!this.graph) return;
    const now = this.graph.context.currentTime;
    [...this.voices.values(), ...this.releasing].forEach((voice) => muteVoice(voice, now));
    this.voices.clear();
    this.releasing.clear();
    this.cancelSuspend();
    this.suspendTimer = setTimeout(() => this.suspendIfOff(), SOUND_OFF_FADE_S * MS_PER_SECOND);
  }

  set(specs: readonly VoiceSpec[]): void {
    if (!this.wanted || !this.graph) return;
    const capped = specs.slice(0, VOICE_CAP);
    this.releaseMissing(this.graph, new Set(capped.map((spec) => spec.id)));
    for (const spec of capped) {
      if (!this.voices.has(spec.id)) this.voices.set(spec.id, startVoice(this.graph, spec));
    }
  }

  dispose(): void {
    this.wanted = false;
    this.cancelSuspend();
    this.disarmGestureResume();
    this.root.removeEventListener('visibilitychange', this.onVisibility);
    this.voices.clear();
    this.releasing.clear();
    this.graph?.context.close().catch(ignore);
    this.graph = undefined;
  }

  private releaseMissing(graph: Graph, kept: ReadonlySet<string>): void {
    const now = graph.context.currentTime;
    this.voices.forEach((voice, id) => {
      if (kept.has(id)) return;
      this.releasing.add(voice);
      releaseVoice(voice, now, () => this.releasing.delete(voice));
      this.voices.delete(id);
    });
  }

  private ensureGraph(): Graph {
    if (this.graph) return this.graph;
    this.graph = createGraph(this.createContext());
    this.root.addEventListener('visibilitychange', this.onVisibility);
    return this.graph;
  }

  private resume(context: AudioContext): void {
    if (context.state === 'running') return;
    context.resume().catch(ignore);
    this.armGestureResume();
  }

  private suspendIfOff(): void {
    this.suspendTimer = undefined;
    if (!this.wanted) this.graph?.context.suspend().catch(ignore);
  }

  private cancelSuspend(): void {
    if (this.suspendTimer !== undefined) clearTimeout(this.suspendTimer);
    this.suspendTimer = undefined;
  }

  private armGestureResume(): void {
    if (this.gestureArmed) return;
    this.gestureArmed = true;
    GESTURE_EVENTS.forEach((type) => this.root.addEventListener(type, this.onGesture));
  }

  private disarmGestureResume(): void {
    if (!this.gestureArmed) return;
    this.gestureArmed = false;
    GESTURE_EVENTS.forEach((type) => this.root.removeEventListener(type, this.onGesture));
  }

  private readonly onGesture = () => {
    const context = this.graph?.context;
    if (!this.wanted || !context || context.state === 'running') {
      this.disarmGestureResume();
      return;
    }
    context
      .resume()
      .then(() => this.disarmIfRunning())
      .catch(ignore);
  };

  private disarmIfRunning(): void {
    if (this.graph?.context.state === 'running') this.disarmGestureResume();
  }

  private readonly onVisibility = () => {
    const context = this.graph?.context;
    if (!context) return;
    if (this.root.visibilityState === 'hidden') context.suspend().catch(ignore);
    else if (this.wanted) this.resume(context);
  };
}

function createAudioContext(): AudioContext {
  return new AudioContext();
}

export function createOrganPlayer(options: PlayerOptions = {}): OrganPlayer {
  const { createContext = createAudioContext, root = document } = options;
  return new WebAudioOrganPlayer(createContext, root);
}
