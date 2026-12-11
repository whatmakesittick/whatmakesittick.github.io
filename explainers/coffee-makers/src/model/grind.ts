export const GRIND = {
  referenceUm: 400,
  referenceFlowGps: 36 / 22,
  wettingS: 8,
  yieldG: 36,
  pressureBar: 9,
  windowS: [25, 32],
} as const;

export const GRIND_VERDICT_IDS = ['tooCoarse', 'good', 'tooFine'] as const;

export type GrindVerdict = (typeof GRIND_VERDICT_IDS)[number];

export interface Shot {
  flowGps: number;
  shotSeconds: number;
  verdict: GrindVerdict;
}

const [WINDOW_MIN_S, WINDOW_MAX_S] = GRIND.windowS;

function verdictFor(shotSeconds: number): GrindVerdict {
  if (shotSeconds < WINDOW_MIN_S) return 'tooCoarse';
  return shotSeconds > WINDOW_MAX_S ? 'tooFine' : 'good';
}

export function shotAt(grindUm: number): Shot {
  const flowGps = GRIND.referenceFlowGps * (grindUm / GRIND.referenceUm) ** 2;
  const shotSeconds = GRIND.wettingS + GRIND.yieldG / flowGps;
  return { flowGps, shotSeconds, verdict: verdictFor(shotSeconds) };
}
