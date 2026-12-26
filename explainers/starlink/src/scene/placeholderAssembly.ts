import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Line,
  LineBasicMaterial,
  LineLoop,
  Points,
  PointsMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { Group, Mesh, Object3D } from 'three';
import { FULL_TURN, lerp, toRadians } from '@core/math';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import type { MaterialLibrary, PartGroup } from '@core/scene/materials';
import { finishMesh, registered } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { regionFromSpec } from '@core/scene/regions';
import { ResourceTracker } from '@core/scene/resources';
import { compileHidden } from '@core/scene/warmUp';
import { NET_IDS, PLACE_IDS, SET_IDS, SHELL_IDS } from '../ids';
import type {
  AssemblyState,
  Leg,
  LegKind,
  PartId,
  Point,
  RaceReading,
  SatellitePick,
  SetId,
} from '../ids';
import { NET_SIZES, picksOf, satelliteAt, smallestNet } from '../model/constellation';
import { groundAngleRad } from '../model/coverage';
import {
  BOAT_AT,
  DECK,
  DISH,
  LIFE_SATELLITE_SPAN,
  PLACES,
  READER_LON_E,
  REGION_BOXES,
  SATELLITE_SPAN,
  VESSEL,
  VESSEL_SCALE,
  earthTurn,
  footprintRadius,
  ladderBox,
  ladderSatelliteSpan,
  lowOrbitLabelDeg,
  setsShown,
} from '../model/layout';
import { RACES } from '../model/race';
import {
  EARTH_RADIUS,
  ORBIT_HEIGHT,
  ORBIT_HEIGHT_KM,
  directionOf,
  geographic,
  toUnits,
  worldPoint,
} from '../model/scale';
import { CRAFT, EARTH, MEDIA, MESSAGE, NET, WAVES } from '../theme';
import type { Assembly, AssemblyResources } from './assembly';

type SceneGroup = PartGroup<PartId>;
type MovingKind = Exclude<LegKind, 'wait'>;

interface Workshop extends MeshContext<SceneGroup> {
  readonly anchors: Map<PartId, Object3D>;
}

interface Stand {
  readonly group: Group;
  show(state: AssemblyState): void;
}

const HEIGHT_SETTLES_IN_S = 0.25;
const SETTLED_WITHIN = 0.001;
const CIRCLE_STEPS = 96;
const ARC_STEPS = 32;
const SEA_RADIUS = 400;
const HULL = { height: 6, width: 18, mast: 70, mastWidth: 1.5 } as const;
const WAVE_LENGTH = 4;
const MARK = 0.4;
const DOT = 0.35;
const SATELLITE_SHAPE: Point = [1, 0.04, 0.14];
const LINES_OF_KIND: Readonly<Record<MovingKind, number>> = { radio: 2, laser: 2, fibre: 1 };
const KIND_LABELS: Readonly<Record<MovingKind, PartId>> = {
  radio: 'radio',
  laser: 'laser',
  fibre: 'cable',
};
const NET_LABEL_WEST_DEG = 25;
const NET_LABEL_IN_SKY: Point = [-6.5, 4.4, -2];
const STACK_SIZE: Point = [0.18, 0.64, 0.12];
const GLOW_RADIUS = 0.3;
const DEBRIS_WAY = { from: -2, to: 2, aside: -0.1 } as const;

function vector(point: Point): Vector3 {
  return new Vector3(...point);
}

function boxOf(workshop: Workshop, part: SceneGroup, color: string, size: Point): Mesh {
  return finishMesh(workshop, new BoxGeometry(...size), part, { color, emissive: color });
}

function lineMaterial(workshop: Workshop, part: SceneGroup, color: string) {
  return registered(workshop, part, new LineBasicMaterial({ color }));
}

function lineOf(workshop: Workshop, part: SceneGroup, color: string, steps = 1): Line {
  const points = Array.from({ length: steps + 1 }, (_, step) => new Vector3(0, 0, step / steps));
  const geometry = workshop.tracker.track(new BufferGeometry().setFromPoints(points));
  const line = new Line(geometry, lineMaterial(workshop, part, color));
  line.frustumCulled = false;
  return line;
}

function ringOf(workshop: Workshop, part: SceneGroup, color: string): LineLoop {
  const points = Array.from({ length: CIRCLE_STEPS }, (_, step) => {
    const angle = (step / CIRCLE_STEPS) * FULL_TURN;
    return new Vector3(Math.cos(angle), Math.sin(angle), 0);
  });
  const geometry = workshop.tracker.track(new BufferGeometry().setFromPoints(points));
  return new LineLoop(geometry, lineMaterial(workshop, part, color));
}

function stretch(line: Line, from: Vector3, to: Vector3): void {
  line.position.copy(from);
  line.lookAt(to);
  line.scale.set(1, 1, from.distanceTo(to));
}

function moveAnchor({ anchors }: Workshop, id: PartId, parent: Object3D, point: Vector3): void {
  const anchor = anchors.get(id) ?? anchorAt(parent, 0, 0, 0);
  parent.add(anchor);
  anchor.position.copy(point);
  anchors.set(id, anchor);
}

function hullOf(workshop: Workshop): Group {
  const hull = namedGroup('hull');
  const body = boxOf(workshop, 'boat', CRAFT.wings, [VESSEL.length, HULL.height, HULL.width]);
  const mast = boxOf(workshop, 'boat', CRAFT.body, [HULL.mastWidth, HULL.mast, HULL.mastWidth]);
  mast.position.y = HULL.mast / 2;
  hull.add(body, mast);
  hull.rotation.y = Math.PI / 4;
  hull.position.copy(vector(VESSEL.bow).multiplyScalar(VESSEL.length / 2 - VESSEL.sternToDish));
  return hull;
}

function buildDeck(workshop: Workshop): Stand {
  const group = namedGroup('deck');
  const sea = finishMesh(workshop, new CircleGeometry(SEA_RADIUS), STRUCTURE_GROUP, {
    color: EARTH.seaNight,
  });
  sea.rotation.x = -Math.PI / 2;
  const dish = boxOf(workshop, 'dish', CRAFT.body, [DISH.length, DISH.thickness, DISH.width]);
  dish.rotation.y = Math.PI / 4;
  dish.position.y = DECK.dishFaceY - DISH.thickness / 2;
  const beam = lineOf(workshop, 'waves', WAVES.strong);
  group.add(sea, hullOf(workshop), dish, beam);
  const { anchors } = workshop;
  anchors.set('dish', anchorAt(dish, DISH.length / 2, 0, 0));
  anchors.set('antennas', anchorAt(dish, -DISH.length / 4, DISH.thickness / 2, 0));
  anchors.set('waves', anchorAt(beam, 0, 0, 1));
  const face = new Vector3(0, DECK.dishFaceY, 0);
  return {
    group,
    show({ aimDeg, show }) {
      const aim = toRadians(aimDeg);
      const lean = vector(DISH.along).multiplyScalar(Math.sin(aim)).setY(Math.cos(aim));
      stretch(beam, face, lean.multiplyScalar(WAVE_LENGTH).add(face));
      beam.visible = show.beams;
    },
  };
}

function buildEarth(workshop: Workshop): Stand {
  const group = namedGroup('earth');
  group.position.y = -EARTH_RADIUS;
  const sphere = new SphereGeometry(EARTH_RADIUS, 2 * CIRCLE_STEPS, CIRCLE_STEPS);
  group.add(finishMesh(workshop, sphere, STRUCTURE_GROUP, { color: EARTH.seaDay }));
  PLACE_IDS.forEach((id) => {
    const mark = boxOf(workshop, id, EARTH.city, [MARK, MARK, MARK]);
    mark.position.copy(vector(directionOf(PLACES[id])).multiplyScalar(EARTH_RADIUS));
    group.add(mark);
    workshop.anchors.set(id, mark);
  });
  return {
    group,
    show: ({ route }) => void group.quaternion.set(...earthTurn(route)),
  };
}

function buildVessel(workshop: Workshop): Stand {
  const group = namedGroup('vessel');
  const hull = hullOf(workshop);
  group.add(hull);
  workshop.anchors.set('boat', anchorAt(hull, 0, HULL.mast / 2, 0));
  return { group, show: ({ route }) => void group.scale.setScalar(VESSEL_SCALE[route]) };
}

function buildLinks(workshop: Workshop, kind: MovingKind, parent: Group) {
  const part = KIND_LABELS[kind];
  const group = namedGroup(kind, parent);
  const lines = Array.from({ length: LINES_OF_KIND[kind] }, () =>
    lineOf(workshop, part, MEDIA[kind]),
  );
  group.add(...lines);
  moveAnchor(workshop, part, group, new Vector3());
  return (legs: readonly Leg[], ends: (leg: Leg) => [Vector3, Vector3], isOn: boolean) => {
    const drawn = legs.filter((leg) => leg.kind === kind && !leg.answer);
    group.visible = isOn && drawn.length > 0;
    lines.forEach((line, index) => {
      line.visible = index < drawn.length;
      if (line.visible) stretch(line, ...ends(drawn[index]));
    });
    if (drawn.length === 0) return;
    const labelled = kind === 'laser' ? drawn.toSorted((a, b) => b.km - a.km)[0] : drawn[0];
    const [from, to] = ends(labelled);
    moveAnchor(workshop, part, group, from.lerp(to, 0.5));
  };
}

function buildTrip(workshop: Workshop): Stand {
  const group = namedGroup('trip');
  const satellites = (['first', 'relay', 'last'] as const).map((node) => {
    const part = node === 'last' ? 'lastSatellite' : 'firstSatellite';
    const mesh = boxOf(workshop, part, CRAFT.wingGlow, SATELLITE_SHAPE);
    if (node !== 'relay') workshop.anchors.set(part, mesh);
    group.add(mesh);
    return { node, mesh };
  });
  const message = boxOf(workshop, 'message', MESSAGE.question, [DOT, DOT, DOT]);
  workshop.anchors.set('message', message);
  group.add(message);
  const drawRadio = buildLinks(workshop, 'radio', group);
  const drawLasers = buildLinks(workshop, 'laser', group);
  const drawFibre = buildLinks(workshop, 'fibre', group);
  return {
    group,
    show({ race, route, path, message: reading, show }) {
      if (race) return;
      const { points, legs } = path;
      const at = (node: Leg['from']) => vector(points[node] ?? [0, 0, 0]);
      const ends = ({ from, to }: Leg): [Vector3, Vector3] => [at(from), at(to)];
      satellites.forEach(({ node, mesh }) => {
        mesh.visible = points[node] !== undefined;
        mesh.position.copy(at(node));
        mesh.scale.setScalar(SATELLITE_SPAN[route]);
      });
      drawRadio(legs, ends, show.beams);
      drawLasers(legs, ends, show.lasers);
      drawFibre(legs, ends, true);
      message.position.copy(at(reading.from)).lerp(at(reading.to), reading.share);
    },
  };
}

function arcOf({ id }: RaceReading, heightKm: number): Vector3[] {
  const places = { ...PLACES, boat: BOAT_AT.ocean };
  const from = vector(directionOf(places[RACES[id].from]));
  const to = vector(directionOf(places[RACES[id].to]));
  return Array.from({ length: ARC_STEPS + 1 }, (_, step) => {
    const { x, y, z } = from
      .clone()
      .lerp(to, step / ARC_STEPS)
      .normalize();
    return vector(worldPoint([x, y, z], heightKm, BOAT_AT.ocean));
  });
}

function buildRace(workshop: Workshop): Stand {
  const group = namedGroup('race');
  const lane = (part: PartId, color: string, heightKm: number) => {
    const line = lineOf(workshop, part, color, ARC_STEPS);
    const pulse = boxOf(workshop, part, color, [DOT, DOT, DOT]);
    group.add(line, pulse);
    return (race: RaceReading, share: number) => {
      const arc = arcOf(race, heightKm);
      line.geometry.setFromPoints(arc);
      pulse.position.copy(arc[Math.round(share * ARC_STEPS)]);
      moveAnchor(workshop, part, group, arc[ARC_STEPS / 2]);
    };
  };
  const drawSpace = lane('laser', MEDIA.laser, ORBIT_HEIGHT_KM);
  const drawGlass = lane('cable', MEDIA.fibre, 0);
  return {
    group,
    show({ race }) {
      if (!race) return;
      drawSpace(race, race.spaceShare);
      drawGlass(race, race.glassShare);
    },
  };
}

interface Ladder extends Stand {
  climbTo(heightKm: number): void;
}

function buildLadder(workshop: Workshop): Ladder {
  const group = namedGroup('ladder');
  const satellite = boxOf(workshop, 'ladderSatellite', CRAFT.wingGlow, SATELLITE_SHAPE);
  const beam = lineOf(workshop, 'radio', MEDIA.radio);
  const area = ringOf(workshop, 'area', NET.inView);
  area.rotation.x = Math.PI / 2;
  const lowOrbit = ringOf(workshop, 'lowOrbit', NET.point);
  lowOrbit.position.y = -EARTH_RADIUS;
  lowOrbit.scale.setScalar(EARTH_RADIUS + ORBIT_HEIGHT);
  group.add(satellite, beam, area, lowOrbit);
  const lowOrbitLabel = anchorAt(lowOrbit, 0, 1, 0);
  workshop.anchors.set('ladderSatellite', satellite);
  workshop.anchors.set('area', anchorAt(area, 1, 0, 0));
  workshop.anchors.set('lowOrbit', lowOrbitLabel);
  return {
    group,
    show: ({ show }) => void (beam.visible = show.beams),
    climbTo(heightKm) {
      satellite.position.y = toUnits(heightKm);
      satellite.scale.setScalar(ladderSatelliteSpan(heightKm));
      stretch(beam, new Vector3(), satellite.position);
      area.position.y = EARTH_RADIUS * (Math.cos(groundAngleRad(heightKm)) - 1);
      area.scale.setScalar(footprintRadius(heightKm));
      const angle = toRadians(lowOrbitLabelDeg(heightKm));
      lowOrbitLabel.position.set(Math.sin(angle), Math.cos(angle), 0);
    },
  };
}

function buildReader(workshop: Workshop): Stand {
  const group = namedGroup('reader');
  const mark = boxOf(workshop, 'reader', MESSAGE.question, [1, 1, 1]);
  const circle = ringOf(workshop, 'reader', NET.inView);
  circle.scale.setScalar(footprintRadius(ORBIT_HEIGHT_KM));
  group.add(mark, circle);
  workshop.anchors.set('reader', mark);
  const middle = new Vector3(0, -EARTH_RADIUS, 0);
  return {
    group,
    show({ latitude, route }) {
      const direction = geographic(latitude, READER_LON_E);
      mark.position.copy(vector(worldPoint(direction, 0, BOAT_AT[route])));
      const depth = Math.cos(groundAngleRad(ORBIT_HEIGHT_KM));
      circle.position.copy(middle).lerp(mark.position, depth);
      circle.lookAt(middle);
    },
  };
}

function netPositions(skySeconds: number): Vector3[] {
  const rank = (pick: SatellitePick) => NET_IDS.indexOf(smallestNet(pick));
  return SHELL_IDS.flatMap(picksOf)
    .sort((a, b) => rank(a) - rank(b))
    .map((pick) => vector(satelliteAt(pick, skySeconds)));
}

function buildNet(workshop: Workshop, skySeconds: number): Stand {
  const group = namedGroup('net');
  const geometry = new BufferGeometry().setFromPoints(netPositions(skySeconds));
  const material = new PointsMaterial({ color: NET.point, size: 2, sizeAttenuation: false });
  const points = new Points(
    workshop.tracker.track(geometry),
    registered(workshop, 'net', material),
  );
  points.position.y = -EARTH_RADIUS;
  points.scale.setScalar(EARTH_RADIUS + ORBIT_HEIGHT);
  group.add(points);
  return {
    group,
    show({ net, route, view, latitude }) {
      points.quaternion.set(...earthTurn(route));
      geometry.setDrawRange(0, NET_SIZES[net]);
      const beside = geographic(latitude, READER_LON_E - NET_LABEL_WEST_DEG);
      const overEarth = worldPoint(beside, ORBIT_HEIGHT_KM, BOAT_AT[route]);
      moveAnchor(workshop, 'net', group, vector(view === 'globe' ? overEarth : NET_LABEL_IN_SKY));
    },
  };
}

function buildLife(workshop: Workshop): Stand {
  const group = namedGroup('life');
  const stack = boxOf(workshop, 'stack', CRAFT.body, STACK_SIZE);
  const craft = namedGroup('craft', group);
  const wings = boxOf(workshop, 'wings', CRAFT.wingGlow, SATELLITE_SHAPE);
  const engine = boxOf(workshop, 'engine', CRAFT.body, [MARK / 2, MARK / 4, MARK / 2]);
  const debris = boxOf(workshop, 'debris', EARTH.landDay, [MARK / 4, MARK / 4, MARK / 4]);
  const glow = finishMesh(workshop, new SphereGeometry(GLOW_RADIUS), 'glow', {
    color: MEDIA.fibre,
    emissive: MEDIA.fibre,
    transparent: true,
    opacity: 0.5,
  });
  craft.add(wings, engine, glow);
  group.add(stack, debris);
  const { anchors } = workshop;
  anchors.set('stack', stack);
  anchors.set('wings', anchorAt(wings, 0.4, 0, 0));
  anchors.set('engine', engine);
  anchors.set('debris', debris);
  anchors.set('glow', glow);
  return {
    group,
    show({ life }) {
      if (!life) return;
      const y = toUnits(life.heightKm);
      stack.visible = life.stage === 'launch';
      stack.position.set(0, y, 0);
      craft.visible = !stack.visible && life.burnt < 1;
      craft.position.set(life.x, y + life.aside, 0);
      wings.scale.set(LIFE_SATELLITE_SPAN * life.unfold, LIFE_SATELLITE_SPAN, LIFE_SATELLITE_SPAN);
      wings.visible = life.unfold > 0;
      glow.visible = life.heat > 0;
      debris.visible = life.stage === 'dodge';
      debris.position.set(
        lerp(DEBRIS_WAY.from, DEBRIS_WAY.to, life.debris),
        y + DEBRIS_WAY.aside,
        0,
      );
    },
  };
}

function settled(drawnKm: number, targetKm: number, deltaSeconds: number): number {
  const left = Math.log(drawnKm / targetKm) * Math.exp(-deltaSeconds / HEIGHT_SETTLES_IN_S);
  return Math.abs(left) < SETTLED_WITHIN ? targetKm : targetKm * Math.exp(left);
}

export function* composePlaceholder(
  { materials, stillness }: AssemblyResources,
  first: AssemblyState,
): Steps<Assembly> {
  const tracker = new ResourceTracker();
  const workshop: Workshop = {
    materials: materials as MaterialLibrary<SceneGroup>,
    tracker,
    anchors: new Map(),
  };
  const deck = buildDeck(workshop);
  const earth = buildEarth(workshop);
  yield;
  const net = buildNet(workshop, first.skySeconds);
  yield;
  const ladder = buildLadder(workshop);
  const sets: Readonly<Record<SetId, Stand>> = {
    deck,
    earth,
    vessel: buildVessel(workshop),
    trip: buildTrip(workshop),
    race: buildRace(workshop),
    ladder,
    reader: buildReader(workshop),
    net,
    life: buildLife(workshop),
  };
  const root = namedGroup('starlink');
  root.add(...SET_IDS.map((id) => sets[id].group));
  let targetKm = first.heightKm;
  let drawnKm = first.heightKm;

  const climb = (heightKm: number) => {
    drawnKm = heightKm;
    ladder.climbTo(heightKm);
  };

  const setState = (state: AssemblyState) => {
    const shown = setsShown(state.view, state.race !== null);
    SET_IDS.forEach((id) => {
      sets[id].group.visible = shown.includes(id);
      sets[id].show(state);
    });
    net.group.visible &&= state.show.net;
    targetKm = state.heightKm;
    if (stillness) climb(targetKm);
  };

  setState(first);
  climb(first.heightKm);

  return {
    root,
    setState,
    update(deltaSeconds) {
      if (drawnKm === targetKm) return false;
      climb(settled(drawnKm, targetKm, deltaSeconds));
      return drawnKm !== targetKm;
    },
    drawnHeightKm: () => drawnKm,
    labelAnchors: () => workshop.anchors,
    region: (id, shape) =>
      regionFromSpec(id === 'ladder' ? ladderBox(drawnKm) : REGION_BOXES[shape][id]),
    warmUp: (compile) => compileHidden(root, compile),
    dispose() {
      root.removeFromParent();
      tracker.dispose();
    },
  };
}
