import type { Mesh, Object3D } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import { compileHidden } from '@core/scene/warmUp';
import { VENT_IDS } from '../ids';
import type { AssemblyState, PartId, VentId } from '../ids';
import {
  RIM,
  CRATER,
  FIRST_BUBBLES_M,
  FRAGMENTATION_M,
  MAIN,
  UEKAHUNA,
  UPPER,
  VENTS,
  pipePoint,
  toUnits,
} from '../model';
import type { Assembly, AssemblyResources } from './assembly';
import { coarseGround } from './geometry/summitGround';
import { SUMMIT_SMALL } from './geometry/summitSmall';
import { noiseVolume } from './geometry/noiseVolume';
import { Air } from './parts/air';
import { buildCloseUp } from './parts/closeUp';
import { named } from './parts/context';
import type { PartContext, Quality, SceneGroup, SceneUnit } from './parts/context';
import { buildFountain } from './parts/fountain';
import { Gallery } from './parts/gallery';
import { buildGround } from './parts/ground';
import { buildFallout, buildSwelling } from './parts/marks';
import { Pace, inSteps } from '@core/scene/pace';
import { buildPlume } from './parts/plume';
import { Riders } from './parts/riders';
import { buildRock } from './parts/rock';
import { buildRuler } from './parts/ruler';
import { buildRush } from './parts/rush';
import { buildSky } from './parts/sky';
import { Terrain } from './parts/terrain';
import { PipeAnchor, conduitLabelM, regionBox } from './pose';

const STILL_TIME = 100;
const LABEL_SHARE = 0.7;
const THIRD = {
  at: [0.34, 0, -0.9],
  share: 0.12,
  width: 0.42,
  height: 0.12,
  seed: 5,
} as const;
const PARTS: Readonly<Record<VentId, readonly [vent: PartId, fountain: PartId]>> = {
  south: ['southVent', 'southFountain'],
  north: ['northVent', 'northFountain'],
};

function qualityOf({ software, small }: AssemblyResources): Quality {
  if (software) return 'software';
  return small ? 'small' : 'full';
}

function moves({ vents, column, froth, piece, rising }: AssemblyState): boolean {
  const burns = VENT_IDS.some((vent) => {
    const { fountainM, domeM, spill, flame } = vents[vent];
    return fountainM + domeM + spill + flame > 0;
  });
  return burns || column !== null || froth !== null || piece !== null || rising > 0;
}

function breathes({ look, show, plume }: AssemblyState): boolean {
  return look === 'cut' || (show.cloud && plume.strength > 0);
}

export function* composeVolcano(
  resources: AssemblyResources,
  first: AssemblyState,
): Steps<Assembly> {
  const { materials, stillness } = resources;
  const tracker = new ResourceTracker();
  const air = new Air(stillness);
  const anchors = new Map<PartId, Object3D>();
  const noise = tracker.track(yield* noiseVolume(resources.software));
  const gallery = new Gallery(tracker, stillness, resources.software);
  const context: PartContext = {
    materials: materials as MaterialLibrary<SceneGroup>,
    tracker,
    quality: qualityOf(resources),
    stillness,
    air,
    anchors,
    shared: { ...air.uniforms, ...gallery.uniforms, uNoise: { value: noise } },
  };
  yield;
  const terrain = new Terrain(context, coarseGround(SUMMIT_SMALL));
  const riders = new Riders(air, terrain);
  yield;
  const root = namedGroup('volcano');
  const summit = namedGroup('summit', root);
  const underground = namedGroup('underground', root);
  const ground = yield* buildGround(context, terrain);
  yield;
  const sky = buildSky(context);
  const rock = buildRock(context);
  const land = ground.root.children[0] as Mesh;
  land.onBeforeRender = (renderer) => terrain.draw(renderer);
  yield;
  const fountains = VENT_IDS.map((vent, index) => {
    const [ventPart, fountainPart] = PARTS[vent];
    const fountain = buildFountain(context, fountainPart, {
      at: VENTS[vent],
      seed: [3, 8][index],
      width: [1, 0.94][index],
      spout: RIM.spouts[vent],
      lean: (
        [
          [-0.02, 0.02],
          [-0.03, 0.05],
        ] as const
      )[index],
    });
    riders.lift(fountain.root);
    summit.add(fountain.root);
    riders.lift(named(context, ventPart, summit, VENTS[vent]));
    const label = named(context, fountainPart, fountain.root.children[0]);
    return { vent, fountain, label };
  });
  yield;
  const third = buildFountain(context, 'northFountain', THIRD);
  riders.stand(third.root);
  summit.add(third.root);
  yield;
  const plume = buildPlume(context);
  yield;
  const pipe = new PipeAnchor(first.froth?.depthM ?? 0, stillness);
  const closeUp = buildCloseUp(context, pipe);
  const fallout = buildFallout(context, riders);
  const swelling = buildSwelling(context, riders);
  const ruler = buildRuler(context, fountains[0].label);
  const rush = buildRush(context);
  yield;
  riders.lift(named(context, 'crater', summit, [CRATER.x + 5, CRATER.floorY, CRATER.z - 3]));
  riders.lift(named(context, 'uekahuna', summit, UEKAHUNA));
  named(context, 'upperReservoir', underground, [UPPER.center[0], UPPER.center[1], 0]);
  named(context, 'mainReservoir', underground, [MAIN.center[0], MAIN.center[1], 0]);
  named(context, 'mantle', underground, [16.5, -52, 0]);
  named(context, 'lavaFill', underground, [CRATER.x - 5, CRATER.floorY - 1.4, 0]);
  const changes = [
    named(context, 'firstBubbles', underground, pipePoint(FIRST_BUBBLES_M)),
    named(context, 'fragmentation', underground, pipePoint(FRAGMENTATION_M)),
  ];
  const conduit = named(context, 'conduit', underground);
  root.add(
    sky,
    rock.mesh,
    ground.root,
    plume.mesh,
    pipe.object,
    fallout.root,
    swelling.root,
    ruler.mesh,
    rush.mesh,
  );
  const units: readonly SceneUnit[] = [air, ground, rock, plume, closeUp, fallout, swelling, ruler];
  air.uniforms.uTime.value = STILL_TIME;
  const { film } = resources;
  const { cloud } = plume;
  const pace = new Pace(inSteps([film, cloud, cloud, film]));
  let state = first;
  const takeState = (next: AssemblyState): void => {
    state = next;
    units.forEach((unit) => unit.setState(next));
    underground.visible = next.look === 'cut';
    changes.forEach((change) => (change.visible = next.rising > 0));
    fountains.forEach(({ vent, fountain, label }) => {
      const reading = next.vents[vent];
      fountain.set(reading, next.column !== null || next.view === 'depths');
      label.position.set(0, toUnits(reading.fountainM) * LABEL_SHARE, 0);
    });
    third.set({ fountainM: next.vents.north.fountainM * THIRD.height, domeM: 0, flame: 0 });
    conduit.position.set(...pipePoint(conduitLabelM(next)));
    riders.place();
  };
  takeState(first);
  return {
    root,
    groundAt: (x, z) => terrain.groundAt(x, z),
    landAt: (x, z, inSeconds) => terrain.landAt(x, z, inSeconds),
    setState: takeState,
    update(deltaSeconds, _cameraDistance, playing) {
      if (!stillness) pace.watch(deltaSeconds);
      let moving = false;
      units.forEach((unit) => {
        if (unit.update?.(deltaSeconds)) moving = true;
      });
      if (terrain.update(deltaSeconds)) moving = true;
      if (gallery.update(deltaSeconds)) moving = true;
      if (moving) riders.place();
      if (stillness || !(moves(state) || (playing && breathes(state)))) return moving;
      units.forEach((unit) => unit.run?.(deltaSeconds));
      film.breathe(air.uniforms.uTime.value);
      return true;
    },
    labelAnchors: () => anchors,
    covers: () => [...closeUp.covers(), ...ruler.covers()],
    region: (id) => regionBox(id, pipe.object.position),
    chaseTarget: () => pipe.object,
    layGround(fine) {
      terrain.lay(fine);
      riders.place();
    },
    hang: (pictures, renderer) => gallery.hang(pictures, renderer),
    redraw(renderer) {
      terrain.forget();
      gallery.print(renderer);
    },
    rush: rush.show,
    warmUp(compile) {
      compileHidden(root, compile);
      plume.cloud.warmUp();
    },
    dispose() {
      root.removeFromParent();
      tracker.dispose();
    },
  };
}
