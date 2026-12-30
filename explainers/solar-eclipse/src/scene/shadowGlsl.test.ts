import { describe, expect, it } from 'vitest';
import {
  PLACES,
  axesOf,
  circumstancesOf,
  coveredShare,
  discsFrom,
  groundPoint,
  lightLeft,
  shadowAt,
} from '../model';
import { LEFT_AT, createShadowUniforms, setShadow } from './shadowGlsl';

type Point = Readonly<Record<'x' | 'y' | 'z', number>>;

interface Twin {
  sunLeft(ratio: number, separation: number): number;
  leftAt(point: Point): number;
}

function twinOf(glsl: string, uniforms: ReturnType<typeof createShadowUniforms>): Twin {
  const body = glsl
    .replace(/uniform .*;/g, '')
    .replace(/length\((\w+)\.xy - (\w+)\.xy\)/g, 'Math.hypot($1.x - $2.x, $1.y - $2.y)')
    .replace(/float (\w+)\(([^)]*)\) \{/g, (_, name: string, inputs: string) => {
      return `function ${name}(${inputs.replace(/(float|vec3) /g, '')}) {`;
    })
    .replace(/float (\w+) =/g, 'const $1 =')
    .replace(/\b(abs|min|max|pow|acos|sqrt)\(/g, 'Math.$1(')
    .replace(/\bclamp\(/g, 'clampTo(');
  const clampTo = (value: number, low: number, high: number) =>
    Math.min(high, Math.max(low, value));
  const read = new Function('uShadow', 'uCones', 'clampTo', `${body}; return { sunLeft, leftAt };`);
  return read(uniforms.uShadow.value, uniforms.uCones.value, clampTo) as Twin;
}

const uniforms = createShadowUniforms();

describe('the shader of the shadow', () => {
  it('has the same light left as the model for every pair of discs', () => {
    const { sunLeft } = twinOf(LEFT_AT, uniforms);
    for (let ratio = 0.9; ratio <= 1.09; ratio += 0.0137) {
      for (let separation = 0; separation <= 2.2; separation += 0.0173) {
        const wanted = lightLeft(coveredShare(ratio, separation));
        expect(sunLeft(ratio, separation)).toBeCloseTo(wanted, 6);
      }
    }
  });

  it('has the same light left as the model on the ground of Tarifa', () => {
    const { c1, c2, max } = circumstancesOf('aug2', 'tarifa');
    [c1 ?? 0, (c2 ?? 0) - 600, (c2 ?? 0) - 5, max].forEach((ut) => {
      const shadow = shadowAt('aug2', ut);
      setShadow(uniforms, shadow);
      const { leftAt } = twinOf(LEFT_AT, uniforms);
      const [x, y, z] = groundPoint(axesOf(shadow), PLACES.tarifa);
      const { ratio, separation } = discsFrom(shadow, [x, y, z]);
      expect(leftAt({ x, y, z })).toBeCloseTo(lightLeft(coveredShare(ratio, separation)), 6);
    });
  });
});
