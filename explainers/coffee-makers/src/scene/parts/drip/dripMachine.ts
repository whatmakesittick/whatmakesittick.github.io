import { CatmullRomCurve3, CylinderGeometry, Group, Vector3 } from 'three';
import type { BufferGeometry, CurvePath, MeshStandardMaterial, Object3D } from 'three';
import { toRadians } from '@core/math';
import { box } from '@core/scene/geometry/box';
import type { Steps } from '@core/scene/pacing';
import { anchorAt } from '@core/scene/parts';
import { DRIP_PART_IDS } from '../../../ids';
import type { AssemblyState, PartId } from '../../../ids';
import { DRIP_GEOMETRY, MACHINE_ORIGINS, PART_POSITIONS } from '../../../model/layout';
import { DRIP_FINAL_ML, DRIP_RECIPE } from '../../../model/recipes';
import { levelAtVolume, levelTable } from '../../geometry/levels';
import { mergeGeometries } from '../../geometry/merge';
import { halfSolid, revolve } from '../../geometry/revolve';
import type { Profile, RevolveOptions } from '../../geometry/revolve';
import { bentPath, halfStream, pipeShell, rod } from '../../geometry/sweep';
import { effectClock } from '../effects/clock';
import { Grounds } from '../grounds';
import { Liquid } from '../liquid';
import type { LiquidKind } from '../liquid';
import { StaticParts, partMaterial } from '../context';
import type { MachineBuild, PartContext } from '../context';
import { DripEffects } from './dripEffects';
import { HEATER_LENGTH, HEATER_VISIBLE, heaterFrames } from './heaterPath';
import {
  BASKET,
  BASKET_HOLDER,
  BASKET_X,
  BED_TOP_Y,
  CARAFE_COFFEE,
  CARAFE_COLLAR,
  CARAFE_GLASS,
  CARAFE_LID,
  CARAFE_WALL,
  DRIP_STOP,
  FEET,
  GROUNDS_BED,
  HANDLE,
  HEATER_BORE,
  HEATER_ELEMENT,
  HEATER_SECTION,
  HEATER_WATER,
  HOSE,
  HOT_PLATE,
  HOUSING,
  INLET_HOSE,
  LID,
  MARK,
  PANE_DEPTH,
  PAPER,
  PLATE_RIB,
  PLATE_RIM,
  PLEATS,
  POOL,
  RISER,
  RISER_LINK,
  RISER_PATH,
  ROUND_SIDES,
  SHELF,
  SHOWERHEAD,
  SMALL_SIDES,
  STREAM,
  SWITCH,
  TANK,
  THERMOSTAT_CUP,
  THERMOSTAT_DISC,
  THERMOSTAT_X,
  TRIM,
  VALVE_BODY,
  VALVE_NIPPLE,
  VALVE_PIPE,
  VALVE_WATER,
  VALVE_X,
  WINDOW,
} from './profiles';
import { hollowSlab } from './slab';
import type { Outline } from './slab';
import { sweepSection, tube } from './sweeps';

const ROUND: RevolveOptions = { sides: ROUND_SIDES };
const RING: RevolveOptions = { sides: ROUND_SIDES, closed: true };
const SMALL: RevolveOptions = { sides: SMALL_SIDES };
const HEATER_STEPS = 64;
const PIPE_SEGMENTS = 120;
const LINK_BEND = 0.008;
const PLATE_GLOW = 0.22;
const ELEMENT_GLOW = 0.6;
const NO_LEVEL = -1;
const STREAM_FLOW_RATE = -20;
const ML_PER_CUBIC_METRE = 1e6;

const { reservoir, carafe } = DRIP_GEOMETRY;
const RESERVOIR_AREA = (reservoir.x[1] - reservoir.x[0]) * (reservoir.z[1] - reservoir.z[0]);
const RESERVOIR_RISE = DRIP_RECIPE.waterG / ML_PER_CUBIC_METRE / RESERVOIR_AREA;
const CARAFE_FLOOR_Y = CARAFE_COFFEE[0][1];

function revolveAt(profile: Profile, x: number, options: RevolveOptions): BufferGeometry {
  return revolve(profile, options).translate(x, 0, 0);
}

function boxOf(x: readonly number[], y: readonly number[], z: readonly number[]): BufferGeometry {
  return box({ minX: x[0], maxX: x[1], minY: y[0], maxY: y[1], minZ: z[0], maxZ: z[1] });
}

function bounds(outline: Outline, axis: 0 | 1, grow: number): [number, number] {
  const values = outline.map((corner) => corner[axis]);
  return [Math.min(...values) - grow, Math.max(...values) + grow];
}

function merged(...geometries: BufferGeometry[]): BufferGeometry {
  const result = mergeGeometries(geometries);
  geometries.forEach((geometry) => geometry.dispose());
  return result;
}

class DripMachine implements MachineBuild {
  readonly id = 'drip' as const;
  readonly root = new Group();
  readonly anchors = new Map<PartId, Object3D>();
  readonly hidden: Object3D[] = [];
  private readonly context: PartContext;
  private readonly riser: CurvePath<Vector3> = bentPath(RISER_PATH, RISER.bend);
  private readonly hose = new CatmullRomCurve3(INLET_HOSE.map((point) => new Vector3(...point)));
  private readonly carafeTable = levelTable(CARAFE_WALL, (radius) => Math.PI * radius * radius);
  private plate!: MeshStandardMaterial;
  private element!: MeshStandardMaterial;
  private coldWater!: Liquid;
  private heaterWater!: Liquid;
  private column!: Liquid;
  private pool!: Liquid;
  private coffee!: Liquid;
  private stream!: Liquid;
  private grounds!: Grounds;
  private effects!: DripEffects;
  private heat = 0;
  private closeUp = 1;

  constructor(context: PartContext) {
    this.context = context;
    this.root.name = 'drip';
    this.root.position.x = MACHINE_ORIGINS.drip;
  }

  *build(): Steps<MachineBuild> {
    this.addHousing();
    yield;
    this.addWaterPath();
    yield;
    this.addBrewParts();
    yield;
    this.addLiquids();
    this.effects = new DripEffects(this.context, this.root, this.riser);
    this.hidden.push(...this.effects.objects);
    DRIP_PART_IDS.forEach((part) =>
      this.anchors.set(part, anchorAt(this.root, ...PART_POSITIONS[part])),
    );
    return this;
  }

  setState(state: AssemblyState): void {
    const pose = state.drip;
    const seconds = effectClock(state.phase);
    const water = reservoir.y[0] + pose.reservoirWater * RESERVOIR_RISE;
    this.coldWater.setLevel(water);
    this.heaterWater.setTint(pose.waterTint);
    this.column.setLevel(water).setTint(pose.waterTint);
    this.grounds.setWet(pose.bedWet);
    const poolTop = BED_TOP_Y + DRIP_GEOMETRY.poolDepth * pose.basketPool;
    this.pool
      .setShown(pose.basketPool > 0)
      .setLevel(poolTop)
      .setTint(pose.waterTint);
    const coffee =
      pose.carafeCoffee > 0
        ? levelAtVolume(this.carafeTable, pose.carafeCoffee * DRIP_FINAL_ML)
        : NO_LEVEL;
    this.coffee.setLevel(coffee);
    this.setStream(pose.carafeFlow, Math.max(coffee, CARAFE_FLOOR_Y), seconds);
    this.heat = pose.heat;
    this.applyGlow();
    this.effects.setState(pose, seconds, water, poolTop);
  }

  setSection(open: boolean): void {
    [this.coldWater, this.pool, this.coffee, this.stream].forEach((liquid) =>
      liquid.setSection(open),
    );
  }

  setCloseUp(factor: number): void {
    this.closeUp = factor;
    this.applyGlow();
  }

  private applyGlow(): void {
    this.plate.emissiveIntensity = PLATE_GLOW * this.heat * this.closeUp;
    this.element.emissiveIntensity = ELEMENT_GLOW * this.heat * this.closeUp;
  }

  private setStream(flow: number, floor: number, seconds: number): void {
    const width = Math.sqrt(flow);
    this.stream
      .setShown(flow > 0)
      .setFloor(floor)
      .setFlow(1, seconds);
    this.stream.meshes.forEach((mesh) => mesh.scale.set(width, 1, width));
  }

  private addHousing(): void {
    const parts = new StaticParts(this.context);
    const housing = hollowSlab(HOUSING);
    const lid = hollowSlab(LID);
    parts
      .add('dripMachine', 'plasticDark', housing.outer)
      .add('dripMachine', 'rubber', housing.inner)
      .add('dripMachine', 'plasticMid', lid.outer)
      .add('dripMachine', 'rubber', lid.inner)
      .add('dripMachine', 'rubber', boxOf(SHELF.x, SHELF.y, [-SHELF.z, SHELF.z]))
      .add('dripMachine', 'plasticDark', revolveAt(BASKET_HOLDER, BASKET_X, RING))
      .add('dripMachine', 'chrome', boxOf(TRIM.x, TRIM.y, [-TRIM.z, TRIM.z]))
      .add('dripMachine', 'chrome', boxOf(SWITCH.bezel.x, SWITCH.bezel.y, SWITCH.bezel.z))
      .add('dripMachine', 'plasticMid', this.rocker())
      .add('dripHeater', 'heaterRing', boxOf(SWITCH.lamp.x, SWITCH.lamp.y, SWITCH.lamp.z));
    this.feet().forEach((foot) => parts.add('dripMachine', 'plasticDark', foot));
    this.windowPanes().forEach((pane) => parts.add('dripReservoir', 'tank', pane, 'glass'));
    this.levelMarks().forEach((mark) => parts.add('dripMachine', 'plasticMid', mark));
    parts.flush(this.root);
  }

  private rocker(): BufferGeometry {
    const { x, y, z } = SWITCH.rocker;
    const geometry = boxOf([-(x[1] - x[0]) / 2, (x[1] - x[0]) / 2], y, z);
    return geometry
      .translate(0, -(y[0] + y[1]) / 2, 0)
      .rotateZ(toRadians(SWITCH.tiltDeg))
      .translate((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, 0);
  }

  private feet(): BufferGeometry[] {
    return [-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) =>
        new CylinderGeometry(FEET.radius, FEET.radius, FEET.height, SMALL_SIDES).translate(
          sx * FEET.x,
          FEET.height / 2,
          sz * FEET.z,
        ),
      ),
    );
  }

  private windowPanes(): BufferGeometry[] {
    const x = bounds(WINDOW, 0, 0.001);
    const y = bounds(WINDOW, 1, 0.001);
    const depth = HOUSING.halfWidth - HOUSING.wall / 2;
    return [-1, 1].map((sign) =>
      boxOf(x, y, [sign * depth - PANE_DEPTH / 2, sign * depth + PANE_DEPTH / 2]),
    );
  }

  private levelMarks(): BufferGeometry[] {
    const left = bounds(WINDOW, 0, 0)[0] + MARK.width / 4;
    const face = HOUSING.halfWidth - HOUSING.wall / 2 + PANE_DEPTH / 2;
    return [-1, 1].flatMap((sign) =>
      MARK.ml.map((ml, index) => {
        const y = reservoir.y[0] + ml / ML_PER_CUBIC_METRE / RESERVOIR_AREA;
        const width = index === MARK.ml.length - 1 ? MARK.width * 1.6 : MARK.width;
        const z = sign * face;
        return boxOf([left, left + width], [y, y + MARK.height], [z - 0.0002, z + 0.0002]);
      }),
    );
  }

  private addWaterPath(): void {
    const parts = new StaticParts(this.context);
    const frames = heaterFrames(0, HEATER_LENGTH, HEATER_STEPS);
    parts
      .add('dripHeater', 'aluminium', sweepSection(frames, HEATER_SECTION))
      .add('dripHeater', 'aluminium', sweepSection(frames, HEATER_BORE))
      .add('dripHeater', 'heaterRing', sweepSection(frames, HEATER_ELEMENT))
      .add('dripHeater', 'aluminium', tube(bentPath(RISER_LINK, LINK_BEND), RISER.outer))
      .add(
        'dripRiser',
        'aluminium',
        pipeShell(this.riser, RISER.outer, RISER.inner, { segments: PIPE_SEGMENTS }),
      )
      .add('dripThermostat', 'steel', revolveAt(THERMOSTAT_CUP, THERMOSTAT_X, SMALL))
      .add('dripThermostat', 'steel', revolveAt(THERMOSTAT_DISC, THERMOSTAT_X, SMALL))
      .add('dripCheckValve', 'ceramic', revolveAt(VALVE_BODY, VALVE_X, SMALL))
      .add('dripCheckValve', 'ceramic', this.valvePipe())
      .add('dripCheckValve', 'ceramic', this.valveNipple())
      .add('dripReservoir', 'tank', tube(this.hose, HOSE.outer), 'glass');
    const tank = hollowSlab(TANK);
    parts.add('dripReservoir', 'tank', merged(tank.outer, tank.inner), 'glass');
    parts.flush(this.root);
    this.element = partMaterial(this.context, 'dripHeater', 'heaterRing', 'shell');
  }

  private valvePipe(): BufferGeometry {
    const path = bentPath(
      [
        [VALVE_X, VALVE_PIPE.bottom, 0],
        [VALVE_X, VALVE_PIPE.top, 0],
      ],
      0,
    );
    return pipeShell(path, VALVE_PIPE.outer, VALVE_PIPE.inner, { segments: 1 });
  }

  private valveNipple(): BufferGeometry {
    const [near, far] = VALVE_NIPPLE.z;
    const length = far - near;
    return new CylinderGeometry(VALVE_NIPPLE.radius, VALVE_NIPPLE.radius, length, SMALL_SIDES)
      .rotateX(Math.PI / 2)
      .translate(VALVE_X, VALVE_NIPPLE.y, (near + far) / 2);
  }

  private addBrewParts(): void {
    const parts = new StaticParts(this.context);
    const handle = hollowSlab(HANDLE);
    parts
      .add('dripHotPlate', 'hotPlate', revolveAt(HOT_PLATE, carafe.x, ROUND))
      .add('dripHotPlate', 'hotPlate', revolveAt(PLATE_RIB, carafe.x, RING))
      .add('dripMachine', 'chrome', revolveAt(PLATE_RIM, carafe.x, RING))
      .add('dripBasket', 'plasticDark', revolveAt(BASKET, BASKET_X, RING))
      .add('dripBasket', 'plasticDark', revolveAt(DRIP_STOP, BASKET_X, SMALL))
      .add('dripBasket', 'paper', revolveAt(PAPER, BASKET_X, { sides: PLEATS, facets: true }))
      .add('dripShowerhead', 'plasticMid', revolveAt(SHOWERHEAD, BASKET_X, RING))
      .add('dripCarafe', 'glass', revolveAt(CARAFE_GLASS, carafe.x, ROUND), 'glass')
      .add('dripCarafe', 'bakelite', revolveAt(CARAFE_COLLAR, carafe.x, RING))
      .add('dripCarafe', 'bakelite', revolveAt(CARAFE_LID, carafe.x, RING))
      .add('dripCarafe', 'bakelite', merged(handle.outer, handle.inner));
    parts.flush(this.root);
    this.plate = partMaterial(this.context, 'dripHotPlate', 'hotPlate', 'shell');
    this.grounds = new Grounds(
      this.context,
      'dripGrounds',
      halfSolid(GROUNDS_BED, ROUND).translate(BASKET_X, 0, 0),
      [GROUNDS_BED[0][1], BED_TOP_Y],
      'above',
    );
    this.root.add(this.grounds.mesh);
  }

  private liquid(
    part: PartId,
    kind: LiquidKind,
    half: BufferGeometry,
    full?: BufferGeometry,
    flowRate = 0,
  ): Liquid {
    const created = new Liquid(this.context, { part, kind, half, full, flowRate });
    this.root.add(...created.meshes);
    if (created.full) this.hidden.push(created.full);
    return created;
  }

  private addLiquids(): void {
    this.coldWater = this.liquid(
      'dripReservoir',
      'water',
      merged(this.reservoirBox(0), ...this.inletWater()),
      merged(this.reservoirBox(reservoir.z[1]), ...this.inletWater()),
    );
    this.heaterWater = this.liquid(
      'dripHeater',
      'water',
      sweepSection(heaterFrames(0, HEATER_VISIBLE, HEATER_STEPS), HEATER_WATER, true),
    );
    this.column = this.liquid(
      'dripRiser',
      'water',
      halfStream(this.riser, RISER.water, { segments: PIPE_SEGMENTS }),
    );
    this.pool = this.liquid(
      'dripBasket',
      'water',
      halfSolid(POOL, ROUND).translate(BASKET_X, 0, 0),
      revolveAt(POOL, BASKET_X, ROUND),
    );
    this.coffee = this.liquid(
      'dripCarafe',
      'coffee',
      halfSolid(CARAFE_COFFEE, ROUND).translate(carafe.x, 0, 0),
      revolveAt(CARAFE_COFFEE, carafe.x, ROUND),
    );
    const fall = bentPath(
      [
        [0, STREAM.topY, 0],
        [0, CARAFE_FLOOR_Y, 0],
      ],
      0,
    );
    this.stream = this.liquid(
      'dripCarafe',
      'coffee',
      halfStream(fall, STREAM.radius, { segments: 1 }),
      rod(fall, STREAM.radius, { segments: 1 }),
      STREAM_FLOW_RATE,
    );
    this.stream.meshes.forEach((mesh) => (mesh.position.x = BASKET_X));
    this.hidden.push(this.pool.half, this.stream.half);
  }

  private reservoirBox(front: number): BufferGeometry {
    return boxOf(reservoir.x, reservoir.y, [reservoir.z[0], front]);
  }

  private inletWater(): BufferGeometry[] {
    return [halfSolid(VALVE_WATER, SMALL).translate(VALVE_X, 0, 0), tube(this.hose, HOSE.water)];
  }
}

export function buildDrip(context: PartContext): Steps<MachineBuild> {
  return new DripMachine(context).build();
}
