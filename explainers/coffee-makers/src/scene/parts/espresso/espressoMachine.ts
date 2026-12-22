import { CapsuleGeometry, Group } from 'three';
import type { BufferGeometry, Material, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { FULL_TURN, clamp, lerp, smoothstep, toRadians } from '@core/math';
import { meshOf } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { anchorAt } from '@core/scene/parts';
import { ESPRESSO_PART_IDS } from '../../../ids';
import type { AssemblyState, EspressoPose, PartId } from '../../../ids';
import { ESPRESSO_GEOMETRY, MACHINE_ORIGINS, PART_POSITIONS } from '../../../model/layout';
import { mergeGeometries } from '../../geometry/merge';
import { halfSolid, revolve } from '../../geometry/revolve';
import type { Profile, RevolveOptions } from '../../geometry/revolve';
import { cycleShare, effectClock } from '../effects/clock';
import { HeatHalo, applyHeat } from '../effects/heat';
import { Grounds } from '../grounds';
import { Liquid, flowingDown } from '../liquid';
import { StaticParts, partMaterial } from '../context';
import type { Look, MachineBuild, PartContext } from '../context';
import { EspressoEffects, EspressoShot } from './espressoEffects';
import { LAMP, PLATED, PORCELAIN, platedMaterial, pressurePuck } from './espressoLooks';
import { LAMP_Z, addHousing, addTank, interior, rocker, tankWater } from './housing';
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
  CUP_COFFEE,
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
  ROUND_SIDES,
  SMALL_SIDES,
  BAND_SIDES,
  COIL_SIDES,
} from './profiles';
import type { Band, CoilSpec, Span } from './profiles';

const AXES = {
  boiler: ESPRESSO_GEOMETRY.boiler.x,
  group: ESPRESSO_GEOMETRY.basket.x,
  cup: ESPRESSO_GEOMETRY.cup.x,
  valve: ESPRESSO_GEOMETRY.valve.x,
  pump: ESPRESSO_GEOMETRY.pump.x,
  opv: ESPRESSO_GEOMETRY.opv.x,
} as const;

const HEATER = { radius: 0.0021, gain: 0.9, closeGain: 0.5, haloM: 0.042 } as const;
const HEAT = { idle: 0.3, pumping: 0.55, peak: 0.82, released: 0.7, lampOn: 0.5, lampGlow: 1.6 };
const PISTON_MOTION = { stroke: 0.003, period: 0.25 } as const;
const PLUNGER_LIFT = 0.005;
const FLOW = { rate: 3, stripes: 0.9 } as const;
const PRESSURE_WARMTH = 0.15;
const FILL_PRESSURE_SHARE = 0.12;
const PRESSURE_VIEW = { near: 0.35, far: 0.6 } as const;
const GROUP_WATER_BOTTOM = HEADSPACE_WATER[0][1];
const HANDLE_TILT = toRadians(ESPRESSO_GEOMETRY.handle.tiltDeg);
const CUP_HANDLE_RADIUS = 0.0032;

type Batch = readonly [PartId, Parameters<StaticParts['add']>[1], readonly BufferGeometry[], Look?];

const ROUND: RevolveOptions = { sides: ROUND_SIDES };
const SMALL: RevolveOptions = { sides: SMALL_SIDES };
const BANDS: RevolveOptions = { sides: BAND_SIDES };
const COIL: RevolveOptions = { sides: COIL_SIDES };
const HEX: RevolveOptions = { sides: 6, facets: true };

function around(profile: Profile, axis: number, options: RevolveOptions = ROUND): BufferGeometry {
  return revolve(profile, options).translate(axis, 0, 0);
}

function ring(profile: Profile, axis: number, options: RevolveOptions = ROUND): BufferGeometry {
  return around(profile, axis, { ...options, closed: true });
}

function halfAround(profile: Profile, axis: number, options = ROUND): BufferGeometry {
  return halfSolid(profile, options).translate(axis, 0, 0);
}

function disc(inner: number, outer: number, [bottom, top]: Span): Profile {
  return [
    [inner, bottom],
    [outer, bottom],
    [outer, top],
    [inner, top],
  ];
}

function coil({ radii, span, turns, gap }: CoilSpec, axis: number): BufferGeometry[] {
  const pitch = (span[1] - span[0]) / turns;
  return Array.from({ length: turns }, (_, turn) => {
    const bottom = span[0] + turn * pitch;
    return ring(disc(radii[0], radii[1], [bottom, bottom + pitch - gap]), axis, COIL);
  });
}

function perforated(bands: readonly Band[], span: Span, axis: number): BufferGeometry[] {
  return bands.map(([inner, outer]) =>
    inner === 0
      ? around(disc(0, outer, span), axis, SMALL)
      : ring(disc(inner, outer, span), axis, BANDS),
  );
}

function heaterShare(pose: EspressoPose): number {
  if (pose.pumpOn) return lerp(HEAT.pumping, HEAT.peak, pose.pressureShare);
  return lerp(HEAT.idle, HEAT.released, pose.venting);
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
    this.root.add(interior(this.context));
    yield;
    this.addHydraulics();
    yield;
    this.addHead();
    yield;
    this.addBrew();
    yield;
    this.addLiquids();
    const cup = { half: halfAround(CUP_COFFEE, AXES.cup), full: around(CUP_COFFEE, AXES.cup) };
    this.shot = new EspressoShot(this.context, this.root, cup);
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

  private addBatches(batches: readonly Batch[]): void {
    this.flush((parts) =>
      batches.forEach(([part, finish, solids, look]) =>
        solids.forEach((solid) => parts.add(part, finish, solid, look)),
      ),
    );
  }

  private flush(...adders: ((parts: StaticParts) => void)[]): void {
    const parts = new StaticParts(this.context);
    adders.forEach((add) => add(parts));
    parts.flush(this.root);
  }

  private moving(part: PartId, geometry: BufferGeometry): Mesh {
    const mesh = meshOf(this.context, geometry, partMaterial(this.context, part, 'steel'));
    this.root.add(mesh);
    return mesh;
  }

  private addHydraulics(): void {
    this.addBatches([
      [
        'espressoPump',
        'plasticDark',
        [PUMP_TUBE, PUMP_CAN, PUMP_HEAD].map((p) => ring(p, AXES.pump)),
      ],
      ['espressoPump', 'coil', coil(PUMP_COIL, AXES.pump)],
      ['espressoOpv', 'brass', [ring(OPV_BODY, AXES.opv, SMALL), ring(OPV_NUT, AXES.opv, HEX)]],
      ['espressoMachine', 'copper', Object.values(PIPE_RUNS).map((points) => pipe(points))],
    ]);
    this.piston = this.moving('espressoPump', around(PISTON, AXES.pump, SMALL));
  }

  private addHead(): void {
    const { boss, thermostats } = BOILER_FITTINGS;
    this.addBatches([
      [
        'espressoBoiler',
        'brass',
        [
          around(BOILER_OUTSIDE, AXES.boiler),
          around(BOILER_CAVITY, AXES.boiler, BANDS),
          ...boss.map((x) => ring(BOILER_BOSS, x, HEX)),
          ...thermostats.map((x) => around(THERMOSTAT, x, SMALL)),
        ],
      ],
      ['espressoBoiler', 'heaterRing', [tube(HEATER_LOOP, HEATER.radius)], 'plain'],
      [
        'espressoValve',
        'plasticDark',
        [VALVE_BODY, ...VALVE_FRAME].map((p) => ring(p, AXES.valve, SMALL)),
      ],
      ['espressoValve', 'coil', coil(VALVE_COIL, AXES.valve)],
      ['espressoGroup', PLATED, [GROUP_COLLAR, GROUP_BLOCK].map((p) => ring(p, AXES.group))],
      ['espressoGroup', PLATED, [pipe(GROUP_PASSAGE)]],
      ['espressoGroup', 'rubber', [ring(GASKET, AXES.group)]],
      ['espressoShowerScreen', 'steel', perforated(SCREEN_BANDS, SCREEN_Y, AXES.group)],
      ['espressoShowerScreen', 'steel', [around(SCREEN_SCREW, AXES.group, SMALL)]],
    ]);
    platedMaterial(this.context, 'espressoGroup');
    this.heater = partMaterial(this.context, 'espressoBoiler', 'heaterRing');
    this.halo = new HeatHalo(this.context, 'espressoBoiler', HEATER_LOOP, HEATER.haloM);
    this.root.add(this.halo.points);
    this.lamp = partMaterial(this.context, 'espressoMachine', LAMP, 'shell');
    this.root.add(meshOf(this.context, rocker(LAMP_Z), this.lamp));
    this.plunger = this.moving('espressoValve', around(PLUNGER, AXES.valve, SMALL));
  }

  private addBrew(): void {
    const nozzle = (side: number) =>
      ring(SPOUT_NOZZLE, 0, SMALL).translate(AXES.group, 0, side * SPOUT_BAR.nozzleZ);
    const handle = tube(CUP_HANDLE, CUP_HANDLE_RADIUS).rotateY(CUP_HANDLE_TURN);
    this.addBatches([
      ['espressoBasket', 'steel', [ring(BASKET_WALL, AXES.group)]],
      ['espressoBasket', 'steel', perforated(BASKET_BANDS, BASKET_FLOOR_Y, AXES.group)],
      ['espressoPortafilter', PLATED, [ring(PORTAFILTER, AXES.group), this.spoutBar()]],
      ['espressoPortafilter', PLATED, [nozzle(-1), nozzle(1)]],
      ['espressoPortafilter', 'bakelite', [this.handle()], 'plain'],
      ['espressoCup', PORCELAIN, [around(CUP_SHELL, AXES.cup), handle.translate(AXES.cup, 0, 0)]],
    ]);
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
    const created = new Liquid(this.context, { part, kind: 'water', half, full, flowRate });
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
      FLOW.rate,
    );
    this.supply = this.liquid('espressoMachine', waterIn(WATER_RUNS.supply), undefined, FLOW.rate);
    this.boilerWater = this.liquid(
      'espressoBoiler',
      mergeGeometries([halfAround(BOILER_WATER, AXES.boiler), waterIn(WATER_RUNS.fitting)]),
    );
    this.groupWater = this.liquid(
      'espressoGroup',
      mergeGeometries([
        flowingDown(halfAround(HEADSPACE_WATER, AXES.group)),
        flowingDown(halfAround(CAVITY_WATER, AXES.group)),
        waterIn(WATER_RUNS.groupLine),
      ]),
      undefined,
      FLOW.rate,
    );
    this.hidden.push(this.groupWater.half);
  }
}

export function buildEspresso(context: PartContext): Steps<MachineBuild> {
  return new EspressoMachine(context).build();
}
