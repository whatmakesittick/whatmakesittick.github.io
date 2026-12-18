import { Color } from 'three';
import type { Scheme } from '@core/theme';
import { schemeColors } from '../../../theme';

export interface EffectsPalette {
  readonly wingLift: Color;
  readonly propLift: Color;
  readonly weight: Color;
  readonly shortfall: Color;
  readonly air: Color;
  readonly airLook: AirLook;
  readonly shadow: number;
}

const INK = { dark: '#07101c', light: '#0e1726' } as const;
const AIR = {
  dark: { ink: 0, alpha: 0.85, glow: 0.3, pulse: 0.3, widthPx: 3.6 },
  light: { ink: 0.25, alpha: 1, glow: 0, pulse: 0, widthPx: 3.6 },
} as const;
export type AirLook = (typeof AIR)[Scheme];
const SHADOW = { dark: 0.42, light: 0.5 } as const;

export function paletteOf(scheme: Scheme): EffectsPalette {
  const colors = schemeColors(scheme);
  return {
    wingLift: new Color(colors.wingLift),
    propLift: new Color(colors.propLift),
    weight: new Color(colors.weight),
    shortfall: new Color(colors.shortfall),
    air: new Color(colors.air).lerp(new Color(INK[scheme]), AIR[scheme].ink),
    airLook: AIR[scheme],
    shadow: SHADOW[scheme],
  };
}
