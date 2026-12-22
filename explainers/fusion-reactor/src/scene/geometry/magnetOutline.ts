import { MAGNET } from '../constants';
import { mirrored, sampled } from './profile';
import type { Point } from './profile';

function dOutline(
  leg: number,
  crown: number,
  outer: number,
  inset: number,
  steps: number,
): Point[] {
  const { straight } = MAGNET.innerLeg;
  const middle = MAGNET.crown.r;
  const shoulder = sampled(steps, (t): Point => {
    const angle = Math.PI - (t * Math.PI) / 2;
    return [
      middle + (middle - leg - inset) * Math.cos(angle),
      straight + (crown - inset - straight) * Math.sin(angle),
    ];
  });
  const back = sampled(steps * 2, (t): Point => {
    const angle = ((1 - t) * Math.PI) / 2;
    return [middle + (outer - inset - middle) * Math.cos(angle), (crown - inset) * Math.sin(angle)];
  });
  return mirrored([...shoulder, ...back.slice(1)]);
}

export function magnetOutside(inset: number, steps: number): Point[] {
  const { innerLeg, crown, outerLeg } = MAGNET;
  return dOutline(innerLeg.inside, crown.outside, outerLeg.outside, inset, steps);
}

export function magnetInside(inset: number, steps: number): Point[] {
  const { innerLeg, crown, outerLeg } = MAGNET;
  return dOutline(innerLeg.outside, crown.inside, outerLeg.inside, -inset, steps);
}

export function wedgeHalfThickness(r: number): number {
  const { spacing, wedgeGap, halfThickness, wedgeUntil, innerLeg } = MAGNET;
  const wedge = (radius: number) => radius * Math.tan(spacing / 2) - wedgeGap;
  if (r <= innerLeg.outside) return wedge(r);
  const share = Math.min(1, (r - innerLeg.outside) / (wedgeUntil - innerLeg.outside));
  const full = wedge(innerLeg.outside);
  return full + (halfThickness - full) * share;
}
