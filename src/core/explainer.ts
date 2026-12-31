import type { Mutate, StoreApi } from 'zustand/vanilla';
import type { LabelSide } from './scene/labelLayout';
import type { SceneOptions, SceneShell } from './scene/shell';

export type ViewFlags = Record<string, boolean>;

export interface PlaybackState {
  phase: number;
  playing: boolean;
  speed: number;
  preset: string;
  pausedByPreset: boolean;
  cameraResetToken: number;
  view: ViewFlags;
}

export interface PlaybackActions {
  tick(deltaSeconds: number): void;
  setPhase(phase: number): void;
  step(delta: number): void;
  jumpToPhase(id: string): void;
  play(): void;
  pause(): void;
  togglePlaying(): void;
  setSpeed(speed: number): void;
  setView(view: Partial<ViewFlags>): void;
  toggleView(key: string): void;
  applyPreset(id: string): void;
  resetCamera(): void;
}

export type Playback = PlaybackState & PlaybackActions;

export interface Rehearsal<S> {
  rehearse(preset?: string): readonly S[];
}

export type ExplainerStore<S extends Playback = Playback> = Mutate<
  StoreApi<S>,
  [['zustand/subscribeWithSelector', never]]
> &
  Rehearsal<S>;

export interface Phase {
  id: string;
  start: number;
  end: number;
  labelKey: string;
  jumpLabelKey: string;
  tone: string;
}

export interface SpeedScale {
  min: number;
  max: number;
  step: number;
  labelKey: string;
  format(speed: number): string;
  describe(speed: number): string;
}

export interface Timeline {
  cycle: number;
  loop?: boolean;
  step: number;
  nudge: { fine: number; coarse: number };
  labelKey: string;
  phasesLabelKey: string;
  formatPhase(phase: number): string;
  describePhase(phase: number): string;
  formatInputs?(): readonly unknown[];
  rate(speed: number, phase?: number): number;
  phases: readonly Phase[];
  speed: SpeedScale;
}

export interface Preset {
  view?: Partial<ViewFlags>;
  speed?: number;
  pauseAt?: number;
  startAt?: number;
}

export interface ChoiceOption {
  value: string;
  labelKey: string;
}

export type ShortcutLetter = Exclude<
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'
  | 'H'
  | 'I'
  | 'J'
  | 'K'
  | 'L'
  | 'M'
  | 'N'
  | 'O'
  | 'P'
  | 'Q'
  | 'R'
  | 'S'
  | 'T'
  | 'U'
  | 'V'
  | 'W'
  | 'X'
  | 'Y'
  | 'Z',
  'F' | 'J' | 'K' | 'R'
>;

export interface ExtraShortcut<S extends Playback = Playback> {
  labelKey: string;
  keys: Readonly<Record<string, (state: S) => void>>;
}

export interface Choice<S extends Playback = Playback> {
  id: string;
  labelKey: string;
  shortcut?: ShortcutLetter;
  options: readonly ChoiceOption[];
  select(state: S): string;
  apply(state: S, value: string): void;
}

export interface ViewToggle<View extends string = string> {
  view: View;
  shortcut: ShortcutLetter;
  nameKey: string;
  shortKey: string;
  hintKey: string;
  icon: string;
}

export interface ReadoutMeter<S extends Playback = Playback> {
  share(state: S): number;
  fill: string;
}

export interface Readout<S extends Playback = Playback> {
  id: string;
  labelKey: string;
  numeric: boolean;
  value(state: S): string;
  tone?(state: S): string;
  meter?: ReadoutMeter<S>;
}

export interface ChapterAction<S extends Playback = Playback> {
  run(state: S, value: string): void;
  current?(state: S): string;
}

export interface PartInfo {
  labelKey: string;
  side: LabelSide;
}

export type SceneUnmount = () => void;

export interface Explainer<S extends Playback = Playback> {
  timeline: Timeline;
  presets: Readonly<Record<string, Preset>>;
  parts: Readonly<Record<string, PartInfo>>;
  createStore(): ExplainerStore<S>;
  dock: {
    choices: readonly Choice<S>[];
    toggles: readonly ViewToggle[];
  };
  readouts: readonly Readout<S>[];
  actions?: Readonly<Record<string, ChapterAction<S>>>;
  shortcuts?: readonly ExtraShortcut<S>[];
  scene?: SceneOptions;
  mountScene(shell: SceneShell, store: ExplainerStore<S>): SceneUnmount | Promise<SceneUnmount>;
  mountGauge?(gauge: HTMLElement, store: ExplainerStore<S>): () => void;
  mountUi?(root: Document, store: ExplainerStore<S>): void;
}

export function isLooping(timeline: Pick<Timeline, 'loop'>): boolean {
  return timeline.loop ?? true;
}

export function partInfo<Id extends string>(
  ids: readonly Id[],
  leftParts: Iterable<Id>,
): Record<Id, PartInfo> {
  const left = new Set(leftParts);
  return Object.fromEntries(
    ids.map((id) => [id, { labelKey: `parts.${id}`, side: left.has(id) ? 'left' : 'right' }]),
  ) as Record<Id, PartInfo>;
}

export function defineExplainer<S extends Playback>(explainer: Explainer<S>): Explainer<S> {
  return explainer;
}
