import { Group, Object3D } from 'three';
import type { Box3, IUniform } from 'three';
import { smoothstep, toRadians } from '@core/math';
import { regionFromSpec } from '@core/scene/regions';
import { ResourceTracker } from '@core/scene/resources';
import { runPaced } from '@core/scene/pacing';
import type { Steps } from '@core/scene/pacing';
import { PART_IDS } from '../ids';
import type { AssemblyState, PartId, RegionId } from '../ids';
import {
  BIG_RADIATOR,
  EXCHANGERS,
  PUMP_PLACE,
  REGION_BOXES,
  SIDES,
  WING,
  sideSign,
  toScene,
} from '../model';
import type { ScenePoint } from '../model';
import type { Assembly, AssemblyResources, Compile } from './assembly';
import type { PartContext } from './parts/context';
import type { DetailBuilder, DetailId, DetailPart, Shot } from './parts/detail';
import { createSpaceUniforms, exposureAt, lampLevel } from './parts/space';
import { buildStation } from './station';
import type { Station } from './station';

const EASE_SECONDS = { look: 0.6, walls: 0.8 } as const;
const DAWN_SWEEP = 0.001;
const [HINGE_X, HINGE_Y] = toScene(BIG_RADIATOR.axis);
const PACK_MIDDLE_X = HINGE_X - BIG_RADIATOR.length / 2;
const PORT_PACK_Z = sideSign('port') * BIG_RADIATOR.packY;
const HARMONY_HULL_AHEAD_OF_THE_CUT: ScenePoint = [11.4, -2.9, -1.3];

const LABEL_PLACES: Readonly<Record<PartId, ScenePoint>> = {
  truss: [0, 2.3, 3],
  modules: HARMONY_HULL_AHEAD_OF_THE_CUT,
  solarWings: [0, 9, sideSign('port') * WING.outerY],
  rollOutArrays: [1, 9, sideSign('port') * WING.innerY],
  smallRadiators: [0, -9, -28.9],
  radiatorsA: [PACK_MIDDLE_X, HINGE_Y, -PORT_PACK_Z],
  radiatorsB: [PACK_MIDDLE_X, HINGE_Y, PORT_PACK_Z],
  joint: [HINGE_X, HINGE_Y, PORT_PACK_Z],
  loopA: [0.95, 0, 6],
  loopB: [0.95, 0, -6],
  rack: [7.6, -4.4, -0.6],
  coldPlate: [7.4, -4.8, -0.8],
  waterLoop: [6.8, -4.2, -1],
  exchangerA: EXCHANGERS.starboard.centre,
  exchangerB: EXCHANGERS.port.centre,
  pumpModule: PUMP_PLACE.centre,
  pump: [0.9, -0.5, -9.4],
  tank: [0.9, -0.3, -10],
  valve: [0.9, -0.8, -9.2],
  bypass: [0.9, -0.9, -9.7],
  fluidLines: [1.1, -0.4, -10.6],
  jumperBox: [1.05, 0.4, -11.4],
  sparePump: [3, -0.5, -9.6],
  arm: [2.5, 0.4, 4.2],
  walkers: [3, 0.4, -9.6],
};

class SteadyFade {
  private readonly shown: IUniform<number>;
  private readonly seconds: number;
  private share: number;
  goal: number;

  constructor(shown: IUniform<number>, seconds: number, start: number) {
    this.shown = shown;
    this.seconds = seconds;
    this.goal = start;
    this.share = start;
    shown.value = start;
  }

  step(deltaSeconds: number): boolean {
    if (this.share === this.goal) return false;
    const reach = deltaSeconds / this.seconds;
    this.share =
      this.goal > this.share
        ? Math.min(this.goal, this.share + reach)
        : Math.max(this.goal, this.share - reach);
    this.shown.value = smoothstep(this.share);
    return true;
  }
}

function placed(place: ScenePoint): Object3D {
  const object = new Object3D();
  object.position.set(...place);
  return object;
}

class SpaceStationAssembly implements Assembly {
  readonly root = new Group();
  private readonly resources: AssemblyResources;
  private readonly context: PartContext;
  private readonly station: Station;
  private readonly labels: Map<PartId, Object3D>;
  private readonly exposure: number;
  private readonly details = new Map<DetailId, DetailPart>();
  private readonly look: SteadyFade;
  private readonly cut: SteadyFade;
  private compile: Compile | null = null;
  private lastBuild: Promise<void> = Promise.resolve();
  private state: AssemblyState;
  private isDisposed = false;

  constructor(
    resources: AssemblyResources,
    context: PartContext,
    station: Station,
    state: AssemblyState,
  ) {
    this.resources = resources;
    this.context = context;
    this.station = station;
    this.state = state;
    this.exposure = resources.renderer.toneMappingExposure;
    const { uInfrared, uCut } = context.space;
    this.look = new SteadyFade(uInfrared, EASE_SECONDS.look, state.look === 'infrared' ? 1 : 0);
    this.cut = new SteadyFade(uCut, EASE_SECONDS.walls, 0);
    this.labels = new Map(PART_IDS.map((id) => [id, placed(LABEL_PLACES[id])]));
    this.root.add(station.earth, station.root, ...this.labels.values());
    this.setState(state);
  }

  setState(state: AssemblyState): void {
    this.state = state;
    const { orbit, wings } = state.run;
    const { station, context, resources } = this;
    station.setAlpha(toRadians(orbit.alpha));
    station.setBeta(toRadians(orbit.beta));
    SIDES.forEach((side) => {
      station.setRadiatorAngle(side, toRadians(wings[side].joint));
      station.setRadiatorGlow(side, wings[side].glow);
    });
    station.setSun(orbit.sun, DAWN_SWEEP * orbit.dawn);
    this.look.goal = state.look === 'infrared' ? 1 : 0;
    this.cut.goal = state.view.walls || !this.details.has('inside') ? 0 : 1;
    context.space.uTime.value = orbit.ground;
    context.space.uNight.value = 1 - orbit.sunlight;
    resources.renderer.toneMappingExposure = exposureAt(orbit);
    this.details.forEach((detail) => detail.setState(state));
  }

  update(deltaSeconds: number, shot: Shot): boolean {
    this.station.update(this.resources.camera);
    const moving = [
      this.look.step(deltaSeconds),
      this.cut.step(deltaSeconds),
      ...[...this.details.values()].map((detail) => detail.update(deltaSeconds, shot)),
    ].some((easing) => easing);
    const { uCut, uSpill } = this.context.space;
    uSpill.value = uCut.value * lampLevel(this.state.run.orbit);
    return moving;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.labels;
  }

  region(id: RegionId): Box3 {
    return regionFromSpec(REGION_BOXES[id]);
  }

  compileDetailsWith(compile: Compile): void {
    this.compile = compile;
  }

  addDetail(id: DetailId, build: DetailBuilder): Promise<void> {
    const added = this.lastBuild.then(() => this.buildDetail(id, build));
    this.lastBuild = added.catch(() => {});
    return added;
  }

  dispose(): void {
    this.isDisposed = true;
    this.root.removeFromParent();
    this.details.forEach((detail) => detail.dispose());
    this.context.tracker.dispose();
    this.resources.renderer.toneMappingExposure = this.exposure;
  }

  private async buildDetail(id: DetailId, build: DetailBuilder): Promise<void> {
    if (this.isDisposed) return;
    const detail = await runPaced(build(this.context, this.state));
    if (!this.isDisposed) await this.compile?.(detail.root);
    if (this.isDisposed) detail.dispose();
    else this.show(id, detail);
  }

  private show(id: DetailId, detail: DetailPart): void {
    this.details.set(id, detail);
    if (id === 'site') this.station.removeStandIns();
    this.root.add(detail.root);
    detail.labels.forEach((object, part) => this.labels.set(part, object));
    this.setState(this.state);
    this.context.refreshShadows();
    this.resources.invalidate();
  }
}

export function* composeSpaceStation(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  const { materials, software, sun, renderer } = resources;
  const context: PartContext = {
    materials,
    tracker: new ResourceTracker(),
    space: createSpaceUniforms(),
    textures: new Map(),
    software,
    refreshShadows: () => {
      sun.shadow.needsUpdate = true;
    },
  };
  const station = yield* buildStation(context, sun, renderer);
  return new SpaceStationAssembly(resources, context, station, state);
}
