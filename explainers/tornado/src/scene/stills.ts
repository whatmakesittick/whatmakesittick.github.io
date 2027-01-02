const EACH_S = 2;
const MOMENTS_S = { overTheGrass: 1, besideTheFunnel: 4.4, lookingUp: 7.1, aboveTheCloud: 10.4 };
const PICTURES = Object.values(MOMENTS_S);

export function stillAt(seconds: number): number | null {
  return PICTURES[Math.floor(seconds / EACH_S)] ?? null;
}
