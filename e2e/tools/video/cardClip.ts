import { z } from 'zod';
import type { CameraState, ScriptShot } from './storyboard.ts';

export const CLIP = { fps: 24, frames: 96, dissolveFrames: 12, warmUpFrames: 48 } as const;

const cardSchema = z.strictObject({
  preset: z.string().min(1),
  phase: z.tuple([z.number(), z.number()]),
  cycle: z.number().positive().optional(),
  zoom: z.number().positive().default(1),
  rise: z.number().default(0),
  tilt: z.number().default(0),
  orbit: z.number().default(0),
  sway: z.number().default(0),
  calls: z.array(z.tuple([z.string()]).rest(z.unknown())).default([]),
  view: z.record(z.string(), z.boolean()).default({}),
});

export type CardScript = z.infer<typeof cardSchema>;

export function parseCard(value: unknown): CardScript {
  return cardSchema.parse(value);
}

export function shotSetup({
  preset,
  calls,
  view,
}: CardScript): Pick<ScriptShot, 'preset' | 'calls' | 'view'> {
  return { preset, calls, view };
}

function phaseAt({ phase: [from, to], cycle }: CardScript, progress: number): number {
  const phase = from + (to - from) * progress;
  if (cycle === undefined) return Math.max(from, phase);
  return ((phase % cycle) + cycle) % cycle;
}

export function cardFrame(card: CardScript, index: number): CameraState {
  const progress = index / CLIP.frames;
  return {
    phase: phaseAt(card, progress),
    zoom: card.zoom,
    rise: card.rise,
    tilt: card.tilt,
    orbit: card.orbit + card.sway * Math.sin(progress * Math.PI * 2),
    blend: 1,
  };
}

export function dissolveFrames({ cycle }: CardScript): number {
  return cycle === undefined ? CLIP.dissolveFrames : 0;
}
