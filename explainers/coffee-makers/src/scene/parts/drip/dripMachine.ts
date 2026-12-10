import { CatmullRomCurve3, CylinderGeometry, Group, LineCurve3, Vector3 } from 'three';
import type { BufferGeometry, Curve, CurvePath, MeshStandardMaterial, Object3D } from 'three';
import { lerp, toRadians } from '@core/math';
import { box } from '@core/scene/geometry/box';
import type { Steps } from '@core/scene/pacing';
import { anchorAt } from '@core/scene/parts';
import { DRIP_PART_IDS } from '../../../ids';
import type { AssemblyState, PartId } from '../../../ids';
import { DRIP_GEOMETRY, MACHINE_ORIGINS, PART_POSITIONS } from '../../../model/layout';
import { DRIP_FINAL_ML, DRIP_RECIPE } from '../../../model/recipes';
import { unitsAtSeconds } from '../../../model/timeMap';
import { levelAtVolume, levelTable } from '../../geometry/levels';
import { mergeGeometries } from '../../geometry/merge';
import { halfSolid, revolve } from '../../geometry/revolve';
import type { Profile, RevolveOptions } from '../../geometry/revolve';
import { bentPath, halfStream, pipeShell, rod } from '../../geometry/sweep';
import { effectClock } from '../effects/clock';
import { HeatHalo, applyHeat } from '../effects/heat';
import { Grounds } from '../grounds';
import { Liquid } from '../liquid';
import type { LiquidKind } from '../liquid';
import { StaticParts, partMaterial, trackedMesh } from '../context';
import type { MachineBuild, PartContext } from '../context';
import { CarafeEffects } from './carafeEffects';
import { DripEffects } from './dripEffects';
import {
  BODY,
  CARAFE_GLASS_FINISH,
  LID as LID_FINISH,
  PAPER_FINISH,
  PLATE_FINISH,
  TANK_FINISH,
  glassRim,
} from './dripFinishes';
import { pleated, shiftAlong, withDome } from './dripShapes';
import { HEATER_LENGTH, HEATER_VISIBLE, heaterFrame, heaterFrames } from './heaterPath';
import {
  BASKET,
  BASKET_HOLDER,
  BASKET_X,
  BED_DOME,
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
  HEATER_ELEMENT_Y,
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
  RIBS,
  SEAM,
  SIDE_WINDOW,
  WINDOW,
} from './profiles';
import { hollowSlab } from './slab';
import type { Outline } from './slab';
import { sweepSection, tube } from './sweeps';

const ROUND: RevolveOptions = { sides: ROUND_SIDES };
const RING: RevolveOptions = { sides: ROUND_SIDES, closed: true };
const SMALL: RevolveOptions = { sides: SMALL_SIDES };
const HEATER_STEPS = 48;
const WATER_STEPS = 32;
const BEND_SEGMENTS = 8;
const HOSE_SEGMENTS = 24;
const LINK_SEGMENTS = 12;
const LINK_BEND = 0.008;
const EMPTY_DROP = 0.0012;
const WATER_GAP = 0.0003;
const NO_LEVEL = -1;
const ML_PER_CUBIC_METRE = 1e6;
const FLOW_RATE = { stream: 0.18, water: 0.06 } as const;
const GLOW = { element: 1.1, plate: 0.3, plateShare: 0.45, halo: 0.034, spots: 6 } as const;
const SWELL = { rise: 0.5, settle: 0.4 } as const;
const PAPER_PLEAT_DEPTH = 0.0012;
const TICK = { length: 0.007, depth: 0.0004, front: -0.0001 } as const;
const RIB_SIDES = 6;

const { reservoir, carafe } = DRIP_GEOMETRY;
const RESERVOIR_AREA = (reservoir.x[1] - reservoir.x[0]) * (reservoir.z[1] - reservoir.z[0]);
const RESERVOIR_RISE = DRIP_RECIPE.waterG / ML_PER_CUBIC_METRE / RESERVOIR_AREA;
const CARAFE_FLOOR_Y = CARAFE_COFFEE[0][1];
const PUMP_START_S = effectClock(unitsAtSeconds('drip', DRIP_RECIPE.warmUpS));
const FACE_X = HOUSING.outline[0][0];
const SIDE_Y = [reservoir.y[0], reservoir.y[0] + RESERVOIR_RISE + SIDE_WINDOW.headroom];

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

function band(height: number, radius: number, x: readonly number[], z: number) {
  const bar = (length: number) => new CylinderGeometry(radius, radius, length, RIB_SIDES, 1, true);
  return [
    ...[-1, 1].map((sign) =>
      bar(x[1] - x[0])
        .rotateZ(Math.PI / 2)
        .translate((x[0] + x[1]) / 2, height, sign * HOUSING.halfWidth),
    ),
    bar(2 * z)
      .rotateX(Math.PI / 2)
      .translate(FACE_X, height, 0),
  ];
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
  private readonly parts: StaticParts;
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
  private carafeEffects!: CarafeEffects;
  private halo!: HeatHalo;
  private heat = 0;
  private closeUp = 1;
  private open = true;

  constructor(context: PartContext) {
    this.context = context;
    this.parts = new StaticParts(context);
    this.root.name = 'drip';
    this.root.position.x = MACHINE_ORIGINS.drip;
  }

  *build(): Steps<MachineBuild> {
    this.addHousing();
    yield;
    this.addWaterPath();
    yield;
    this.addBrewParts();
    this.parts.flush(this.root);
    this.plate = partMaterial(this.context, 'dripHotPlate', PLATE_FINISH, 'shell');
    this.element = partMaterial(this.context, 'dripHeater', 'heaterRing', 'shell');
    glassRim(partMaterial(this.context, 'dripCarafe', CARAFE_GLASS_FINISH, 'glass'));
    this.addLevelTicks();
    this.addHalo();
    yield;
    this.addLiquids();
    this.effects = new DripEffects(this.context, this.root, this.riser);
    this.carafeEffects = new CarafeEffects(this.context, this.root, carafe.x);
    this.hidden.push(...this.effects.objects, ...this.carafeEffects.objects, this.halo.points);
    DRIP_PART_IDS.forEach((part) =>
      this.anchors.set(part, anchorAt(this.root, ...PART_POSITIONS[part])),
    );
    return this;
  }

  setState(state: AssemblyState): void {
    const pose = state.drip;
    const seconds = effectClock(state.phase);
    const water =
      pose.reservoirWater > 0
        ? reservoir.y[0] + pose.reservoirWater * RESERVOIR_RISE
        : reservoir.y[0] - EMPTY_DROP;
    this.coldWater.setLevel(water);
    this.heaterWater.setTint(pose.waterTint).setFlow(pose.spurting, seconds);
    this.column.setLevel(water).setTint(pose.waterTint).setFlow(pose.spurting, seconds);
    this.grounds.setWet(pose.bedWet);
    const swell = this.setSwell(pose);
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
    const pumping = seconds - PUMP_START_S;
    this.effects.setState(pose, seconds, { standing: water, pool: poolTop, swell, pumping });
    this.carafeEffects.setState(seconds, coffee, pose);
  }

  setSection(open: boolean): void {
    [this.coldWater, this.pool, this.coffee, this.stream].forEach((liquid) =>
      liquid.setSection(open),
    );
    this.open = open;
    this.applyGlow();
  }

  setCloseUp(factor: number): void {
    this.closeUp = factor;
    this.applyGlow();
  }

  private applyGlow(): void {
    applyHeat(this.plate, this.heat * GLOW.plateShare, GLOW.plate * this.closeUp);
    applyHeat(this.element, this.heat, GLOW.element * this.closeUp);
    this.halo.set(this.heat * this.closeUp);
    this.halo.points.visible &&= this.open;
  }

  private setSwell(pose: AssemblyState['drip']): number {
    const rising = Math.min(1, pose.bedWet / SWELL.rise);
    const held = Math.max(pose.showerFlow, pose.basketPool);
    const swell = rising * (SWELL.settle + (1 - SWELL.settle) * held);
    const influences = this.grounds.mesh.morphTargetInfluences;
    if (influences) influences[0] = swell;
    return swell;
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
    const { parts } = this;
    const housing = hollowSlab(HOUSING);
    const lid = hollowSlab(LID);
    parts
      .add('dripMachine', BODY, housing.outer)
      .add('dripMachine', 'inside', housing.inner)
      .add('dripMachine', LID_FINISH, lid.outer)
      .add('dripMachine', 'inside', lid.inner)
      .add('dripMachine', 'inside', boxOf(SHELF.x, SHELF.y, [-SHELF.z, SHELF.z]))
      .add('dripMachine', BODY, revolveAt(BASKET_HOLDER, BASKET_X, RING))
      .add('dripMachine', 'chrome', boxOf(TRIM.x, TRIM.y, [-TRIM.z, TRIM.z]))
      .add('dripMachine', 'chrome', boxOf(SWITCH.bezel.x, SWITCH.bezel.y, SWITCH.bezel.z))
      .add('dripHeater', 'heaterRing', this.rocker())
      .add('dripHeater', 'heaterRing', boxOf(SWITCH.lamp.x, SWITCH.lamp.y, SWITCH.lamp.z));
    const { x, y, z, count, radius } = RIBS;
    const ribs = Array.from({ length: count }, (_, index) =>
      band(lerp(y[0], y[1], index / (count - 1)), radius, x, z),
    );
    const { bevel, halfWidth } = HOUSING;
    const seam = band(SEAM.y, SEAM.radius, [FACE_X + bevel, -FACE_X - bevel], halfWidth - bevel);
    [...this.feet(), ...ribs.flat()].forEach((part) => parts.add('dripMachine', BODY, part));
    [...seam, ...this.sideFrame()].forEach((bar) => parts.add('dripMachine', 'chrome', bar));
    this.panes().forEach((pane) => parts.add('dripReservoir', TANK_FINISH, pane, 'glass'));
  }

  private sideFrame(): BufferGeometry[] {
    const { half, frame, proud } = SIDE_WINDOW;
    const x = [FACE_X - proud - PANE_DEPTH, FACE_X];
    const [bottom, top] = SIDE_Y;
    const across = [-half - frame, half + frame];
    return [
      boxOf(x, [bottom - frame, bottom], across),
      boxOf(x, [top, top + frame], across),
      ...[-1, 1].map((sign) => boxOf(x, SIDE_Y, [sign * half, sign * (half + frame)])),
    ];
  }

  private panes(): BufferGeometry[] {
    const depth = HOUSING.halfWidth - HOUSING.wall / 2;
    const { half, proud } = SIDE_WINDOW;
    return [
      boxOf(bounds(WINDOW, 0, 0.001), bounds(WINDOW, 1, 0.001), [
        depth - PANE_DEPTH / 2,
        depth + PANE_DEPTH / 2,
      ]),
      boxOf([FACE_X - proud, FACE_X - proud + PANE_DEPTH], SIDE_Y, [-half, half]),
    ];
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

  private addLevelTicks(): void {
    const face = HOUSING.halfWidth - HOUSING.wall / 2 + PANE_DEPTH / 2;
    const left = bounds(WINDOW, 0, 0)[0] + MARK.width / 4;
    const side = -SIDE_WINDOW.half - SIDE_WINDOW.frame;
    const ticks = MARK.ml.flatMap((ml, index) => {
      const y = [0, MARK.height].map(
        (lift) => reservoir.y[0] + ml / ML_PER_CUBIC_METRE / RESERVOIR_AREA + lift,
      );
      const scale = index === MARK.ml.length - 1 ? MARK.fullScale : 1;
      const [mark, tick] = [MARK.width * scale, TICK.length * scale];
      return [
        boxOf([left, left + mark], y, [face, face + MARK.depth]),
        boxOf([reservoir.x[0], reservoir.x[0] + tick], y, [TICK.front - TICK.depth, TICK.front]),
        boxOf([FACE_X - TICK.depth, FACE_X], y, [side - tick, side]),
      ];
    });
    const material = partMaterial(this.context, 'dripReservoir', 'ceramic', 'shell');
    this.root.add(trackedMesh(this.context, merged(...ticks), material));
  }

  private addHalo(): void {
    const spots = Array.from({ length: GLOW.spots }, (_, index) => {
      const { point } = heaterFrame((HEATER_VISIBLE * (index + 0.5)) / GLOW.spots);
      return [point.x, HEATER_ELEMENT_Y, point.z] as const;
    });
    this.halo = new HeatHalo(this.context, 'dripHeater', spots, GLOW.halo);
    this.root.add(this.halo.points);
  }

  private addWaterPath(): void {
    const { parts } = this;
    const frames = heaterFrames(0, HEATER_LENGTH, HEATER_STEPS);
    parts
      .add('dripHeater', 'aluminium', sweepSection(frames, HEATER_SECTION))
      .add('dripHeater', 'aluminium', sweepSection(frames, HEATER_BORE))
      .add('dripHeater', 'heaterRing', sweepSection(frames, HEATER_ELEMENT))
      .add(
        'dripHeater',
        'aluminium',
        tube(bentPath(RISER_LINK, LINK_BEND), RISER.outer, LINK_SEGMENTS),
      )
      .add(
        'dripRiser',
        'rubber',
        this.alongPath(this.riser, (piece, segments) =>
          pipeShell(piece, RISER.outer, RISER.inner, { segments }),
        ),
      )
      .add('dripThermostat', 'steel', revolveAt(THERMOSTAT_CUP, THERMOSTAT_X, SMALL))
      .add('dripThermostat', 'steel', revolveAt(THERMOSTAT_DISC, THERMOSTAT_X, SMALL))
      .add('dripCheckValve', 'ceramic', revolveAt(VALVE_BODY, VALVE_X, SMALL))
      .add('dripCheckValve', 'ceramic', this.valvePipe())
      .add('dripCheckValve', 'ceramic', this.valveNipple())
      .add('dripReservoir', TANK_FINISH, tube(this.hose, HOSE.outer, HOSE_SEGMENTS), 'glass');
    const tank = hollowSlab(TANK);
    parts.add('dripReservoir', TANK_FINISH, merged(tank.outer, tank.inner), 'glass');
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
    const { parts } = this;
    const handle = hollowSlab(HANDLE);
    parts
      .add('dripHotPlate', PLATE_FINISH, revolveAt(HOT_PLATE, carafe.x, ROUND))
      .add('dripHotPlate', PLATE_FINISH, revolveAt(PLATE_RIB, carafe.x, RING))
      .add('dripMachine', 'chrome', revolveAt(PLATE_RIM, carafe.x, RING))
      .add('dripBasket', BODY, revolveAt(BASKET, BASKET_X, RING))
      .add('dripBasket', BODY, revolveAt(DRIP_STOP, BASKET_X, SMALL))
      .add(
        'dripBasket',
        PAPER_FINISH,
        pleated(PAPER, PLEATS, PAPER_PLEAT_DEPTH).translate(BASKET_X, 0, 0),
      )
      .add('dripShowerhead', LID_FINISH, revolveAt(SHOWERHEAD, BASKET_X, RING))
      .add('dripCarafe', CARAFE_GLASS_FINISH, revolveAt(CARAFE_GLASS, carafe.x, ROUND), 'glass')
      .add('dripCarafe', 'bakelite', revolveAt(CARAFE_COLLAR, carafe.x, RING))
      .add('dripCarafe', 'bakelite', revolveAt(CARAFE_LID, carafe.x, RING))
      .add('dripCarafe', 'bakelite', merged(handle.outer, handle.inner));
    this.grounds = new Grounds(
      this.context,
      'dripGrounds',
      withDome(halfSolid(GROUNDS_BED, ROUND).translate(BASKET_X, 0, 0), BED_DOME, BASKET_X),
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
      merged(this.reservoirBox(TICK.front - TICK.depth - WATER_GAP), ...this.inletWater(0)),
      merged(this.reservoirBox(reservoir.z[1]), ...this.inletWater(SIDE_WINDOW.half)),
    );
    this.heaterWater = this.liquid(
      'dripHeater',
      'water',
      sweepSection(heaterFrames(0, HEATER_VISIBLE, WATER_STEPS), HEATER_WATER, true),
      undefined,
      FLOW_RATE.water,
    );
    this.column = this.liquid(
      'dripRiser',
      'water',
      this.alongPath(
        this.riser,
        (piece, segments) => halfStream(piece, RISER.water, { segments }),
        true,
      ),
      undefined,
      FLOW_RATE.water,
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
      FLOW_RATE.stream,
    );
    this.stream.meshes.forEach((mesh) => (mesh.position.x = BASKET_X));
    this.hidden.push(this.pool.half, this.stream.half);
  }

  private alongPath(
    path: CurvePath<Vector3>,
    build: (piece: Curve<Vector3>, segments: number) => BufferGeometry,
    continuous = false,
  ): BufferGeometry {
    const starts = [0, ...path.getCurveLengths()];
    return merged(
      ...path.curves.map((piece, index) => {
        const geometry = build(piece, piece instanceof LineCurve3 ? 1 : BEND_SEGMENTS);
        return continuous ? shiftAlong(geometry, starts[index]) : geometry;
      }),
    );
  }

  private reservoirBox(front: number): BufferGeometry {
    const [left, right] = reservoir.x;
    const z = [reservoir.z[0] + WATER_GAP, front > 0 ? front - WATER_GAP : front];
    return boxOf(
      [left + WATER_GAP, right - WATER_GAP],
      [reservoir.y[0] + WATER_GAP, reservoir.y[1]],
      z,
    );
  }

  private inletWater(sideFront: number): BufferGeometry[] {
    const side = boxOf([FACE_X - SIDE_WINDOW.proud + PANE_DEPTH, FACE_X], SIDE_Y, [
      -SIDE_WINDOW.half,
      sideFront,
    ]);
    return [
      halfSolid(VALVE_WATER, SMALL).translate(VALVE_X, 0, 0),
      tube(this.hose, HOSE.water, HOSE_SEGMENTS),
      side,
    ];
  }
}

export function buildDrip(context: PartContext): Steps<MachineBuild> {
  return new DripMachine(context).build();
}
