import { Group } from 'three';
import type { Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import type { PartId } from '../../ids';
import { PART_IDS } from '../../ids';
import { buildAirLoop } from './airLoop';
import { billowTexture } from './billows';
import { buildClouds } from './clouds';
import type { PartContext } from './context';
import { buildSchool } from './fish';
import { buildFloats } from './floats';
import { buildFrontEdge } from './frontEdge';
import { buildArgo, buildBuoys, buildSatellite } from './kit';
import { buildLand } from './land';
import { createLightning } from './lightning';
import { buildRain } from './rain';
import { rippleTexture } from './ripples';
import { buildRisingWater } from './rising';
import { buildRoom } from './room';
import { buildSeaSurface } from './seaSurface';
import { buildThermometer } from './thermometer';
import { buildWaterFaces } from './waterFaces';
import { buildWaveGlow } from './waveGlow';
import { buildWind } from './wind';

type Homes = Readonly<Record<'ocean' | 'land' | 'sky' | 'root', Group>>;

const SKY_PARTS: readonly PartId[] = [
  'stormClouds',
  'airLoop',
  'tradeWind',
  'windBurst',
  'satellite',
];

function homeOf(id: PartId, { ocean, sky, root }: Homes): Group {
  if (id === 'wholeOcean') return root;
  return SKY_PARTS.includes(id) ? sky : ocean;
}

function* instruments(context: PartContext) {
  const kelvin = buildWaveGlow(context, 'kelvinWave');
  const rossby = buildWaveGlow(context, 'rossbyWave');
  const floats = buildFloats(context);
  yield;
  const rising = buildRisingWater(context);
  const school = buildSchool(context);
  const thermometer = buildThermometer(context);
  yield;
  const buoys = buildBuoys(context);
  const argo = buildArgo(context);
  const satellite = buildSatellite(context);
  return { kelvin, rossby, floats, rising, school, thermometer, buoys, argo, satellite };
}

function* weather(context: PartContext) {
  const billows = context.tracker.track(yield* billowTexture());
  const clouds = yield* buildClouds(context, billows);
  yield;
  const rain = buildRain(context);
  const trades = buildWind(context, 'tradeWind');
  const burst = buildWind(context, 'windBurst');
  const loop = buildAirLoop(context);
  return { clouds, rain, trades, burst, loop, lightning: createLightning(clouds.flash) };
}

type Returned<T> = T extends Generator<unknown, infer Value> ? Value : never;

export interface Parts {
  readonly homes: Homes;
  readonly groups: ReadonlyMap<PartId, Object3D>;
  readonly air: Returned<ReturnType<typeof weather>>;
  readonly gear: Returned<ReturnType<typeof instruments>>;
  readonly edge: ReturnType<typeof buildFrontEdge>;
  readonly otherSea: Object3D;
}

export function* buildParts(context: PartContext): Steps<Parts> {
  const root = new Group();
  const homes: Homes = {
    root,
    ocean: namedGroup('ocean', root),
    land: namedGroup('land', root),
    sky: namedGroup('sky', root),
  };
  const land = yield* buildLand(context);
  yield;
  const faces = buildWaterFaces(context);
  const sea = buildSeaSurface(context, context.tracker.track(yield* rippleTexture()));
  yield;
  const air = yield* weather(context);
  yield;
  const gear = yield* instruments(context);
  yield;
  const edge = buildFrontEdge(context);
  const contents: Readonly<Partial<Record<PartId, readonly Object3D[]>>> = {
    warmLayer: [faces.warm],
    coldWater: [faces.cold],
    thermocline: [faces.line],
    seaSurface: [sea],
    tradeWind: [air.trades.root],
    windBurst: [air.burst.root],
    stormClouds: [air.clouds.mesh, air.rain.mesh],
    airLoop: [air.loop.mesh],
    kelvinWave: [gear.kelvin.mesh],
    rossbyWave: [gear.rossby.mesh],
    floats: [gear.floats.root],
    upwelling: [gear.rising.mesh],
    anchoveta: [gear.school.mesh],
    thermometer: [gear.thermometer],
    buoys: [gear.buoys.root],
    argo: [gear.argo.root],
    satellite: [gear.satellite.body],
    wholeOcean: [edge.mesh],
  };
  const groups = new Map<PartId, Object3D>([
    ['southAmerica', land.southAmerica],
    ['indonesia', land.indonesia],
    ['piura', land.piura],
  ]);
  PART_IDS.forEach((id) => {
    const inside = contents[id];
    if (!inside) return;
    const group = namedGroup(`${id}Part`, homeOf(id, homes));
    group.add(...inside);
    groups.set(id, group);
  });
  homes.ocean.add(gear.satellite.track);
  homes.land.add(...land.root.children);
  root.add(buildRoom(context));
  return { homes, groups, air, gear, edge, otherSea: land.otherSea };
}
