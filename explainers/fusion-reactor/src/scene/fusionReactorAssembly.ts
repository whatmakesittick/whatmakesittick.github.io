import { Group, Mesh, Object3D } from 'three';
import type { Box3, Material } from 'three';
import { clamp, smoothstep } from '@core/math';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { ANCHOR_IDS, PART_IDS } from '../ids';
import type { AnchorId, AssemblyState, MachineId, PartId, Point, RegionId } from '../ids';
import {
  FLOOR_Y,
  MEETING_POINT,
  PERSON,
  easeHalves,
  isMoving,
  machineAt,
  openingFromClosed,
  retarget,
  settledAt,
} from '../model';
import type { Opening } from '../model';
import { SCHEME_COLORS } from '../theme';
import type { Assembly, AssemblyResources, Compile } from './assembly';
import { FINISH } from './finishes';
import {
  CRYOSTAT_PLACE,
  FAR_PLACES,
  GLASS_PLACES,
  HALF_PARTS,
  INSIDE_WALL_PLACE,
  MEETING_PLACES,
  NEAR_PLACES,
  SHUT_PORT_PLACE,
  SOLENOID_PLACE,
  contactPlace,
  fieldLinePlace,
  legsPlace,
  plasmaPlace,
} from './labelPlaces';
import type { HalfPart } from './labelPlaces';
import { pairFade } from './pairFade';
import {
  flashShare,
  hasVisibleLegs,
  hasVisiblePlasma,
  isInChamber,
  particleParameters,
  plasmaLight,
  plasmaParameters,
  showsMeeting,
  shownMachine,
  wallContact,
} from './partParameters';
import type { ShownMachine } from './partParameters';
import { buildSolenoid, ringCoilParts } from './parts/coils';
import { buildCryostat } from './parts/cryostat';
import type { Cryostat } from './parts/cryostat';
import { buildFlashes } from './parts/flashes';
import type { Flashes } from './parts/flashes';
import { buildHall, cradleParts } from './parts/hall';
import type { Hall } from './parts/hall';
import type { Kit } from './parts/kit';
import { magnetParts } from './parts/magnets';
import { buildParticles } from './parts/particles';
import type { ParticleView } from './parts/particles';
import { PARTED_SPOT, buildPerson } from './parts/person';
import { buildPlasma } from './parts/plasma';
import type { Plasma } from './parts/plasma';
import { createPlasmaLight } from './parts/plasmaLight';
import type { PlasmaLight } from './parts/plasmaLight';
import { buildReaction } from './parts/reaction';
import type { Reaction } from './parts/reaction';
import { vesselParts } from './parts/vessel';
import { prefersReducedMotion } from '@core/reducedMotion';
import { regionBox } from './regions';
import { keepWallHeatOut } from './wallHeat';
import { HALL_GROUP } from './sceneOptions';

type SidePart = HalfPart | typeof HALL_GROUP;
type Side = ReadonlyMap<SidePart, Group>;
type FillHalf = (half: Group) => void;

const SIDE_PARTS: readonly SidePart[] = [...HALF_PARTS, HALL_GROUP];
const CHAMBER_PARTS: readonly SidePart[] = ['vessel', 'wall', 'ports'];
const STANDS_ASIDE = {
  x: PERSON.position[0],
  z: PERSON.position[2],
  turn: 2.2,
  until: 0.4,
} as const;
const STANDS_IN_GAP = { ...PARTED_SPOT, turn: 2.5, from: 0.97 } as const;
const STANDS_AT_CUT = { x: 0.8, z: 3.9, turn: 3.4 } as const;
const OUT_OF_HALL = 100;
const PARTED_FROM = 0.9;
const PAIR_FADE_S = 0.4;
const HALF_FADED = 0.5;
const FLASH_SECONDS_PER_UNIT = 2;
const COMPILE_PRESENCE = 0.3;
const SCENE_COLORS = SCHEME_COLORS.dark;

interface Machine {
  readonly near: Group;
  readonly far: Group;
  readonly sides: readonly [Side, Side];
  readonly solenoid: Group;
}

interface Parts {
  readonly light: PlasmaLight;
  readonly hall: Hall;
  readonly person: Mesh;
  readonly machine: Machine;
  readonly cryostat: Cryostat;
  readonly plasma: Plasma;
  readonly flashes: Flashes;
  readonly particles: ParticleView;
  readonly reaction: Reaction;
}

function sideParts(half: Group, materials: MaterialLibrary): Side {
  const side = new Map(SIDE_PARTS.map((id) => [id, new Group()]));
  for (const mesh of [...half.children]) {
    const material = (mesh as Mesh).material as Material;
    const part = (materials.groupOf(material) ?? 'wall') as SidePart;
    if (!materials.groupOf(material)) materials.register(part, material);
    side.get(part)?.add(mesh);
  }
  half.add(...side.values());
  return side;
}

function* buildMachine(kit: Kit, materials: MaterialLibrary): Steps<Machine> {
  const makers: readonly ((kit: Kit) => FillHalf)[] = [
    magnetParts,
    ringCoilParts,
    vesselParts,
    cradleParts,
  ];
  const near = new Group();
  const far = new Group();
  for (const make of makers) {
    const fill = make(kit);
    yield;
    fill(near);
    fill(far);
    yield;
  }
  far.rotation.y = Math.PI;
  const sides = [sideParts(near, materials), sideParts(far, materials)] as const;
  yield;
  const solenoid = buildSolenoid(kit);
  keepWallHeatOut(solenoid);
  sides[0].forEach((group, part) => {
    if (part !== 'wall') keepWallHeatOut(group);
  });
  return { near, far, sides, solenoid };
}

function opensAtOnce(from: MachineId, to: MachineId): boolean {
  return from !== to && (from === 'half' || to === 'half' || prefersReducedMotion());
}

function firstOpening({ machine }: AssemblyState): Opening {
  const isSettled = machine === 'half' || prefersReducedMotion();
  return isSettled ? settledAt(machine) : openingFromClosed(machine);
}

class FusionReactorAssembly implements Assembly {
  readonly root = new Group();
  private readonly labels = new Map<PartId, Object3D>();
  private readonly anchors = new Map<AnchorId, Object3D>();
  private readonly pairLabels = new Group();
  private readonly pairFade: ReturnType<typeof pairFade>;
  private readonly resources: AssemblyResources;
  private readonly parts: Parts;
  private state: AssemblyState;
  private opening: Opening;
  private openingRun: number;
  private meetingShare: number;
  private pairShown: boolean;
  private inChamber = false;
  private houseDim = 0;
  private flashTime = 0;

  constructor(resources: AssemblyResources, parts: Parts, state: AssemblyState) {
    this.resources = resources;
    this.parts = parts;
    const { hall, machine, cryostat, plasma, flashes, particles, reaction } = parts;
    this.state = state;
    this.opening = firstOpening(state);
    this.openingRun = state.openingRun;
    this.meetingShare = showsMeeting(state) ? 1 : 0;
    this.pairShown = state.view.particles;
    this.pairFade = pairFade(particles.drawn.pair);
    PART_IDS.forEach((id) => this.labels.set(id, new Object3D()));
    ANCHOR_IDS.forEach((id) => this.anchors.set(id, new Object3D()));
    this.root.add(
      hall.group,
      machine.near,
      machine.far,
      machine.solenoid,
      cryostat.group,
      plasma.group,
      flashes.mesh,
      particles.group,
      reaction.group,
      this.pairLabels,
      ...this.anchors.values(),
    );
    this.anchor('meeting').position.set(...MEETING_POINT);
    this.place();
  }

  setState(state: AssemblyState): void {
    this.opening = this.openingFor(state);
    this.openingRun = state.openingRun;
    if (!this.pairShown) this.meetingShare = showsMeeting(state) ? 1 : 0;
    this.pairShown = state.view.particles;
    this.state = state;
    this.place();
  }

  update(deltaSeconds: number): boolean {
    const target = showsMeeting(this.state) ? 1 : 0;
    const easing = isMoving(this.opening) || this.meetingShare !== target;
    const flashing = this.runFlashes(deltaSeconds);
    const crossed = this.inChamber !== isInChamber(this.resources.camera, this.state);
    if (!easing && !crossed) return flashing;
    if (isMoving(this.opening)) this.opening = easeHalves(this.opening, deltaSeconds);
    const step = deltaSeconds / PAIR_FADE_S;
    this.meetingShare = clamp(target, this.meetingShare - step, this.meetingShare + step);
    this.place();
    return flashing || isMoving(this.opening) || this.meetingShare !== target;
  }

  get dim(): number {
    return this.houseDim;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.labels;
  }

  anchor(id: AnchorId): Object3D {
    return this.anchors.get(id) ?? this.root;
  }

  region(id: RegionId): Box3 {
    return regionBox(id);
  }

  floorAt(): number {
    return FLOOR_Y;
  }

  warmUp(compile: Compile): void {
    const { cryostat, machine, reaction } = this.parts;
    const { cryostatShare } = this.shown();
    cryostat.set(COMPILE_PRESENCE);
    void compile(cryostat.group);
    cryostat.set(cryostatShare);
    const { flashes } = this.parts;
    const hidden: Object3D[] = [machine.near, machine.solenoid, reaction.group, flashes.mesh];
    this.parts.plasma.group.children.forEach((child) => hidden.push(child));
    this.parts.particles.group.children.forEach((child) => hidden.push(child));
    new Set(hidden).forEach((object) => void compile(object));
  }

  dispose(): void {
    this.root.removeFromParent();
    this.parts.plasma.dispose();
    this.parts.particles.dispose();
    this.parts.reaction.dispose();
    this.root.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.geometry.dispose();
      (object.material as Material).dispose();
    });
  }

  private openingFor(state: AssemblyState): Opening {
    if (state.openingRun !== this.openingRun) return firstOpening(state);
    const { target } = this.opening;
    if (opensAtOnce(target, state.machine)) return settledAt(state.machine);
    return retarget(this.opening, state.machine);
  }

  private shown(): ShownMachine {
    return shownMachine(machineAt(this.opening), this.state.view.magnets);
  }

  private place(): void {
    const machine = this.shown();
    this.inChamber = isInChamber(this.resources.camera, this.state);
    this.placeMachine(machine);
    this.placePlasma(machine);
    this.placeFlashes(machine);
    this.placeParticles();
    this.placeLabels(machine);
    this.root.updateMatrixWorld(true);
  }

  private placeMachine(shown: ShownMachine): void {
    const { machine, cryostat, hall } = this.parts;
    const { magnets } = this.state.view;
    const uncovered = shown.cryostatShare < 1 || this.inChamber;
    machine.near.position.x = shown.travel.near;
    machine.far.position.x = -shown.travel.far;
    machine.near.visible = uncovered && shown.nearShare > 0;
    machine.far.visible = uncovered;
    machine.solenoid.visible = magnets && uncovered && !this.inChamber;
    machine.sides.forEach((side) =>
      side.forEach((group, part) => {
        group.visible = this.inChamber ? CHAMBER_PARTS.includes(part) : magnets;
      }),
    );
    cryostat.set(this.inChamber ? 0 : shown.cryostatShare);
    hall.group.visible = magnets && !this.inChamber;
    hall.setGap(shown.gap);
    hall.setSides(shown.nearShare > 0, true);
    this.placePerson(shown);
  }

  private placePerson({ gap, nearShare }: ShownMachine): void {
    const { hall, person } = this.parts;
    const inGap = gap >= STANDS_IN_GAP.from;
    const isHalf = nearShare === 0;
    const { x, z, turn } = isHalf ? STANDS_AT_CUT : inGap ? STANDS_IN_GAP : STANDS_ASIDE;
    person.visible = isHalf || inGap || gap <= STANDS_ASIDE.until;
    person.position.x = x;
    person.position.z = z;
    person.rotation.y = turn;
    hall.setPerson(person.visible ? x : OUT_OF_HALL, z);
  }

  private partedShare({ gap, nearShare }: ShownMachine): number {
    if (this.inChamber) return 0;
    const isBare = !this.state.view.magnets || nearShare === 0;
    return isBare ? 1 : smoothstep(gap, PARTED_FROM, 1);
  }

  private plasmaMask({ ringMask, gap, nearShare }: ShownMachine): number {
    const { view } = this.state;
    if (!view.plasma) return 0;
    const isShut = view.magnets && nearShare > 0 && gap < HALF_FADED;
    return isShut && !this.inChamber ? 0 : ringMask;
  }

  private placePlasma(shown: ShownMachine): void {
    const { plasma, light, hall } = this.parts;
    const { shot, phase } = this.state;
    const mask = this.plasmaMask(shown);
    this.houseDim = plasmaLight(shot).dim * mask;
    hall.setDim(this.houseDim);
    plasma.setParted(shown.nearShare > 0 ? shown.travel.far : 0, this.partedShare(shown));
    plasma.set(plasmaParameters(shot, mask));
    plasma.setTime(phase);
    const { height, level } = wallContact(shot);
    light.touch.value.set(height, level * mask, 0, 0);
  }

  private placeFlashes(shown: ShownMachine): void {
    const { shot, temperature, phase } = this.state;
    const isSeen = this.inChamber || temperature !== null;
    this.parts.flashes.set({
      share: flashShare(shot),
      level: isSeen ? this.plasmaMask(shown) : 0,
      drift: shot.lift,
    });
    if (temperature === null) this.showFlashesAt(phase * FLASH_SECONDS_PER_UNIT);
  }

  private showFlashesAt(seconds: number): void {
    this.flashTime = seconds;
    this.parts.flashes.setTime(seconds);
  }

  private runFlashes(deltaSeconds: number): boolean {
    if (this.state.temperature === null || prefersReducedMotion()) return false;
    this.showFlashesAt(this.flashTime + deltaSeconds);
    return true;
  }

  private placeParticles(): void {
    const { particles, reaction } = this.parts;
    const { view, phase, pair } = this.state;
    const { glass, lines, specks, buckled } = particles.drawn;
    const share = view.particles ? 1 - this.meetingShare : 0;
    const pairShare = this.isBuckled() ? 0 : share;
    particles.set(particleParameters(this.state));
    particles.setTime(phase);
    this.pairFade.set(pair.strength * pairShare);
    this.pairLabels.visible = pairShare > HALF_FADED;
    glass.visible = !view.magnets && !this.inChamber;
    lines.visible = view.fieldLines && !this.isBuckled();
    specks.visible = pairShare > HALF_FADED;
    buckled.forEach((ring) => (ring.visible = this.isBuckled() && share > HALF_FADED));
    reaction.set(this.state.reaction, this.meetingShare);
  }

  private isBuckled(): boolean {
    return this.state.pair.path.outcome === 'kink';
  }

  private placeLabels(shown: ShownMachine): void {
    const { state, inChamber } = this;
    const { cryostat, machine, plasma, particles, reaction } = this.parts;
    this.attach('solenoid', machine.solenoid, SOLENOID_PLACE);
    this.attach('cryostat', cryostat.group, CRYOSTAT_PLACE);
    this.attach('plasma', plasma.group, plasmaPlace(state, inChamber), this.hasRing(shown));
    this.attach('legs', plasma.group, legsPlace(inChamber), this.hasLegs(shown));
    this.attach('fieldLine', particles.group, fieldLinePlace(state.shot.twist));
    this.attach('ion', this.pairLabels, state.pair.ion.position);
    this.attach('electron', this.pairLabels, state.pair.electron.position);
    const flying = state.reaction.stage === 'flight';
    this.attach('helium', reaction.group, state.reaction.helium, flying);
    this.attach('neutron', reaction.group, state.reaction.neutron, flying);
    HALF_PARTS.forEach((part) => this.attachToHalf(part, shown));
    this.anchor('contact').position.set(...contactPlace(state));
    this.showFlags();
  }

  private hasRing(shown: ShownMachine): boolean {
    return hasVisiblePlasma(this.state.shot) && this.plasmaMask(shown) > 0;
  }

  private hasLegs(shown: ShownMachine): boolean {
    return hasVisibleLegs(this.state.shot) && this.plasmaMask(shown) > 0;
  }

  private showFlags(): void {
    const { plasma, fieldLines } = this.state.view;
    const legs = this.labels.get('legs');
    const ring = this.labels.get('plasma');
    const line = this.labels.get('fieldLine');
    if (legs) legs.visible &&= plasma;
    if (ring) ring.visible &&= plasma;
    if (line) line.visible = fieldLines && !this.isBuckled();
  }

  private attachToHalf(part: HalfPart, shown: ShownMachine): void {
    const { cryostat, machine } = this.parts;
    if (part === 'ports' && shown.cryostatShare === 1 && !this.inChamber) {
      this.attach(part, cryostat.group, SHUT_PORT_PLACE);
      return;
    }
    const isBare = this.inChamber || !this.state.view.magnets;
    if (isBare && (part === 'wall' || part === 'vessel')) {
      if (this.inChamber && part === 'wall') this.attach(part, this.root, INSIDE_WALL_PLACE);
      else this.attach(part, this.root, GLASS_PLACES[part], !this.inChamber);
      return;
    }
    const [nearSide, farSide] = machine.sides;
    if (shown.nearShare > 0) this.attach(part, nearSide.get(part), NEAR_PLACES[part]);
    else this.attachFar(part, farSide.get(part));
  }

  private attachFar(part: HalfPart, group: Group | undefined): void {
    const places = this.meetingShare > 0 ? MEETING_PLACES : FAR_PLACES;
    const [x, y, z] = places[part];
    this.attach(part, group, [-x, y, -z]);
  }

  private attach(id: PartId, parent: Object3D | undefined, place: Point, visible = true): void {
    const label = this.labels.get(id);
    if (!label || !parent) return;
    if (label.parent !== parent) parent.add(label);
    label.position.set(...place);
    label.visible = visible;
  }
}

export function* composeFusionReactor(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  const { materials, software = false } = resources;
  const light = createPlasmaLight();
  const kit: Kit = { light, finish: (part, name) => materials.get(part, FINISH[name]) };
  const hall = buildHall(kit);
  const person = buildPerson(materials.get(HALL_GROUP, FINISH.cloth), light);
  keepWallHeatOut(person);
  hall.group.add(person);
  yield;
  const machine = yield* buildMachine(kit, materials);
  yield;
  const cryostat = buildCryostat(kit);
  yield;
  const plasma = buildPlasma(light, software);
  yield;
  const flashes = buildFlashes(prefersReducedMotion());
  yield;
  const particles = buildParticles();
  yield;
  const reaction = buildReaction(materials, SCENE_COLORS);
  yield;
  const parts: Parts = {
    light,
    hall,
    person,
    machine,
    cryostat,
    plasma,
    flashes,
    particles,
    reaction,
  };
  return new FusionReactorAssembly(resources, parts, state);
}
