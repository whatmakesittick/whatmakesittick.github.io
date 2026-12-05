import { ECHO_RANGE_M } from './presets';

const WHOLE_METRE_LIMIT = 20;
const LOG_STEPS = 22;

function buildSteps(): readonly number[] {
  const whole = Array.from({ length: WHOLE_METRE_LIMIT }, (_, index) => ECHO_RANGE_M.min + index);
  const ratio = ECHO_RANGE_M.max / WHOLE_METRE_LIMIT;
  const logged = Array.from({ length: LOG_STEPS }, (_, index) =>
    Math.round(WHOLE_METRE_LIMIT * ratio ** ((index + 1) / LOG_STEPS)),
  );
  return [...new Set([...whole, ...logged])];
}

export const ECHO_STEPS: readonly number[] = buildSteps();

export function echoMetresAt(step: number): number {
  const index = Math.min(Math.max(Math.round(step), 0), ECHO_STEPS.length - 1);
  return ECHO_STEPS[index];
}

export function echoStepOf(metres: number): number {
  return ECHO_STEPS.reduce(
    (best, value, index) =>
      Math.abs(value - metres) < Math.abs(ECHO_STEPS[best] - metres) ? index : best,
    0,
  );
}
