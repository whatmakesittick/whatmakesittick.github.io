export interface Wave {
  readonly km: number;
  readonly speed: number;
  readonly start: number;
}

export interface Bend extends Wave {
  readonly turn: number;
  readonly gate?: Wave;
}

export interface Turn {
  readonly by: number;
  readonly at: number;
  readonly over: number;
  readonly speed: number;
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

const wave = (km: number, speed: number, start: number): Wave => ({ km, speed, start });
const bend = (km: number, turn: number, speed: number, start: number): Bend => ({
  ...wave(km, speed, start),
  turn,
});
const turn = (by: number, at: number, over: number, speed = 0): Turn => ({ by, at, over, speed });

export const FORMS: readonly Form[] = [
  {
    folds: [bend(310, 0.28, 0.07, -2.5), bend(130, 0.24, -0.26, 5.6)],
    curls: [
      { ...bend(58, 0.3, 0.5, 0.3), gate: wave(290, -0.07, 1.9) },
      { ...bend(26, 0.14, -0.4, 2.6), gate: wave(130, 0.12, 0.2) },
    ],
    sweep: {
      turns: [
        turn(-0.8, -380, 180, -5),
        turn(-1.65, -166, 76, -4),
        turn(2.5, -40, 70, -2.2),
        turn(-0.75, 34, 70, 1),
        turn(0.75, 210, 180, 2),
      ],
      extraKm: 440,
    },
    glow: { at: -110, speed: -3, km: 260, rest: 0.4 },
  },
  {
    folds: [bend(280, 0.32, -0.12, 2.9), bend(96, 0.24, 0.3, 0.7)],
    curls: [{ ...bend(40, 0.2, -0.2, 1.3), gate: wave(170, 0.05, 0.4) }],
    sweep: {
      turns: [turn(-0.4, -520, 300), turn(1.05, -30, 130)],
      extraKm: 120,
    },
    glow: { at: 60, speed: 6, km: 240, rest: 0.45 },
  },
  {
    folds: [bend(290, 0.5, 0.13, 3.6), bend(128, 0.38, -0.22, 0.4)],
    curls: [{ ...bend(52, 0.38, 0.48, 2.1), gate: wave(230, 0.06, 0.9) }],
    sweep: { turns: [turn(0.32, -170, 180)], extraKm: 0 },
    glow: { at: 190, speed: -4, km: 150, rest: 0.25 },
  },
  {
    folds: [bend(360, 0.55, -0.11, 1.2), bend(150, 0.4, 0.18, 4.4)],
    curls: [{ ...bend(58, 0.36, -0.44, 0.8), gate: wave(250, 0.05, 2.7) }],
    sweep: { turns: [turn(0.28, -180, 160)], extraKm: 0 },
    glow: { at: -190, speed: -5, km: 170, rest: 0.25 },
  },
  {
    folds: [bend(310, 0.4, 0.1, 5.1), bend(132, 0.26, -0.2, 2.6)],
    curls: [{ ...bend(54, 0.26, 0.42, 1.7), gate: wave(200, -0.06, 0.3) }],
    sweep: { turns: [], extraKm: 0 },
    glow: { at: 40, speed: 5, km: 230, rest: 0.25 },
  },
  {
    folds: [bend(420, 0.4, 0.03, 0.9), bend(170, 0.35, -0.05, 3.3)],
    curls: [],
    sweep: { turns: [], extraKm: 0 },
    glow: { at: 0, speed: 0, km: 900, rest: 0.8 },
  },
];
