import type { BufferGeometry } from 'three';
import type { Steps } from '@core/scene/pacing';
import { Anchors } from './anchors';
import { WindLadder } from './air/ladder';
import { AirRing } from './air/ring';
import { House } from './house/house';
import { Radar } from './radar/radar';
import { RadarTruck } from './roadside/radarTruck';
import type { Thing, ThingContext } from './thing';
import { Trees } from './yard/trees';
import { Yard } from './yard/yard';

export interface Things {
  readonly list: readonly Thing[];
  readonly anchors: Anchors;
}

export function* buildThings(context: ThingContext, land: BufferGeometry): Steps<Things> {
  const anchors = new Anchors(context);
  const list: Thing[] = [anchors, new WindLadder(context), new AirRing(context)];
  yield;
  list.push(new Radar({ ...context, land }));
  yield;
  list.push(new RadarTruck(context));
  yield;
  list.push(new Yard(context));
  yield;
  list.push(new Trees(context));
  yield;
  list.push(new House(context));
  return { list, anchors };
}
