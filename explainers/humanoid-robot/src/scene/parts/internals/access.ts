type Pair = readonly [number, number];
type Outline = readonly Pair[];
type Holes = readonly (readonly [number, number, number])[];
type Spans = readonly (readonly [y: number, back: number, front: number])[];

const QUARTER = Math.PI / 2;
const ARC_STEPS = 6;
const WEB_MARGIN = 0.006;

export const ACCESS = { bottom: -0.208, top: -0.088, front: -0.002, corner: 0.01 } as const;

function crossing(p: Pair, q: Pair, y: number): Pair {
  const t = (y - p[1]) / (q[1] - p[1]);
  return [p[0] + (q[0] - p[0]) * t, y];
}

function arc(centre: Pair, from: number, to: number, radius: number): Pair[] {
  return Array.from({ length: ARC_STEPS + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / ARC_STEPS;
    return [centre[0] + Math.cos(angle) * radius, centre[1] + Math.sin(angle) * radius];
  });
}

function inBand(y: number, margin = 0): boolean {
  return y > ACCESS.bottom - margin && y < ACCESS.top + margin;
}

export function notched(outline: Outline): Pair[] {
  const { bottom, top, front, corner } = ACCESS;
  const bay = [
    ...arc([front - corner, bottom + corner], -QUARTER, 0, corner),
    ...arc([front - corner, top - corner], 0, QUARTER, corner),
  ];
  return outline.flatMap((p, i): Pair[] => {
    const q = outline[(i + 1) % outline.length];
    const back = p[0] < 0 && q[0] < 0;
    const kept: Pair[] = p[0] < front && inBand(p[1]) ? [] : [p];
    if (back && p[1] <= bottom && q[1] > bottom) kept.push(crossing(p, q, bottom), ...bay);
    if (back && p[1] < top && q[1] >= top) kept.push(crossing(p, q, top));
    return kept;
  });
}

export function clearHoles(holes: Holes): Holes {
  return holes.filter(([a, b, radius]) => a - radius >= ACCESS.front || !inBand(b, radius));
}

export function clearSpans(spans: Spans, lip: number): Spans {
  return spans.map(([y, back, front]) =>
    inBand(y) ? [y, Math.max(back, ACCESS.front + lip), front] : [y, back, front],
  );
}

export function webPieces(from: number, to: number): Pair[] {
  return [
    [from, ACCESS.top - WEB_MARGIN],
    [ACCESS.bottom + WEB_MARGIN, to],
  ];
}
