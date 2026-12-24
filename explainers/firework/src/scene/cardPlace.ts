import type { Rect } from '@core/scene/labelLayout';

const GAP_PX = 8;

export function dropBelow(card: Rect, overlays: readonly Rect[]): number {
  const inTheCorner = overlays.filter(
    ({ left, top }) => left < card.right && top < card.top + GAP_PX,
  );
  return inTheCorner.reduce((drop, { bottom }) => Math.max(drop, bottom + GAP_PX - card.top), 0);
}
