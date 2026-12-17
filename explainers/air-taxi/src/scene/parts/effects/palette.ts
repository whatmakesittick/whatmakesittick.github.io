import { Color } from 'three';
import type { Vector3 } from 'three';
import type { Scheme } from '@core/theme';
import { SUN_POSITIONS, schemeColors, sunDirection } from '../../../theme';

export interface EffectsPalette {
  readonly wingLift: Color;
  readonly propLift: Color;
  readonly weight: Color;
  readonly shortfall: Color;
  readonly air: Color;
  readonly outline: Color;
  readonly outlineAlpha: number;
  readonly glow: number;
  readonly ringScale: number;
  readonly dust: Color;
  readonly sunLit: Color;
  readonly dustAlpha: number;
  readonly airAlpha: number;
  readonly shadow: number;
}

const OUTLINE = { dark: '#07101c', light: '#0e1726' } as const;
const OUTLINE_ALPHA = { dark: 0.92, light: 0.6 } as const;
const GLOW = { dark: 0.55, light: 0 } as const;
const RING_SCALE = { dark: 1, light: 0.72 } as const;
const SOFT_WEIGHT = { dark: 0, light: 0.22 } as const;
const DUST_ALPHA = { dark: 0.3, light: 0.3 } as const;
const DUST_PALE = { dark: 0.45, light: 0.25 } as const;
const PALE = '#f4efe6';
const AIR_ALPHA = { dark: 0.85, light: 0.95 } as const;
const SHADOW = { dark: 0.42, light: 0.5 } as const;
const SCHEMES: readonly Scheme[] = ['dark', 'light'];

export function paletteOf(scheme: Scheme): EffectsPalette {
  const colors = schemeColors(scheme);
  return {
    wingLift: new Color(colors.wingLift),
    propLift: new Color(colors.propLift),
    weight: new Color(colors.weight).lerp(new Color(PALE), SOFT_WEIGHT[scheme]),
    shortfall: new Color(colors.shortfall),
    air: new Color(colors.air),
    outline: new Color(OUTLINE[scheme]),
    outlineAlpha: OUTLINE_ALPHA[scheme],
    glow: GLOW[scheme],
    ringScale: RING_SCALE[scheme],
    dust: new Color(colors.haze)
      .lerp(new Color(colors.sand), 0.25)
      .lerp(new Color(PALE), DUST_PALE[scheme]),
    sunLit: new Color(colors.sun),
    dustAlpha: DUST_ALPHA[scheme],
    airAlpha: AIR_ALPHA[scheme],
    shadow: SHADOW[scheme],
  };
}

export function schemeOfSun(sun: Vector3): Scheme {
  let best: Scheme = 'dark';
  let closest = -Infinity;
  SCHEMES.forEach((scheme) => {
    const [x, y, z] = sunDirection(SUN_POSITIONS[scheme]);
    const match = x * sun.x + y * sun.y + z * sun.z;
    if (match > closest) {
      closest = match;
      best = scheme;
    }
  });
  return best;
}
