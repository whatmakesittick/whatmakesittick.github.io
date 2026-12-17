const DEGREES_PER_SECOND_PER_RPM = 0.3;
const FULL_TURN_DEG = 360;
const MILLISECONDS_PER_SECOND = 1000;
const LONGEST_STEP_S = 0.1;
const ANGLE_PRECISION = 10;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export interface RingSpin {
  setRates(rpm: readonly number[]): void;
  setRunning(running: boolean): void;
  dispose(): void;
}

export function spinDegreesPerSecond(rpm: number): number {
  return rpm * DEGREES_PER_SECOND_PER_RPM;
}

export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function rotation(degrees: number): string {
  return `rotate(${Math.round(degrees * ANGLE_PRECISION) / ANGLE_PRECISION})`;
}

export function createRingSpin(rings: readonly SVGElement[], turns: readonly number[]): RingSpin {
  const angles = rings.map(() => 0);
  let rates: readonly number[] = rings.map(() => 0);
  let frame = 0;
  let last: number | null = null;

  const advance = (now: number) => {
    const seconds =
      last === null ? 0 : Math.min((now - last) / MILLISECONDS_PER_SECOND, LONGEST_STEP_S);
    last = now;
    rings.forEach((ring, index) => {
      const step = spinDegreesPerSecond(rates[index] ?? 0) * seconds * turns[index];
      if (step === 0) return;
      angles[index] = (angles[index] + step) % FULL_TURN_DEG;
      ring.setAttribute('transform', rotation(angles[index]));
    });
    frame = requestAnimationFrame(advance);
  };

  const stop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    last = null;
  };

  return {
    setRates: (rpm) => {
      rates = rpm;
    },
    setRunning: (running) => {
      if (!running) stop();
      else if (!frame && !prefersReducedMotion()) frame = requestAnimationFrame(advance);
    },
    dispose: stop,
  };
}
