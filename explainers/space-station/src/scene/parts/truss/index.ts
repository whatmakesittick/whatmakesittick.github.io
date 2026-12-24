import { Group } from 'three';
import type { Material } from 'three';
import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import { SIDES, TRUSS, sideSign } from '../../../model/layout';
import type { Side } from '../../../model/layout';
import { finishMaterial } from '../../finishes';
import type { FinishKind } from '../../finishes';
import type { PartContext } from '../context';
import { meshOfBin } from '../fittings';
import type { Part } from '../fittings';
import { lampLit } from '../site/lamps';
import { NEAR_FLAG } from '../space';
import { alphaFrame, alphaRing } from './alphaJoint';
import { bins } from './bins';
import type { Bins } from './bins';
import { antennas, centreTent, lamps, particleDetector, railCar, tanks } from './fittingOut';
import { mainSection } from './mainSection';
import { pallet } from './pallet';
import { powerSection } from './powerSection';
import { POWER_SPACER_LENGTH, powerSpacer, spacer } from './spacers';

export interface TrussPart extends Part {
  readonly pumpBayStandIn: Group;
  readonly outboard: Readonly<Record<Side, Group>>;
}

function* finishBins(
  context: PartContext,
  b: Bins,
  name: string,
  group: Group,
  fine: Group[],
): Steps<void> {
  const lit = (kind: FinishKind): Material => {
    const material = finishMaterial(context, 'truss', kind, undefined, [NEAR_FLAG]);
    return context.software ? material : lampLit(material, context.space);
  };
  meshOfBin(context, b.metal, lit('hardware'), `${name}Metal`, group);
  yield;
  meshOfBin(context, b.cloth, lit('cloth'), `${name}Cloth`, group);
  yield;
  if (b.fine.vertexCount === 0) return;
  const layer = new Group();
  meshOfBin(context, b.fine, lit('hardware'), `${name}Fine`, layer);
  group.add(layer);
  fine.push(layer);
}

export function* buildTruss(context: PartContext): Steps<TrussPart> {
  const group = new Group();
  const fine: Group[] = [];
  const random = seededRandom(2026);
  const { software } = context;
  const inner = bins(!software);
  const bay = bins(!software);
  const centre = { from: -TRUSS.centre.to, to: TRUSS.centre.to };
  mainSection(inner, inner, 1, centre, random, software);
  yield;
  railCar(inner, bay, random);
  centreTent(inner, random);
  antennas(inner);
  lamps(inner);
  yield;
  const outboard = { port: new Group(), starboard: new Group() };
  for (const side of SIDES) {
    const sign = sideSign(side);
    const front = side === 'port' ? bay : inner;
    mainSection(inner, front, sign, TRUSS.main, random, software);
    yield;
    alphaFrame(inner, sign, random, software);
    alphaRing(inner, sign);
    tanks(inner, front, sign);
    pallet(inner, sign * 23.6, 1);
    pallet(inner, sign * 23.6, -1);
    yield;
    const outer = bins(!software);
    powerSection(outer, sign, TRUSS.innerPower.from, TRUSS.innerPower.to, random, software);
    yield;
    spacer(outer, sign, random);
    powerSection(
      outer,
      sign,
      TRUSS.outerPower.from + POWER_SPACER_LENGTH,
      TRUSS.outerPower.to,
      random,
      software,
    );
    powerSpacer(outer, sign, random);
    yield;
    yield* finishBins(context, outer, `truss-${side}`, outboard[side], fine);
    group.add(outboard[side]);
  }
  particleDetector(inner, 20.9);
  yield* finishBins(context, inner, 'truss', group, fine);
  const pumpBayStandIn = new Group();
  yield* finishBins(context, bay, 'bay', pumpBayStandIn, fine);
  group.add(pumpBayStandIn);
  return { group, fine, outboard, pumpBayStandIn };
}
