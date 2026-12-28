import { z } from 'zod';
import { DEFAULT_LANGUAGE, LANGUAGE_CODES } from '../../../src/core/i18n/languages.ts';
import { easeInOutCubic, lerp } from '../../../src/core/math.ts';

export const MILLISECONDS_PER_SECOND = 1000;
const NO_DRIFT = 0;
const NO_ZOOM = 1;

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Layout {
  width: number;
  height: number;
  scale: number;
  hidden: string[];
  safe: Insets;
  labelSize: number;
  captions: Insets | null;
  lead: number;
  tail: number;
}

const FORMATS = {
  landscape: {
    width: 1920,
    height: 1080,
    scale: 1,
    hidden: ['.stage-expand', '[data-dock]'],
    safe: { top: 0, right: 0, bottom: 0, left: 0 },
    labelSize: 28,
    captions: null,
    lead: 0.3,
    tail: 0.45,
  },
  short: {
    width: 540,
    height: 960,
    scale: 2,
    hidden: ['.stage-expand', '[data-dock]', '[data-gauge]'],
    safe: { top: 130, right: 0, bottom: 350, left: 0 },
    labelSize: 16,
    captions: { top: 655, right: 56, bottom: 185, left: 56 },
    lead: 0.12,
    tail: 0.22,
  },
} satisfies Record<string, Layout>;

const span = z.union([z.number(), z.tuple([z.number(), z.number()])]);
const ease = z.enum(['linear', 'inOut']);

const cameraSchema = z.strictObject({
  orbit: span.default(NO_DRIFT),
  tilt: span.default(NO_DRIFT),
  zoom: span.default(NO_ZOOM),
  rise: span.default(NO_DRIFT),
});

const voiceSchema = z.discriminatedUnion('provider', [
  z.strictObject({
    provider: z.literal('say'),
    name: z.string().default('Daniel'),
    rate: z.number().positive().default(175),
  }),
  z.strictObject({
    provider: z.literal('piper'),
    model: z.string().min(1),
    speed: z.number().positive().default(1),
  }),
  z.strictObject({
    provider: z.literal('elevenlabs'),
    voiceId: z.string().min(1),
    model: z.string().default('eleven_v3'),
    speed: z.number().positive().default(1),
    languageCode: z.string().min(2).optional(),
  }),
]);

const shotSchema = z.strictObject({
  id: z.string().min(1),
  seconds: z.number().positive().optional(),
  say: z.string().min(1).optional(),
  title: z.string().min(1).optional(),
  chapter: z.string().min(1).optional(),
  preset: z.string().optional(),
  move: z.number().positive().optional(),
  phase: z.tuple([z.number(), z.number()]).optional(),
  phaseEase: ease.default('linear'),
  speed: z.number().optional(),
  camera: cameraSchema.prefault({}),
  calls: z.array(z.tuple([z.string()]).rest(z.unknown())).default([]),
  view: z.record(z.string(), z.boolean()).default({}),
  highlight: z.array(z.string()).optional(),
});

const scriptSchema = z.strictObject({
  slug: z.string().min(1),
  format: z.enum(['landscape', 'short']).default('landscape'),
  language: z.enum(LANGUAGE_CODES).default(DEFAULT_LANGUAGE),
  readout: z.string().min(1).optional(),
  voice: voiceSchema.prefault({ provider: 'say' }),
  shots: z.array(shotSchema).min(1),
});

export type Script = z.infer<typeof scriptSchema>;
export type ScriptShot = z.infer<typeof shotSchema>;
export type Voice = z.infer<typeof voiceSchema>;
type Span = z.infer<typeof span>;

export interface Word {
  text: string;
  start: number;
  end: number;
}

export interface Speech {
  file: string;
  seconds: number;
  words: Word[];
}

export interface Cue extends Speech {
  start: number;
}

export interface Shot extends ScriptShot {
  seconds: number;
  frames: number;
  start: number;
  cue: Cue | null;
}

export interface Storyboard extends Script {
  layout: Layout;
  shots: Shot[];
}

export interface CameraState {
  orbit: number;
  tilt: number;
  zoom: number;
  rise: number;
  blend: number;
  phase: number | null;
}

export function parseScript(source: unknown): Script {
  const script = scriptSchema.parse(source);
  const ids = script.shots.map((shot) => shot.id);
  const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
  if (repeated) throw new Error(`shot id "${repeated}" is used twice`);
  const untimed = script.shots.find((shot) => shot.seconds === undefined && !shot.say);
  if (untimed) throw new Error(`shot "${untimed.id}" needs seconds or a line to say`);
  const torn = script.shots.find((shot) => shot.phase && shot.speed !== undefined);
  if (torn) throw new Error(`shot "${torn.id}" has a phase and a speed, give it one of them`);
  const inherited = script.shots.find((shot, index) => {
    const before = script.shots[index - 1];
    const samePreset = shot.preset === undefined || shot.preset === before?.preset;
    return before?.highlight !== undefined && samePreset && shot.highlight === undefined;
  });
  if (inherited) {
    throw new Error(
      `shot "${inherited.id}" keeps the preset of a shot that changed the highlight, give it a highlight too`,
    );
  }
  return script;
}

export function frameCount(seconds: number, fps: number): number {
  return Math.max(1, Math.round(seconds * fps));
}

export function timeShots(
  script: Script,
  speech: ReadonlyMap<string, Speech>,
  fps: number,
): Storyboard {
  const layout = FORMATS[script.format];
  let frames = 0;
  const shots = script.shots.map((shot): Shot => {
    const spoken = speech.get(shot.id);
    const start = frames / fps;
    const needed = spoken ? layout.lead + spoken.seconds + layout.tail : 0;
    const seconds = Math.max(shot.seconds ?? 0, needed);
    const shotFrames = frameCount(seconds, fps);
    frames += shotFrames;
    const cue = spoken ? { ...spoken, start: start + layout.lead } : null;
    return { ...shot, seconds, frames: shotFrames, start, cue };
  });
  return { ...script, layout, shots };
}

function along(value: Span, share: number): number {
  return typeof value === 'number' ? value : lerp(value[0], value[1], share);
}

export function cameraState(shot: Shot, index: number, fps: number): CameraState {
  const progress = shot.frames > 1 ? index / (shot.frames - 1) : 1;
  const scrubbed = shot.phaseEase === 'inOut' ? easeInOutCubic(progress) : progress;
  const moved = shot.move ? Math.min(1, (index + 1) / (shot.move * fps)) : 1;
  return {
    orbit: along(shot.camera.orbit, progress),
    tilt: along(shot.camera.tilt, progress),
    zoom: along(shot.camera.zoom, progress),
    rise: along(shot.camera.rise, progress),
    blend: easeInOutCubic(moved),
    phase: shot.phase ? along(shot.phase, scrubbed) : null,
  };
}

export function totalFrames(storyboard: Storyboard): number {
  return storyboard.shots.reduce((sum, shot) => sum + shot.frames, 0);
}

export function cuesOf(storyboard: Storyboard): Cue[] {
  return storyboard.shots.flatMap((shot) => (shot.cue ? [shot.cue] : []));
}
