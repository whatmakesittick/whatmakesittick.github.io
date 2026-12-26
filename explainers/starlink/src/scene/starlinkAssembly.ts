import { Group } from 'three';
import type { Object3D } from 'three';
import { easeInOutCubic, smoothstep } from '@core/math';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import { compileHidden } from '@core/scene/warmUp';
import { SET_IDS } from '../ids';
import type { AssemblyState, CameraView, PartId, SetId } from '../ids';
import { LIFE_NET_BRIGHTNESS, VESSEL_SCALE, setsShown } from '../model/layout';
import { EARTH_RADIUS } from '../model/scale';
import type { Assembly, AssemblyResources } from './assembly';
import { TIMES_S } from './constants';
import { DrawnSky, Level, RouteTurn } from './motions';
import type { WaveUniforms } from './parts/antennas';
import { buildAir } from './parts/air';
import { buildBoat } from './parts/boat';
import type { Boat } from './parts/boat';
import { buildCities } from './parts/cities';
import { Screen } from './parts/context';
import type { PartContext, SceneGroup } from './parts/context';
import { buildDeck } from './parts/deck';
import type { Deck } from './parts/deck';
import { buildGlobe } from './parts/globe';
import type { Globe } from './parts/globe';
import { Ladder } from './parts/ladder';
import { buildLandmarks } from './parts/landmarks';
import type { Landmarks } from './parts/landmarks';
import { Life } from './parts/life';
import { Net } from './parts/net';
import { Race } from './parts/race';
import { Reader } from './parts/reader';
import { buildStars, buildSunGlow } from './parts/stars';
import { Trip } from './parts/trip';
import { buildVessel } from './parts/wake';
import { regionOf } from './regions';

const STILL_TIME_S = 3.4;
const HEIGHT_WITHIN = 0.001;
const EARTH_DUCKS = 3.2;
const DECK_STARS = 0.4;
const ASHORE = {
  worldUntil: 0.3,
  skyFrom: 0.35,
  skyFull: 0.75,
  dishFrom: 0.5,
  dishFull: 0.9,
} as const;
interface NetLook {
  readonly brightness: number;
  readonly mostPx: number;
}

const NET_LOOKS = {
  sky: { brightness: 0.75, mostPx: 3.4 },
  world: { brightness: 0.66, mostPx: 3 },
  globe: { brightness: 1, mostPx: 7 },
  life: { brightness: LIFE_NET_BRIGHTNESS + 0.1, mostPx: 1.9 },
} as const satisfies Record<string, NetLook>;

const NET_LOOK_OF: Readonly<Record<CameraView, NetLook>> = {
  deck: NET_LOOKS.world,
  ladder: NET_LOOKS.world,
  sky: NET_LOOKS.sky,
  route: NET_LOOKS.world,
  near: NET_LOOKS.world,
  atlantic: NET_LOOKS.world,
  globe: NET_LOOKS.globe,
  stack: NET_LOOKS.life,
  column: NET_LOOKS.life,
  craft: NET_LOOKS.life,
};
const TRIP_VIEWS: readonly string[] = ['sky', 'route', 'near'];

type FadingSet = Exclude<SetId, 'deck' | 'earth'>;
const FADING_SETS = SET_IDS.filter((id): id is FadingSet => id !== 'deck' && id !== 'earth');
const MARKED_SETS: readonly SetId[] = ['trip', 'race'];

interface Parts {
  readonly globe: Globe;
  readonly turning: Group;
  readonly earth: Group;
  readonly landmarks: Landmarks;
  readonly deck: Deck;
  readonly boat: Boat;
  readonly vessel: Group;
  readonly trip: Trip;
  readonly race: Race;
  readonly ladder: Ladder;
  readonly reader: Reader;
  readonly net: Net;
  readonly life: Life;
}

function presences() {
  const at = () => ({ value: 0 });
  return {
    vessel: at(),
    trip: at(),
    race: at(),
    ladder: at(),
    reader: at(),
    net: at(),
    life: at(),
    marks: at(),
    stars: { value: 1 },
    sky: at(),
    dish: at(),
    waves: at(),
    cities: { value: 1 },
  };
}

type Presences = ReturnType<typeof presences>;

function settledHeight(drawnKm: number, targetKm: number, deltaSeconds: number): number {
  const left = Math.log(drawnKm / targetKm) * Math.exp(-deltaSeconds / TIMES_S.heightSettles);
  return Math.abs(left) < HEIGHT_WITHIN ? targetKm : targetKm * Math.exp(left);
}

const GLOBE_LEAD_S = 180;

class Conductor {
  drawnKm: number;
  private readonly parts: Parts;
  private readonly context: PartContext;
  private readonly presence: Presences;
  private readonly sky: DrawnSky;
  private readonly turn: RouteTurn;
  private readonly ashore: Level;
  private readonly boat = new Level(0);
  private readonly marks = new Level(0);
  private readonly waves = new Level(0, TIMES_S.linksFade);
  private readonly sets = Object.fromEntries(FADING_SETS.map((id) => [id, new Level(0)])) as Record<
    FadingSet,
    Level
  >;
  private state: AssemblyState;
  private isGlobe = false;

  constructor(parts: Parts, context: PartContext, presence: Presences, first: AssemblyState) {
    this.parts = parts;
    this.context = context;
    this.presence = presence;
    this.state = first;
    this.drawnKm = first.heightKm;
    this.sky = new DrawnSky(first.skySeconds);
    this.turn = new RouteTurn(first.route);
    this.ashore = new Level(Number(first.view === 'deck'), TIMES_S.ashore);
    context.screen.uniforms.uTime.value = STILL_TIME_S;
    this.show(first, true);
  }

  show(state: AssemblyState, jump: boolean): void {
    if (this.isGlobe && state.view === 'globe' && state.net !== this.state.net) {
      this.parts.net.restart(state.skySeconds - GLOBE_LEAD_S);
    }
    this.state = state;
    const shown = setsShown(state.view, state.race !== null);
    FADING_SETS.forEach((id) => {
      this.sets[id].target = Number(shown.includes(id) && this.isAllowed(id));
    });
    this.ashore.target = Number(state.view === 'deck');
    this.boat.target = Number(shown.includes('deck') || shown.includes('vessel'));
    this.marks.target = Number(shown.some((id) => MARKED_SETS.includes(id)));
    this.sky.aim(state.skySeconds);
    this.turn.aim(state.route);
    if (jump) this.jump();
    this.parts.deck.show(state.aimDeg, state.antennas, state.show.beams, jump);
    this.draw(jump);
  }

  advance(deltaSeconds: number): boolean {
    const { uTime } = this.context.screen.uniforms;
    const isAmbient = this.isAmbient();
    const { net, deck, trip } = this.parts;
    const movings = [
      ...this.levels.map((level) => level.advance(deltaSeconds)),
      this.sky.advance(deltaSeconds),
      this.turn.advance(deltaSeconds),
      deck.advance(deltaSeconds),
      net.advance(deltaSeconds),
      trip.advance(deltaSeconds),
      this.climb(deltaSeconds),
    ];
    const isMoving = movings.includes(true);
    if (isMoving || isAmbient) uTime.value += deltaSeconds;
    if (this.isGlobe && isAmbient) net.run(deltaSeconds);
    this.draw(false);
    return isMoving || isAmbient;
  }

  private get levels(): readonly Level[] {
    return [
      ...FADING_SETS.map((id) => this.sets[id]),
      this.ashore,
      this.boat,
      this.marks,
      this.waves,
    ];
  }

  private isAllowed(id: SetId): boolean {
    if (id !== 'net') return true;
    return this.state.show.net && this.isGlobe === (this.state.view === 'globe');
  }

  private isAmbient(): boolean {
    const { view, show, message, race, life } = this.state;
    if (view === 'deck') return true;
    if (view === 'ladder') return show.beams;
    if (view === 'globe') return show.net;
    if (TRIP_VIEWS.includes(view)) return race === null && message.kind === 'wait';
    return life !== null && life.thrust + life.air + life.heat > 0;
  }

  private jump(): void {
    this.isGlobe = this.state.view === 'globe';
    this.sets.net.target = Number(
      setsShown(this.state.view, false).includes('net') && this.state.show.net,
    );
    this.levels.forEach((level) => level.jump(level.target));
    this.waves.jump(this.ashore.value);
    this.sky.jump(this.state.skySeconds);
    this.turn.jump(this.state.route);
    this.drawnKm = this.state.heightKm;
    if (this.isGlobe) this.parts.net.restart(this.state.skySeconds);
  }

  private climb(deltaSeconds: number): boolean {
    const { heightKm } = this.state;
    if (this.drawnKm === heightKm) return false;
    this.drawnKm = settledHeight(this.drawnKm, heightKm, deltaSeconds);
    return this.drawnKm !== heightKm;
  }

  private draw(jump: boolean): void {
    this.changeClock();
    this.fade();
    this.place();
    this.drawSets(jump);
  }

  private changeClock(): void {
    const { view, show } = this.state;
    const isGlobe = view === 'globe';
    const { net } = this.sets;
    if (this.isGlobe !== isGlobe && net.value === 0) {
      this.isGlobe = isGlobe;
      if (isGlobe) this.parts.net.restart(this.sky.seconds);
      const isShown = setsShown(view, this.state.race !== null).includes('net');
      net.target = Number(isShown && show.net);
    }
  }

  private fade(): void {
    const { presence, sets, parts, turn } = this;
    const ashore = easeInOutCubic(this.ashore.value);
    const world = 1 - smoothstep(ashore, 0, ASHORE.worldUntil);
    FADING_SETS.forEach((id) => {
      const { value, target } = sets[id];
      presence[id].value = value * world;
      const group = this.groupOf(id);
      group.visible = value > 0 || target > 0;
    });
    presence.trip.value *= turn.trip;
    presence.marks.value = this.marks.value * world;
    presence.sky.value = smoothstep(ashore, ASHORE.skyFrom, ASHORE.skyFull);
    presence.dish.value = smoothstep(ashore, ASHORE.dishFrom, ASHORE.dishFull);
    this.waves.target = Number(ashore > ASHORE.dishFull);
    presence.waves.value = this.waves.value;
    presence.stars.value = 1 - (1 - DECK_STARS) * presence.sky.value;
    parts.deck.group.visible = this.ashore.value > 0;
    parts.deck.fade(presence.sky.value);
    parts.earth.visible = ashore < ASHORE.skyFull;
    const middle = -EARTH_RADIUS - EARTH_DUCKS * smoothstep(ashore, 0, ASHORE.skyFrom);
    parts.earth.position.y = middle;
    this.context.screen.uniforms.uMiddle.value.y = middle;
  }

  private place(): void {
    const { parts, turn, state } = this;
    const { ground } = turn;
    const ashore = easeInOutCubic(this.ashore.value);
    parts.turning.quaternion.copy(ground);
    parts.globe.turn(ground);
    parts.reader.turn(ground);
    parts.race.turn(ground);
    parts.net.turn(ground);
    parts.landmarks.size(turn.route, this.presence.marks.value);
    const scale = VESSEL_SCALE[turn.route];
    parts.boat.group.visible = this.boat.value > 0 || this.boat.target > 0;
    parts.boat.pose(scale, ashore, this.boat.value);
    parts.deck.standOn(parts.boat.dishY);
    parts.vessel.scale.setScalar(scale);
    parts.reader.show(state.latitude);
    parts.deck.beat(this.context.screen.uniforms.uTime.value);
  }

  private drawSets(jump: boolean): void {
    const { parts, state, sky, turn } = this;
    const { show, race, life, net, latitude } = state;
    if (race) parts.race.show(race, this.context.anchors);
    else {
      const frame = {
        route: turn.route,
        skySeconds: sky.seconds,
        dishY: parts.boat.dishY,
        links: sky.links,
      };
      parts.trip.show(state, frame, jump);
      parts.race.pose();
    }
    parts.ladder.beams = show.beams;
    parts.ladder.climbTo(this.drawnKm);
    parts.net.show(
      {
        isGlobe: this.isGlobe,
        net,
        latitude,
        skySeconds: sky.seconds,
        links: show.lasers,
        ...NET_LOOK_OF[state.view],
      },
      jump,
    );
    if (life) parts.life.show(life);
  }

  private groupOf(id: FadingSet): Object3D {
    const part = this.parts[id];
    return part instanceof Group ? part : part.group;
  }
}

export function* composeStarlink(
  { materials, software, stillness, earth: data }: AssemblyResources,
  first: AssemblyState,
): Steps<Assembly> {
  const tracker = new ResourceTracker();
  const context: PartContext = {
    materials: materials as MaterialLibrary<SceneGroup>,
    tracker,
    software,
    stillness,
    screen: new Screen(),
    anchors: new Map<PartId, Object3D>(),
  };
  const presence = presences();
  const root = namedGroup('starlink');
  const earth = namedGroup('earth');
  const turning = namedGroup('turning', earth);
  const globe = yield* buildGlobe(context, data);
  yield;
  turning.add(buildCities(context, data.cities, globe.landMap, presence.cities).points);
  yield;
  const landmarks = buildLandmarks(context, presence.marks);
  turning.add(landmarks.group);
  earth.add(globe.mesh, buildAir(context));
  yield;
  const waves: WaveUniforms = {
    uLean: { value: 0 },
    uBeat: { value: 0 },
    uSources: { value: 1 },
    uPower: { value: 1 },
  };
  const boat = yield* buildBoat(context, waves, presence.dish);
  yield;
  const deck = yield* buildDeck(context, waves, presence, globe.noise);
  yield;
  const net = new Net(context, presence.net);
  yield;
  const trip = new Trip(context, presence.trip);
  yield;
  const race = new Race(context, presence.race);
  const ladder = new Ladder(context, presence.ladder);
  yield;
  const reader = new Reader(context, presence.reader);
  const vessel = buildVessel(context, presence.vessel);
  const life = new Life(context, presence.life);
  yield;
  const parts: Parts = {
    globe,
    turning,
    earth,
    landmarks,
    deck,
    boat,
    vessel,
    trip,
    race,
    ladder,
    reader,
    net,
    life,
  };
  root.add(
    buildStars(context, presence.stars),
    buildSunGlow(context, presence.stars),
    deck.group,
    earth,
    vessel,
    trip.group,
    race.group,
    ladder.group,
    reader.group,
    net.group,
    life.group,
    boat.group,
  );
  const conductor = new Conductor(parts, context, presence, first);

  return {
    root,
    setState: (state) => conductor.show(state, stillness),
    update: (deltaSeconds) => !stillness && conductor.advance(deltaSeconds),
    drawnHeightKm: () => conductor.drawnKm,
    labelAnchors: () => context.anchors,
    region: (id, shape) => regionOf(id, shape, conductor.drawnKm),
    warmUp: (compile) => compileHidden(root, compile),
    dispose() {
      root.removeFromParent();
      tracker.dispose();
    },
  };
}
