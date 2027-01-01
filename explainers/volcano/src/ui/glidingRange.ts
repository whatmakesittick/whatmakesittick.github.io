import type { Disposer } from '@core/ui/disposers';
import { requireElement } from '@core/ui/dom';

type Hold = 'keydown' | 'pointerdown';

export const WHOLE_STEPS: readonly Hold[] = ['keydown', 'pointerdown'];

const WHOLE_KEY_STEPS: readonly Hold[] = ['keydown'];
const RELEASES = ['keyup', 'pointerup', 'pointercancel'] as const;
const BETWEEN_THE_STEPS = 'any';

export function letThumbGlide(
  root: ParentNode,
  control: string,
  holds: readonly Hold[] = WHOLE_KEY_STEPS,
): Disposer {
  const input = requireElement<HTMLInputElement>(root, `[data-control="${control}"]`);
  const { step } = input;
  const glide = () => input.setAttribute('step', BETWEEN_THE_STEPS);
  const stepByStep = () => input.setAttribute('step', step);
  glide();
  holds.forEach((hold) => input.addEventListener(hold, stepByStep));
  input.addEventListener('blur', glide);
  RELEASES.forEach((release) => window.addEventListener(release, glide));
  return () => {
    holds.forEach((hold) => input.removeEventListener(hold, stepByStep));
    input.removeEventListener('blur', glide);
    RELEASES.forEach((release) => window.removeEventListener(release, glide));
    stepByStep();
  };
}
