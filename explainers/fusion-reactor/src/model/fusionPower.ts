export const DESIGN_POINT = { temperature: 200, fusion: 140 } as const;
export const TEMPERATURE_SLIDER = { min: 15, max: DESIGN_POINT.temperature, step: 5 } as const;

const BARRIER = 6.527;
const SLOPE = 0.761;
const FLATTENING = 0.8542;

export function fusionPowerAt(temperature: number): number {
  if (temperature <= 0) return 0;
  const share = temperature / DESIGN_POINT.temperature;
  const barrier = BARRIER * (1 - Math.pow(share, -1 / 3));
  return (
    DESIGN_POINT.fusion * Math.exp(barrier + SLOPE * Math.log(share) + FLATTENING * (1 - share))
  );
}
