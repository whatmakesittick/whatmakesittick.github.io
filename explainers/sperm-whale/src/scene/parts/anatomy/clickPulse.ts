import type { NoseStepId } from '../../../ids';

export const CLICK_LOOP_S = 1.9;
export const PAUSED_CYCLE = 0.55;
const TRAIL = 0.18;
const RUN_START = 0.08;
const RUN_END = 0.82;
const FADE_IN = 0.1;
const FADE_OUT_START = 0.86;
const FLASH_PEAK = 0.3;
const FLASH_WIDTH = 0.16;
const ECHO_FLASH = 0.22;
const ORGAN_WIDTH = 0.03;
const ORGAN_GAIN = 1.5;
const JUNK_WIDTH_START = 0.03;
const JUNK_WIDTH_END = 0.012;
const JUNK_GAIN_START = 1;
const JUNK_GAIN_END = 2;

const LEG_OF: Record<NoseStepId, number> = { lips: -1, back: 0, bounce: 1, forward: 2, out: 3 };

export interface Band {
  share: number;
  width: number;
  strength: number;
}

export interface PulseFrame {
  head: number;
  legStart: number;
  trail: number;
  strength: number;
  lipsFlash: number;
  sacFlash: number;
  organ: Band;
  junk: Band;
  ring: number;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function envelope(cycle: number): number {
  return smoothstep(0, FADE_IN, cycle) * (1 - smoothstep(FADE_OUT_START, 1, cycle));
}

export function runShare(cycle: number): number {
  return smoothstep(RUN_START, RUN_END, cycle);
}

function flash(cycle: number): number {
  const offset = (cycle - FLASH_PEAK) / FLASH_WIDTH;
  return Math.exp(-offset * offset);
}

const NO_BAND: Band = { share: 0, width: 1, strength: 0 };

export function pulseFrame(
  step: NoseStepId,
  cycle: number,
  shareAt: (pathParameter: number) => number,
): PulseFrame {
  const leg = LEG_OF[step];
  const fade = envelope(cycle);
  const run = runShare(cycle);
  const legStart = Math.max(0, leg);
  const head = leg < 0 ? 0 : leg + run;
  const frame: PulseFrame = {
    head,
    legStart,
    trail: leg > 0 ? TRAIL : 0,
    strength: leg < 0 ? 0 : fade,
    lipsFlash: leg < 0 ? flash(cycle) : TRAIL,
    sacFlash: 0,
    organ: { ...NO_BAND },
    junk: { ...NO_BAND },
    ring: 0,
  };
  if (step === 'back') {
    frame.organ = { share: shareAt(head), width: ORGAN_WIDTH, strength: ORGAN_GAIN * fade };
  }
  if (step === 'bounce') {
    frame.sacFlash = Math.max(flash(cycle), TRAIL) * fade;
    frame.organ = { share: shareAt(legStart), width: ORGAN_WIDTH, strength: TRAIL * fade };
  }
  if (step === 'forward') {
    frame.sacFlash = ECHO_FLASH;
    frame.junk = {
      share: shareAt(head),
      width: JUNK_WIDTH_START + (JUNK_WIDTH_END - JUNK_WIDTH_START) * run,
      strength: (JUNK_GAIN_START + (JUNK_GAIN_END - JUNK_GAIN_START) * run) * fade,
    };
  }
  if (step === 'out') {
    frame.sacFlash = ECHO_FLASH;
    frame.ring = run;
  }
  return frame;
}
