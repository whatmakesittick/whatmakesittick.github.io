import type { Spot } from './canvasPen';

export interface Stroke {
  readonly color: string;
  readonly dashed: boolean;
  readonly spots: readonly Spot[];
}

export interface Dot {
  readonly color: string;
  readonly spot: Spot;
}

export interface Drawing {
  readonly context: CanvasRenderingContext2D;
  readonly strokes: Stroke[];
  readonly dots: Dot[];
  readonly texts: string[];
  readonly areas: { readonly left: number; readonly width: number }[];
}

const LETTER_PX = 6;

export function recordDrawing(): Drawing {
  const strokes: Stroke[] = [];
  const dots: Dot[] = [];
  const texts: string[] = [];
  const areas: Drawing['areas'] = [];
  let spots: Spot[] = [];
  let centre: Spot | null = null;
  let dash: readonly number[] = [];
  const add = (x: number, y: number) => void spots.push([x, y]);
  const pen = {
    fillStyle: '',
    strokeStyle: '',
    save: () => {},
    restore: () => {},
    clip: () => {},
    rect: () => {},
    beginPath: () => {
      spots = [];
      centre = null;
    },
    moveTo: add,
    lineTo: add,
    arc: (x: number, y: number) => {
      centre = [x, y];
    },
    setLineDash: (next: readonly number[]) => {
      dash = next;
    },
    stroke: () => strokes.push({ color: pen.strokeStyle, dashed: dash.length > 0, spots }),
    fill: () => {
      if (centre) dots.push({ color: pen.fillStyle, spot: centre });
    },
    fillRect: (left: number, _top: number, width: number) => areas.push({ left, width }),
    fillText: (text: string) => texts.push(text),
    measureText: (text: string) => ({ width: text.length * LETTER_PX }),
  };
  return { context: pen as unknown as CanvasRenderingContext2D, strokes, dots, texts, areas };
}
