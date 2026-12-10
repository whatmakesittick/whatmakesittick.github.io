import { CapsuleGeometry, Group } from 'three';
import type { BufferGeometry, Material, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { FULL_TURN, clamp, lerp, smoothstep, toRadians } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { anchorAt } from '@core/scene/parts';
import { ESPRESSO_PART_IDS } from '../../../ids';
import type { AssemblyState, EspressoPose, PartId } from '../../../ids';
import { ESPRESSO_GEOMETRY, MACHINE_ORIGINS, PART_POSITIONS } from '../../../model/layout';
import type { Vec3 } from '../../geometry/meshBuilder';
import { mergeGeometries } from '../../geometry/merge';
import { revolve } from '../../geometry/revolve';
import { cycleShare, effectClock } from '../effects/clock';
import { HeatHalo, applyHeat } from '../effects/heat';
import { Grounds } from '../grounds';
import { Liquid } from '../liquid';
import { StaticParts, partMaterial, trackedMesh } from '../context';
import type { MachineBuild, PartContext } from '../context';
import { EspressoEffects } from './espressoEffects';
import { LAMP_FINISH, PLATED, PORCELAIN, platedMaterial } from './espressoFinishes';
import { pressurePuck } from './espressoShaders';
import { EspressoShot } from './espressoShot';
import { LAMP_Z, addHousing, addTank, unlitParts, rocker, tankWater } from './housing';
import { interiorMesh } from './interior';
import {
  GROUP_LINE_TOP,
  GROUP_PASSAGE,
  PIPE_RUNS,
  WATER_RUNS,
  pipe,
  tube,
  waterIn,
} from './plumbing';
import {
  BASKET_BANDS,
  BASKET_FLOOR_Y,
  BASKET_WALL,
  BOILER_BOSS,
  BOILER_FITTINGS,
  BOILER_CAVITY,
  BOILER_OUTSIDE,
  BOILER_WATER,
  CAVITY_WATER,
  CUP_HANDLE,
  CUP_HANDLE_TURN,
  CUP_SHELL,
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
  PUMP_CAN,
  PUMP_HEAD,
  PUMP_TUBE,
  PUMP_COIL,
  PUMP_WATER,
  SCREEN_BANDS,
  SCREEN_SCREW,
  SCREEN_Y,
  SPOUT_BAR,
  SPOUT_NOZZLE,
  THERMOSTAT,
  VALVE_BODY,
  VALVE_COIL,
  VALVE_FRAME,
} from './profiles';
import { BANDS, HEX, SMALL, around, coil, halfAround, perforated, ring } from './solids';

const AXES = {
  boiler: ESPRESSO_GEOMETRY.boiler.x,
  group: ESPRESSO_GEOMETRY.basket.x,
  cup: ESPRESSO_GEOMETRY.cup.x,
  valve: ESPRESSO_GEOMETRY.valve.x,
  pump: ESPRESSO_GEOMETRY.pump.x,
  opv: ESPRESSO_GEOMETRY.opv.x,
} as const;

const HEATER = { radius: 0.0021, gain: 0.9, closeGain: 0.5, haloM: 0.03 } as const;
const HEAT = { idle: 0.3, pumping: 0.55, peak: 0.82, released: 0.7, lampOn: 0.5, lampGlow: 1.6 };
const HALO_X = [-0.09, -0.067, -0.044] as const;
const PISTON_MOTION = { stroke: 0.003, period: 0.25 } as const;
const PLUNGER_LIFT = 0.005;
const FLOW = { up: 3, down: -3, stripes: 0.9 } as const;
const PRESSURE_WARMTH = 0.15;
const FILL_PRESSURE_SHARE = 0.12;
const PRESSURE_VIEW = { near: 0.35, far: 0.6 } as const;
const GROUP_WATER_BOTTOM = HEADSPACE_WATER[0][1];
const HANDLE_TILT = toRadians(ESPRESSO_GEOMETRY.handle.tiltDeg);
const CUP_HANDLE_RADIUS = 0.0032;

function heaterShare(pose: EspressoPose): number {
  if (pose.pumpOn) return lerp(HEAT.pumping, HEAT.peak, pose.pressureShare);
  return lerp(HEAT.idle, HEAT.released, pose.venting);
}

function haloSpots(): Vec3[] {
  return HEATER_LOOP.filter((_, index) => index % 3 === 0).flatMap(([, y]) =>
    HALO_X.map((x): Vec3 => [x, y, 0]),
  );
}

class EspressoMachine implements MachineBuild {
  readonly id = 'espresso' as const;
  readonly root = new Group();
  readonly anchors = new Map<PartId, Object3D>();
  readonly hidden: Object3D[] = [];
  private readonly context: PartContext;
  private readonly puckPressure = { value: 0 };
  private heater!: MeshStandardMaterial;
  private halo!: HeatHalo;
  private lamp!: MeshStandardMaterial;
  private piston!: Mesh;
  private plunger!: Mesh;
  private supply!: Liquid;
  private pumpWater!: Liquid;
  private tankWater!: Liquid;
  private boilerWater!: Liquid;
  private groupWater!: Liquid;
  private grounds!: Grounds;
  private shot!: EspressoShot;
  private effects!: EspressoEffects;
  private closeUp = 1;
  private state: AssemblyState | null = null;

  constructor(context: PartContext) {
    this.context = context;
    this.root.name = 'espresso';
    this.root.position.x = MACHINE_ORIGINS.espresso;
  }

  *build(): Steps<MachineBuild> {
    this.flush(addHousing, addTank);
    this.root.add(interiorMesh(this.context, 'espressoMachine', unlitParts()));
    yield;
    this.addHydraulics();
    yield;
    this.addHead();
    yield;
    this.addBrew();
    yield;
    this.addLiquids();
    this.shot = new EspressoShot(this.context, this.root);
    this.effects = new EspressoEffects(this.context, this.root);
    this.hidden.push(...this.shot.hidden, ...this.effects.objects);
    ESPRESSO_PART_IDS.forEach((part) =>
      this.anchors.set(part, anchorAt(this.root, ...PART_POSITIONS[part])),
    );
    return this;
  }

  setState(state: AssemblyState): void {
    this.state = state;
    const pose = state.espresso;
    const seconds = effectClock(state.phase);
    const pumping = pose.pumpOn ? FLOW.stripes : 0;
    const warmth = pose.waterTint + PRESSURE_WARMTH * pose.pressureShare;
    this.supply.setFlow(pumping, seconds);
    this.pumpWater.setFlow(pumping, seconds);
    this.boilerWater.setTint(warmth);
    this.setGroup(pose, warmth, seconds);
    this.grounds.setWet(pose.puckWet);
    this.puckPressure.value = pose.pressureShare * this.closeness();
    this.shot.setState(pose, seconds);
    const stroke = Math.sin(FULL_TURN * cycleShare(seconds, PISTON_MOTION.period));
    this.piston.position.y = pose.pumpOn ? PISTON_MOTION.stroke * stroke : 0;
    this.plunger.position.y = pose.groupOpen ? PLUNGER_LIFT : 0;
    this.effects.setState(pose, seconds, this.closeness());
    this.setHeat(heaterShare(pose));
  }

  setSection(open: boolean): void {
    this.tankWater.setSection(open);
    this.shot.setSection(open);
  }

  setCloseUp(factor: number): void {
    this.closeUp = factor;
    if (this.state) this.setState(this.state);
  }

  private closeness(): number {
    return 1 - smoothstep(this.closeUp, PRESSURE_VIEW.near, PRESSURE_VIEW.far);
  }

  private setHeat(share: number): void {
    applyHeat(this.heater, share, HEATER.gain * lerp(HEATER.closeGain, 1, this.closeUp));
    this.halo.set(share);
    this.lamp.emissiveIntensity = share >= HEAT.lampOn ? HEAT.lampGlow : 0;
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

  private flush(...adders: ((parts: StaticParts) => void)[]): void {
    const parts = new StaticParts(this.context);
    adders.forEach((add) => add(parts));
    parts.flush(this.root);
  }

  private moving(part: PartId, geometry: BufferGeometry, finish: 'steel' | 'chrome'): Mesh {
    const mesh = trackedMesh(this.context, geometry, partMaterial(this.context, part, finish));
    this.root.add(mesh);
    return mesh;
  }

  private addHydraulics(): void {
    this.flush((parts) => {
      [PUMP_TUBE, PUMP_CAN, PUMP_HEAD].forEach((profile) =>
        parts.add('espressoPump', 'plasticDark', ring(profile, AXES.pump)),
      );
      coil(PUMP_COIL, AXES.pump).forEach((turn) => parts.add('espressoPump', 'coil', turn));
      parts.add('espressoOpv', 'brass', ring(OPV_BODY, AXES.opv, SMALL));
      parts.add('espressoOpv', 'brass', ring(OPV_NUT, AXES.opv, HEX));
      Object.values(PIPE_RUNS).forEach((points) =>
        parts.add('espressoMachine', 'copper', pipe(points)),
      );
    });
    this.piston = this.moving('espressoPump', around(PISTON, AXES.pump, SMALL), 'steel');
  }

  private addHead(): void {
    this.flush((parts) => {
      parts.add('espressoBoiler', 'brass', around(BOILER_OUTSIDE, AXES.boiler));
      parts.add('espressoBoiler', 'brass', around(BOILER_CAVITY, AXES.boiler, BANDS));
      BOILER_FITTINGS.boss.forEach((x) =>
        parts.add('espressoBoiler', 'brass', ring(BOILER_BOSS, x, HEX)),
      );
      BOILER_FITTINGS.thermostats.forEach((x) =>
        parts.add('espressoBoiler', 'brass', around(THERMOSTAT, x, SMALL)),
      );
      parts.add('espressoBoiler', 'heaterRing', tube(HEATER_LOOP, HEATER.radius), 'plain');
      [VALVE_BODY, ...VALVE_FRAME].forEach((profile) =>
        parts.add('espressoValve', 'plasticDark', ring(profile, AXES.valve, SMALL)),
      );
      coil(VALVE_COIL, AXES.valve).forEach((turn) => parts.add('espressoValve', 'coil', turn));
      parts.add('espressoGroup', PLATED, ring(GROUP_COLLAR, AXES.group));
      parts.add('espressoGroup', PLATED, ring(GROUP_BLOCK, AXES.group));
      parts.add('espressoGroup', PLATED, pipe(GROUP_PASSAGE));
      parts.add('espressoGroup', 'rubber', ring(GASKET, AXES.group));
      perforated(SCREEN_BANDS, SCREEN_Y, AXES.group).forEach((band) =>
        parts.add('espressoShowerScreen', 'steel', band),
      );
      parts.add('espressoShowerScreen', 'steel', around(SCREEN_SCREW, AXES.group, SMALL));
    });
    platedMaterial(this.context, 'espressoGroup');
    this.heater = partMaterial(this.context, 'espressoBoiler', 'heaterRing');
    this.halo = new HeatHalo(this.context, 'espressoBoiler', haloSpots(), HEATER.haloM);
    this.root.add(this.halo.points);
    this.lamp = partMaterial(this.context, 'espressoMachine', LAMP_FINISH, 'shell');
    this.root.add(trackedMesh(this.context, rocker(LAMP_Z), this.lamp));
    this.plunger = this.moving('espressoValve', around(PLUNGER, AXES.valve, SMALL), 'chrome');
  }

  private addBrew(): void {
    this.flush((parts) => {
      parts.add('espressoBasket', 'steel', ring(BASKET_WALL, AXES.group));
      perforated(BASKET_BANDS, BASKET_FLOOR_Y, AXES.group).forEach((band) =>
        parts.add('espressoBasket', 'steel', band),
      );
      parts.add('espressoPortafilter', PLATED, ring(PORTAFILTER, AXES.group));
      parts.add('espressoPortafilter', PLATED, this.spoutBar());
      [-1, 1].forEach((side) =>
        parts.add(
          'espressoPortafilter',
          PLATED,
          ring(SPOUT_NOZZLE, 0, SMALL).translate(AXES.group, 0, side * SPOUT_BAR.nozzleZ),
        ),
      );
      parts.add('espressoPortafilter', 'bakelite', this.handle(), 'plain');
      parts.add('espressoCup', PORCELAIN, around(CUP_SHELL, AXES.cup));
      parts.add(
        'espressoCup',
        PORCELAIN,
        tube(CUP_HANDLE, CUP_HANDLE_RADIUS).rotateY(CUP_HANDLE_TURN).translate(AXES.cup, 0, 0),
      );
    });
    platedMaterial(this.context, 'espressoPortafilter');
    this.grounds = new Grounds(
      this.context,
      'espressoPuck',
      halfAround(PUCK, AXES.group),
      PUCK_Y,
      'above',
    );
    pressurePuck(this.grounds.mesh.material as Material, this.puckPressure);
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

  private liquid(part: PartId, half: BufferGeometry, full?: BufferGeometry, flowRate = 0): Liquid {
    const created = new Liquid(
      this.context,
      full
        ? { part, kind: 'water', half, full, flowRate }
        : { part, kind: 'water', half, flowRate },
    );
    this.root.add(...created.meshes);
    if (created.full) this.hidden.push(created.full);
    return created;
  }

  private addLiquids(): void {
    this.tankWater = this.liquid('espressoTank', tankWater(false), tankWater(true));
    this.pumpWater = this.liquid(
      'espressoPump',
      halfAround(PUMP_WATER, AXES.pump, SMALL),
      undefined,
      FLOW.up,
    );
    this.supply = this.liquid('espressoMachine', waterIn(WATER_RUNS.supply), undefined, FLOW.up);
    this.boilerWater = this.liquid(
      'espressoBoiler',
      mergeGeometries([halfAround(BOILER_WATER, AXES.boiler), waterIn(WATER_RUNS.fitting)]),
    );
    this.groupWater = this.liquid(
      'espressoGroup',
      mergeGeometries([
        halfAround(HEADSPACE_WATER, AXES.group),
        halfAround(CAVITY_WATER, AXES.group),
        waterIn(WATER_RUNS.groupLine),
      ]),
      undefined,
      FLOW.down,
    );
    this.hidden.push(this.groupWater.half);
  }
}

export function buildEspresso(context: PartContext): Steps<MachineBuild> {
  return new EspressoMachine(context).build();
}
