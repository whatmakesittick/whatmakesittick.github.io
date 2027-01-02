import type { Steps } from '@core/scene/pacing';
import { WindLadder } from './air/ladder';
import { AirRing } from './air/ring';
import { Whirl } from './air/whirl';
import { Homestead } from './homestead';
import { Radar } from './radar/radar';
import { buildRoadside } from './roadside/roadside';
import { RadarTruck } from './roadside/radarTruck';
import type { Thing, ThingContext } from './thing';

export type { Thing, ThingContext } from './thing';

const MAKERS: readonly ((context: ThingContext) => Thing)[] = [
  buildRoadside,
  (context) => new RadarTruck(context),
  (context) => new WindLadder(context),
  (context) => new AirRing(context),
  (context) => new Whirl(context),
  (context) => new Radar(context),
  (context) => new Homestead(context),
];

export function* buildThings(context: ThingContext): Steps<readonly Thing[]> {
  const things: Thing[] = [];
  for (const make of MAKERS) {
    things.push(make(context));
    yield;
  }
  return things;
}
