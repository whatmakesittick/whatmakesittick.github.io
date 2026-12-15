import type { Steps } from '@core/scene/pacing';
import { boosterTime, shipTime } from '../../../model/phases';
import { applyVehiclePose } from '../../pose';
import { namedGroup } from '../context';
import type { PartContext, SceneUnit } from '../context';
import type { VehicleBody } from './bay';
import { buildBooster } from './booster';
import { buildShip } from './ship';
import { steelMaps } from './steel';

export function* buildVehicles(context: PartContext): Steps<SceneUnit> {
  const maps = steelMaps(context);
  yield;
  const booster = yield* buildBooster(context, maps);
  yield;
  const ship = yield* buildShip(context, maps);
  const root = namedGroup('vehicles', booster.root, ship.root);
  let active: VehicleBody | null = null;
  return {
    root,
    anchors: new Map([...booster.anchors, ...ship.anchors]),
    setState({ phase, run: { vehicle } }) {
      const isBooster = vehicle.id === 'booster';
      const body = isBooster ? booster : ship;
      (isBooster ? ship : booster).root.visible = false;
      applyVehiclePose(body.root, vehicle);
      body.set(vehicle, isBooster ? boosterTime(phase) : shipTime(phase));
      active = vehicle.visible ? body : null;
    },
    update: (_delta, view) => view.playing && (active?.lit() ?? false),
  };
}
