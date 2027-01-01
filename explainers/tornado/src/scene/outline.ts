import { clamp, lerp, smoothstep } from '@core/math';
import type { AssemblyState, PartId, Point } from '../ids';
import { funnelAxisAt, headHeightM } from '../model/funnel';

type Seen = Pick<AssemblyState, 'storm' | 'tornado' | 'view' | 'ring'>;

export interface Ring {
  readonly at: Point;
  readonly radiusM: number;
  readonly seenFrom: 'above' | 'side';
}

const BANDS = 8;
const FLARE = { from: 0.66, wide: 1.15 } as const;
const GROWTH = { even: 0.55, late: 0.45, power: 2.4 } as const;
const ON_THE_EDGE: ReadonlySet<PartId> = new Set(['funnel', 'rope']);
const SEEN_WHOLE: ReadonlySet<Seen['view']> = new Set(['funnel', 'beside', 'rope']);

function ringOf({ storm, tornado }: Seen, heightM: number): Ring {
  const up = clamp(heightM / headHeightM(storm.baseM), 0, 1);
  const [foot, head] = [tornado.footM / 2, tornado.headM / 2];
  const growth = GROWTH.even * up + GROWTH.late * up ** GROWTH.power;
  const flare = smoothstep(up, FLARE.from, 1) ** 2 * (1 - tornado.rope);
  const [x, z] = funnelAxisAt(tornado, storm.baseM, heightM);
  return {
    at: [x, heightM, z],
    radiusM: lerp(foot, head, growth) + head * FLARE.wide * flare,
    seenFrom: 'side',
  };
}

export function edgeAt(part: PartId, seen: Seen, heightM: number): number {
  return ON_THE_EDGE.has(part) && SEEN_WHOLE.has(seen.view) ? ringOf(seen, heightM).radiusM : 0;
}

function ringOfAir({ ring, tornado }: Seen): readonly Ring[] {
  if (!ring) return [];
  const [x, z] = tornado.foot;
  return [0, ring.highM].map((heightM) => ({
    at: [x, heightM, z],
    radiusM: ring.radiusM,
    seenFrom: 'above',
  }));
}

export function outlineOf(seen: Seen): readonly Ring[] {
  const { storm, tornado, view } = seen;
  if (view === 'ring') return ringOfAir(seen);
  if (!SEEN_WHOLE.has(view) || tornado.body <= 1 / 2) return [];
  const [low, high] = [Math.max(0, tornado.tipM), headHeightM(storm.baseM)];
  return Array.from({ length: BANDS + 1 }, (_, band) =>
    ringOf(seen, lerp(low, high, band / BANDS)),
  );
}
