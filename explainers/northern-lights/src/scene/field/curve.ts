export function curved(a: number, b: number, c: number, d: number, share: number): number {
  return (
    b + 0.5 * share * (c - a + share * (2 * a - 5 * b + 4 * c - d + share * (3 * (b - c) + d - a)))
  );
}

type Four = readonly [number, number, number, number];
type Gaps = readonly [before: number, here: number, after: number];

const LEAST_GAP = 1e-6;

function slope(before: number, after: number, gapBefore: number, gapAfter: number): number {
  const [near, far] = [Math.max(gapBefore, LEAST_GAP), Math.max(gapAfter, LEAST_GAP)];
  return ((before / near) * far + (after / far) * near) / (near + far);
}

export function curvedUnevenly([a, b, c, d]: Four, gaps: Gaps, share: number): number {
  const [before, here, after] = gaps;
  const out = slope(b - a, c - b, before, here) * here;
  const into = slope(c - b, d - c, here, after) * here;
  const rest = 1 - share;
  return (
    b * rest * rest * (1 + 2 * share) +
    c * share * share * (3 - 2 * share) +
    (out * rest - into * share) * share * rest
  );
}
