import { clamp } from '@core/math';
import type { Random } from '@core/random';

type Strand = (
  weight: number,
  startX: number,
  startY: number,
  bendX: number,
  bendY: number,
  endX: number,
  endY: number,
) => void;

export interface Pen {
  readonly random: Random;
  readonly strand: Strand;
}

const ROOM = 0.96;
const VEIL = { share: 0.16, tone: 0.045, width: 13 } as const;
const THREAD = { faint: 0.05, bright: 0.6, thin: 0.7, thick: 2 } as const;
const KNOT = { shortest: 40, longest: 200, gap: 10, widestGap: 70 } as const;

export function penFor(
  context: CanvasRenderingContext2D,
  random: Random,
  index: number,
  cell: number,
): Pen {
  const across = (x: number) => (index + 0.5 + clamp(x, -ROOM, ROOM) / 2) * cell;
  const above = (y: number) => (1 - y * ROOM) * cell;
  const between = (least: number, most: number, power = 1) =>
    least + (most - least) * random() ** power;
  return {
    random,
    strand(weight, startX, startY, bendX, bendY, endX, endY) {
      const isVeil = random() < VEIL.share;
      const tone = isVeil ? VEIL.tone : between(THREAD.faint, THREAD.bright, 5);
      context.strokeStyle = `rgba(255,255,255,${weight * tone})`;
      context.lineWidth = isVeil ? VEIL.width : between(THREAD.thin, THREAD.thick, 4);
      context.setLineDash([
        between(KNOT.shortest, KNOT.longest),
        between(KNOT.gap, KNOT.widestGap),
      ]);
      context.lineDashOffset = between(0, KNOT.longest);
      context.beginPath();
      context.moveTo(across(startX), above(startY));
      context.quadraticCurveTo(across(bendX), above(bendY), across(endX), above(endY));
      context.stroke();
    },
  };
}
