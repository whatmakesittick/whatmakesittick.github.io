import type { CityId, ProbeId, Site, Vec3 } from '../ids';

export const EARTH_KM = 6371;
export const KM_PER_DEGREE = 111.2;

export const CHURCHILL: Site = { latitude: 58.77, longitude: -94.17 };
export const GILLAM: Site = { latitude: 56.38, longitude: -94.64 };
export const RANKIN: Site = { latitude: 62.82, longitude: -92.11 };
export const FLARE: Site = { latitude: 59.45, longitude: -93.6 };
export const FLARE_KM = 102;
export const RAY_LEAN_DEG = 8.7;
export const CROWN = { azimuthDeg: 181.7, heightDeg: 81.3 } as const;
export const POLE: Site = { latitude: 80.8, longitude: -72.8 };

export const EYE_M = 1.6;
export const AIRLINER_KM = 11;
export const STATION_KM = 400;
export const HEIGHT_MARKS_KM = [100, 200, 300] as const;

export const SUN_LATITUDE_DEG = -8.96;
export const MIDNIGHT_DEG = -69;
export const SIDEREAL_DEG = 133.8;
export const SIDEREAL_DEG_PER_S = 0.004_178_07;

export interface Star {
  readonly rightAscensionDeg: number;
  readonly declinationDeg: number;
}

export const POLARIS: Star = { rightAscensionDeg: 37.95, declinationDeg: 89.264 };
export const VEGA: Star = { rightAscensionDeg: 279.23, declinationDeg: 38.784 };

export const PROBES: Readonly<Record<ProbeId, Vec3>> = {
  p1: [-21.45, 3.89, -2.81],
  p2: [-17.16, 4.53, -3.06],
  p3: [-10.92, 3.71, -2.11],
  p4: [-10.25, 4.47, -1.94],
  p5: [-5.59, 5.33, -0.67],
};

export interface City extends Site {
  readonly magnetic: number;
}

export const CITIES: Readonly<Record<CityId, City>> = {
  churchill: { ...CHURCHILL, magnetic: 67.2 },
  tromso: { latitude: 69.65, longitude: 18.96, magnetic: 67.2 },
  reykjavik: { latitude: 64.15, longitude: -21.94, magnetic: 64.2 },
  edinburgh: { latitude: 55.95, longitude: -3.19, magnetic: 53.1 },
  berlin: { latitude: 52.52, longitude: 13.4, magnetic: 48.8 },
  kyiv: { latitude: 50.45, longitude: 30.52, magnetic: 46.9 },
  newYork: { latitude: 40.71, longitude: -74.01, magnetic: 49 },
  tokyo: { latitude: 35.68, longitude: 139.69, magnetic: 29.8 },
};

export const WIND_RANGE = { min: 300, max: 900, step: 10, default: 390 } as const;
export const KP_RANGE = { min: 0, max: 9, step: 1 } as const;
export const STAND_RANGE = { min: 0, max: 800, step: 10 } as const;

export const NIGHT_KP = 2;
export const STORM_KP = 9;
export const NIGHT_STAND_KM = 82;
