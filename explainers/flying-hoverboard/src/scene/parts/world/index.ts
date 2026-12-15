import { Group } from 'three';
import type { Texture, Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import { anchorAt } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import type { BuildContext } from '../context';
import { buildVisitorSite } from './centre';
import { gorgeEnvironment } from './environment';
import { siteFinishes } from './finishes';
import { buildTakeOffPad } from './pad';
import { createWorldTextures, paintWorldTextures } from './paint/textures';
import { buildLandingPlatform } from './platform';
import { buildRidges } from './ridges';
import { createRimUniforms } from './rim';
import { buildRocks } from './rocks';
import { worldMaterial } from './shading';
import { APRON, PLATFORM } from './site';
import { createSkyDome } from './sky';
import { buildTerrain, terrainMaterial } from './terrain';
import { buildTrees } from './trees';
import { createWater } from './water';
import type { WakeInput } from './water';

export type { WakeInput } from './water';

export interface World {
  root: Group;
  anchors: Readonly<Record<'gorge' | 'takeOffPad' | 'landingPlatform', Object3D>>;
  setWake(wake: WakeInput): void;
  update(deltaSeconds: number): void;
  dispose(): void;
}

const ANCHORS = {
  gorge: [120, 30, -40],
  takeOffPad: [APRON.x[0] + 1.5, 0.05, APRON.z[1]],
  landingPlatform: [PLATFORM.x[0], 0.05, PLATFORM.z[1] - 1.5],
} as const;

export function skyEnvironment(context: Pick<BuildContext, 'tracker'>): Texture {
  return gorgeEnvironment(context.tracker);
}

export function* buildWorld(context: BuildContext): Steps<World> {
  const { materials } = context;
  const tracker = new ResourceTracker();
  const textures = createWorldTextures(tracker);
  const stopPainting = paintWorldTextures(textures, context.invalidate);
  const finishes = siteFinishes(textures, context.environment);
  const rim = createRimUniforms();
  const root = new Group();
  root.name = 'world';
  root.add(createSkyDome(materials, tracker));
  yield;
  const ground = terrainMaterial(materials, textures.terrain, context.environment);
  const terrain = yield* buildTerrain(ground);
  tracker.track(terrain.geometry);
  const ridges = buildRidges(worldMaterial(materials, 'gorge', finishes.ridges));
  tracker.track(ridges.geometry);
  root.add(terrain, ridges);
  yield;
  const water = createWater(materials, tracker, textures, rim);
  root.add(water.mesh);
  yield;
  root.add(...buildTrees(worldMaterial(materials, 'gorge', finishes.trees), tracker));
  yield;
  root.add(
    buildRocks(terrainMaterial(materials, textures.terrain, context.environment, true), tracker),
  );
  yield;
  root.add(buildTakeOffPad(materials, tracker, finishes, rim));
  yield;
  root.add(buildLandingPlatform(materials, tracker, finishes, rim));
  yield;
  root.add(buildVisitorSite(materials, tracker, finishes));
  const anchors = {
    gorge: anchorAt(root, ...ANCHORS.gorge),
    takeOffPad: anchorAt(root, ...ANCHORS.takeOffPad),
    landingPlatform: anchorAt(root, ...ANCHORS.landingPlatform),
  };
  return {
    root,
    anchors,
    setWake: water.setWake,
    update: water.advance,
    dispose() {
      stopPainting();
      tracker.dispose();
      root.removeFromParent();
    },
  };
}
