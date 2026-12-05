import { lerp } from '@core/math';
import { loadBuffer } from './assets';
import type { BufferLoader } from './assets';
import { BUZZ_FADE_S, BUZZ_SECONDS, SLICE_SECONDS, sliceAt, sliceOffsetS } from './sprite';
import type { SoundFile } from './sprite';

export const MASTER_GAIN = 0.25;
export const SOUND_OFF_FADE_S = 0.05;
export const FADE_TIME_CONSTANT_S = 0.04;
export const DEPTH_TIME_CONSTANT_S = 0.4;
export const LIMITER_SETTINGS = {
  thresholdDb: -6,
  kneeDb: 0,
  ratio: 20,
  attackSeconds: 0.003,
  releaseSeconds: 0.25,
} as const;

export const BED_NOISE_SECONDS = 2;
export const BED_SHALLOW = { cutoffHz: 900, gain: 0.1 } as const;
export const BED_DEEP = { cutoffHz: 160, gain: 0.3 } as const;
export const BED_STOP_DELAY_S = 0.3;
export const BLOW_SECONDS = 0.5;
export const BLOW_ATTACK_S = 0.08;
export const BLOW_DECAY_CONSTANT_S = 0.12;
export const BLOW_CUTOFF_HZ = 700;
export const BLOW_GAIN = 0.5;
export const CLICK_GAIN = 0.8;
export const CODA_GAIN = 0.8;
export const BUZZ_GAIN = 0.7;
export const BUZZ_LOOKAHEAD_S = 1;
export const BUZZ_LOOP_PERIOD_S = BUZZ_SECONDS - BUZZ_FADE_S;

const MONO = 1;
const SILENT = 0;
const GESTURE_EVENTS = ['pointerdown', 'keydown'] as const;
const ignore = () => undefined;

export type SoundDocument = Pick<
  Document,
  'addEventListener' | 'removeEventListener' | 'visibilityState'
>;

export interface Mix {
  active: boolean;
  buzz: boolean;
  daylight: number;
}

export interface WhalePlayer {
  on(): void;
  off(): void;
  follow(mix: Mix): void;
  click(): void;
  coda(): void;
  blow(): void;
  resetRotation(): void;
  dispose(): void;
}

export interface PlayerOptions {
  createContext?: () => AudioContext;
  root?: SoundDocument;
  load?: BufferLoader;
}

export interface AudioGraphState {
  contextState: string;
  bedActive: boolean;
  loopActive: boolean;
  masterGain: number;
}

interface Graph {
  context: AudioContext;
  master: GainNode;
  noise: AudioBuffer;
}

interface Layer {
  gain: GainNode;
  nodes: AudioNode[];
  sources: AudioScheduledSourceNode[];
  timer?: ReturnType<typeof setTimeout>;
}

type Buffers = Partial<Record<SoundFile, AudioBuffer>>;

const FILES: readonly SoundFile[] = ['clicks', 'coda', 'buzz'];

let currentState: (() => AudioGraphState) | undefined;

const IDLE_STATE: AudioGraphState = {
  contextState: 'none',
  bedActive: false,
  loopActive: false,
  masterGain: 0,
};

export function audioGraphState(): AudioGraphState {
  return currentState?.() ?? IDLE_STATE;
}

export function bedSettings(daylight: number): { cutoffHz: number; gain: number } {
  return {
    cutoffHz: lerp(BED_DEEP.cutoffHz, BED_SHALLOW.cutoffHz, daylight),
    gain: lerp(BED_DEEP.gain, BED_SHALLOW.gain, daylight),
  };
}

function createAudioContext(): AudioContext {
  return new AudioContext();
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
  const length = Math.ceil(context.sampleRate * BED_NOISE_SECONDS);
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
  return { context, master, noise: noiseBuffer(context) };
}

function createLayer(context: AudioContext, destination: AudioNode): Layer {
  const gain = context.createGain();
  gain.gain.value = SILENT;
  gain.connect(destination);
  return { gain, nodes: [gain], sources: [] };
}

function fadeLayer(layer: Layer, now: number, level: number): void {
  layer.gain.gain.cancelScheduledValues(now);
  layer.gain.gain.setTargetAtTime(level, now, FADE_TIME_CONSTANT_S);
}

function endLayer(layer: Layer, now: number, delay: number): void {
  if (layer.timer !== undefined) clearTimeout(layer.timer);
  layer.timer = undefined;
  fadeLayer(layer, now, SILENT);
  layer.sources.forEach((source) => source.stop(now + delay));
  layer.nodes.forEach((node) => node.disconnect());
}

class WhalePlayerImpl implements WhalePlayer {
  private readonly createContext: () => AudioContext;
  private readonly root: SoundDocument;
  private readonly load: BufferLoader;
  private graph: Graph | undefined;
  private buffers: Buffers = {};
  private bed: Layer | undefined;
  private bedFilter: BiquadFilterNode | undefined;
  private loop: Layer | undefined;
  private mix: Mix = { active: false, buzz: false, daylight: 1 };
  private wanted = false;
  private gestureArmed = false;
  private loading = false;
  private position = 0;
  private suspendTimer: ReturnType<typeof setTimeout> | undefined;
  private stateReport: (() => AudioGraphState) | undefined;

  constructor(createContext: () => AudioContext, root: SoundDocument, load: BufferLoader) {
    this.createContext = createContext;
    this.root = root;
    this.load = load;
  }

  graphState(): AudioGraphState {
    return {
      contextState: this.graph?.context.state ?? 'none',
      bedActive: this.bed !== undefined,
      loopActive: this.loop !== undefined,
      masterGain: this.graph?.master.gain.value ?? 0,
    };
  }

  on(): void {
    this.wanted = true;
    this.cancelSuspend();
    const { context } = this.ensureGraph();
    this.resume(context);
    this.loadBuffers(context);
    this.apply();
  }

  off(): void {
    this.wanted = false;
    this.apply();
    if (!this.graph) return;
    this.cancelSuspend();
    this.suspendTimer = setTimeout(() => this.suspendIfOff(), BED_STOP_DELAY_S * 1000);
  }

  follow(mix: Mix): void {
    this.mix = mix;
    this.apply();
  }

  click(): void {
    const buffer = this.buffers.clicks;
    if (!this.wanted || !this.graph || !buffer) return;
    const slice = sliceAt(this.position);
    this.position += 1;
    this.shot(buffer, CLICK_GAIN, sliceOffsetS(slice), SLICE_SECONDS);
  }

  coda(): void {
    const buffer = this.buffers.coda;
    if (this.wanted && this.graph && buffer) this.shot(buffer, CODA_GAIN);
  }

  blow(): void {
    if (!this.wanted || !this.graph) return;
    const { context, master, noise } = this.graph;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = BLOW_CUTOFF_HZ;
    const gain = context.createGain();
    gain.gain.setValueAtTime(SILENT, now);
    gain.gain.linearRampToValueAtTime(BLOW_GAIN, now + BLOW_ATTACK_S);
    gain.gain.setTargetAtTime(SILENT, now + BLOW_ATTACK_S, BLOW_DECAY_CONSTANT_S);
    source.connect(filter).connect(gain).connect(master);
    this.release(source, [source, filter, gain]);
    source.start(now, 0, BLOW_SECONDS);
    source.stop(now + BLOW_SECONDS);
  }

  resetRotation(): void {
    this.position = 0;
  }

  dispose(): void {
    this.wanted = false;
    this.cancelSuspend();
    this.disarmGestureResume();
    this.root.removeEventListener('visibilitychange', this.onVisibility);
    if (this.bed) endLayer(this.bed, 0, 0);
    if (this.loop) endLayer(this.loop, 0, 0);
    this.bed = undefined;
    this.loop = undefined;
    this.graph?.master.disconnect();
    this.graph?.context.close().catch(ignore);
    this.graph = undefined;
    if (currentState === this.stateReport) currentState = undefined;
  }

  private ensureGraph(): Graph {
    if (this.graph) return this.graph;
    this.graph = createGraph(this.createContext());
    this.root.addEventListener('visibilitychange', this.onVisibility);
    const report = () => this.graphState();
    currentState = report;
    this.stateReport = report;
    return this.graph;
  }

  private loadBuffers(context: AudioContext): void {
    if (this.loading) return;
    this.loading = true;
    FILES.forEach((file) => {
      this.load(context, file)
        .then((buffer) => {
          if (!buffer || !this.graph) return;
          this.buffers[file] = buffer;
          this.apply();
        })
        .catch(ignore);
    });
  }

  private shot(buffer: AudioBuffer, level: number, offset = 0, duration?: number): void {
    if (!this.graph) return;
    const { context, master } = this.graph;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = level;
    source.connect(gain).connect(master);
    this.release(source, [source, gain]);
    if (duration === undefined) source.start(context.currentTime, offset);
    else source.start(context.currentTime, offset, duration);
  }

  private release(source: AudioScheduledSourceNode, nodes: AudioNode[]): void {
    source.onended = () => nodes.forEach((node) => node.disconnect());
  }

  private apply(): void {
    if (!this.graph) return;
    const running = this.wanted && this.mix.active;
    this.syncBed(this.graph, running);
    this.syncLoop(this.graph, running && this.mix.buzz && this.buffers.buzz !== undefined);
  }

  private syncBed(graph: Graph, running: boolean): void {
    const { context } = graph;
    const now = context.currentTime;
    if (!running) {
      if (this.bed) endLayer(this.bed, now, BED_STOP_DELAY_S);
      this.bed = undefined;
      this.bedFilter = undefined;
      return;
    }
    const target = bedSettings(this.mix.daylight);
    if (!this.bed || !this.bedFilter) this.startBed(graph, target);
    this.bedFilter?.frequency.setTargetAtTime(target.cutoffHz, now, DEPTH_TIME_CONSTANT_S);
    if (this.bed) this.bed.gain.gain.setTargetAtTime(target.gain, now, DEPTH_TIME_CONSTANT_S);
  }

  private startBed(graph: Graph, target: { cutoffHz: number; gain: number }): void {
    const { context, master, noise } = graph;
    const layer = createLayer(context, master);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = target.cutoffHz;
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.connect(filter).connect(layer.gain);
    source.start();
    layer.sources.push(source);
    layer.nodes.push(source, filter);
    this.bed = layer;
    this.bedFilter = filter;
  }

  private syncLoop(graph: Graph, running: boolean): void {
    const { context } = graph;
    const now = context.currentTime;
    if (!running) {
      if (this.loop) endLayer(this.loop, now, BED_STOP_DELAY_S);
      this.loop = undefined;
      return;
    }
    if (this.loop) return;
    this.loop = createLayer(context, graph.master);
    fadeLayer(this.loop, now, BUZZ_GAIN);
    this.scheduleSegment(this.loop, now);
  }

  private scheduleSegment(layer: Layer, when: number): void {
    const buffer = this.buffers.buzz;
    if (!this.graph || !buffer || this.loop !== layer) return;
    const { context } = this.graph;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(layer.gain);
    this.release(source, [source]);
    source.start(when);
    layer.sources.push(source);
    layer.nodes.push(source);
    const next = when + BUZZ_LOOP_PERIOD_S;
    const wait = Math.max(0, next - BUZZ_LOOKAHEAD_S - context.currentTime);
    layer.timer = setTimeout(() => this.scheduleSegment(layer, next), wait * 1000);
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
    this.disarmGestureResume();
    const context = this.graph?.context;
    if (this.wanted && context?.state === 'suspended') context.resume().catch(ignore);
  };

  private readonly onVisibility = () => {
    const context = this.graph?.context;
    if (!context) return;
    if (this.root.visibilityState === 'hidden') context.suspend().catch(ignore);
    else if (this.wanted) this.resume(context);
  };
}

export function createWhalePlayer(options: PlayerOptions = {}): WhalePlayer {
  const { createContext = createAudioContext, root = document, load = loadBuffer } = options;
  return new WhalePlayerImpl(createContext, root, load);
}
