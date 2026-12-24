import type { Random } from '@core/random';
import type { ScenePoint } from '../../../model/frame';
import { PUMP_BAY } from '../../../model/layout';
import type { Span } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import { between, clutter, harness, offset, onFace, pick } from '../fittings';
import type { Face } from '../fittings';
import type { Bins } from './bins';
import {
  BACK_FACE,
  HALF_HEIGHT,
  HEX,
  OPEN_BAY,
  SLOT_FACE,
  HALF_WIDTH,
  hexFace,
  hexRing,
  slopeFace,
  slotFace,
} from './hexFrame';
import { covers, equipment, faces } from './panels';

const BAY = 2.28;
const BACK_WALL = { x: -0.76, thick: 0.2 } as const;

function shields(b: Bins, sign: number, span: Span, random: Random, bays: number): void {
  const bay = (span.to - span.from) / bays;
  for (const up of [1, -1] as const) {
    const face = slopeFace(sign, span.from, up);
    const turn: ScenePoint = [0, 0, Math.atan2(face.across[1], face.across[0])];
    for (let i = 0; i < bays; i += 1) {
      const parts = pick(random, [1, 2, 2, 3]);
      for (let k = 0; k < parts; k += 1) {
        const at = i * bay + (bay * (k + 0.5)) / parts;
        const centre = onFace(face, at, between(random, -0.02, 0.02), between(random, 0.05, 0.1));
        const size: ScenePoint = [face.width * 1.02, 0.05, bay / parts - 0.03];
        const shade = between(random, 0.8, 1);
        const uvOffset = [random(), random()] as const;
        if (random() < 0.35)
          b.cloth.box(LOOKS.warmWhite, centre, size, {
            soft: 0.025,
            shade,
            turn,
            uv: [0.42, 0.42],
            uvOffset,
          });
        else b.metal.box(LOOKS.shield, centre, size, { shade, turn, uv: [0.3, 0.3], uvOffset });
        if (random() < 0.16)
          b.fine.box(
            LOOKS.darkMetal,
            onFace(face, at + between(random, -0.3, 0.3), between(random, -0.3, 0.3), 0.13),
            [between(random, 0.1, 0.24), 0.02, between(random, 0.08, 0.2)],
            { turn },
          );
      }
    }
  }
}

interface Front {
  readonly into: Bins;
  readonly face: Face;
  readonly reach: number;
}

function fronts(b: Bins, bay: Bins, sign: number, span: Span): Front[] {
  const front = (into: Bins, from: number, to: number): Front => ({
    into,
    face: faces(sign, from, HALF_WIDTH, HALF_HEIGHT).front,
    reach: to - from,
  });
  if (span.from < 0) return [front(b, span.from, span.to)];
  return [front(bay, PUMP_BAY.to, OPEN_BAY.to), front(b, OPEN_BAY.to + OPEN_BAY.clear, span.to)];
}

function skeleton(b: Bins, bay: Bins, sign: number, span: Span, bays: number): void {
  const length = span.to - span.from;
  const z = (a: number): number => sign * (span.from + a);
  const { metal } = b;
  const holdsPump = span.from > 0;
  for (let i = 0; i <= bays; i += 1) hexRing(b, bay, z((i * length) / bays), 0.12);
  HEX.forEach((_, i) => {
    if (i === SLOT_FACE && holdsPump) slotFace(b, bay, sign, span);
    else hexFace(b, i, z(0), z(length), bays, i === SLOT_FACE || i === BACK_FACE);
  });
  const core = holdsPump ? OPEN_BAY.to : span.from;
  const coreBox = (into: Bins, from: number, to: number): void => {
    into.metal.box(LOOKS.darkMetal, [-0.15, 0, sign * ((from + to) / 2)], [0.7, 3, to - from], {
      shade: 0.3,
    });
  };
  coreBox(b, core, span.to - 0.1);
  if (holdsPump) {
    coreBox(bay, PUMP_BAY.to, OPEN_BAY.to);
    metal.box(
      LOOKS.darkMetal,
      [BACK_WALL.x, 0, sign * ((span.from + core) / 2)],
      [BACK_WALL.thick, 3, core - span.from],
      { shade: 0.3 },
    );
  }
  for (const a of [0.42, 0.74])
    metal.strut(
      LOOKS.greyPaint,
      [0.35, 0.2, z(length * a)],
      [0.35, 0.2, z(length * a + 1.9)],
      0.62,
      { sides: 16, capped: true, shade: 0.45 },
    );
}

const shifted = (face: Face, by: ScenePoint): Face => ({
  ...face,
  origin: offset(face.origin, by),
});

export function mainSection(
  b: Bins,
  bay: Bins,
  sign: number,
  span: Span,
  random: Random,
  software: boolean,
): void {
  const length = span.to - span.from;
  const bays = Math.round(length / BAY);
  const step = length / bays;
  const { cloth, fine } = b;
  skeleton(b, bay, sign, span, bays);
  shields(b, sign, span, random, bays);
  const { top, bottom, back } = faces(sign, span.from, HALF_WIDTH, HALF_HEIGHT);
  const deck = shifted(top, [-0.32, 0, 0]);
  const keel = shifted(bottom, [-0.32, 0, 0]);
  covers(cloth, deck, random, bays, step, 1.2, 0.97);
  covers(cloth, keel, random, bays, step, 1.2, 0.97);
  covers(cloth, shifted(back, [0, -1.3, 0]), random, bays, step, 1.4, 0.7);
  for (const { into, face: front, reach } of fronts(b, bay, sign, span)) {
    equipment(into, shifted(front, [-0.3, 0, 0]), random, reach, 1.5, Math.round(reach / 1.35));
    if (software) continue;
    clutter(into.fine, random, front, reach, 1.9, Math.round(reach * 7));
    harness(into.fine, random, shifted(front, [0.12, 0, 0]), reach, 1.9, Math.round(reach * 1.5));
  }
  equipment(b, shifted(back, [0.25, 0.9, 0]), random, length, 1.9, Math.round(length / 1.6));
  if (software) return;
  clutter(fine, random, back, length, 4, Math.round(length * 7));
  harness(fine, random, back, length, 3.4, Math.round(length * 1.3));
  for (const up of [1, -1] as const) {
    const slope = slopeFace(sign, span.from, up);
    const raised = { ...slope, origin: offset(slope.origin, slope.out, 0.1) };
    harness(fine, random, raised, length, slope.width * 0.8, Math.round(length * 0.22));
  }
  clutter(fine, random, shifted(deck, [0, 0.12, 0]), length, 1.1, Math.round(length * 3));
  clutter(fine, random, shifted(keel, [0, -0.12, 0]), length, 1.1, Math.round(length * 3));
}
