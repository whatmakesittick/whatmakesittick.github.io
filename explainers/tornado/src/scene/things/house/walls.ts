import type { Random } from '@core/random';
import type { PieceKind, Point } from '../../../ids';
import type { Plank, Stuff } from '../planks';
import { FLOOR_M, HALF_X, HALF_Z, PLATE_M, TONES } from './pieces';
import type { Pieces, Tone } from './pieces';

type Span = readonly [from: number, to: number];

interface Hole {
  readonly along: Span;
  readonly up: Span;
}

interface WallLine {
  readonly axis: 'x' | 'z';
  readonly at: number;
  readonly out: 1 | -1;
  readonly span: Span;
  readonly panels: number;
  readonly kind: PieceKind;
  readonly holes: readonly Hole[];
  readonly remnant?: Remnant;
}

interface Remnant {
  readonly along: Span;
  readonly highM: number;
}

interface Sheet {
  readonly stuff: Stuff;
  readonly tone: Tone;
  readonly deep: number;
  readonly thick: number;
  readonly inside?: boolean;
  readonly loose?: number;
}

const ROW_M = 0.152;
const TORN_M = 0.62;
const UNDER_EAVES_M = 0.07;
const OVERLAP_M = 0.02;
const STUB = { share: 0.3, least: 0.25, more: 1.5 } as const;
const LAP = 0.075;
const STUD = { gap: 0.406, wide: 0.045, deep: 0.1 } as const;
const WINDOW = { half: 0.65, low: 1.15, high: 2.35 } as const;
const FRONT_WINDOWS = [-1.2, 1.4, 4.2] as const;
const SIDE_WINDOW = { at: 1.9, half: 0.55 } as const;
const DOOR = { along: [2.32, 3.28], up: [FLOOR_M, 2.38] } as const satisfies Hole;
const GARAGE = { along: [-5.6, -2.8], up: [FLOOR_M, 2.45] } as const satisfies Hole;
const BACK_DOOR = { along: [-4.6, -3.7], up: [FLOOR_M, 2.38] } as const satisfies Hole;

const windowAt = (middle: number, half: number = WINDOW.half): Hole => ({
  along: [middle - half, middle + half],
  up: [WINDOW.low, WINDOW.high],
});

const WINDOWS = FRONT_WINDOWS.map((middle) => windowAt(middle));
const SIDE = windowAt(SIDE_WINDOW.at, SIDE_WINDOW.half);

export function gaps([from, to]: Span, holes: readonly Span[]): Span[] {
  const inOrder = [...holes].sort((a, b) => a[0] - b[0]);
  const left: Span[] = [];
  let at = from;
  inOrder.forEach(([start, end]) => {
    if (start > at) left.push([at, Math.min(start, to)]);
    at = Math.max(at, end);
  });
  if (at < to) left.push([at, to]);
  return left.filter(([start, end]) => end - start > 0.02);
}

function topOf({ axis, kind }: WallLine): number {
  return kind === 'outerWall' && axis === 'x' ? PLATE_M - UNDER_EAVES_M : PLATE_M;
}

function pointOn({ axis, at, out }: WallLine, along: number, up: number, deep: number): Point {
  const off = at + out * deep;
  return axis === 'x' ? [along, up, off] : [off, up, along];
}

function sizeOn({ axis }: WallLine, wide: number, high: number, thick: number): Point {
  return axis === 'x' ? [wide, high, thick] : [thick, high, wide];
}

function panelsOf({ span, panels }: WallLine): readonly Span[] {
  const wide = (span[1] - span[0]) / panels;
  return Array.from({ length: panels }, (_, n) => [span[0] + n * wide, span[0] + (n + 1) * wide]);
}

export class WallBuilder {
  private readonly planks: Plank[];
  private readonly pieces: Pieces;
  private readonly random: Random;

  constructor(planks: Plank[], pieces: Pieces, random: Random) {
    this.planks = planks;
    this.pieces = pieces;
    this.random = random;
  }

  build(): void {
    const { outer, inner, room } = lines();
    outer.forEach((line) => this.outerWall(line));
    inner.forEach(({ line, tones, fronts }) => this.innerWall(line, tones, fronts));
    room.forEach(({ line, tones }) => this.innerWall(line, tones));
    this.corners();
  }

  private pieceOf(line: WallLine, along: number): number {
    return this.pieces.nearest(line.kind, pointOn(line, along, (FLOOR_M + PLATE_M) / 2, 0));
  }

  private outerWall(line: WallLine): void {
    panelsOf(line).forEach((panel) => {
      const piece = this.pieceOf(line, (panel[0] + panel[1]) / 2);
      this.clapboards(line, panel, piece);
      this.sheet(line, panel, piece, { stuff: 'board', tone: 'board', deep: 0.05, thick: 0.012 });
      this.sheet(line, panel, piece, {
        stuff: 'plaster',
        tone: 'plaster',
        deep: -0.075,
        thick: 0.014,
        inside: true,
        loose: 0.9,
      });
      this.studs(line, panel, piece);
      this.batts(line, panel, piece);
    });
    line.holes.forEach((hole) => this.casing(line, hole));
  }

  private innerWall(line: WallLine, tones: readonly [Tone, Tone], fronts?: readonly Tone[]): void {
    panelsOf(line).forEach((panel, at) => {
      const piece = this.pieceOf(line, (panel[0] + panel[1]) / 2);
      [-1, 1].forEach((side, n) =>
        this.sheet(line, panel, piece, {
          stuff: 'plaster',
          tone: n === 1 ? (fronts?.[at] ?? tones[n]) : tones[n],
          deep: side * 0.058,
          thick: 0.014,
          inside: true,
        }),
      );
      this.studs(line, panel, piece);
    });
    line.holes.forEach((hole) => this.doorway(line, hole));
  }

  private clapboards(line: WallLine, panel: Span, piece: number): void {
    const rows = Math.floor((PLATE_M - FLOOR_M + 0.08) / ROW_M);
    for (let row = 0; row < rows; row += 1) {
      const middle = FLOOR_M - 0.04 + (row + 0.5) * ROW_M;
      const open = line.holes
        .filter(({ up }) => middle > up[0] - 0.06 && middle < up[1] + 0.06)
        .map(({ along }) => along);
      this.torn(line, gaps(panel, open)).forEach(([from, to]) =>
        this.planks.push({
          stuff: 'siding',
          tone: TONES.siding,
          piece: this.staying(line, (from + to) / 2, middle, piece),
          at: pointOn(line, (from + to) / 2, middle, 0.072),
          size: sizeOn(line, to - from + OVERLAP_M, ROW_M + 0.012, 0.012),
          tilt: line.axis === 'x' ? [-line.out * LAP, 0, 0] : [0, 0, line.out * LAP],
        }),
      );
    }
  }

  private sheet(line: WallLine, panel: Span, piece: number, sheet: Sheet): void {
    const holes = line.holes.filter(({ along }) => along[1] > panel[0] && along[0] < panel[1]);
    const top = topOf(line);
    const edges = [FLOOR_M, ...holes.flatMap(({ up }) => up), (FLOOR_M + PLATE_M) / 2, top]
      .filter((up) => up >= FLOOR_M && up <= top)
      .sort((a, b) => a - b);
    edges.slice(1).forEach((high, n) => {
      const low = edges[n];
      if (high - low < 0.02) return;
      const middle = (low + high) / 2;
      const open = holes
        .filter(({ up }) => middle > up[0] && middle < up[1])
        .map(({ along }) => along);
      gaps(panel, open).forEach((gap) => {
        const halves = gap[1] - gap[0] > 1.5 ? 2 : 1;
        const wide = (gap[1] - gap[0]) / halves;
        for (let half = 0; half < halves; half += 1)
          this.planks.push({
            stuff: sheet.stuff,
            tone: TONES[sheet.tone],
            piece: this.staying(line, gap[0] + (half + 0.5) * wide, high, piece),
            at: pointOn(line, gap[0] + (half + 0.5) * wide, middle, sheet.deep),
            size: sizeOn(line, wide - 0.004, high - low - 0.002, sheet.thick),
            inside: sheet.inside,
            loose: sheet.loose,
          });
      });
    });
  }

  private studs(line: WallLine, panel: Span, piece: number): void {
    const put = (along: number, low: number, high: number, wide: number, stands: boolean) =>
      this.planks.push({
        stuff: 'wood',
        tone: TONES.paleWood,
        piece,
        at: pointOn(line, along, (low + high) / 2, -0.01),
        size: stands
          ? sizeOn(line, STUD.wide, high - low, STUD.deep)
          : sizeOn(line, wide, STUD.wide, STUD.deep),
        inside: true,
      });
    const top = topOf(line);
    const count = Math.round((panel[1] - panel[0]) / STUD.gap);
    for (let n = 0; n <= count; n += 1) {
      const along = panel[0] + 0.03 + ((panel[1] - panel[0] - 0.06) * n) / count;
      const hole = line.holes.find(
        ({ along: [from, to] }) => along > from - 0.03 && along < to + 0.03,
      );
      if (!hole) put(along, FLOOR_M, top, 0, true);
      else if (hole.up[0] > FLOOR_M) put(along, FLOOR_M, hole.up[0], 0, true);
      if (!hole && line.kind === 'outerWall') this.stub(line, along);
    }
    const middle = (panel[0] + panel[1]) / 2;
    const wide = panel[1] - panel[0];
    put(middle, top - STUD.wide, top, wide, false);
    if (
      !line.holes.some(
        ({ up, along }) => up[0] <= FLOOR_M && along[0] < middle && along[1] > middle,
      )
    )
      put(middle, FLOOR_M, FLOOR_M + STUD.wide, wide, false);
  }

  private stub(line: WallLine, along: number): void {
    const torn = this.cutAt(line, along) + 0.25;
    if (torn < 0.3 && this.random() > STUB.share) return;
    const high = Math.max(torn, STUB.least + STUB.more * this.random() ** 2);
    this.planks.push({
      stuff: 'wood',
      tone: TONES.paleWood,
      piece: this.remnantPiece(line, along),
      at: pointOn(line, along, FLOOR_M + high / 2, -0.01),
      size: sizeOn(line, STUD.wide * 0.9, high, STUD.deep * 0.9),
      inside: true,
    });
  }

  private remnantPiece(line: WallLine, along: number): number {
    return this.pieces.nearest('innerWall', pointOn(line, along, PLATE_M / 2, 0));
  }

  private cutAt({ remnant }: WallLine, along: number): number {
    if (!remnant || along < remnant.along[0] || along > remnant.along[1]) return 0;
    const wave = Math.sin(along * 5.3) * 0.5 + Math.sin(along * 11.7 + 1) * 0.5;
    return remnant.highM * (1 + 0.35 * wave);
  }

  private staying(line: WallLine, along: number, up: number, piece: number): number {
    return up - FLOOR_M < this.cutAt(line, along) ? this.remnantPiece(line, along) : piece;
  }

  private torn({ remnant }: WallLine, spans: readonly Span[]): readonly Span[] {
    if (!remnant) return spans;
    const [low, high] = remnant.along;
    return spans.flatMap((span) => {
      const from = Math.max(span[0], low);
      const to = Math.min(span[1], high);
      if (from >= to) return [span];
      const parts = Math.ceil((to - from) / TORN_M);
      const wide = (to - from) / parts;
      const pieces = Array.from({ length: parts }, (_, n): Span => [
        from + n * wide,
        from + (n + 1) * wide,
      ]);
      const whole: Span[] = [
        [span[0], from],
        [to, span[1]],
      ];
      return [...pieces, ...whole.filter(([start, end]) => end - start > 0.02)];
    });
  }

  private batts(line: WallLine, panel: Span, piece: number): void {
    const middle = (panel[0] + panel[1]) / 2;
    if (line.holes.some(({ along }) => along[0] < middle + 0.5 && along[1] > middle - 0.5)) return;
    [-0.45, 0.45].forEach((off) =>
      this.planks.push({
        stuff: 'wool',
        tone: TONES.wool,
        piece,
        at: pointOn(line, middle + off, FLOOR_M + 1.25, -0.01),
        size: sizeOn(line, 0.36, 2.3, 0.08),
        inside: true,
      }),
    );
  }

  private casing(line: WallLine, { along, up }: Hole): void {
    const piece = this.pieceOf(line, (along[0] + along[1]) / 2);
    const isDoor = up[0] <= FLOOR_M;
    const trim = (at: number, high: number, wide: number, tall: number, deep = 0.09) =>
      this.planks.push({
        stuff: 'paint',
        tone: TONES.trim,
        piece,
        at: pointOn(line, at, high, deep),
        size: sizeOn(line, wide, tall, 0.035),
      });
    const middle = (along[0] + along[1]) / 2;
    const wide = along[1] - along[0];
    const tall = up[1] - up[0];
    [along[0] - 0.045, along[1] + 0.045].forEach((at) => trim(at, up[0] + tall / 2, 0.1, tall));
    trim(middle, up[1] + 0.06, wide + 0.26, 0.13, 0.095);
    if (isDoor) return;
    trim(middle, up[0] - 0.035, wide + 0.26, 0.07, 0.11);
    const sash = (at: number, high: number, width: number, height: number, deep: number) =>
      this.planks.push({
        stuff: 'paint',
        tone: TONES.white,
        piece,
        at: pointOn(line, at, high, deep),
        size: sizeOn(line, width, height, 0.03),
      });
    [along[0] + 0.025, along[1] - 0.025].forEach((at) =>
      sash(at, up[0] + tall / 2, 0.05, tall, 0.055),
    );
    [up[0] + 0.025, up[1] - 0.025].forEach((high) => sash(middle, high, wide, 0.05, 0.055));
    sash(middle, up[0] + tall / 2, wide, 0.045, 0.06);
    this.glazing(line, { along, up });
  }

  private glazing(line: WallLine, { along, up }: Hole): void {
    const [columns, rows] = [3, 4];
    const wide = (along[1] - along[0]) / columns;
    const high = (up[1] - up[0]) / rows;
    const middle = pointOn(line, (along[0] + along[1]) / 2, (up[0] + up[1]) / 2, 0.05);
    const piece = this.pieces.nearest('glass', middle);
    for (let pane = 0; pane < columns * rows; pane += 1)
      this.planks.push({
        stuff: 'glass',
        tone: TONES.white,
        piece,
        at: pointOn(
          line,
          along[0] + ((pane % columns) + 0.5) * wide,
          up[0] + (Math.floor(pane / columns) + 0.5) * high,
          0.045,
        ),
        size: sizeOn(line, wide, high, 0.006),
      });
  }

  private doorway(line: WallLine, { along, up }: Hole): void {
    const middle = (along[0] + along[1]) / 2;
    const piece = this.pieceOf(line, middle);
    const jamb = (at: number, high: number, wide: number, tall: number) =>
      this.planks.push({
        stuff: 'paint',
        tone: TONES.trim,
        piece,
        at: pointOn(line, at, high, 0),
        size: sizeOn(line, wide, tall, 0.17),
        inside: true,
      });
    along.forEach((at) => jamb(at, (up[0] + up[1]) / 2, 0.06, up[1] - up[0]));
    jamb(middle, up[1] + 0.03, along[1] - along[0] + 0.12, 0.06);
  }

  private corners(): void {
    [-1, 1].forEach((east) =>
      [-1, 1].forEach((south) => {
        const piece = this.pieces.nearest('outerWall', [east * (HALF_X - 1), 1.5, south * HALF_Z]);
        const tall = PLATE_M - FLOOR_M - 0.06;
        const put = (at: Point, size: Point) =>
          this.planks.push({ stuff: 'paint', tone: TONES.trim, piece, at, size });
        const up = FLOOR_M + tall / 2 - 0.06;
        put([east * (HALF_X + 0.03), up, south * (HALF_Z + 0.085)], [0.13, tall, 0.03]);
        put([east * (HALF_X + 0.085), up, south * (HALF_Z + 0.03)], [0.03, tall, 0.13]);
      }),
    );
  }
}

interface InnerLine {
  readonly line: WallLine;
  readonly tones: readonly [Tone, Tone];
  readonly fronts?: readonly Tone[];
}

const ROOM = { x: [0.2, 2.4], z: [-2.3, -0.1] } as const;
const doorOn = (middle: number): Hole => ({
  along: [middle - 0.4, middle + 0.4],
  up: [FLOOR_M, 2.3],
});

function lines(): {
  outer: readonly WallLine[];
  inner: readonly InnerLine[];
  room: readonly InnerLine[];
} {
  const long: Span = [-HALF_X, HALF_X];
  const deep: Span = [-HALF_Z, HALF_Z];
  const side = (out: 1 | -1, holes: readonly Hole[], remnant?: Remnant): WallLine => ({
    remnant,
    axis: 'z',
    at: out * HALF_X,
    out,
    span: deep,
    panels: 3,
    kind: 'outerWall',
    holes,
  });
  const front = (out: 1 | -1, holes: readonly Hole[], remnant?: Remnant): WallLine => ({
    remnant,
    axis: 'x',
    at: out * HALF_Z,
    out,
    span: long,
    panels: 5,
    kind: 'outerWall',
    holes,
  });
  const room = (
    axis: 'x' | 'z',
    at: number,
    span: Span,
    holes: readonly Hole[] = [],
  ): InnerLine => ({
    line: { axis, at, out: 1, span, panels: 1, kind: 'roomWall', holes },
    tones: axis === 'x' ? ['blueRoom', 'plaster'] : ['plaster', 'blueRoom'],
  });
  return {
    outer: [
      front(1, [GARAGE, ...WINDOWS, DOOR]),
      front(-1, [BACK_DOOR, ...WINDOWS], { along: [4.9, HALF_X], highM: 1.5 }),
      side(1, [SIDE], { along: [-HALF_Z, -HALF_Z / 3], highM: 1.7 }),
      side(-1, [], { along: [-HALF_Z, HALF_Z / 3], highM: 0.9 }),
    ],
    inner: [
      {
        line: {
          axis: 'z',
          at: -2.6,
          out: 1,
          span: deep,
          panels: 3,
          kind: 'innerWall',
          holes: [doorOn(2.6)],
        },
        tones: ['plaster', 'yellowRoom'],
      },
      {
        line: {
          axis: 'x',
          at: 0.6,
          out: 1,
          span: [-2.6, HALF_X],
          panels: 3,
          kind: 'innerWall',
          holes: [doorOn(-1.4), doorOn(4)],
        },
        tones: ['greenRoom', 'yellowRoom'],
        fronts: ['plaster', 'yellowRoom', 'blueRoom'],
      },
    ],
    room: [
      room('x', ROOM.z[1], ROOM.x, [doorOn(1.3)]),
      room('x', ROOM.z[0], ROOM.x),
      room('z', ROOM.x[0], ROOM.z),
      room('z', ROOM.x[1], ROOM.z),
    ],
  };
}
