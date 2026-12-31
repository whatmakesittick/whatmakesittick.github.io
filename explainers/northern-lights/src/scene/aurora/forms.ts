export interface Bend {
  readonly km: number;
  readonly turn: number;
  readonly speed: number;
  readonly start: number;
  readonly gate?: { readonly km: number; readonly speed: number; readonly start: number };
}

export interface Lean {
  readonly turn: number;
  readonly from: number;
  readonly to: number;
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
  readonly lean: Lean;
  readonly glow: Glow;
}

export const FORMS: readonly Form[] = [
  {
    folds: [
      { km: 300, turn: 1.4, speed: 0.05, start: -2.9, gate: { km: 900, speed: 0, start: 1.9 } },
      { km: 118, turn: 0.5, speed: -0.1, start: 5.6 },
    ],
    curls: [
      { km: 58, turn: 0.7, speed: 0.2, start: 0.3, gate: { km: 290, speed: -0.07, start: 1.9 } },
      { km: 24, turn: 0.3, speed: -0.4, start: 2.6, gate: { km: 130, speed: 0.12, start: 0.2 } },
    ],
    lean: { turn: -1.05, from: -120, to: -340 },
    glow: { at: -70, speed: -7, km: 210, rest: 0.3 },
  },
  {
    folds: [
      { km: 280, turn: 0.55, speed: -0.04, start: 2.9 },
      { km: 96, turn: 0.4, speed: 0.1, start: 0.7 },
    ],
    curls: [
      { km: 40, turn: 0.4, speed: -0.2, start: 1.3, gate: { km: 170, speed: 0.05, start: 0.4 } },
    ],
    lean: { turn: -0.8, from: -60, to: -260 },
    glow: { at: 60, speed: 6, km: 200, rest: 0.4 },
  },
  {
    folds: [
      { km: 290, turn: 0.85, speed: 0.06, start: 3.6 },
      { km: 118, turn: 0.7, speed: -0.1, start: 0.4 },
    ],
    curls: [
      { km: 44, turn: 0.8, speed: 0.22, start: 2.1, gate: { km: 230, speed: 0.06, start: 0.9 } },
    ],
    lean: { turn: -0.6, from: -80, to: -260 },
    glow: { at: 190, speed: -4, km: 150, rest: 0.25 },
  },
  {
    folds: [
      { km: 360, turn: 0.9, speed: -0.05, start: 1.2 },
      { km: 150, turn: 0.75, speed: 0.08, start: 4.4 },
    ],
    curls: [
      { km: 52, turn: 0.75, speed: -0.2, start: 0.8, gate: { km: 250, speed: 0.05, start: 2.7 } },
    ],
    lean: { turn: -0.5, from: -100, to: -260 },
    glow: { at: -190, speed: -5, km: 170, rest: 0.25 },
  },
  {
    folds: [
      { km: 310, turn: 0.8, speed: 0.045, start: 5.1 },
      { km: 126, turn: 0.7, speed: -0.09, start: 2.6 },
    ],
    curls: [
      { km: 49, turn: 0.7, speed: 0.19, start: 1.7, gate: { km: 200, speed: -0.06, start: 0.3 } },
    ],
    lean: { turn: 0.35, from: 60, to: 300 },
    glow: { at: 40, speed: 5, km: 230, rest: 0.25 },
  },
  {
    folds: [
      { km: 420, turn: 0.4, speed: 0.03, start: 0.9 },
      { km: 170, turn: 0.35, speed: -0.05, start: 3.3 },
    ],
    curls: [],
    lean: { turn: -0.2, from: -100, to: -300 },
    glow: { at: 0, speed: 0, km: 900, rest: 0.8 },
  },
];
