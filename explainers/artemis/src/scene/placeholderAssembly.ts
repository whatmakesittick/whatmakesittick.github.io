import {
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  ConeGeometry,
  DoubleSide,
  HemisphereLight,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import type { BufferGeometry, Group, Mesh, Object3D } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { finishMesh } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import { compileHidden } from '@core/scene/warmUp';
import { ENGINE_IDS, PIECE_IDS } from '../ids';
import type { AssemblyState, EngineId, PartId, PieceId, Point } from '../ids';
import {
  BOOSTER,
  CABIN,
  CHUTES,
  CONE,
  CORE,
  EARTH_RADIUS_KM,
  ENGINE,
  ENGINE_PLACES,
  GROUND_BELOW_ENGINES,
  LAUNCHER,
  MAP_KM,
  MODULE,
  MOON_RADIUS_KM,
  OXYGEN_PIPE,
  PAD_FOCUS,
  PIECE_PIVOTS,
  PIPE,
  TOWER,
  UPPER,
  WINGS,
} from '../model/scale';
import type { Span } from '../model/scale';
import { scaled } from '../model/vectors';
import { FIRE, GROUND, MOON, ROCKET, ROUTE } from '../theme';
import type { Assembly, AssemblyResources } from './assembly';
import { applyPiece, applyPose, regionBox } from './pose';

const SIDES = 32;
const SKY_M = 4000;
const LOWEST_GROUND_M = -4000;
const EARTH_FROM_KM = 400;
const GROUND_SIZE = 6000;
const SUN_DISTANCE = 400;
const LIGHT = { sun: 2.6, fill: 1.1 } as const;
const GHOST_OPACITY = 0.18;
const MARKER = 4;
const BEAD = 0.9;
const CORE_TOP = CONE.span[0];

type Solids = (geometry: BufferGeometry, color: string, parent: Object3D) => Mesh;

interface Placed {
  readonly parent: Object3D;
  readonly bottom: number;
}

function solidsOf(context: MeshContext): Solids {
  return (geometry, color, parent) => {
    const finish = { color, roughness: 0.8, side: DoubleSide };
    const mesh = finishMesh(context, geometry, UNDIMMED_GROUP, finish);
    parent.add(mesh);
    return mesh;
  };
}

function drum(
  solids: Solids,
  { parent, bottom }: Placed,
  [from, to]: Span,
  [low, high]: readonly [number, number],
  color: string,
): Mesh {
  const mesh = solids(new CylinderGeometry(high, low, to - from, SIDES), color, parent);
  mesh.position.y = (from + to) / 2 - bottom;
  return mesh;
}

type Anchors = Map<PartId, Object3D>;
type Pieces = Readonly<Record<PieceId, Group>>;

function pieceGroups(root: Group): Pieces {
  return Object.fromEntries(
    PIECE_IDS.map((piece) => [piece, namedGroup(piece, root)]),
  ) as unknown as Pieces;
}

function placedOn(pieces: Pieces, piece: PieceId): Placed {
  return { parent: pieces[piece], bottom: PIECE_PIVOTS[piece][0] };
}

function buildRocket(solids: Solids, pieces: Pieces, cabin: Group): void {
  const { span, radius } = BOOSTER;
  (['boosterEast', 'boosterWest'] as const).forEach((piece) =>
    drum(solids, placedOn(pieces, piece), span, [radius, radius], ROCKET.white),
  );
  const core = placedOn(pieces, 'core');
  drum(solids, core, [CORE.engines[1], CORE_TOP], [CORE.radius, CORE.radius], ROCKET.foam);
  drum(solids, core, CONE.span, [CONE.bottomRadius, CONE.topRadius], ROCKET.foam);
  ENGINE_IDS.forEach((id) => {
    const [x, z] = ENGINE_PLACES[id];
    const nozzle = drum(solids, core, CORE.engines, [ENGINE.radius, 0.4], ROCKET.nozzle);
    nozzle.position.x = x;
    nozzle.position.z = z;
  });
  drum(solids, placedOn(pieces, 'upper'), UPPER.span, [UPPER.radius, UPPER.radius], ROCKET.white);
  const { bottomRadius, topRadius } = MODULE;
  drum(solids, placedOn(pieces, 'module'), MODULE.body, [bottomRadius, topRadius], ROCKET.white);
  drum(solids, placedOn(pieces, 'tower'), [88, TOWER.span[1]], [0.6, 0.45], ROCKET.white);
  drum(solids, placedOn(pieces, 'cover'), [86.2, 86.6], [1.2, 1.1], ROCKET.metal);
  const onAxis = { parent: cabin, bottom: 0 };
  drum(solids, onAxis, CABIN.span, [CABIN.bottomRadius, CABIN.topRadius], ROCKET.metal);
}

function buildWings(solids: Solids, module: Placed): Group {
  const wings = namedGroup('wings', module.parent as Group);
  wings.position.y = WINGS.root - module.bottom;
  Array.from({ length: WINGS.count }, (_, index) => {
    const arm = namedGroup(`wing ${index}`, wings);
    arm.rotation.y = ((index + 0.5) * Math.PI) / 2;
    const panel = solids(new BoxGeometry(WINGS.length, 0.08, 1.9), ROCKET.wing, arm);
    panel.position.x = WINGS.tipToTip / 2 - WINGS.length / 2;
  });
  return wings;
}

function anchorRocket(anchors: Anchors, pieces: Pieces, cabin: Group, wings: Group): void {
  const on = (piece: PieceId, part: PartId, s: number, side = 0, front = 0) =>
    anchors.set(part, anchorAt(pieces[piece], side, s - PIECE_PIVOTS[piece][0], front));
  const middle = ([from, to]: Span) => (from + to) / 2;
  on('boosterWest', 'boosters', 40, 0, BOOSTER.radius);
  on('boosterWest', 'propellant', 16, 1.2);
  on('boosterWest', 'hollow', 26);
  on('boosterWest', 'star', middle(BOOSTER.star));
  on('boosterWest', 'igniter', BOOSTER.star[1] + 1);
  on('boosterWest', 'nozzle', 0.5);
  on('core', 'coreStage', middle(CORE.ring), 0, CORE.radius);
  on('core', 'hydrogenTank', middle(CORE.hydrogen));
  on('core', 'oxygenTank', middle(CORE.oxygen));
  on('core', 'oxygenPipe', 30, 0, OXYGEN_PIPE.offset);
  on('core', 'engines', 2);
  const named: Readonly<Record<EngineId, PartId>> = {
    e2047: 'engine2047',
    e2059: 'engine2059',
    e2062: 'engine2062',
    e2061: 'engine2061',
  };
  ENGINE_IDS.forEach((id) => on('core', named[id], 0, ...ENGINE_PLACES[id]));
  on('upper', 'upperStage', 74.7, 0, UPPER.radius);
  on('tower', 'escapeTower', 95);
  on('module', 'module', middle(MODULE.body), 0, MODULE.topRadius);
  anchors.set('wings', anchorAt(wings, WINGS.tipToTip * 0.3, 0, 0));
  anchors.set('cabin', anchorAt(cabin, 0, middle(CABIN.span), CABIN.topRadius));
  anchors.set('heatShield', anchorAt(cabin, 0, CABIN.span[0], 0));
}

interface Ghosts {
  readonly group: Group;
  show(state: AssemblyState): void;
}

interface GhostPlan {
  readonly part: PartId;
  readonly piece: PieceId;
  readonly span: Span;
  readonly radius: number;
  readonly sides: readonly number[];
}

const GHOSTS: readonly GhostPlan[] = [
  {
    part: 'goneBoosters',
    piece: 'boosterEast',
    span: BOOSTER.span,
    radius: BOOSTER.radius,
    sides: [-BOOSTER.offset, BOOSTER.offset],
  },
  { part: 'goneTower', piece: 'tower', span: [87, 98.3], radius: 0.6, sides: [0] },
  { part: 'goneCore', piece: 'core', span: [0, 73], radius: CORE.radius, sides: [0] },
  { part: 'goneUpper', piece: 'upper', span: [73, 77.9], radius: UPPER.radius, sides: [0] },
  { part: 'goneModule', piece: 'module', span: MODULE.body, radius: 2.4, sides: [0] },
];

function buildGhosts(context: MeshContext, root: Group, anchors: Anchors): Ghosts {
  const group = namedGroup('ghosts', root);
  const parts = GHOSTS.map(({ part, piece, span: [from, to], radius, sides }) => {
    const ghost = namedGroup(part, group);
    sides.forEach((side) => {
      const mesh = finishMesh(
        context,
        new CylinderGeometry(radius, radius, to - from, SIDES),
        UNDIMMED_GROUP,
        { color: ROUTE.ghost, transparent: true, opacity: GHOST_OPACITY, depthWrite: false },
      );
      mesh.position.set(side, (from + to) / 2, 0);
      ghost.add(mesh);
    });
    anchors.set(part, anchorAt(ghost, sides[0], (from + to) / 2, radius));
    return { ghost, piece };
  });
  return {
    group,
    show({ show, pieces }) {
      group.visible = show.gone;
      parts.forEach(({ ghost, piece }) => {
        ghost.visible = pieces[piece].state !== 'on';
      });
    },
  };
}

function buildPad(solids: Solids, root: Group, anchors: Anchors): Group {
  const pad = namedGroup('pad', root);
  const { tower, deck, mast } = LAUNCHER;
  const ground = solids(new BoxGeometry(GROUND_SIZE, 2, GROUND_SIZE), GROUND.flats, pad);
  ground.position.y = -1;
  const height = tower.top - deck.top;
  const lattice = solids(new BoxGeometry(tower.side, height, tower.side), GROUND.steel, pad);
  lattice.position.set(tower.x, deck.top + height / 2, tower.z);
  const slab = solids(new BoxGeometry(deck.length, deck.height, deck.width), GROUND.concrete, pad);
  slab.position.y = deck.top - deck.height / 2;
  const post = solids(new BoxGeometry(2, mast.height, 2), GROUND.steelDark, pad);
  post.position.set(0, deck.top + mast.height / 2, mast.hydrogenZ);
  anchors.set('launchTower', anchorAt(pad, tower.x, tower.top - 20, tower.z + tower.side / 2));
  const [x, y, z] = PIPE.at;
  const onGround = y + PAD_FOCUS + GROUND_BELOW_ENGINES;
  const ring = solids(new TorusGeometry(PIPE.radius, 0.02, 8, SIDES), ROCKET.worm, pad);
  ring.position.set(x, onGround, z);
  anchors.set('seals', anchorAt(pad, x, onGround + PIPE.radius, z));
  anchors.set('hydrogenPipe', anchorAt(pad, x, onGround, z + 0.35));
  anchors.set('groundPlate', anchorAt(pad, x + 0.4, onGround - 0.3, z + 0.1));
  anchors.set('rocketPlate', anchorAt(pad, x - 0.4, onGround + 0.3, z - 0.1));
  return pad;
}

interface Canopies {
  readonly group: Group;
  readonly drogues: Group;
  readonly mains: Group;
}

function buildChutes(solids: Solids, root: Group, anchors: Anchors): Canopies {
  const group = namedGroup('chutes', root);
  const drogues = namedGroup('drogues', group);
  const mains = namedGroup('mains', group);
  const { drogueWidth, droguesAboveCabin, mainWidth, aboveCabin } = CHUTES;
  [-1, 1].forEach((side) => {
    const canopy = solids(new ConeGeometry(drogueWidth / 2, 2, SIDES), ROCKET.chute, drogues);
    canopy.position.set((side * drogueWidth) / 2, droguesAboveCabin, 0);
  });
  [-1, 0, 1].forEach((side) => {
    const canopy = solids(new ConeGeometry(mainWidth / 2, 8, SIDES), ROCKET.chute, mains);
    canopy.position.set(side * 18, aboveCabin, -8 * Math.abs(side));
  });
  anchors.set('drogues', anchorAt(drogues, drogueWidth / 2, droguesAboveCabin, 0));
  anchors.set('mains', anchorAt(mains, 18, aboveCabin, 0));
  return { group, drogues, mains };
}

interface Sky {
  readonly earth: Mesh;
  readonly moon: Mesh;
  show(state: AssemblyState): void;
}

function buildSky(solids: Solids, root: Group): Sky {
  const earth = solids(new SphereGeometry(1, 48, 32), GROUND.sea, root);
  const moon = solids(new SphereGeometry(1, 48, 32), MOON.light, root);
  return {
    earth,
    moon,
    show({ sky, place, map }) {
      if (map) {
        earth.visible = true;
        earth.position.set(0, 0, 0);
        earth.scale.setScalar(EARTH_RADIUS_KM / MAP_KM);
        moon.position.set(...map.moon);
        moon.scale.setScalar(MOON_RADIUS_KM / MAP_KM);
        return;
      }
      earth.visible = place.heightKm > EARTH_FROM_KM;
      earth.position.set(...scaled(sky.earth, SKY_M));
      earth.scale.setScalar((SKY_M * EARTH_RADIUS_KM) / sky.radiusKm);
      moon.position.set(...scaled(sky.moon, SKY_M));
      moon.scale.setScalar((SKY_M * MOON_RADIUS_KM) / sky.moonKm);
    },
  };
}

interface PathMap {
  readonly group: Group;
  readonly marker: Mesh;
  show(state: AssemblyState): void;
}

function buildMap(solids: Solids, root: Group, anchors: Anchors): PathMap {
  const group = namedGroup('map', root);
  const marker = solids(new SphereGeometry(MARKER, 16, 12), FIRE.core, group);
  const beads = namedGroup('beads', group);
  const every = 4;
  const firstDay = anchorAt(group, 0, 0, 0);
  const flownPath = anchorAt(group, 0, 0, 0);
  anchors.set('firstDay', firstDay);
  anchors.set('flownPath', flownPath);
  const place = (points: readonly Point[]) =>
    points
      .filter((_, index) => index % every === 0)
      .forEach((point, index) => {
        const bead =
          beads.children[index] ?? solids(new SphereGeometry(BEAD, 8, 6), ROUTE.real, beads);
        bead.position.set(...point);
      });
  return {
    group,
    marker,
    show({ map }) {
      group.visible = map !== null;
      if (!map) return;
      marker.position.set(...map.orion);
      place(map.chosen);
      firstDay.position.set(...map.firstDay[Math.floor(map.firstDay.length / 2)]);
      flownPath.position.set(...map.real[Math.floor(map.real.length * 0.75)]);
    },
  };
}

function placeDistant(anchors: Anchors, root: Group): (state: AssemblyState) => void {
  const earth = anchorAt(root, 0, 0, 0);
  const moon = anchorAt(root, 0, 0, 0);
  const orion = anchorAt(root, 0, 0, 0);
  anchors.set('earth', earth).set('moon', moon).set('orion', orion);
  const centre: Point = [0, 0, 0];
  return ({ sky, map }) => {
    earth.position.set(...(map ? centre : scaled(sky.earth, SKY_M)));
    moon.position.set(...(map ? map.moon : scaled(sky.moon, SKY_M)));
    orion.position.set(...(map ? map.orion : centre));
  };
}

export function* composePlaceholder(
  { materials }: AssemblyResources,
  first: AssemblyState,
): Steps<Assembly> {
  const tracker = new ResourceTracker();
  const context: MeshContext = { materials, tracker };
  const solids = solidsOf(context);
  const root = namedGroup('artemis');
  const vehicle = namedGroup('vehicle', root);
  const cabin = namedGroup('cabin', vehicle);
  const pieces = pieceGroups(vehicle);
  const axis = namedGroup('axis', vehicle);
  const anchors: Anchors = new Map();
  buildRocket(solids, pieces, cabin);
  const wings = buildWings(solids, placedOn(pieces, 'module'));
  anchorRocket(anchors, pieces, cabin, wings);
  const ghosts = buildGhosts(context, axis, anchors);
  yield;
  const pad = buildPad(solids, root, anchors);
  const chutes = buildChutes(solids, vehicle, anchors);
  const sky = buildSky(solids, root);
  const map = buildMap(solids, root, anchors);
  const distant = placeDistant(anchors, root);
  const sunLight = new DirectionalLight(FIRE.core, LIGHT.sun);
  const fill = new HemisphereLight(ROCKET.white, GROUND.steel, LIGHT.fill);
  root.add(sunLight, sunLight.target, fill);
  let state = first;

  const setState = (next: AssemblyState) => {
    state = next;
    const { pose, map: path } = state;
    vehicle.visible = path === null;
    applyPose(axis, pose);
    applyPose(cabin, pose);
    PIECE_IDS.forEach((piece) => applyPiece(pieces[piece], state.pieces[piece]));
    wings.scale.setScalar(Math.max(state.wings, 0.001));
    wings.visible = state.wings > 0;
    ghosts.show(state);
    pad.visible = path === null && state.pad.groundY > LOWEST_GROUND_M;
    pad.position.set(state.pad.groundX, state.pad.groundY, 0);
    chutes.drogues.visible = state.chutes.drogues > 0;
    chutes.mains.visible = state.chutes.mains > 0;
    sky.show(state);
    map.show(state);
    distant(state);
    sunLight.position.set(...scaled(path ? path.sun : state.sky.sun, SUN_DISTANCE));
  };

  setState(first);
  return {
    root,
    sunLight,
    setState,
    update: () => false,
    labelAnchors: () => anchors,
    region: (id) => regionBox(id, state.pose),
    warmUp: (compile) => compileHidden(root, compile),
    dispose() {
      root.removeFromParent();
      sunLight.dispose();
      fill.dispose();
      tracker.dispose();
    },
  };
}
