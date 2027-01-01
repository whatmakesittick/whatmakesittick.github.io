import { FULL_TURN } from '@core/math';

export type Spot = readonly [x: number, y: number];

export function trace(context: CanvasRenderingContext2D, spots: readonly Spot[]): void {
  context.beginPath();
  spots.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
}

export function strokeLine(
  context: CanvasRenderingContext2D,
  spots: readonly Spot[],
  dash: readonly number[] = [],
): void {
  context.setLineDash([...dash]);
  trace(context, spots);
  context.stroke();
  context.setLineDash([]);
}

export function fillDot(
  context: CanvasRenderingContext2D,
  [x, y]: Spot,
  radius: number,
  color: string,
): void {
  context.beginPath();
  context.arc(x, y, radius, 0, FULL_TURN);
  context.fillStyle = color;
  context.fill();
}
