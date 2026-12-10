import { CylinderGeometry, ExtrudeGeometry, Group, Shape } from 'three';
import type { BufferGeometry, MeshStandardMaterial, Object3D } from 'three';
import { FULL_TURN, clamp, lerp, smoothstep, toRadians } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { anchorAt } from '@core/scene/parts';
import { MOKA_PART_IDS } from '../../../ids';
import type { AssemblyState, MokaPose, PartId } from '../../../ids';
import { MACHINE_ORIGINS, MOKA_GEOMETRY, PART_POSITIONS } from '../../../model/layout';
import { MOKA_FINAL_ML, MOKA_TUBE_END_SHARE } from '../../../model/recipes';
import { machineSeconds } from '../../../model/timeMap';
import { levelAtVolume, levelTable } from '../../geometry/levels';
import type { Vec3 } from '../../geometry/meshBuilder';
import { halfRing, halfSolid, polygonArea, revolve } from '../../geometry/revolve';
import type { Profile, RevolveOptions } from '../../geometry/revolve';
import { effectClock } from '../effects/clock';
import { HeatHalo, applyHeat } from '../effects/heat';
import { Grounds } from '../grounds';
import { Liquid } from '../liquid';
import { StaticParts, partMaterial } from '../context';
import type { MachineBuild, PartContext } from '../context';
import { MokaEffects, lidTilt } from './mokaEffects';
import { MOKA_FINISHES } from './mokaFinishes';
import {
  AIR_SPACE,
  BASKET_FLOOR_Y,
  BED_TOP_Y,
  BOILER_FLOOR_Y,
  BOILER_INSIDE,
  BOILER_OUTSIDE,
  BOILER_WATER,
  BURNER_BODY,
  BURNER_COIL,
  BURNER_PLATE,
  BURNER_TRIM,
  CHAMBER_FLOOR_Y,
  CHAMBER_INSIDE,
  CHAMBER_OUTSIDE,
  CHAMBER_WALL,
  COIL_RING,
  COLUMN_CAP,
  COLUMN_COFFEE,
  COLUMN_FILM,
  COLUMN_FOOT_Y,
  COLUMN_RADII,
  COLUMN_TUBE,
  COLUMN_WINDOW,
  FUNNEL,
  GASKET,
  GROUNDS_BED,
  KNOB,
  LID,
  MOKA_SIDES,
  PLATE_SOLID_BANDS,
  PLATE_Y,
  ROUND_SIDES,
  TOP_COFFEE,
  TUBE_WATER,
  VALVE_BODY,
  VALVE_SEAT,
  WAIST_SEAM,
  WAIST_THREAD,
} from './profiles';

const FACETED: RevolveOptions = { sides: MOKA_SIDES, facets: true };
const ROUND: RevolveOptions = { sides: ROUND_SIDES };
const SMALL_ROUND: RevolveOptions = { sides: 20 };
const HEX: RevolveOptions = { sides: 6, facets: true };
const WINDOW_HALF_WIDTH = toRadians(32);
const COIL = {
  gain: 1.15,
  peak: 0.85,
  warmS: 60,
  haloSpots: 64,
  haloM: 0.024,
  haloShare: 0.6,
} as const;
const PATH_STAGES = 3;
const NO_LEVEL = -1;
const CLIMB_FLOW = 0.7;

const VALVE = { angle: toRadians(-45), wallApothem: 0.0397, innerApothem: 0.0366 } as const;
const HANDLE = { depth: 0.016, bevel: 0.003, segments: 4 } as const;
const SPOUT = { depth: 0.014, bevel: 0.0015 } as const;
const HINGE = { x: -0.0475, y: 0.1932, radius: 0.0022, length: 0.014 } as const;
const BURNER_KNOB = { radius: 0.009, depth: 0.012, y: 0.024, z: 0.09 } as const;

function boilerLevel(share: number): number {
  const tubeEnd = MOKA_GEOMETRY.tubeEndY;
  if (share <= MOKA_TUBE_END_SHARE) {
    return lerp(BOILER_FLOOR_Y, tubeEnd, share / MOKA_TUBE_END_SHARE);
  }
  const above = (share - MOKA_TUBE_END_SHARE) / (1 - MOKA_TUBE_END_SHARE);
  return lerp(tubeEnd, MOKA_GEOMETRY.fillY, above);
}

function stage(pathFill: number, index: number): number {
  return clamp(pathFill * PATH_STAGES - index, 0, 1);
}

function handleShape(): Shape {
  const shape = new Shape();
  shape.moveTo(-0.044, 0.1885);
  shape.lineTo(-0.079, 0.1895);
  shape.quadraticCurveTo(-0.101, 0.188, -0.105, 0.163);
  shape.quadraticCurveTo(-0.106, 0.139, -0.09, 0.13);
  shape.lineTo(-0.0835, 0.1345);
  shape.quadraticCurveTo(-0.0905, 0.15, -0.0895, 0.165);
  shape.quadraticCurveTo(-0.0885, 0.178, -0.075, 0.1785);
  shape.lineTo(-0.044, 0.177);
  shape.closePath();
  return shape;
}

function spoutShape(): Shape {
  const shape = new Shape();
  shape.moveTo(0.0425, 0.17);
  shape.lineTo(0.0462, 0.192);
  shape.lineTo(0.0575, 0.1935);
  shape.lineTo(0.0592, 0.1918);
  shape.quadraticCurveTo(0.051, 0.186, 0.0455, 0.17);
  shape.closePath();
  return shape;
}

function extrudeCentred(shape: Shape, depth: number, bevel: number): BufferGeometry {
  const geometry = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: HANDLE.segments,
    curveSegments: 10,
  });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

function coilSpots(): Vec3[] {
  return Array.from({ length: COIL.haloSpots }, (_, index) => {
    const angle = (index / COIL.haloSpots) * FULL_TURN;
    return [COIL_RING.radius * Math.cos(angle), COIL_RING.y, COIL_RING.radius * Math.sin(angle)];
  });
}

function plateGeometry(): BufferGeometry[] {
  const [bottom, top] = PLATE_Y;
  return PLATE_SOLID_BANDS.map(([inner, outer]) =>
    inner === 0
      ? revolve(
          [
            [0, bottom],
            [outer, bottom],
            [outer, top],
            [0, top],
          ],
          SMALL_ROUND,
        )
      : revolve(
          [
            [inner, bottom],
            [outer, bottom],
            [outer, top],
            [inner, top],
          ],
          { ...ROUND, closed: true },
        ),
  );
}

function valveGeometry(profile: Profile, apothem: number, options: RevolveOptions): BufferGeometry {
  const geometry = revolve(profile, options);
  geometry.rotateZ(-Math.PI / 2);
  geometry.rotateY(-VALVE.angle);
  geometry.translate(
    apothem * Math.cos(VALVE.angle),
    MOKA_GEOMETRY.valve.y,
    apothem * Math.sin(VALVE.angle),
  );
  return geometry;
}

function columnGeometry(): BufferGeometry[] {
  const [windowBottom, windowTop] = COLUMN_WINDOW;
  const window = COLUMN_TUBE(windowBottom, windowTop);
  const backSpan = [Math.PI + WINDOW_HALF_WIDTH, 2 * Math.PI - WINDOW_HALF_WIDTH] as const;
  const frontSpan = [WINDOW_HALF_WIDTH, Math.PI - WINDOW_HALF_WIDTH] as const;
  return [
    revolve(COLUMN_TUBE(CHAMBER_FLOOR_Y, windowBottom), { ...SMALL_ROUND, closed: true }),
    revolve(window, { ...SMALL_ROUND, closed: true, arc: backSpan }),
    revolve(window, { ...SMALL_ROUND, closed: true, arc: frontSpan }),
    revolve(COLUMN_CAP, SMALL_ROUND),
  ];
}

class MokaPot implements MachineBuild {
  readonly id = 'moka' as const;
  readonly root = new Group();
  readonly anchors = new Map<PartId, Object3D>();
  readonly hidden: Object3D[] = [];
  private readonly context: PartContext;
  private readonly lid = new Group();
  private readonly topTable = levelTable(
    CHAMBER_WALL,
    (apothem) => polygonArea(apothem, MOKA_SIDES) - Math.PI * COLUMN_RADII.outer ** 2,
  );
  private ring!: MeshStandardMaterial;
  private boilerWater!: Liquid;
  private tubeWater!: Liquid;
  private airSpace!: Liquid;
  private columnCoffee!: Liquid;
  private columnFilm!: Liquid;
  private topCoffee!: Liquid;
  private grounds!: Grounds;
  private effects!: MokaEffects;
  private halo!: HeatHalo;

  constructor(context: PartContext) {
    this.context = context;
    this.root.name = 'moka';
    this.root.position.x = MACHINE_ORIGINS.moka;
  }

  *build(): Steps<MachineBuild> {
    this.addBurner();
    yield;
    this.addBody();
    yield;
    this.addInternals();
    yield;
    this.addLiquids();
    this.effects = new MokaEffects(this.context, this.root);
    this.hidden.push(...this.effects.objects);
    MOKA_PART_IDS.forEach((part) =>
      this.anchors.set(part, anchorAt(this.root, ...PART_POSITIONS[part])),
    );
    return this;
  }

  setState(state: AssemblyState): void {
    const pose = state.moka;
    const seconds = effectClock(state.phase);
    const boiler = boilerLevel(pose.boilerWater);
    this.boilerWater.setLevel(boiler).setTint(pose.waterTint);
    this.airSpace.setFloor(boiler).setGas(pose.pressureShare);
    this.setPath(pose, boiler, seconds);
    const coffee =
      pose.topCoffee > 0 ? levelAtVolume(this.topTable, pose.topCoffee * MOKA_FINAL_ML) : NO_LEVEL;
    this.topCoffee.setLevel(coffee);
    this.effects.setState(pose, seconds, { boiler, coffee });
    this.lid.rotation.z = lidTilt(pose.sputter, seconds);
    this.setHeat(COIL.peak * smoothstep(machineSeconds('moka', state.phase), 0, COIL.warmS));
  }

  setSection(): void {}

  setCloseUp(): void {}

  private setHeat(share: number): void {
    applyHeat(this.ring, share, COIL.gain);
    this.halo.set(share * COIL.haloShare);
  }

  private setPath(pose: MokaPose, boiler: number, seconds: number): void {
    const rise = stage(pose.pathFill, 0);
    const tubeTop = boiler < MOKA_GEOMETRY.tubeEndY ? NO_LEVEL : lerp(boiler, BASKET_FLOOR_Y, rise);
    const climbing = pose.pathFill > 0 ? CLIMB_FLOW : 0;
    const flowing = pose.columnFlow > 0 ? pose.columnFlow : climbing;
    this.tubeWater.setLevel(tubeTop).setTint(pose.waterTint).setFlow(flowing, seconds);
    this.grounds.setWet(stage(pose.pathFill, 1));
    const climb = stage(pose.pathFill, 2);
    this.columnCoffee
      .setLevel(climb > 0 ? lerp(COLUMN_FOOT_Y, COLUMN_WINDOW[1], climb) : NO_LEVEL)
      .setFlow(flowing, seconds);
    this.columnFilm.setShown(pose.columnFlow > 0).setFlow(pose.columnFlow, seconds);
  }

  private addBurner(): void {
    const parts = new StaticParts(this.context);
    parts.add('mokaBurner', 'burner', revolve(BURNER_BODY, ROUND), 'plain');
    parts.add('mokaBurner', 'steel', revolve(BURNER_TRIM, { ...ROUND, closed: true }), 'plain');
    const knob = new CylinderGeometry(BURNER_KNOB.radius, BURNER_KNOB.radius, BURNER_KNOB.depth, 20)
      .rotateX(Math.PI / 2)
      .translate(0, BURNER_KNOB.y, BURNER_KNOB.z);
    parts.add('mokaBurner', 'bakelite', knob, 'plain');
    parts.add('mokaBurner', 'burner', revolve(BURNER_PLATE, ROUND), 'plain');
    parts.add(
      'mokaBurner',
      'heaterRing',
      revolve(BURNER_COIL, { ...ROUND, closed: true }),
      'plain',
    );
    parts.flush(this.root);
    this.ring = partMaterial(this.context, 'mokaBurner', 'heaterRing');
    this.halo = new HeatHalo(this.context, 'mokaBurner', coilSpots(), COIL.haloM);
    this.root.add(this.halo.points);
  }

  private addBody(): void {
    const parts = new StaticParts(this.context);
    const { body, cast, bakelite } = MOKA_FINISHES;
    parts.add('mokaBoiler', body, revolve(BOILER_OUTSIDE, FACETED));
    parts.add('mokaBoiler', cast, revolve(BOILER_INSIDE, FACETED));
    parts.add('mokaTopChamber', body, revolve(CHAMBER_OUTSIDE, FACETED));
    parts.add('mokaTopChamber', body, extrudeCentred(spoutShape(), SPOUT.depth, SPOUT.bevel));
    parts.add('mokaTopChamber', cast, revolve(CHAMBER_INSIDE, FACETED));
    parts.add('mokaTopChamber', cast, revolve(WAIST_SEAM, { ...FACETED, closed: true }));
    parts.add('mokaTopChamber', cast, revolve(WAIST_THREAD, { ...FACETED, closed: true }));
    parts.add(
      'mokaPot',
      bakelite,
      extrudeCentred(handleShape(), HANDLE.depth, HANDLE.bevel),
      'plain',
    );
    parts.add('mokaValve', 'brass', valveGeometry(VALVE_BODY, VALVE.wallApothem, HEX), 'plain');
    parts.add(
      'mokaValve',
      'brass',
      valveGeometry(VALVE_SEAT, VALVE.innerApothem, { ...SMALL_ROUND, closed: true }),
      'plain',
    );
    parts.flush(this.root);
    this.addLid();
  }

  private addLid(): void {
    const parts = new StaticParts(this.context);
    const hinge = new CylinderGeometry(HINGE.radius, HINGE.radius, HINGE.length, 12)
      .rotateX(Math.PI / 2)
      .translate(HINGE.x, HINGE.y, 0);
    parts.add('mokaPot', MOKA_FINISHES.body, revolve(LID, FACETED));
    parts.add('mokaPot', MOKA_FINISHES.bakelite, revolve(KNOB, FACETED), 'plain');
    parts.add('mokaPot', 'aluminium', hinge, 'plain');
    const hinged = new Group();
    hinged.position.set(-HINGE.x, -HINGE.y, 0);
    parts.flush(hinged);
    this.lid.position.set(HINGE.x, HINGE.y, 0);
    this.lid.add(hinged);
    this.root.add(this.lid);
  }

  private addInternals(): void {
    const parts = new StaticParts(this.context);
    parts.add('mokaFunnel', 'aluminium', revolve(FUNNEL, { ...ROUND, closed: true }));
    parts.add('mokaGasket', 'rubber', revolve(GASKET, { ...ROUND, closed: true }));
    plateGeometry().forEach((geometry) => parts.add('mokaFilterPlate', 'steel', geometry));
    columnGeometry().forEach((geometry) => parts.add('mokaColumn', 'aluminium', geometry));
    parts.flush(this.root);
    this.grounds = new Grounds(
      this.context,
      'mokaGrounds',
      halfSolid(GROUNDS_BED, ROUND),
      [BASKET_FLOOR_Y, BED_TOP_Y],
      'below',
    );
    this.root.add(this.grounds.mesh);
  }

  private addLiquids(): void {
    const liquid = (
      part: PartId,
      kind: 'water' | 'coffee' | 'gas',
      half: BufferGeometry,
      flowRate = 0,
    ) => {
      const created = new Liquid(this.context, { part, kind, half, flowRate });
      this.root.add(...created.meshes);
      return created;
    };
    this.boilerWater = liquid('mokaBoiler', 'water', halfSolid(BOILER_WATER, FACETED));
    this.airSpace = liquid('mokaAirSpace', 'gas', halfRing(AIR_SPACE, FACETED));
    this.tubeWater = liquid('mokaFunnel', 'water', halfSolid(TUBE_WATER, SMALL_ROUND), 3);
    this.columnCoffee = liquid('mokaColumn', 'coffee', halfSolid(COLUMN_COFFEE, SMALL_ROUND), 3);
    this.columnFilm = liquid('mokaColumn', 'coffee', halfRing(COLUMN_FILM, SMALL_ROUND), -2);
    this.topCoffee = liquid('mokaTopChamber', 'coffee', halfRing(TOP_COFFEE, FACETED));
    this.hidden.push(this.columnFilm.half);
  }
}

export function buildMoka(context: PartContext): Steps<MachineBuild> {
  return new MokaPot(context).build();
}
