import { clamp, smoothstep } from '@core/math';
import type { AssemblyState, CameraView, Point, Pose } from '../ids';
import { headHeightM } from '../model/funnel';
import { minus } from '../model/pose';
import { distanceOf } from './framing';

type Seen = Pick<AssemblyState, 'view' | 'storm' | 'tornado'>;

const BELOW_THE_CLOUD: ReadonlySet<CameraView> = new Set([
  'funnel',
  'beside',
  'giant',
  'house',
  'rope',
]);
const LOOKS_OVER: ReadonlySet<CameraView> = new Set(['whole', 'giant']);
const CEILING_SHARE = 0.85;
const DRAWN_IN_AT = 0.5;

export function steepestPolar({ view, storm }: Seen, here: Pose): number {
  if (!BELOW_THE_CLOUD.has(view)) return 0;
  const ceilingM = headHeightM(storm.baseM) * CEILING_SHARE;
  return Math.acos(clamp((ceilingM - here.target[1]) / distanceOf(here), -1, 1));
}

export function drawnIn({ view }: Seen, goal: Pose, here: Pose): number {
  if (!LOOKS_OVER.has(view)) return 0;
  return smoothstep(1 - distanceOf(here) / distanceOf(goal), 0, DRAWN_IN_AT);
}

export function towardsTheTornado({ storm, tornado }: Seen, goal: Pose): Point {
  const [x, z] = tornado.foot;
  return minus([x, headHeightM(storm.baseM) / 2, z], goal.target);
}
