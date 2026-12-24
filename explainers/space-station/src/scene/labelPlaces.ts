import { Group, Object3D } from 'three';
import { toRadians } from '@core/math';
import type { AssemblyState, CameraView, PartId } from '../ids';
import { BIG_RADIATOR, MODULES, PUMP_PLACE, SIDES, TRUSS, WING, sideSign, toScene } from '../model';
import type { ScenePoint, Side } from '../model';

type Places = ReadonlyMap<PartId, Object3D>;

const SOLAR_WING_REACH = 5;
const PANEL_REACH = BIG_RADIATOR.root + BIG_RADIATOR.length / 2;
const ON_TOP = 0.3;
const PAST_THE_JOIN = 1;
const [HINGE_X, HINGE_Y] = toScene(BIG_RADIATOR.axis);
const [ZVEZDA_X, ZVEZDA_Y] = toScene(MODULES.zvezda.from);
const [PUMP_X, , PUMP_Z] = PUMP_PLACE.centre;

const TOP_OF_ZVEZDA: ScenePoint = [
  ZVEZDA_X - PAST_THE_JOIN,
  ZVEZDA_Y + MODULES.zvezda.diameter / 2,
  0,
];
const ABOVE_THE_RACKS = 1.1;
const [CROSS_X, CROSS_Y, COLUMBUS_INNER_Z] = toScene(MODULES.columbus.from);
const [, , COLUMBUS_OUTER_Z] = toScene(MODULES.columbus.to);
const OPEN_COLUMBUS: ScenePoint = [
  CROSS_X,
  CROSS_Y + ABOVE_THE_RACKS,
  (COLUMBUS_INNER_Z + COLUMBUS_OUTER_Z) / 2,
];
const TRUSS_TOP = TRUSS.halfHeight + ON_TOP;
const TRUSS_ABOVE_PUMP: ScenePoint = [PUMP_X, TRUSS_TOP, PUMP_Z];

function trussAbovePack(side: Side): ScenePoint {
  return [0, TRUSS_TOP, sideSign(side) * BIG_RADIATOR.packY];
}

function placed(place: ScenePoint = [0, 0, 0]): Object3D {
  const object = new Object3D();
  object.position.set(...place);
  return object;
}

export class LabelPlaces {
  readonly root = new Group();
  private readonly solarWing = placed();
  private readonly panels = { port: placed(), starboard: placed() };
  private readonly turning: Places = new Map([
    ['radiatorsA', this.panels.starboard],
    ['radiatorsB', this.panels.port],
  ]);
  private readonly fromAfar: Places = new Map([
    ['solarWings', this.solarWing],
    ['modules', placed(TOP_OF_ZVEZDA)],
    ['pumpModule', placed(TRUSS_ABOVE_PUMP)],
  ]);
  private readonly fromAbove: Places = new Map([
    ['loopA', placed(trussAbovePack('starboard'))],
    ['loopB', placed(trussAbovePack('port'))],
    ['modules', placed(OPEN_COLUMBUS)],
  ]);
  private readonly ownPlaces: Readonly<Partial<Record<CameraView, Places>>> = {
    station: this.fromAfar,
    loops: this.fromAbove,
  };

  constructor() {
    this.root.add(...this.turning.values(), ...this.fromAfar.values(), ...this.fromAbove.values());
  }

  setState({ run }: AssemblyState): void {
    const alpha = toRadians(run.orbit.alpha);
    this.solarWing.position.set(
      -Math.sin(alpha) * SOLAR_WING_REACH,
      Math.cos(alpha) * SOLAR_WING_REACH,
      sideSign('starboard') * WING.innerY,
    );
    SIDES.forEach((side) => {
      const joint = toRadians(run.wings[side].joint);
      this.panels[side].position.set(
        HINGE_X - Math.cos(joint) * PANEL_REACH,
        HINGE_Y + Math.sin(joint) * PANEL_REACH,
        sideSign(side) * BIG_RADIATOR.packY,
      );
    });
  }

  over(parts: Places, view: CameraView): Places {
    return new Map([...parts, ...this.turning, ...(this.ownPlaces[view] ?? [])]);
  }
}
