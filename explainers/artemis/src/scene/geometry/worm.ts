type Pen = Pick<
  CanvasRenderingContext2D,
  'beginPath' | 'moveTo' | 'lineTo' | 'arcTo' | 'stroke' | 'lineWidth' | 'lineCap' | 'lineJoin'
>;

type Stroke = readonly (readonly [x: number, y: number])[];

const HEIGHT = 10;
const THICK = 2.25;
const ROUND = 3.4;
const GAP = 2;
const LOW = THICK / 2;
const HIGH = HEIGHT - THICK / 2;
const MIDDLE = HEIGHT / 2;

const LETTERS: Readonly<
  Record<string, { readonly width: number; readonly strokes: readonly Stroke[] }>
> = {
  n: {
    width: 10.5,
    strokes: [
      [
        [LOW, 0],
        [LOW, HIGH],
        [4.4, HIGH],
        [6.1, LOW],
        [10.5 - LOW, LOW],
        [10.5 - LOW, HEIGHT],
      ],
    ],
  },
  a: {
    width: 11,
    strokes: [
      [
        [LOW * 0.75, 0],
        [4.2, HIGH],
        [6.8, HIGH],
        [11 - LOW * 0.75, 0],
      ],
    ],
  },
  s: {
    width: 10.2,
    strokes: [
      [
        [10, HIGH],
        [LOW, HIGH],
        [LOW, MIDDLE],
        [10.2 - LOW, MIDDLE],
        [10.2 - LOW, LOW],
        [0.2, LOW],
      ],
    ],
  },
};

export const WORM_WORD = 'nasa';
export const WORM_LENGTH =
  [...WORM_WORD].reduce((sum, letter) => sum + LETTERS[letter].width, 0) +
  GAP * (WORM_WORD.length - 1);
export const WORM_HEIGHT = HEIGHT;

function draw(pen: Pen, stroke: Stroke, shift: number): void {
  pen.beginPath();
  const [first, ...rest] = stroke;
  pen.moveTo(first[0] + shift, first[1]);
  rest.forEach(([x, y], index) => {
    const next = rest[index + 1];
    if (!next) return pen.lineTo(x + shift, y);
    const before = stroke[index];
    const reach = Math.min(
      Math.hypot(x - before[0], y - before[1]),
      Math.hypot(x - next[0], y - next[1]),
    );
    pen.arcTo(x + shift, y, next[0] + shift, next[1], Math.min(ROUND, reach / 2));
  });
  pen.stroke();
}

export function drawWorm(pen: Pen): void {
  pen.lineWidth = THICK;
  pen.lineCap = 'butt';
  pen.lineJoin = 'round';
  let shift = 0;
  [...WORM_WORD].forEach((letter) => {
    const { width, strokes } = LETTERS[letter];
    strokes.forEach((stroke) => draw(pen, stroke, shift));
    shift += width + GAP;
  });
}
