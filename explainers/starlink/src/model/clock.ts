import { clamp, lerp, wrapInto } from '@core/math';
import { PHASE_IDS, STAGE_IDS } from '../ids';
import type {
  Leg,
  MessageReading,
  PathReading,
  PhaseId,
  PresetId,
  RaceId,
  RunId,
  StageId,
} from '../ids';
import type { RaceTimes } from './race';

export const CYCLE = 100;
export const SPEED_RANGE = { min: 0.25, max: 4, step: 0.25, default: 1 } as const;
export const MS_PER_SECOND = 2.5;
export const SLOWDOWN = 1000 / MS_PER_SECOND;

export interface Span {
  readonly start: number;
  readonly end: number;
}

export interface StageSpan extends Span {
  readonly seconds: number;
  readonly still: number;
}

export const PHASES: Readonly<Record<PhaseId, Span>> = {
  send: { start: 0, end: 15 },
  up: { start: 15, end: 19 },
  space: { start: 19, end: 33.5 },
  down: { start: 33.5, end: 41 },
  london: { start: 41, end: 66 },
  back: { start: 66, end: CYCLE },
};

export const STAGES: Readonly<Record<StageId, StageSpan>> = {
  launch: { ...PHASES.send, seconds: 7, still: 11.3 },
  climb: { start: PHASES.up.start, end: PHASES.space.end, seconds: 8, still: 26.1 },
  work: { ...PHASES.down, seconds: 8, still: 37.3 },
  dodge: { ...PHASES.london, seconds: 8, still: 53.5 },
  fall: { ...PHASES.back, seconds: 11, still: 93.9 },
};

export interface RunInputs {
  readonly race: RaceId | null;
  readonly preset: PresetId;
  readonly trip: boolean;
}

export interface ClockContext {
  readonly run: RunId;
  readonly path: PathReading;
  readonly race: RaceTimes | null;
}

interface TimedSpan extends Span {
  readonly from: number;
  readonly to: number;
}

export function runOf({ race, preset, trip }: RunInputs): RunId {
  if (race !== null) return 'race';
  return preset === 'life' && !trip ? 'life' : 'message';
}

function idAt<Id extends string>(
  ids: readonly Id[],
  spans: Readonly<Record<Id, Span>>,
  phase: number,
): Id {
  return ids.find((id) => phase < spans[id].end) ?? ids[ids.length - 1];
}

export function phaseAt(phase: number): PhaseId {
  return idAt(PHASE_IDS, PHASES, phase);
}

export function stageAt(phase: number): StageId {
  return idAt(STAGE_IDS, STAGES, phase);
}

export function shareOf({ start, end }: Span, phase: number): number {
  return clamp((phase - start) / (end - start), 0, 1);
}

export function phaseToMs({ spansMs }: PathReading, phase: number): number {
  const id = phaseAt(phase);
  const [from, to] = spansMs[id];
  return lerp(from, to, shareOf(PHASES[id], phase));
}

function lifeSpans(): readonly TimedSpan[] {
  let from = 0;
  return STAGE_IDS.map((id) => {
    const { start, end, seconds } = STAGES[id];
    const span = { start, end, from, to: from + seconds };
    from = span.to;
    return span;
  });
}

const LIFE_SPANS = lifeSpans();

function messageSpans({ spansMs }: PathReading): readonly TimedSpan[] {
  return PHASE_IDS.map((id) => ({ ...PHASES[id], from: spansMs[id][0], to: spansMs[id][1] }));
}

function spansOf({ run, path, race }: ClockContext): readonly TimedSpan[] {
  if (run === 'life') return LIFE_SPANS;
  if (run === 'race' && race) return [{ start: 0, end: CYCLE, from: 0, to: race.totalMs }];
  return messageSpans(path);
}

function timePerSecond(run: RunId): number {
  return run === 'life' ? 1 : MS_PER_SECOND;
}

function spanAtPhase(spans: readonly TimedSpan[], phase: number): TimedSpan {
  return spans.find(({ end }) => phase < end) ?? spans[spans.length - 1];
}

function spanAtTime(spans: readonly TimedSpan[], time: number): TimedSpan {
  return spans.find(({ to }) => time < to) ?? spans[spans.length - 1];
}

export function rateOf(context: ClockContext, speed: number, phase: number): number {
  const { start, end, from, to } = spanAtPhase(spansOf(context), phase);
  return (speed * timePerSecond(context.run) * (end - start)) / (to - from);
}

export function phaseAfter(context: ClockContext, phase: number, scaledSeconds: number): number {
  const spans = spansOf(context);
  const now = spanAtPhase(spans, phase);
  const passed = lerp(now.from, now.to, shareOf(now, phase));
  const total = spans[spans.length - 1].to;
  const time = wrapInto(passed + scaledSeconds * timePerSecond(context.run), total);
  const next = spanAtTime(spans, time);
  const share = (time - next.from) / (next.to - next.from);
  return wrapInto(lerp(next.start, next.end, share), CYCLE);
}

function legAt(legs: readonly Leg[], ms: number): number {
  return Math.max(
    0,
    legs.findLastIndex(({ startMs }) => startMs <= ms),
  );
}

export function readMessage(path: PathReading, phase: number): MessageReading {
  const ms = phaseToMs(path, phase);
  const index = legAt(path.legs, ms);
  const leg = path.legs[index];
  const share = clamp((ms - leg.startMs) / leg.ms, 0, 1);
  const behindKm = path.legs.slice(0, index).reduce((sum, { km }) => sum + km, 0);
  return {
    ms,
    km: behindKm + share * leg.km,
    leg: index,
    share,
    kind: leg.kind,
    where: leg.where,
    from: leg.from,
    to: leg.to,
    answer: leg.answer,
  };
}
