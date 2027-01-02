import { lerp } from '@core/math';
import type { AssemblyState, PartId, Plan, Point } from '../ids';
import { funnelAxisAt, funnelRadiusAt, headHeightM } from '../model/funnel';

type Seen = Pick<AssemblyState, 'storm' | 'tornado' | 'view' | 'ring' | 'radar'>;

export interface Ring {
  readonly at: Point;
  readonly radiusM: number;
  readonly seenFrom: 'above' | 'side';
}

const BANDS = 8;
const SPEED_IS_WRITTEN_M = 260;
const ECHO = { at: [9500, -8500] as Plan, radiusM: 10_500 } as const;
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

function echoOf({ radar }: Seen): readonly Ring[] {
  const { at, radiusM } = ECHO;
  return [radar.bottomM, radar.topM].map((heightM) => ({
    at: [at[0], heightM, at[1]],
    radiusM,
    seenFrom: 'above',
  }));
}

function ringOfAir({ ring, tornado }: Seen): readonly Ring[] {
  if (!ring) return [];
  const [x, z] = tornado.foot;
  return [-SPEED_IS_WRITTEN_M, 0, ring.highM].map((heightM) => ({
    at: [x, heightM, z],
    radiusM: ring.radiusM,
    seenFrom: 'above',
  }));
}

export function outlineOf(seen: Seen): readonly Ring[] {
  const { storm, tornado, view } = seen;
  if (view === 'ring') return ringOfAir(seen);
  if (view === 'radar') return echoOf(seen);
  if (!SEEN_WHOLE.has(view) || tornado.body <= 1 / 2) return [];
  const [low, high] = [Math.max(0, tornado.tipM), headHeightM(storm.baseM)];
  return Array.from({ length: BANDS + 1 }, (_, band) =>
    ringOf(seen, lerp(low, high, band / BANDS)),
  );
}
