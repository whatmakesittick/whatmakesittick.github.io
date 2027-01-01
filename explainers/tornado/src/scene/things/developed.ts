import { Color } from 'three';
import { COLOUR, CURVE, EXPOSURE } from '../shaders/filmShader';
import type { Triple } from '../constants';

const GREY = [0.25, 0.6, 0.15] as const;
const MOST = 0.97;

function beforeCurve(shown: number): number {
  const tone = Math.min(Math.max(shown, 0), MOST);
  const square = CURVE.a - CURVE.c * tone;
  const plain = CURVE.b - CURVE.d * tone;
  const rest = -CURVE.e * tone;
  return (-plain + Math.sqrt(plain * plain - 4 * square * rest)) / (2 * square);
}

export function lightFor(shown: string): Triple {
  const light = new Color(shown).toArray().map(beforeCurve);
  const grey = light.reduce((sum, tone, index) => sum + tone * GREY[index], 0);
  const [r, g, b] = light.map((tone) =>
    Math.max(0, (tone - grey * (1 - COLOUR)) / COLOUR / EXPOSURE),
  );
  return [r, g, b];
}
