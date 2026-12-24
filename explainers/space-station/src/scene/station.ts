import { Group, Vector3 } from 'three';
import type { Camera, DirectionalLight, Object3D, WebGLRenderer } from 'three';
import type { Steps } from '@core/scene/pacing';
import { clamp } from '@core/math';
import type { ScenePoint } from '../model/frame';
import { BIG_RADIATOR } from '../model/layout';
import type { Side } from '../model/layout';
import type { PartContext } from './parts/context';
import { buildEarth } from './parts/earth';
import { buildModules } from './parts/modules';
import { buildRadiators } from './parts/radiators';
import { prepareQuilt } from './parts/moduleSkins';
import { prepareComputedSheets } from './parts/skins';
import { SUN_INTENSITY } from './parts/space';
import { createSunlight } from './parts/sunlight';
import { buildTruss } from './parts/truss';
import { buildWings } from './parts/wings';

export interface Station {
  readonly root: Group;
  readonly earth: Group;
  setAlpha(radians: number): void;
  setBeta(radians: number): void;
  setRadiatorAngle(side: Side, radians: number): void;
  setRadiatorGlow(side: Side, glow: number): void;
  setSun(direction: ScenePoint, sweep?: number): void;
  removeStandIns(): void;
  update(camera: Camera): void;
}

const FINE_DISTANCE = 95;
const CENTRE = new Vector3(0, -2, 0);

export function* buildStation(
  context: PartContext,
  sun: DirectionalLight,
  renderer: Pick<WebGLRenderer, 'shadowMap'>,
): Steps<Station> {
  yield* prepareComputedSheets(context);
  yield* prepareQuilt(context);
  const root = new Group();
  const truss = yield* buildTruss(context);
  root.add(truss.group);
  yield;
  const { wings } = buildWings(context, truss.outboard);
  yield;
  const radiators = new Group();
  root.add(radiators);
  const { packs } = buildRadiators(context, radiators, truss.outboard);
  yield;

  const modules = yield* buildModules(context);
  root.add(modules.group);
  yield;
  const earth = yield* buildEarth(context);
  yield;

  const fine: Object3D[] = [...truss.fine, ...modules.fine];
  const { space } = context;
  renderer.shadowMap.enabled = true;
  sun.color.set('#ffffff');
  sun.intensity = SUN_INTENSITY;
  const sunlight = createSunlight(context, sun, root);
  let moved = true;
  let showsFine = true;
  const refresh = (): void => {
    moved = true;
  };

  return {
    root,
    earth: earth.group,
    setAlpha(radians) {
      Object.values(truss.outboard).forEach((group) => {
        group.rotation.z = radians;
      });
      refresh();
    },
    setBeta(radians) {
      wings.forEach(({ pivot, sense }) => {
        pivot.rotation.x = sense * radians;
      });
      refresh();
    },
    setRadiatorAngle(side, radians) {
      packs[side].group.rotation.z = -clamp(radians, -BIG_RADIATOR.limit, BIG_RADIATOR.limit);
      refresh();
    },
    setRadiatorGlow(side, glow) {
      packs[side].glow.value = glow;
    },
    setSun(direction, sweep = 0) {
      space.uSun.value.set(...direction).normalize();
      space.uSweep.value = sweep;
      refresh();
    },
    removeStandIns() {
      truss.pumpBayStandIn.removeFromParent();
      modules.armStandIn.removeFromParent();
      refresh();
    },
    update(camera) {
      if (moved) sunlight.aim(space.uSun.value);
      moved = false;
      sunlight.follow(camera);
      const near = camera.position.distanceTo(CENTRE) < FINE_DISTANCE;
      if (near === showsFine) return;
      showsFine = near;
      fine.forEach((layer) => {
        layer.visible = near;
      });
      context.refreshShadows();
    },
  };
}
