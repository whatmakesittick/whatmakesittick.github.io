import { lerp } from '@core/math';
import type { AssemblyState, PartId, Point } from '../ids';
import { funnelAxisAt, funnelRadiusAt, headHeightM } from '../model/funnel';

type Seen = Pick<AssemblyState, 'storm' | 'tornado' | 'view' | 'ring'>;

export interface Ring {
  readonly at: Point;
  readonly radiusM: number;
  readonly seenFrom: 'above' | 'side';
}

const BANDS = 8;
const ON_THE_EDGE: ReadonlySet<PartId> = new Set(['funnel', 'rope']);
const SEEN_WHOLE: ReadonlySet<Seen['view']> = new Set(['funnel', 'beside', 'rope']);

function ringOf({ storm, tornado }: Seen, heightM: number): Ring {
  const [x, z] = funnelAxisAt(tornado, storm.baseM, heightM);
  return {
    at: [x, heightM, z],
    radiusM: funnelRadiusAt(tornado, storm.baseM, heightM),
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
