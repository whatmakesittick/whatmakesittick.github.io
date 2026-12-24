import type { Material, Mesh } from 'three';
import { Group, Object3D, Vector3 } from 'three';
import { seededRandom } from '@core/random';
import type { AssemblyState, PartId } from '../../../ids';
import { SIDES, sideSign } from '../../../model/layout';
import type { Side } from '../../../model/layout';
import type { ScenePoint } from '../../../model/frame';
import { EXCHANGERS } from '../../../model/site';
import { finishMaterial } from '../../finishes';
import { Bin } from '../../geometry/bin';
import type { PartContext } from '../context';
import type { DetailBuilder } from '../detail';
import { meshOfBin } from '../fittings';
import { ROW_Y } from '../cut';
import { SPILL_FLAG, lampLevel } from '../space';
import { ammoniaRoutes, lowestBend } from './ammonia';
import { CabinBin, CabinPen } from './cabinBin';
import { OPEN_RACK_RUNS_ABOVE, cabinMaterial } from './cabinMaterial';
import type { CabinUniforms } from './cabinMaterial';
import { CABIN_IDS, cabinOf } from './cabins';
import { buildCoolant } from './coolant';
import { buildExchanger } from './exchanger';
import { hoses } from './hoses';
import { buildLayers, buildLining } from './layers';
import { coldPlate, fanMeshes, keyRack, waterPipes, waterPump } from './openRack';
import { coupling, flange, pipe } from './pipes';
import { NEIGHBOUR_RACK_LINES, PIPE, THROUGH_WALL, WALL_PORTS, inHarmony } from './places';
import { buildRoom } from './rooms';
import { GEAR } from './tones';

const LAMPS = 0.84;
const FAN_TURN_PER_METRE = 3.4;
const SEED = 77;
const LAGGING = 0.045;
const WALL_INNER_X = 6.62;
const LOOP_LABEL = { farFrom: 40, truss: [0.1, 2.75, 8.6] } as const;

function anchor(place: ScenePoint): Object3D {
  const object = new Object3D();
  object.position.set(...place);
  return object;
}

function placesOf(place: (side: Side) => ScenePoint): Readonly<Record<Side, Vector3>> {
  return { port: new Vector3(...place('port')), starboard: new Vector3(...place('starboard')) };
}

function outsidePipes(context: PartContext, parent: Group): void {
  const ahead = new Vector3(1, 0, 0);
  for (const side of SIDES) {
    const bin = new Bin();
    buildExchanger(bin, side);
    for (const end of ['cold', 'warm'] as const) {
      const route = THROUGH_WALL[side][end];
      pipe(bin, GEAR.tube, route, PIPE.water, PIPE.bend);
      const [, y, z] = WALL_PORTS[side][end];
      const radius = Math.hypot(y - ROW_Y, z);
      flange(bin, [6.1 + ((radius - 1.39) / 0.85) * 0.42, y, z], ahead, PIPE.water);
      flange(bin, [WALL_INNER_X, y, z], ahead, PIPE.water);
      coupling(bin, WALL_PORTS[side][end], ahead, PIPE.water);
    }
    meshOfBin(
      context,
      bin,
      finishMaterial(
        context,
        side === 'port' ? 'exchangerB' : 'exchangerA',
        'hardware',
        undefined,
        [SPILL_FLAG],
      ),
      `exchanger-${side}`,
      parent,
    );
    const lines = new Bin();
    const { supply, back } = ammoniaRoutes(side);
    for (const route of [supply, back]) pipe(lines, GEAR.lagging, route, LAGGING * 0.62, 0.25, 8);
    meshOfBin(
      context,
      lines,
      finishMaterial(context, side === 'port' ? 'loopB' : 'loopA', 'hardware', undefined, [
        SPILL_FLAG,
      ]),
      `ammonia-${side}`,
      parent,
    );
  }
}

export const buildInside: DetailBuilder = function* buildInside(context, state) {
  const root = new Group();
  const opened = new Group();
  root.add(opened);
  const lights: CabinUniforms = { uLamps: { value: LAMPS }, uEquipment: { value: 1 } };
  const rooms = new CabinBin();
  for (const cabin of CABIN_IDS.map(cabinOf)) {
    const pen = new CabinPen(rooms, cabin.frame, cabin.across);
    buildLayers(pen, cabin);
    buildLining(pen, cabin);
    yield;
    buildRoom(pen, cabin);
    yield;
  }
  rooms.mesh(context, cabinMaterial(context, 'modules', lights), 'cabins', opened);
  yield;

  const random = seededRandom(SEED);
  const harmony = cabinOf('harmony').frame;
  const toRoom = ([x, y, z]: ScenePoint): ScenePoint => [x, y - ROW_Y, z];
  const part = (group: PartId, fill: (pen: CabinPen) => void): Mesh => {
    const bin = new CabinBin();
    fill(new CabinPen(bin, harmony, false));
    return bin.mesh(context, cabinMaterial(context, group, lights), group, opened);
  };
  const rack = part('rack', (pen) => keyRack(pen.on(OPEN_RACK_RUNS_ABOVE), random));
  const fans = fanMeshes(context, rack.material as Material);
  opened.add(...fans);
  yield;
  part('coldPlate', (pen) => coldPlate(pen.on(OPEN_RACK_RUNS_ABOVE)));
  part('waterLoop', (pen) => {
    waterPump(pen.on(OPEN_RACK_RUNS_ABOVE), toRoom);
    hoses(pen.on(OPEN_RACK_RUNS_ABOVE));
    waterPipes(pen, Object.values(NEIGHBOUR_RACK_LINES), toRoom);
  });
  yield;
  outsidePipes(context, root);
  yield;
  const coolant = yield* buildCoolant(context);
  root.add(coolant.root);

  const overTruss = placesOf((side) => {
    const [x, y, z] = LOOP_LABEL.truss;
    return [x, y, sideSign(side) * z];
  });
  const belowExchanger = placesOf(lowestBend);
  const loopLabels = { port: new Object3D(), starboard: new Object3D() };
  const indoors = new Map<PartId, Object3D>([
    ['rack', anchor(inHarmony(7.5, 0.98, -1.2))],
    ['coldPlate', anchor(inHarmony(8.12, -0.1, -1.84))],
    ['waterLoop', anchor(inHarmony(8.5, 1.14, -1.36))],
  ]);
  const labels = new Map<PartId, Object3D>([
    ...indoors,
    ['loopA', loopLabels.starboard],
    ['loopB', loopLabels.port],
    ['exchangerB', anchor(EXCHANGERS.port.centre)],
    ['exchangerA', anchor(EXCHANGERS.starboard.centre)],
  ]);
  opened.add(...indoors.values());
  root.add(...[...labels.values()].filter(({ parent }) => !parent));

  const setState = (next: AssemblyState): void => {
    lights.uEquipment.value = next.run.loops.equipment;
    lights.uLamps.value = LAMPS * lampLevel(next.run.orbit);
    coolant.setState(next);
    fans.forEach((fan) =>
      fan.rotation.set(0, next.run.loops.rackWater.travel * FAN_TURN_PER_METRE, 0),
    );
  };
  setState(state);
  return {
    root,
    labels,
    setState,
    update(deltaSeconds, { metresToTarget }) {
      opened.visible = context.space.uCut.value > 0;
      const far = metresToTarget > LOOP_LABEL.farFrom;
      for (const side of SIDES) {
        loopLabels[side].position.copy(far ? overTruss[side] : belowExchanger[side]);
        loopLabels[side].visible = !far || coolant.root.visible;
      }
      return coolant.update(deltaSeconds);
    },
    dispose() {
      root.removeFromParent();
    },
  };
};
