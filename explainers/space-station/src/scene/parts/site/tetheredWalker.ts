import { Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '@core/math';
import type { Point3 } from '../../geometry/repair/solids';
import { BAY } from '../repair/bay/places';
import { BODY, LEFT, RIGHT, bothSides, leanedIn, pair, withinReach } from '../repair/suit/figure';
import type { FigurePose, FootTarget, Side } from '../repair/suit/figure';
import { placeOf, shifted } from './frames';
import { gripAround, gripOn, handAt, mixGrips } from './grips';
import type { Grip } from './grips';
import {
  BOX_WAY_IN,
  BOX_SEATED,
  HAND_TIME,
  JUMPER_ORDER,
  LINE_ORDER,
  jumperBoxAt,
  lineEndAt,
  plugAtHand,
} from './lines';
import { oldModuleAt, spareModuleAt } from './modules';
import { sway } from './moment';
import type { Moment, Performer } from './moment';
import { arrivingHands, facingTruss, mixStances, play } from './stances';
import { turnLeftTowards } from './tethers';
import type { GripPlan, Plan, Stance } from './stances';
import { BETWEEN_WALKS, WHEN, during, turnOf } from './when';
import type { Span } from './when';

const ELBOW: Point3 = [0.8, -1, -0.3];
const LEAN_LIMIT = 0.45;
const FOLLOW = 1;
const BOX_HOLD = { x: 0.29, rail: 0.062, reach: 0.5, height: 1.2 } as const;
const HOSE_HOLD = 0.19;
const RAIL = { x: 2.18, z: 0.2, spread: 0.13 } as const;
const LEG = { x: 0.17, ankle: 0.26, behind: -0.34 } as const;

function withBox({ repair }: Moment): Stance {
  const [x, y, z] = placeOf(jumperBoxAt(repair)).toArray();
  const { rail, reach, height } = BOX_HOLD;
  return { frame: facingTruss(x, y + rail + reach, z + height), lean: 0.14, twist: 0 };
}

const atHoses = (): Stance => ({ frame: facingTruss(1.32, 1.47, 1.16), lean: 0.12, twist: 0.12 });
const atPlugs = (): Stance => ({ frame: facingTruss(1.18, 1.45, 1.55), lean: 0.12, twist: 0.12 });
const watchingModule = ({ phase, repair }: Moment): Stance => {
  const frame = facingTruss(2.34, 1.36 + 0.03 * sway(phase, 2), 1.42, { bodyLeft: 0.55 });
  const module = phase < BETWEEN_WALKS ? oldModuleAt(repair) : spareModuleAt(repair);
  const follow = clamp(turnLeftTowards(frame, placeOf(module)), -FOLLOW, FOLLOW);
  return { frame, lean: 0.08, twist: 0.5 * follow + 0.05 * sway(phase, 6) };
};

const { firstWalk, secondWalk, cables, lines, jumpers, box } = WHEN;
const BOX_LEFT = during(box.on, BOX_SEATED - 0.06);
const lineOff = (index: number): Span => turnOf(lines.off, index, LINE_ORDER.length);
const lineOn = (index: number): Span => turnOf(lines.on, index, LINE_ORDER.length);
const jumperOn = (index: number): Span => turnOf(jumpers.on, index, JUMPER_ORDER.length);
const jumperOff = (index: number): Span => turnOf(jumpers.off, index, JUMPER_ORDER.length);

const STANCES: Plan<Stance> = [
  [firstWalk.come[0], BOX_LEFT, withBox],
  [during(lineOff(0), 0.55), lines.off[1] + 0.03, atHoses],
  [lines.off[1] + 0.8, firstWalk.leave[1], watchingModule],
  [secondWalk.come[0], cables.on[0] - 0.85, watchingModule],
  [cables.on[0] + 0.02, cables.on[1] - 0.02, atPlugs],
  [during(lineOn(0), 0.26), lines.on[1], atHoses],
  [box.off[0] + 0.32, secondWalk.leave[1], withBox],
];
const MOVE = mixStances(new Vector3(0, 0.16, 0));

function tetheredStanceAt(moment: Moment): Stance {
  const stance = play(STANCES, moment, MOVE);
  const { walkers, jumperBox } = moment.repair;
  if (walkers >= 1) return stance;
  const away = (1 - smoothstep(walkers)) * jumperBox;
  return { ...stance, frame: shifted(stance.frame, BOX_WAY_IN.clone().multiplyScalar(away)) };
}

const onLine =
  (line: number, side: Side) =>
  (moment: Moment): Grip => {
    const { at } = lineEndAt(moment.repair, line);
    const way = new Vector3(0, 1, 0).transformDirection(at);
    const bar = placeOf(at).addScaledVector(way, HOSE_HOLD);
    return gripAround('hose', bar, way, tetheredStanceAt(moment).frame, side);
  };

const onPlug = (moment: Moment): Grip => {
  const plug = plugAtHand(moment.repair);
  const way = new Vector3(0, 1, 0).transformDirection(plug);
  return gripAround('plug', placeOf(plug), way, tetheredStanceAt(moment).frame, LEFT);
};

const onBox =
  (side: Side) =>
  ({ repair }: Moment): Grip =>
    gripOn(
      'uprightBar',
      placeOf(jumperBoxAt(repair)).add(new Vector3(-side * BOX_HOLD.x, BOX_HOLD.rail, 0)),
      side,
    );

const onRail = (side: Side) => (): Grip =>
  gripOn(
    'uprightBar',
    new Vector3(RAIL.x, BAY.front + BOX_HOLD.rail, RAIL.z - side * RAIL.spread),
    side,
  );

const payingOutCables = ({ phase }: Moment): Grip =>
  gripOn('open', new Vector3(1.42, 0.98 + 0.03 * sway(phase * 2, 1), 0.52), RIGHT);

const HELD = { from: HAND_TIME.before * 0.96, to: 1 - HAND_TIME.after * 0.96 } as const;
const held = (turn: Span): Span => [during(turn, HELD.from), during(turn, HELD.to)];

const RIGHT_HAND: GripPlan = [
  [firstWalk.come[0], BOX_LEFT, onBox(RIGHT)],
  [held(lineOff(0))[0], held(jumperOn(0))[1], onLine(0, RIGHT)],
  [held(jumperOn(1))[0], lines.off[1], onLine(1, RIGHT)],
  [lines.off[1] + 0.75, firstWalk.leave[1], onRail(RIGHT)],
  [secondWalk.come[0], cables.on[0] - 0.8, onRail(RIGHT)],
  [cables.on[0] + 0.03, cables.on[1] - 0.15, payingOutCables],
  [held(jumperOff(0))[0], held(jumperOff(0))[1], onLine(1, RIGHT)],
  [held(jumperOff(1))[0], lines.on[1], onLine(0, RIGHT)],
  [box.off[0] + 0.3, secondWalk.leave[1], onBox(RIGHT)],
];
const LEFT_HAND: GripPlan = [
  [firstWalk.come[0], BOX_LEFT - 0.04, onBox(LEFT)],
  [...held(lineOff(1)), onLine(1, LEFT)],
  [...held(lineOff(2)), onLine(2, LEFT)],
  [...held(lineOff(3)), onLine(3, LEFT)],
  [lines.off[1] + 0.7, firstWalk.leave[1], onRail(LEFT)],
  [secondWalk.come[0], cables.on[0] - 0.8, onRail(LEFT)],
  [cables.on[0] + 0.04, cables.on[1] - 0.02, onPlug],
  [...held(lineOn(0)), onLine(3, LEFT)],
  [...held(lineOn(1)), onLine(2, LEFT)],
  [...held(lineOn(2)), onLine(1, LEFT)],
  [box.off[0] + 0.3, secondWalk.leave[1], onBox(LEFT)],
];
export const tetheredHands = pair(LEFT_HAND, RIGHT_HAND);

function trailing(phase: number): Readonly<Record<Side, FootTarget>> {
  return bothSides((side) => {
    const swing = sway(phase * 0.8, side * 2 + 4);
    const draw = sway(phase * 0.6, side + 1);
    return {
      ankle: [
        side * (LEG.x + 0.03 * draw),
        LEG.ankle + 0.05 * swing,
        LEG.behind + 0.09 * lerp(swing, draw, 0.5),
      ],
      toe: [side * 0.25, -0.75, 0.62 + 0.1 * swing],
      knee: [side * 0.35, 0.1, 1],
    };
  });
}

export function tetheredWalkerAt(moment: Moment): Performer {
  const { phase } = moment;
  const { frame, lean, twist } = tetheredStanceAt(moment);
  const [left, right] = arrivingHands(
    [play(tetheredHands[LEFT], moment, mixGrips), play(tetheredHands[RIGHT], moment, mixGrips)],
    frame,
    moment,
  );
  const pose: FigurePose = {
    waist: [0.014 * sway(phase, 3), BODY.waist + 0.012 * sway(phase, 9), 0],
    lean: lean + 0.03 * sway(phase, 1),
    twist: twist + 0.04 * sway(phase, 4),
    feet: trailing(phase),
    hands: pair(handAt(left, frame, LEFT, ELBOW), handAt(right, frame, RIGHT, ELBOW)),
  };
  return { frame, pose: withinReach(leanedIn(pose, LEAN_LIMIT, true)) };
}
