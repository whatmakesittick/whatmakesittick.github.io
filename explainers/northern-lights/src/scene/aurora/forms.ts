export interface Bend {
  readonly km: number;
  readonly turn: number;
  readonly speed: number;
  readonly start: number;
  readonly gate?: { readonly km: number; readonly speed: number; readonly start: number };
}

export interface Turn {
  readonly by: number;
  readonly at: number;
  readonly over: number;
  readonly speed?: number;
}

export interface Sweep {
  readonly turns: readonly Turn[];
  readonly extraKm: number;
}

export interface Glow {
  readonly at: number;
  readonly speed: number;
  readonly km: number;
  readonly rest: number;
}

export interface Form {
  readonly folds: readonly Bend[];
  readonly curls: readonly Bend[];
  readonly sweep: Sweep;
  readonly glow: Glow;
}

export const FORMS: readonly Form[] = [
  {
    folds: [
      { km: 310, turn: 0.28, speed: 0.07, start: -2.5 },
      { km: 130, turn: 0.24, speed: -0.26, start: 5.6 },
    ],
    curls: [
      { km: 58, turn: 0.3, speed: 0.5, start: 0.3, gate: { km: 290, speed: -0.07, start: 1.9 } },
      { km: 26, turn: 0.14, speed: -0.4, start: 2.6, gate: { km: 130, speed: 0.12, start: 0.2 } },
    ],
    sweep: {
      turns: [
        { by: -0.5, at: -640, over: 320, speed: -8 },
        { by: -2.2, at: -268, over: 110, speed: -8 },
        { by: 2.95, at: -122, over: 100, speed: -4 },
        { by: -0.45, at: 40, over: 130, speed: 2 },
        { by: 0.45, at: 250, over: 220, speed: 2 },
      ],
      extraKm: 440,
    },
    glow: { at: -110, speed: -3, km: 260, rest: 0.4 },
  },
  {
    folds: [
      { km: 280, turn: 0.32, speed: -0.12, start: 2.9 },
      { km: 96, turn: 0.24, speed: 0.3, start: 0.7 },
    ],
    curls: [
      { km: 40, turn: 0.2, speed: -0.2, start: 1.3, gate: { km: 170, speed: 0.05, start: 0.4 } },
    ],
    sweep: {
      turns: [
        { by: -0.4, at: -520, over: 300 },
        { by: 1.05, at: -30, over: 130 },
      ],
      extraKm: 120,
    },
    glow: { at: 60, speed: 6, km: 240, rest: 0.45 },
  },
  {
    folds: [
      { km: 290, turn: 0.5, speed: 0.132, start: 3.6 },
      { km: 128, turn: 0.38, speed: -0.22, start: 0.4 },
    ],
    curls: [
      { km: 52, turn: 0.38, speed: 0.484, start: 2.1, gate: { km: 230, speed: 0.06, start: 0.9 } },
    ],
    sweep: { turns: [{ by: 0.32, at: -170, over: 180 }], extraKm: 0 },
    glow: { at: 190, speed: -4, km: 150, rest: 0.25 },
  },
  {
    folds: [
      { km: 360, turn: 0.55, speed: -0.11, start: 1.2 },
      { km: 150, turn: 0.4, speed: 0.176, start: 4.4 },
    ],
    curls: [
      { km: 58, turn: 0.36, speed: -0.44, start: 0.8, gate: { km: 250, speed: 0.05, start: 2.7 } },
    ],
    sweep: { turns: [{ by: 0.28, at: -180, over: 160 }], extraKm: 0 },
    glow: { at: -190, speed: -5, km: 170, rest: 0.25 },
  },
  {
    folds: [
      { km: 310, turn: 0.4, speed: 0.099, start: 5.1 },
      { km: 132, turn: 0.26, speed: -0.198, start: 2.6 },
    ],
    curls: [
      { km: 54, turn: 0.26, speed: 0.418, start: 1.7, gate: { km: 200, speed: -0.06, start: 0.3 } },
    ],
    sweep: { turns: [{ by: 0.1, at: 180, over: 200 }], extraKm: 0 },
    glow: { at: 40, speed: 5, km: 230, rest: 0.25 },
  },
  {
    folds: [
      { km: 420, turn: 0.4, speed: 0.03, start: 0.9 },
      { km: 170, turn: 0.35, speed: -0.05, start: 3.3 },
    ],
    curls: [],
    sweep: { turns: [{ by: 0.2, at: -200, over: 200 }], extraKm: 0 },
    glow: { at: 0, speed: 0, km: 900, rest: 0.8 },
  },
];
