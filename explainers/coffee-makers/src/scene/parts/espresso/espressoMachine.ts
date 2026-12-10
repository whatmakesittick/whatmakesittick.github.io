import { CapsuleGeometry, Group } from 'three';
import type { BufferGeometry, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { FULL_TURN, clamp, lerp, toRadians } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { anchorAt } from '@core/scene/parts';
import { ESPRESSO_PART_IDS } from '../../../ids';
import type { AssemblyState, EspressoPose, PartId } from '../../../ids';
import { ESPRESSO_GEOMETRY, MACHINE_ORIGINS, PART_POSITIONS } from '../../../model/layout';
import { ESPRESSO_RECIPE } from '../../../model/recipes';
import { levelAtVolume, levelTable } from '../../geometry/levels';
import type { Vec3 } from '../../geometry/meshBuilder';
import { mergeGeometries } from '../../geometry/merge';
import { halfRing, halfSolid, revolve } from '../../geometry/revolve';
import type { Profile, RevolveOptions } from '../../geometry/revolve';
import { cycleShare, effectClock } from '../effects/clock';
import { Grounds } from '../grounds';
import { Liquid } from '../liquid';
import type { LiquidKind } from '../liquid';
import { StaticParts, partMaterial, trackedMesh } from '../context';
import type { MachineBuild, PartContext } from '../context';
import { EspressoEffects } from './espressoEffects';
import { addHousing, addTank, tankWater } from './housing';
import { GROUP_LINE_TOP, PIPE_RUNS, WATER_RUNS, pipe, tube, waterIn } from './plumbing';
import {
  BASKET_BANDS,
  BASKET_FLOOR_Y,
  BASKET_WALL,
  BOILER_BOSS,
  BOILER_FITTINGS,
  BOILER_SECTION,
  BOILER_WATER,
  CAVITY_WATER,
  CUP_COFFEE,
  CUP_FLOOR_Y,
  CUP_HANDLE,
  CUP_HANDLE_TURN,
  CUP_SHELL,
  CUP_WALL,
  GASKET,
  GROUP_BLOCK,
  GROUP_COLLAR,
  HANDLE_PROFILE,
  HANDLE_ROOT,
  HEADSPACE_WATER,
  HEATER_LOOP,
  OPV_BODY,
  OPV_NUT,
  PISTON,
  PLUNGER,
  PORTAFILTER,
  PUCK,
  PUCK_Y,
  PUMP_BODY,
  PUMP_COIL,
  PUMP_WATER,
  ROUND_SIDES,
  SCREEN_BANDS,
  SCREEN_SCREW,
  SCREEN_Y,
  SMALL_SIDES,
  BAND_SIDES,
  SPOUT_BAR,
  SPOUT_NOZZLE,
  THERMOSTAT,
  VALVE_BODY,
  VALVE_COIL,
  VALVE_FRAME,
} from './profiles';
import type { Band, CoilSpec, Span } from './profiles';

const ROUND: RevolveOptions = { sides: ROUND_SIDES };
const SMALL: RevolveOptions = { sides: SMALL_SIDES };
const BANDS: RevolveOptions = { sides: BAND_SIDES };
const HEX: RevolveOptions = { sides: 6, facets: true };
const AXES = {
  boiler: ESPRESSO_GEOMETRY.boiler.x,
  group: ESPRESSO_GEOMETRY.basket.x,
  cup: ESPRESSO_GEOMETRY.cup.x,
  valve: ESPRESSO_GEOMETRY.valve.x,
  pump: ESPRESSO_GEOMETRY.pump.x,
  opv: ESPRESSO_GEOMETRY.opv.x,
} as const;

const NO_LEVEL = -1;
const SECTION_SETBACK = -0.0003;
const HEATER = { radius: 0.0021, glow: 0.35 } as const;
const PISTON_MOTION = { stroke: 0.003, period: 0.25 } as const;
const PLUNGER_LIFT = 0.0035;
const FLOW = { up: 3, down: -3, stream: -6, stripes: 0.6 } as const;
const PRESSURE_WARMTH = 0.22;
const FILL_PRESSURE_SHARE = 0.12;
const CREMA_SHARE = 0.12;
const STREAM = { radius: 0.0017, minWidth: 0.35, top: 0.1405, z: 0.011, landZ: 0.005 } as const;
const GROUP_WATER_BOTTOM = HEADSPACE_WATER[0][1];
const HANDLE_TILT = toRadians(ESPRESSO_GEOMETRY.handle.tiltDeg);
const CUP_HANDLE_RADIUS = 0.0032;

function around(profile: Profile, axis: number, options: RevolveOptions = ROUND): BufferGeometry {
  return revolve(profile, options).translate(axis, 0, 0);
}

function ring(profile: Profile, axis: number, options: RevolveOptions = ROUND): BufferGeometry {
  return around(profile, axis, { ...options, closed: true });
}

function halfAround(profile: Profile, axis: number, options = ROUND): BufferGeometry {
  return halfSolid(profile, options).translate(axis, 0, 0);
}

function section(
  loop: Profile,
  axis: number,
  options: RevolveOptions = ROUND,
  setback = SECTION_SETBACK,
): BufferGeometry {
  return halfRing(loop, options).translate(axis, 0, setback);
}

function coil({ radii, span, turns, gap }: CoilSpec, axis: number): BufferGeometry[] {
  const pitch = (span[1] - span[0]) / turns;
  return Array.from({ length: turns }, (_, turn) => {
    const bottom = span[0] + turn * pitch;
    return section(disc(radii[0], radii[1], [bottom, bottom + pitch - gap]), axis, SMALL, 0);
  });
}

function disc(inner: number, outer: number, [bottom, top]: Span): Profile {
  return [
    [inner, bottom],
    [outer, bottom],
    [outer, top],
    [inner, top],
  ];
}

function perforated(bands: readonly Band[], span: Span, axis: number): BufferGeometry[] {
  return bands.map(([inner, outer]) =>
    inner === 0
      ? around(disc(0, outer, span), axis, SMALL)
      : ring(disc(inner, outer, span), axis, BANDS),
  );
}

function streamPath(side: number): Vec3[] {
  return [
    [0, STREAM.top, 0],
    [0, SPOUT_BAR.y + 0.001, 0],
    [0, SPOUT_NOZZLE[0][1] + 0.004, side * STREAM.z],
    [0, SPOUT_NOZZLE[0][1], side * STREAM.z],
    [0, CUP_FLOOR_Y, side * STREAM.landZ],
  ];
}

class EspressoMachine implements MachineBuild {
  readonly id = 'espresso' as const;
  readonly root = new Group();
  readonly anchors = new Map<PartId, Object3D>();
  readonly hidden: Object3D[] = [];
  private readonly context: PartContext;
  private readonly cupTable = levelTable(CUP_WALL, (radius) => Math.PI * radius * radius);
  private heater!: MeshStandardMaterial;
  private piston!: Mesh;
  private plunger!: Mesh;
  private supply!: Liquid;
  private pumpWater!: Liquid;
  private tankWater!: Liquid;
  private boilerWater!: Liquid;
  private groupWater!: Liquid;
  private stream!: Liquid;
  private cupCoffee!: Liquid;
  private crema!: Liquid;
  private grounds!: Grounds;
  private effects!: EspressoEffects;
  private closeUp = 1;

  constructor(context: PartContext) {
    this.context = context;
    this.root.name = 'espresso';
    this.root.position.x = MACHINE_ORIGINS.espresso;
  }

  *build(): Steps<MachineBuild> {
    this.flush(addHousing, addTank);
    yield;
    this.addHydraulics();
    yield;
    this.addHead();
    yield;
    this.addBrew();
    yield;
    this.addLiquids();
    this.effects = new EspressoEffects(this.context, this.root);
    this.hidden.push(...this.effects.objects);
    ESPRESSO_PART_IDS.forEach((part) =>
      this.anchors.set(part, anchorAt(this.root, ...PART_POSITIONS[part])),
    );
    return this;
  }

  setState(state: AssemblyState): void {
    const pose = state.espresso;
    const seconds = effectClock(state.phase);
    const pumping = pose.pumpOn ? FLOW.stripes : 0;
    const warmth = pose.waterTint + PRESSURE_WARMTH * pose.pressureShare;
    this.supply.setFlow(pumping, seconds);
    this.pumpWater.setFlow(pumping, seconds);
    this.boilerWater.setTint(warmth);
    this.setGroup(pose, warmth, seconds);
    this.grounds.setWet(pose.puckWet);
    this.setCup(pose, seconds);
    const stroke = Math.sin(FULL_TURN * cycleShare(seconds, PISTON_MOTION.period));
    this.piston.position.y = pose.pumpOn ? PISTON_MOTION.stroke * stroke : 0;
    this.plunger.position.y = pose.groupOpen ? PLUNGER_LIFT : 0;
    this.effects.setState(pose, seconds);
    this.heater.emissiveIntensity = HEATER.glow * this.closeUp;
  }

  setSection(open: boolean): void {
    [this.tankWater, this.stream, this.cupCoffee, this.crema].forEach((liquid) =>
      liquid.setSection(open),
    );
  }

  setCloseUp(factor: number): void {
    this.closeUp = factor;
    this.heater.emissiveIntensity = HEATER.glow * factor;
  }

  private setGroup(pose: EspressoPose, warmth: number, seconds: number): void {
    const fill = pose.groupOpen
      ? clamp(pose.pressureShare / FILL_PRESSURE_SHARE, 0, 1)
      : pose.venting;
    this.groupWater
      .setShown(fill > 0)
      .setFloor(lerp(GROUP_LINE_TOP, GROUP_WATER_BOTTOM, fill))
      .setTint(warmth)
      .setFlow(pose.groupOpen ? FLOW.stripes : 0, seconds);
  }

  private setCup(pose: EspressoPose, seconds: number): void {
    const filled = pose.cupCoffee > 0;
    const level = filled
      ? levelAtVolume(this.cupTable, pose.cupCoffee * ESPRESSO_RECIPE.yieldG)
      : NO_LEVEL;
    const coffeeTop = lerp(CUP_FLOOR_Y, level, 1 - CREMA_SHARE);
    this.cupCoffee.setLevel(filled ? coffeeTop : NO_LEVEL);
    this.crema.setFloor(coffeeTop).setLevel(level);
    const width = lerp(STREAM.minWidth, 1, pose.streamFlow);
    this.stream
      .setShown(pose.streamFlow > 0)
      .setFloor(filled ? level : CUP_FLOOR_Y)
      .setFlow(FLOW.stripes, seconds);
    this.stream.meshes.forEach((mesh) => mesh.scale.setX(width));
  }

  private flush(...adders: ((parts: StaticParts) => void)[]): void {
    const parts = new StaticParts(this.context);
    adders.forEach((add) => add(parts));
    parts.flush(this.root);
  }

  private moving(part: PartId, geometry: BufferGeometry): Mesh {
    const mesh = trackedMesh(this.context, geometry, partMaterial(this.context, part, 'steel'));
    this.root.add(mesh);
    return mesh;
  }

  private addHydraulics(): void {
    this.flush((parts) => {
      parts.add('espressoPump', 'plasticDark', section(PUMP_BODY, AXES.pump), 'plain');
      coil(PUMP_COIL, AXES.pump).forEach((turn) =>
        parts.add('espressoPump', 'coil', turn, 'plain'),
      );
      parts.add('espressoOpv', 'brass', section(OPV_BODY, AXES.opv, SMALL), 'plain');
      parts.add('espressoOpv', 'brass', section(OPV_NUT, AXES.opv, HEX), 'plain');
      Object.values(PIPE_RUNS).forEach((points) =>
        parts.add('espressoMachine', 'copper', pipe(points)),
      );
    });
    this.piston = this.moving('espressoPump', around(PISTON, AXES.pump, SMALL));
  }

  private addHead(): void {
    this.flush((parts) => {
      parts.add('espressoBoiler', 'brass', section(BOILER_SECTION, AXES.boiler), 'plain');
      BOILER_FITTINGS.boss.forEach((x) =>
        parts.add('espressoBoiler', 'brass', section(BOILER_BOSS, x, HEX), 'plain'),
      );
      BOILER_FITTINGS.thermostats.forEach((x) =>
        parts.add('espressoBoiler', 'brass', section(THERMOSTAT, x, SMALL), 'plain'),
      );
      parts.add('espressoBoiler', 'heaterRing', tube(HEATER_LOOP, HEATER.radius), 'plain');
      [VALVE_BODY, ...VALVE_FRAME].forEach((profile) =>
        parts.add('espressoValve', 'plasticDark', section(profile, AXES.valve, SMALL), 'plain'),
      );
      coil(VALVE_COIL, AXES.valve).forEach((turn) =>
        parts.add('espressoValve', 'coil', turn, 'plain'),
      );
      parts.add('espressoGroup', 'chrome', ring(GROUP_COLLAR, AXES.group));
      parts.add('espressoGroup', 'brass', section(GROUP_BLOCK, AXES.group), 'plain');
      parts.add('espressoGroup', 'rubber', ring(GASKET, AXES.group));
      perforated(SCREEN_BANDS, SCREEN_Y, AXES.group).forEach((band) =>
        parts.add('espressoShowerScreen', 'steel', band),
      );
      parts.add('espressoShowerScreen', 'steel', around(SCREEN_SCREW, AXES.group, SMALL));
    });
    this.heater = partMaterial(this.context, 'espressoBoiler', 'heaterRing');
    this.plunger = this.moving('espressoValve', around(PLUNGER, AXES.valve, SMALL));
  }

  private addBrew(): void {
    this.flush((parts) => {
      parts.add('espressoBasket', 'steel', ring(BASKET_WALL, AXES.group));
      perforated(BASKET_BANDS, BASKET_FLOOR_Y, AXES.group).forEach((band) =>
        parts.add('espressoBasket', 'steel', band),
      );
      parts.add('espressoPortafilter', 'chrome', ring(PORTAFILTER, AXES.group));
      parts.add('espressoPortafilter', 'chrome', this.spoutBar());
      [-1, 1].forEach((side) =>
        parts.add(
          'espressoPortafilter',
          'chrome',
          ring(SPOUT_NOZZLE, 0, SMALL).translate(AXES.group, 0, side * SPOUT_BAR.nozzleZ),
        ),
      );
      parts.add('espressoPortafilter', 'bakelite', this.handle(), 'plain');
      parts.add('espressoCup', 'ceramic', around(CUP_SHELL, AXES.cup));
      parts.add(
        'espressoCup',
        'ceramic',
        tube(CUP_HANDLE, CUP_HANDLE_RADIUS).rotateY(CUP_HANDLE_TURN).translate(AXES.cup, 0, 0),
      );
    });
    this.grounds = new Grounds(
      this.context,
      'espressoPuck',
      halfAround(PUCK, AXES.group),
      PUCK_Y,
      'above',
    );
    this.root.add(this.grounds.mesh);
  }

  private spoutBar(): BufferGeometry {
    return new CapsuleGeometry(SPOUT_BAR.radius, SPOUT_BAR.length, 4, 12)
      .rotateX(Math.PI / 2)
      .translate(AXES.group, SPOUT_BAR.y, 0);
  }

  private handle(): BufferGeometry {
    return revolve(HANDLE_PROFILE, SMALL)
      .rotateZ(Math.PI / 2 + HANDLE_TILT)
      .translate(HANDLE_ROOT.x, HANDLE_ROOT.y, 0);
  }

  private liquid(
    part: PartId,
    kind: LiquidKind,
    half: BufferGeometry,
    full?: BufferGeometry,
    flowRate = 0,
  ): Liquid {
    const created = new Liquid(
      this.context,
      full ? { part, kind, half, full, flowRate } : { part, kind, half, flowRate },
    );
    this.root.add(...created.meshes);
    if (created.full) this.hidden.push(created.full);
    return created;
  }

  private addLiquids(): void {
    this.tankWater = this.liquid('espressoTank', 'water', tankWater(false), tankWater(true));
    this.pumpWater = this.liquid(
      'espressoPump',
      'water',
      halfAround(PUMP_WATER, AXES.pump, SMALL),
      undefined,
      FLOW.up,
    );
    this.supply = this.liquid(
      'espressoMachine',
      'water',
      waterIn(WATER_RUNS.supply),
      undefined,
      FLOW.up,
    );
    this.boilerWater = this.liquid(
      'espressoBoiler',
      'water',
      mergeGeometries([halfAround(BOILER_WATER, AXES.boiler), waterIn(WATER_RUNS.fitting)]),
    );
    this.groupWater = this.liquid(
      'espressoGroup',
      'water',
      mergeGeometries([
        halfAround(HEADSPACE_WATER, AXES.group),
        halfAround(CAVITY_WATER, AXES.group),
        waterIn(WATER_RUNS.groupLine),
      ]),
      undefined,
      FLOW.down,
    );
    const back = tube(streamPath(-1), STREAM.radius);
    this.stream = this.liquid(
      'espressoCup',
      'coffee',
      back,
      mergeGeometries([back, tube(streamPath(1), STREAM.radius)]),
      FLOW.stream,
    );
    this.stream.meshes.forEach((mesh) => (mesh.position.x = AXES.group));
    const cupHalf = halfAround(CUP_COFFEE, AXES.cup);
    const cupFull = around(CUP_COFFEE, AXES.cup);
    this.cupCoffee = this.liquid('espressoCup', 'coffee', cupHalf, cupFull);
    this.crema = this.liquid('espressoCup', 'crema', cupHalf.clone(), cupFull.clone());
    this.hidden.push(this.groupWater.half, this.stream.half);
  }
}

export function buildEspresso(context: PartContext): Steps<MachineBuild> {
  return new EspressoMachine(context).build();
}
