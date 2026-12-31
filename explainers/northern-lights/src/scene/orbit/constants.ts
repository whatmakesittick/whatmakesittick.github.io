export const LAYERS = { globe: 0, stars: 1, strokes: 2, pins: 3, craft: 4 } as const;

export const EASE_S = { ring: 0.5, turn: 1, lines: 0.3, film: 0.6, light: 0.3 } as const;

export const AIRGLOW_KM = 95;
export const LIFT_KM = 115;

export const SCALE = { eastKm: -190, topKm: 400, tickKm: 15, smallTickKm: 7, everyKm: 50 } as const;
export const AIRLINER_EAST_KM = 95;
export const STATION_EAST_KM = 60;

export const FILM = {
  bay: [0.35, 0.08, 0.3, 0.3],
  ring: [0.45, 0.02, 0.3, 0.08],
  curtain: [0.9, 0.03, 0.38, 0.16],
} as const;

export const HEM = { fold: 0.2, nudge: 1e-5 } as const;

export const PIN_PX = 26;
export const FRAME_PX = 600;
export const PIN_HEAD_RADII = { bay: 0.005, curtain: 0.005, ring: 0.06 } as const;
