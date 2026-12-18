import { GRAVITY } from '../../../model/constants';
import { MOMENTS } from '../../../model/timeline';
import { DUST_KIND, spread, terminalDrag } from './dustRecord';
import type { DustList, Rand } from './dustRecord';
import { hash } from './geometry';
import type { Xyz } from './geometry';
import { OPENING } from './pieces';
import type { Cell } from './plug';

const LIP_INSET = 0.15;
const LIP_Z = 0.2;
const SOURCES = 24;
const STREAKS_PER_SOURCE = 4;
const SAND_SHARE = 3;
const SOURCE_SPREAD_S = 12.5;
const FACE_PUFFS = 36;
const FOOT_PUFFS = 2;
const CURTAIN_SOURCES = 16;
const CURTAIN_STREAKS = 2;
const TRICKLE_END = MOMENTS.firstFall + 0.6;

interface Source {
  x: number;
  y: number;
  start: number;
  sand: boolean;
}

function arcPoint(angle: number, inset: number): [number, number] {
  return [OPENING * Math.cos(angle), (OPENING - inset) * Math.sin(angle)];
}

function ringFloor(x: number): number {
  return -Math.sqrt(Math.max(0, OPENING ** 2 - x * x));
}

function seeded(seed: number): Rand {
  return (n) => hash(seed + n * 1.37);
}

function freeFall(height: number): number {
  return Math.sqrt((2 * Math.max(0.2, height)) / GRAVITY);
}

const TRICKLE_SOURCES: readonly Source[] = Array.from({ length: SOURCES }, (_, i) => {
  const h = seeded(i * 31 + 7);
  const angle = Math.PI * (0.14 + (0.72 * (i + h(1))) / SOURCES);
  const [x, y] = arcPoint(angle, LIP_INSET);
  const start = MOMENTS.firstDust + SOURCE_SPREAD_S * h(2) ** 1.5;
  return { x, y, start, sand: i % SAND_SHARE === 0 };
});

function streak(list: DustList, origin: Xyz, h: Rand, at: number, until: number, sand: boolean) {
  const speed = sand ? 9 + 3 * h(1) : 3.5 + 3 * h(1);
  const life = sand ? freeFall(origin[1] - ringFloor(origin[0])) * 1.25 : 1.1 + 0.8 * h(2);
  const period = life + 0.25 + 0.9 * h(3);
  spread(STREAKS_PER_SOURCE, h(4) * 1000, (k, g) =>
    list.add(
      DUST_KIND.streak,
      {
        origin,
        velocity: [(g(1) - 0.5) * 0.1, -0.2, 0.06 + 0.1 * g(2)],
        start: at + (k * period) / STREAKS_PER_SOURCE,
        life,
        drag: terminalDrag(speed, GRAVITY),
        accel: -GRAVITY,
        period,
        end: until,
      },
      { size: sand ? [0.06, 0.1] : [0.08, 0.26], opacity: (sand ? 0.75 : 0.55) + 0.2 * g(3) },
    ),
  );
}

function crumb(list: DustList, origin: Xyz, h: Rand, at: number, until: number): void {
  const life = freeFall(origin[1] - ringFloor(origin[0])) + 0.1;
  list.add(
    DUST_KIND.grain,
    {
      origin,
      velocity: [(h(1) - 0.5) * 0.2, 0, 0.1 + 0.15 * h(2)],
      start: at,
      life,
      accel: -GRAVITY,
      period: life + 0.4 + 1.2 * h(3),
      end: until,
    },
    { size: [0.05 + 0.04 * h(4), 0.05 + 0.04 * h(4)], opacity: 0.9 },
  );
}

function lipTrickles(list: DustList): void {
  TRICKLE_SOURCES.forEach(({ x, y, start, sand }, i) => {
    const origin: Xyz = [x, y, LIP_Z];
    const h = seeded(300 + i * 17);
    streak(list, origin, h, start, TRICKLE_END, sand);
    if (sand) crumb(list, origin, seeded(400 + i * 17), start + 0.3, TRICKLE_END);
    spread(FOOT_PUFFS, 600 + i * 11, (k, h) => {
      const foot = ringFloor(x) + 0.35;
      const at = start + 1.2 + (TRICKLE_END - start - 2) * ((k + h(1)) / FOOT_PUFFS);
      list.add(
        DUST_KIND.puff,
        {
          origin: [x + (h(2) - 0.5) * 0.4, foot, 0.4],
          velocity: [(h(3) - 0.5) * 0.6, 0.35, 0.35],
          start: at,
          life: 3 + h(4),
          drag: 1,
          accel: 0.05,
        },
        { size: [0.3, 1.2 + 0.5 * h(5)], opacity: 0.22, tone: 0.95 },
      );
    });
  });
}

function facePuffs(list: DustList): void {
  spread(FACE_PUFFS, 900, (k, h) => {
    const [x, y] = arcPoint(Math.PI * (0.15 + 0.7 * h(1)), OPENING * (0.05 + 0.6 * h(2)));
    list.add(
      DUST_KIND.puff,
      {
        origin: [x, y, 0.35],
        velocity: [(h(3) - 0.5) * 0.3, -0.35, 0.3],
        start: MOMENTS.firstDust + 0.5 + 13 * h(4) ** 0.8,
        life: 4 + 2 * h(5),
        drag: 1.1,
      },
      { size: [0.4, 1.6 + h(6)], opacity: 0.1 + 0.1 * (k / FACE_PUFFS), tone: 1.05 },
    );
  });
}

function crackSifts(list: DustList, cells: readonly Cell[]): void {
  cells.forEach((cell) => {
    const corner = cell.points[cell.index % cell.points.length];
    if (corner[1] < -1) return;
    const origin: Xyz = [corner[0], corner[1], LIP_Z + 0.05];
    const until = Math.min(cell.release, TRICKLE_END);
    const h = seeded(1500 + cell.index * 7);
    const at = MOMENTS.cracks + 0.5 + 3 * h(5);
    streak(list, origin, h, at, until, false);
    crumb(list, origin, seeded(1600 + cell.index * 7), at + 0.2, until);
  });
}

function crownCurtain(list: DustList): void {
  spread(CURTAIN_SOURCES, 2000, (i, h) => {
    const angle = Math.PI * (0.22 + (0.56 * (i + h(1))) / CURTAIN_SOURCES);
    const [x, y] = arcPoint(angle, LIP_INSET);
    const life = 1.5 + 0.7 * h(2);
    const period = life + 0.1 + 0.3 * h(3);
    spread(CURTAIN_STREAKS, 2100 + i * 5, (k, g) =>
      list.add(
        DUST_KIND.streak,
        {
          origin: [x, y, 0.15 + 0.3 * g(1)],
          velocity: [(g(2) - 0.5) * 0.3, -0.5, 0.4 + 0.4 * g(3)],
          start: MOMENTS.firstFall + 0.3 + 3 * h(4) + (k * period) / CURTAIN_STREAKS,
          life,
          drag: terminalDrag(6 + 2 * g(4), GRAVITY),
          accel: -GRAVITY,
          period,
          end: MOMENTS.groundGone + 2.5 + 2.5 * h(5),
        },
        { size: [0.25, 0.6 + 0.3 * g(5)], opacity: 0.2 + 0.1 * g(6) },
      ),
    );
  });
}

export function trickleDust(list: DustList, cells: readonly Cell[]): void {
  lipTrickles(list);
  facePuffs(list);
  crackSifts(list, cells);
  crownCurtain(list);
}

export const TRICKLE_RAMP_S: readonly [number, number] = [
  MOMENTS.firstDust,
  MOMENTS.firstFall - 0.5,
];
