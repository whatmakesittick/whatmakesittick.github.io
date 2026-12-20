import type { MaterialFinish } from '@core/scene/materials';
import type { HumanoidRobotColors } from '../../../theme';

export interface HandFinishes {
  readonly aluminium: MaterialFinish;
  readonly satinBlack: MaterialFinish;
  readonly anodised: MaterialFinish;
  readonly rod: MaterialFinish;
  readonly link: MaterialFinish;
  readonly pad: MaterialFinish;
  readonly cable: MaterialFinish;
  readonly ferrule: MaterialFinish;
  readonly glass: MaterialFinish;
  readonly frameGrey: MaterialFinish;
}

export function handFinishes(colors: HumanoidRobotColors): HandFinishes {
  return {
    aluminium: { color: colors.aluminium, metalness: 0.85, roughness: 0.42, envMapIntensity: 1.1 },
    satinBlack: {
      color: colors.satinBlack,
      metalness: 0.25,
      roughness: 0.5,
      envMapIntensity: 0.75,
    },
    anodised: { color: '#2b2e33', metalness: 0.7, roughness: 0.34, envMapIntensity: 1 },
    rod: { color: '#e4e7ea', metalness: 1, roughness: 0.16, envMapIntensity: 1.4 },
    link: { color: '#3b3f45', metalness: 0.75, roughness: 0.32, envMapIntensity: 1 },
    pad: { color: '#151618', metalness: 0, roughness: 0.78, envMapIntensity: 0.35 },
    cable: { color: '#9aa1a8', metalness: 0.4, roughness: 0.38, envMapIntensity: 0.8 },
    ferrule: { color: '#d8b16a', metalness: 0.9, roughness: 0.28, envMapIntensity: 1 },
    glass: {
      color: '#9fb3c4',
      metalness: 0.1,
      roughness: 0.06,
      envMapIntensity: 1.2,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    },
    frameGrey: { color: '#6c7178', metalness: 0.5, roughness: 0.45, envMapIntensity: 0.9 },
  };
}
