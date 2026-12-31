import type { Disposer } from '@core/ui/disposers';
import { requireElement } from '@core/ui/dom';

const BETWEEN_THE_STEPS = 'any';

export function letThumbGlide(root: ParentNode, control: string): Disposer {
  const input = requireElement<HTMLInputElement>(root, `[data-control="${control}"]`);
  const { step } = input;
  const glide = () => input.setAttribute('step', BETWEEN_THE_STEPS);
  const stepByStep = () => input.setAttribute('step', step);
  glide();
  input.addEventListener('keydown', stepByStep);
  input.addEventListener('input', glide);
  input.addEventListener('keyup', glide);
  return () => {
    input.removeEventListener('keydown', stepByStep);
    input.removeEventListener('input', glide);
    input.removeEventListener('keyup', glide);
    stepByStep();
  };
}
