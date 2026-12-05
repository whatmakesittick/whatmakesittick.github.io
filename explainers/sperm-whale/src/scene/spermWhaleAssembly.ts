import { Group, Line, Mesh, Object3D, Points, Quaternion, Sprite, Vector3 } from 'three';
import type { Box3, Material } from 'three';
import { smoothstep } from '@core/math';
import { isShown } from '@core/scene/parts';
import type { Steps } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { AnchorId, AssemblyState, ChaseReading, PartId, RegionId } from '../ids';
import { rockingAt } from '../model/motion';
import { redLightShare } from '../model/physics';
import { SNOUT_X, bodyX } from '../model/scale';
import { squidBearing } from '../model/chases';
import { pulseAges } from '../model/sound';
import { realSeconds } from '../model/timeMap';
import type { Assembly, AssemblyResources, Compile } from './assembly';
import { PAUSED_RESET_CLOCK_S } from '../audio/pulses';
import { AMPLITUDE_EASE_PER_S, ARCH_EASE, ROLL_EASE } from './constants';
import { Blow } from './parts/blow/blow';
import type { PartContext } from './parts/context';
import type { Anatomy, WhaleBody } from './parts/contracts';
import {
  advanceAge,
  archAt,
  breathLiftAt,
  motherBodyPose,
  playingBlow,
  playingGulp,
  restingBlow,
  restingGulp,
  shownBlow,
  swallowing,
} from './parts/group/choreography';
import type { BlowClock, Gulp } from './parts/group/choreography';
import { HeldEase } from './parts/group/displayEase';
import { Family } from './parts/group/family';
import { LabelAnchors, restAnchorPoints } from './parts/labels/labelAnchors';
import { Pulses } from './parts/pulses/pulses';
import { Squid } from './parts/squid/squid';
import type { WhaleMeshSet } from './parts/whale/meshData';
import { BABYSITTER, CALF, MOTHER } from './parts/whale/variants';
import { Whale } from './parts/whale/whale';
import type { WhaleVariant } from './parts/whale/whale';
import { Sea } from './parts/sea/sea';
import type { WaterLight } from './parts/sea/waterLight';
import { EULER_ORDER, advanceClocks, restingClocks, strokeInputs, whalePose } from './pose';
import type { StrokeClocks } from './pose';
import { regionBox } from './regions';

type Drawable = Mesh | Line | Points | Sprite;

const LOCAL_ORDER = 'ZYX';
const HEAD_ANCHOR_SHARE = 0.12;
const EMITTER = { x: SNOUT_X - 0.15, y: -0.25 } as const;
const MOUTH = { x: SNOUT_X - 1.4, y: -0.75 } as const;
const MOUTH_BLEND_RANGE_M = 4;
const MOTHER_BLOW_PARTICLES = 720;
const SQUID_SWAY = { rad: 0.14, perS: 0.7 } as const;
const FORWARD = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
const PRECOMPILE_LIMIT_MS = 1500;

interface Frames {
  readonly steady: Group;
  readonly body: Group;
  readonly head: Object3D;
  readonly emitter: Object3D;
}

interface Parts {
  readonly context: PartContext;
  readonly sea: Sea;
  readonly mother: Whale;
  readonly family: Family;
  readonly blow: Blow;
  readonly squid: Squid;
  readonly pulses: Pulses;
}

function isDrawable(object: Object3D): object is Drawable {
  return (
    object instanceof Mesh ||
    object instanceof Line ||
    object instanceof Points ||
    object instanceof Sprite
  );
}

function bearing(azimuthRad: number, elevationRad: number, out: Vector3): Vector3 {
  const level = Math.cos(elevationRad);
  return out.set(
    level * Math.cos(azimuthRad),
    Math.sin(elevationRad),
    level * Math.sin(azimuthRad),
  );
}

function strokeTarget(clocks: StrokeClocks, state: AssemblyState): number {
  return strokeInputs(clocks, state.dive).amplitude;
}

function settledWithin(work: Promise<unknown>, limitMs: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, limitMs);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    work.then(done, done);
  });
}

function easeToward(value: number, target: number, step: number): number {
  return value + Math.max(-step, Math.min(step, target - value));
}

class SpermWhaleAssembly implements Assembly {
  readonly root = new Group();
  private readonly resources: AssemblyResources;
  private readonly parts: Parts;
  private readonly frames: Frames;
  private readonly labels: LabelAnchors;
  private readonly blowhole: Vector3;
  private readonly flow = new Vector3();
  private readonly scratch = new Vector3();
  private readonly target = new Vector3();
  private readonly focus = new Vector3();
  private readonly turn = new Quaternion();
  private state: AssemblyState;
  private clocks: StrokeClocks;
  private amplitude: number;
  private pulseClock = PAUSED_RESET_CLOCK_S;
  private lifeSeconds: number;
  private gulp: Gulp | null;
  private blowClock: BlowClock | null;
  private anchoredBlow: number | null = null;
  private readonly roll: HeldEase;
  private readonly arch: HeldEase;
  private anatomy: Anatomy | null = null;
  private anatomyRequested = false;
  private compile: Compile | null = null;
  private disposed = false;

  constructor(resources: AssemblyResources, parts: Parts, state: AssemblyState) {
    this.resources = resources;
    this.parts = parts;
    this.state = state;
    this.clocks = restingClocks(state.phase);
    this.amplitude = strokeTarget(this.clocks, state);
    this.lifeSeconds = realSeconds(state.phase);
    this.gulp = restingGulp(state.dive.seconds);
    this.blowClock = restingBlow(state.dive.blow);
    this.roll = new HeldEase(ROLL_EASE, state.dive.rollRad);
    this.arch = new HeldEase(ARCH_EASE, archAt(state.dive.seconds));
    this.root.name = 'spermWhale';
    this.frames = this.buildFrames();
    const rest = restAnchorPoints(resources.mesh.parts.skin);
    this.blowhole = rest.blowhole.clone();
    this.labels = new LabelAnchors(this.frames.body, rest, {
      calf: parts.family.anchor('calf'),
      babysitter: parts.family.anchor('babysitter'),
      squid: parts.squid.root,
    });
    this.root.add(
      parts.sea.root,
      this.frames.steady,
      parts.family.root,
      parts.blow.root,
      parts.pulses.root,
    );
    this.apply();
  }

  setState(state: AssemblyState): void {
    const moved = state.phase !== this.state.phase;
    if (moved && !state.playing) this.rest(state);
    else if (moved) this.follow(state);
    this.state = state;
    this.anatomy?.setPlaying(state.playing);
    if (state.body !== 'skin') this.ensureAnatomy();
    this.apply();
  }

  update(deltaSeconds: number, camera: Vector3): boolean {
    this.labels.watch(camera);
    if (!this.state.playing) return false;
    const { dive } = this.state;
    this.clocks = advanceClocks(this.clocks, deltaSeconds, dive.gait.periodS);
    this.amplitude = easeToward(
      this.amplitude,
      strokeTarget(this.clocks, this.state),
      AMPLITUDE_EASE_PER_S * deltaSeconds,
    );
    this.pulseClock += deltaSeconds;
    this.lifeSeconds += deltaSeconds;
    this.gulp = advanceAge(this.gulp, deltaSeconds);
    this.blowClock = advanceAge(this.blowClock, deltaSeconds);
    this.roll.step(dive.rollRad, deltaSeconds);
    this.arch.step(archAt(dive.seconds), deltaSeconds);
    this.parts.sea.advance(deltaSeconds, this.velocity());
    this.apply(deltaSeconds);
    return true;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.labels.anchors;
  }

  anchor(id: AnchorId): Object3D {
    const anchors: Record<AnchorId, Object3D> = {
      whale: this.frames.steady,
      head: this.frames.head,
      group: this.parts.family.root,
      squid: this.parts.squid.root,
    };
    return anchors[id];
  }

  region(id: RegionId): Box3 {
    return regionBox(id, { whale: this.frames.steady, group: this.parts.family.root });
  }

  chaseTarget(): Object3D | null {
    return this.parts.squid.root.visible ? this.parts.squid.root : null;
  }

  warmUp(compile: Compile): void {
    this.compile = compile;
    const seen = new Set<Material | Material[]>();
    this.root.traverse((object) => {
      if (!isDrawable(object) || isShown(object) || seen.has(object.material)) return;
      seen.add(object.material);
      compile(object).catch(() => undefined);
    });
  }

  dispose(): void {
    this.disposed = true;
    this.root.removeFromParent();
    this.anatomy?.dispose();
    this.parts.context.materials.clearRegistered();
    this.parts.context.tracker.dispose();
  }

  private buildFrames(): Frames {
    const steady = new Group();
    steady.name = 'whale';
    steady.rotation.order = EULER_ORDER;
    const body = new Group();
    body.name = 'body';
    body.rotation.order = LOCAL_ORDER;
    body.add(this.parts.mother.root);
    const head = new Object3D();
    head.name = 'head';
    head.position.x = bodyX(HEAD_ANCHOR_SHARE);
    const emitter = new Object3D();
    emitter.name = 'clickEmitter';
    emitter.position.set(EMITTER.x, EMITTER.y, 0);
    body.add(emitter);
    steady.add(body, head, this.parts.squid.root);
    return { steady, body, head, emitter };
  }

  private rest(state: AssemblyState): void {
    this.clocks = restingClocks(state.phase);
    this.amplitude = strokeTarget(this.clocks, state);
    this.pulseClock = PAUSED_RESET_CLOCK_S;
    this.lifeSeconds = realSeconds(state.phase);
    this.gulp = restingGulp(state.dive.seconds);
    this.blowClock = restingBlow(state.dive.blow);
    this.roll.snap(state.dive.rollRad);
    this.arch.snap(archAt(state.dive.seconds));
  }

  private follow(state: AssemblyState): void {
    this.gulp = playingGulp(this.gulp, state.dive.seconds);
    this.blowClock = playingBlow(this.blowClock, state.dive.blow);
  }

  private velocity(): Vector3 {
    const { speedMs, headingRad, pitchRad } = this.state.dive;
    const level = Math.cos(pitchRad);
    return this.flow
      .set(level * Math.cos(headingRad), Math.sin(pitchRad), level * Math.sin(headingRad))
      .multiplyScalar(speedMs);
  }

  private apply(deltaSeconds = 0): void {
    const { state, parts } = this;
    const { dive } = state;
    parts.sea.setState({
      depthM: dive.depthM,
      daylight: state.daylight,
      redLight: redLightShare(dive.depthM),
    });
    this.placeMother();
    this.anatomy?.update(deltaSeconds);
    parts.family.show(
      { units: state.phase, seconds: dive.seconds, depthM: dive.depthM, group: dive.group },
      this.lifeSeconds,
    );
    this.root.updateMatrixWorld(true);
    parts.sea.setFocus(this.frames.steady.getWorldPosition(this.focus));
    this.showBody();
    this.showBlow();
    const flash = this.showChase();
    parts.squid.setLook(state.chase?.presence ?? 0, flash);
    parts.squid.setTime(this.lifeSeconds);
  }

  private placeMother(): void {
    const { dive } = this.state;
    const { steady, body } = this.frames;
    const { mother } = this.parts;
    const pose = whalePose(dive, this.clocks);
    const rocking = rockingAt(pose.stroke.phase, this.amplitude);
    steady.position.set(...pose.position);
    steady.position.y += breathLiftAt(shownBlow(this.blowClock));
    steady.rotation.set(0, -pose.yaw, dive.pitchRad, EULER_ORDER);
    body.rotation.set(this.roll.value, 0, rocking.pitchRad, LOCAL_ORDER);
    const pivot = this.scratch.set(bodyX(mother.rockPivotShare, mother.lengthM), 0, 0);
    body.position
      .set(rocking.surgeM, rocking.heaveM, 0)
      .sub(pivot)
      .applyEuler(body.rotation)
      .add(pivot);
    mother.setBodyPose(
      motherBodyPose(
        this.state,
        { phase: pose.stroke.phase, amplitude: this.amplitude },
        this.gulp,
        { rollRad: this.roll.value, arch: this.arch.value },
      ),
    );
  }

  private showBody(): void {
    const { body, lungShare, ribFold, noseStep } = this.state;
    this.parts.mother.setSkinView(body);
    const anatomy = this.anatomy;
    if (anatomy) {
      anatomy.setView(body);
      anatomy.setSqueeze(lungShare, ribFold);
      anatomy.setNoseStep(noseStep);
    }
    this.labels.follow(this.parts.mother, body, anatomy);
  }

  private showBlow(): void {
    const { blow } = this.parts;
    const reading = shownBlow(this.blowClock);
    const anchored = this.state.playing && reading?.index === this.anchoredBlow;
    if (reading && !anchored) {
      blow.root.position.copy(this.frames.body.localToWorld(this.scratch.copy(this.blowhole)));
      blow.root.rotation.set(0, -this.state.dive.headingRad, 0);
      blow.root.updateMatrixWorld();
    }
    this.anchoredBlow = reading?.index ?? null;
    blow.show(reading, -blow.root.position.y);
  }

  private showChase(): number {
    const { chase, view, dive } = this.state;
    const { squid, pulses } = this.parts;
    const hunting = chase !== null && chase.stage !== 'recover' && chase.presence > 0;
    const held = !hunting && swallowing(this.gulp);
    const visible = hunting || held;
    squid.root.visible = visible;
    if (hunting) this.placeSquid(chase);
    else if (held && this.gulp) this.holdSquid(this.gulp.index);
    const target = visible ? squid.root.getWorldPosition(this.target) : null;
    return pulses.show(
      {
        shown: view.pulses && dive.sound !== 'silent',
        sound: dive.sound,
        ages: pulseAges(dive.sound, this.pulseClock),
        clockS: this.pulseClock,
        target,
        targetPresence: hunting ? (chase?.presence ?? 0) : held ? 1 : 0,
      },
      this.frames.emitter,
    );
  }

  private placeSquid(chase: ChaseReading): void {
    this.positionSquid(chase.azimuthRad, chase.elevationRad, chase.distanceM);
  }

  private holdSquid(index: number): void {
    const { azimuthRad, elevationRad } = squidBearing(index);
    this.positionSquid(azimuthRad, elevationRad, 0);
  }

  private positionSquid(azimuthRad: number, elevationRad: number, distanceM: number): void {
    const { steady, body } = this.frames;
    const root = this.parts.squid.root;
    const direction = bearing(azimuthRad, elevationRad, this.target);
    const mouth = steady.worldToLocal(body.localToWorld(this.scratch.set(MOUTH.x, MOUTH.y, 0)));
    const toMouth = 1 - smoothstep(distanceM, 0, MOUTH_BLEND_RANGE_M);
    root.position.set(SNOUT_X, 0, 0).lerp(mouth, toMouth).addScaledVector(direction, distanceM);
    root.quaternion.setFromUnitVectors(FORWARD, direction);
    const sway = SQUID_SWAY.rad * Math.sin(this.lifeSeconds * SQUID_SWAY.perS);
    root.quaternion.multiply(this.turn.setFromAxisAngle(UP, sway));
    root.updateMatrixWorld();
  }

  private ensureAnatomy(): void {
    if (this.anatomy || this.anatomyRequested) return;
    const { loadAnatomy } = this.resources;
    if (!loadAnatomy) return;
    this.anatomyRequested = true;
    const { context, mother, sea } = this.parts;
    loadAnatomy(context, mother, sea.light)
      .then(async (anatomy) => {
        await this.precompile(anatomy);
        if (this.disposed) {
          anatomy.dispose();
          return;
        }
        this.anatomy = anatomy;
        this.apply();
        this.resources.invalidate?.();
      })
      .catch((error: unknown) => {
        console.warn('The anatomy did not load, the skin view stays.', error);
      });
  }

  private precompile(anatomy: Anatomy): Promise<void> {
    const { compile } = this;
    if (!compile) return Promise.resolve();
    anatomy.setView(this.state.body);
    try {
      return settledWithin(compile(this.parts.mother.root), PRECOMPILE_LIMIT_MS);
    } catch {
      return Promise.resolve();
    } finally {
      anatomy.setView('skin');
    }
  }
}

function* buildWhale(
  context: PartContext,
  light: WaterLight,
  mesh: WhaleMeshSet,
  variant: WhaleVariant,
): Steps<Whale> {
  yield;
  const whale = new Whale(context, light, mesh, variant);
  return whale;
}

export function* createSpermWhaleAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  const context: PartContext = {
    materials: resources.materials,
    textures: resources.textures,
    tracker: new ResourceTracker(),
  };
  const sea = new Sea(context);
  const mother = yield* buildWhale(context, sea.light, resources.mesh, MOTHER);
  const calf: WhaleBody = yield* buildWhale(context, sea.light, resources.mesh, CALF);
  const babysitter: WhaleBody = yield* buildWhale(context, sea.light, resources.mesh, BABYSITTER);
  calf.setSkinView('skin');
  babysitter.setSkinView('skin');
  yield;
  const family = new Family(context, { calf, babysitter });
  const squid = new Squid(context, sea.light);
  yield;
  const pulses = new Pulses(context);
  const blow = new Blow(context, 'blow', MOTHER_BLOW_PARTICLES, 1);
  yield;
  return new SpermWhaleAssembly(
    resources,
    { context, sea, mother, family, blow, squid, pulses },
    state,
  );
}
