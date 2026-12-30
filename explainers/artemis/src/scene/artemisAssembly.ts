import type { Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState, PartId } from '../ids';
import type { Assembly, AssemblyResources } from './assembly';
import { Air } from './parts/air';
import { Backstage } from './parts/backstage';
import type { PartContext, SceneUnit } from './parts/context';
import { buildDome, skyMaps } from './parts/dome';
import { buildChutes } from './parts/chutes';
import { buildFitting } from './parts/fitting';
import { buildFlames } from './parts/flames';
import { buildGhosts } from './parts/ghosts';
import { buildHeat } from './parts/heat';
import { buildMap } from './parts/map';
import { buildPlume } from './parts/plume';
import { buildSkyAnchors } from './parts/skyAnchors';
import { buildSmoke } from './parts/smoke';
import { buildPad } from './parts/pad';
import { buildRocket } from './parts/rocket';
import { buildSea } from './parts/sea';
import { buildStars } from './parts/stars';
import { buildTrail } from './parts/trail';
import { buildSunlight } from './parts/sunlight';
import { regionBox } from './pose';
import { PAD_FOCUS } from '../model/scale';
import type { MaterialLibrary } from '@core/scene/materials';
import type { SceneGroup } from './parts/context';

const STILL_TIME = 3.7;
const LAP_S = 600;
const WAVES_KM = 1.5;
const MOONLESS_KM = 20;
const FIRE_KINDS = ['boosters', 'upper', 'orion', 'heat'] as const;

function isAlive({ fire, view, map, place, pose, chutes }: AssemblyState): boolean {
  if (map !== null || view === 'fitting') return true;
  if (FIRE_KINDS.some((kind) => fire[kind] > 0) || Math.max(...fire.engines) > 0) return true;
  const atSea = pose.focus !== PAD_FOCUS && place.heightKm < WAVES_KM;
  return atSea || chutes.drogues + chutes.mains > 0;
}

function needsMoon({ map, place }: AssemblyState): boolean {
  return map !== null || place.heightKm > MOONLESS_KM;
}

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
  root.add(dome.group);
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
  const map = buildMap(context);
  const ghosts = buildGhosts(context);
  const trail = buildTrail(context);
  const flames = buildFlames(context, rocket.axis);
  const labels = buildSkyAnchors(context, root);
  root.add(
    map.group,
    ghosts.group,
    trail.mesh,
    plume.light,
    smoke.mesh,
    stars.points,
    heat.group,
    sea.mesh,
    chutes.group,
  );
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
    map,
    ghosts,
    trail,
    flames,
    labels,
  ];
  const lively = !stillness && !software;
  const { uTime } = air.uniforms;
  uTime.value = STILL_TIME;
  let state = first;
  const takeState = (next: AssemblyState) => {
    state = next;
    air.setState(state);
    units.forEach((unit) => unit.setState(state));
    if (needsMoon(state)) maps.moon.fetch();
  };
  takeState(first);
  const backstage = new Backstage(root);
  return {
    root,
    sunLight,
    setState(next) {
      takeState(next);
      backstage.enterShown();
    },
    update(deltaSeconds) {
      let moving = maps.moon.isComing();
      units.forEach((unit) => {
        if (unit.update?.(deltaSeconds)) moving = true;
      });
      backstage.enterShown();
      if (!lively || !isAlive(state)) return moving;
      uTime.value = (uTime.value + deltaSeconds) % LAP_S;
      return true;
    },
    labelAnchors: () => context.anchors,
    region: (id) => regionBox(id, state.pose),
    warmUp(compile) {
      maps.moon.fetch();
      backstage.enterWhenIdle(compile);
    },
    dispose() {
      root.removeFromParent();
      backstage.close();
      sunLight.dispose();
      tracker.dispose();
    },
  };
}
