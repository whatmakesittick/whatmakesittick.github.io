import type { Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import { compileHidden } from '@core/scene/warmUp';
import type { AssemblyState, PartId } from '../ids';
import type { Assembly, AssemblyResources } from './assembly';
import { Air } from './parts/air';
import type { PartContext, SceneUnit } from './parts/context';
import { buildDome, skyMaps } from './parts/dome';
import { buildChutes } from './parts/chutes';
import { buildFitting } from './parts/fitting';
import { buildHeat } from './parts/heat';
import { buildPlume } from './parts/plume';
import { buildSmoke } from './parts/smoke';
import { buildPad } from './parts/pad';
import { buildRocket } from './parts/rocket';
import { buildSea } from './parts/sea';
import { buildStars } from './parts/stars';
import { buildSunlight } from './parts/sunlight';
import { regionBox } from './pose';
import type { MaterialLibrary } from '@core/scene/materials';
import type { SceneGroup } from './parts/context';

export function* composeArtemis(
  { materials, textures, software, stillness, earth, moon }: AssemblyResources,
  first: AssemblyState,
): Steps<Assembly> {
  const tracker = new ResourceTracker();
  const air = new Air();
  const context: PartContext = {
    materials: materials as MaterialLibrary<SceneGroup>,
    textures,
    tracker,
    software,
    stillness,
    air,
    anchors: new Map<PartId, Object3D>(),
  };
  const root = namedGroup('artemis');
  const maps = yield* skyMaps(context, earth, moon);
  yield;
  const dome = buildDome(context, maps);
  root.add(dome.mesh);
  const rocket = yield* buildRocket(context);
  root.add(rocket.group);
  const pad = yield* buildPad(context);
  root.add(pad.group);
  yield;
  const fitting = buildFitting(context);
  root.add(fitting.group);
  yield;
  const plume = buildPlume(context, rocket.axis);
  const smoke = buildSmoke(context, plume.glow);
  const stars = buildStars(context);
  const heat = buildHeat(context);
  const sea = buildSea(context);
  const chutes = buildChutes(context);
  root.add(plume.light, smoke.mesh, stars.points, heat.group, sea.mesh, chutes.group);
  yield;
  const sun = buildSunlight(air);
  const sunLight = sun.light;
  root.add(sunLight, sunLight.target);
  const units: SceneUnit[] = [
    sun,
    dome,
    rocket,
    pad,
    fitting,
    plume,
    smoke,
    stars,
    heat,
    sea,
    chutes,
  ];
  let state = first;
  let waiting = true;
  void maps.moonArrives.then(() => {
    waiting = false;
  });
  const setState = (next: AssemblyState) => {
    state = next;
    air.setState(state);
    units.forEach((unit) => unit.setState(state));
  };
  setState(first);
  return {
    root,
    sunLight,
    setState,
    update(deltaSeconds) {
      let moving = waiting;
      units.forEach((unit) => {
        if (unit.update?.(deltaSeconds)) moving = true;
      });
      return moving;
    },
    labelAnchors: () => context.anchors,
    region: (id) => regionBox(id, state.pose),
    warmUp: (compile) => compileHidden(root, compile),
    dispose() {
      root.removeFromParent();
      sunLight.dispose();
      tracker.dispose();
    },
  };
}
