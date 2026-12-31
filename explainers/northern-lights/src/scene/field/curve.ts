export function curved(a: number, b: number, c: number, d: number, share: number): number {
  return (
    b + 0.5 * share * (c - a + share * (2 * a - 5 * b + 4 * c - d + share * (3 * (b - c) + d - a)))
  );
}
