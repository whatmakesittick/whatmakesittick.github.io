import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Object3D,
  PlaneGeometry,
  Vector3,
} from 'three';
import type { Mesh } from 'three';
import { toRadians } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { PartId, Point, StationId } from '../ids';
import { STATION_IDS } from '../ids';
import { FORCE_M_PER_WEIGHT } from '../model/forces';
import { GROUND_Y, STATIONS, V_TAIL, WING, hingeOf, podSegment, wingChordY } from '../model/layout';
import {
  DECK_VDX_M,
  DECK_VMR_M,
  PROPELLER_RADIUS_M,
  VDX_WORLD_X,
  VMR_WORLD_X,
} from '../model/scale';
import type { MaterialGroup, PartContext } from './parts/context';
import { materialOf, meshOf } from './parts/context';
import type {
  AirframePart,
  EffectsPart,
  PartBuilders,
  PropulsionPart,
  SurfaceKind,
  WorldPart,
} from './parts/types';
import { discFrames } from './pose';

const WHITE = '#eeeeee';
const GREY = '#888888';
const BLUE = '#1f5fbf';
const DISC_OPACITY = 0.25;
const PANEL_THICKNESS_M = 0.14;
const FUSELAGE_BOX: readonly [Point, Point] = [
  [-3.5, -0.8, -0.66],
  [2.95, 0.7, 0.66],
];
const DECK_SIZE_M = 30;
const DECK_REACH_M = DECK_SIZE_M / 2;
const GROUND_LENGTH_M = 12_000;
const GROUND_WIDTH_M = 8_000;
const ARROW_RADIUS_M = 0.09;
const HALF = 0.5;
const Z_AXIS = new Vector3(0, 0, 1);

function box(
  context: PartContext,
  group: MaterialGroup,
  color: string,
  [low, high]: readonly [Point, Point],
): Mesh {
  const mesh = meshOf(
    context,
    new BoxGeometry(high[0] - low[0], high[1] - low[1], high[2] - low[2]),
    materialOf(context, group, { color }),
  );
  mesh.position.set(
    (low[0] + high[0]) * HALF,
    (low[1] + high[1]) * HALF,
    (low[2] + high[2]) * HALF,
  );
  return mesh;
}

function anchorAt(parent: Object3D, [x, y, z]: Point): Object3D {
  const anchor = new Object3D();
  anchor.position.set(x, y, z);
  parent.add(anchor);
  return anchor;
}

function panel(
  context: PartContext,
  group: MaterialGroup,
  color: string,
  from: Point,
  to: Point,
  chord: number,
): Mesh {
  const length = Math.hypot(to[1] - from[1], to[2] - from[2]);
  const mesh = meshOf(
    context,
    new BoxGeometry(chord, PANEL_THICKNESS_M, length),
    materialOf(context, group, { color }),
  );
  mesh.position.set((from[0] + to[0]) * HALF, (from[1] + to[1]) * HALF, (from[2] + to[2]) * HALF);
  mesh.rotation.x = -Math.atan2(to[1] - from[1], to[2] - from[2]);
  return mesh;
}

function* placeholderAirframe(context: PartContext): Steps<AirframePart> {
  const group = new Group();
  group.add(box(context, 'cabin', WHITE, FUSELAGE_BOX));
  const chord = WING.rootLeadingEdge - WING.trailingEdge;
  ([-1, 1] as const).forEach((side) => {
    const root: Point = [0.75, wingChordY(0), 0];
    const kink: Point = [0.75, wingChordY(WING.breakZ), side * WING.breakZ];
    const tip: Point = [0.6, wingChordY(WING.tipZ), side * WING.tipZ];
    group.add(
      panel(context, 'wing', WHITE, root, kink, chord),
      panel(context, 'wing', WHITE, kink, tip, chord),
    );
    const tailRoot: Point = [-3.05, V_TAIL.rootY, side * V_TAIL.rootZ];
    const tailTip: Point = [
      -2.55,
      V_TAIL.rootY + (V_TAIL.tipZ - V_TAIL.rootZ) * Math.tan(toRadians(V_TAIL.dihedralDeg)),
      side * V_TAIL.tipZ,
    ];
    group.add(
      panel(
        context,
        'vTail',
        BLUE,
        tailRoot,
        tailTip,
        V_TAIL.rootLeadingEdge - V_TAIL.rootTrailingEdge,
      ),
    );
  });
  yield;
  const labels = new Map<PartId, Object3D>([
    ['cabin', anchorAt(group, [1.6, 0.6, -0.6])],
    ['wing', anchorAt(group, [0.7, wingChordY(3.8), -3.8])],
    ['vTail', anchorAt(group, [-2.6, 1.4, -1.6])],
    ['gear', anchorAt(group, [-0.55, GROUND_Y + 0.2, -1.05])],
    ['battery', anchorAt(group, [0.95, 0.9, -1.4])],
  ]);
  return {
    group,
    labels,
    update: () => undefined,
    setScheme: () => undefined,
    dispose: () => undefined,
  };
}

function* placeholderPropulsion(context: PartContext): Steps<PropulsionPart> {
  const group = new Group();
  const pods = new Map<StationId, Mesh>();
  const discs = new Map<StationId, Mesh>();
  STATION_IDS.forEach((station) => {
    const pod = meshOf(
      context,
      new CylinderGeometry(1, 1, 1, 12),
      materialOf(context, podGroup(station), { color: WHITE }),
    );
    const disc = meshOf(
      context,
      new CircleGeometry(PROPELLER_RADIUS_M, 32),
      materialOf(context, 'propeller', {
        color: GREY,
        transparent: true,
        opacity: DISC_OPACITY,
        side: DoubleSide,
        depthWrite: false,
      }),
    );
    pods.set(station, pod);
    discs.set(station, disc);
    group.add(pod, disc);
  });
  const rightTipPod = new Object3D();
  const rightLinkage = anchorAt(group, hingeOf(3));
  group.add(rightTipPod);
  yield;
  const labels = new Map<PartId, Object3D>([
    ['wingtipPod', rightTipPod],
    ['inboardPod', anchorAt(group, [0.6, 1.0, -2.31])],
    ['tailPod', anchorAt(group, [-2.4, 1.95, -2.31])],
    ['linkage', rightLinkage],
    ['propeller', anchorAt(group, [2.1, 1.0, -3.3])],
    ['motor', anchorAt(group, [1.9, 1.0, -2.31])],
  ]);
  let latest: ReturnType<typeof discFrames> = [];
  return {
    group,
    labels,
    rightLinkage,
    rightTipPod,
    update(flight, _view, _deltaSeconds, playing) {
      latest = discFrames(flight);
      latest.forEach(({ station, centre, axis }, i) => {
        const segment = podSegment(station, flight.podTilt[i]);
        const pod = pods.get(station);
        const disc = discs.get(station);
        if (!pod || !disc) return;
        const [fx, fy, fz] = segment.from;
        const [tx, ty, tz] = segment.to;
        pod.position.set((fx + tx) * HALF, (fy + ty) * HALF, (fz + tz) * HALF);
        pod.scale.set(segment.radius, Math.hypot(tx - fx, ty - fy, tz - fz), segment.radius);
        pod.rotation.set(0, 0, Math.atan2(axis[1], axis[0]) - Math.PI * HALF);
        disc.position.set(...centre);
        disc.rotation.set(0, Math.PI * HALF, 0);
        disc.rotateOnWorldAxis(Z_AXIS, Math.atan2(axis[1], axis[0]));
        if (station === 4) rightTipPod.position.set(...centre);
      });
      return playing;
    },
    discFrames: () => latest,
    dispose: () => undefined,
  };
}

function podGroup(station: StationId): MaterialGroup {
  const kind = STATIONS[station].kind;
  return kind === 'tip' ? 'wingtipPod' : kind === 'inboard' ? 'inboardPod' : 'tailPod';
}

function* placeholderWorld(context: PartContext): Steps<WorldPart> {
  const group = new Group();
  const ground = meshOf(
    context,
    new PlaneGeometry(GROUND_LENGTH_M, GROUND_WIDTH_M),
    materialOf(context, 'backdrop', { color: '#c9b48f' }),
  );
  ground.rotation.x = -Math.PI * HALF;
  ground.position.set(VMR_WORLD_X * HALF, 0, 0);
  group.add(ground);
  const deck = (x: number, height: number): Object3D => {
    group.add(
      box(context, 'vertiport', GREY, [
        [x - DECK_REACH_M, 0, -DECK_REACH_M],
        [x + DECK_REACH_M, height, DECK_REACH_M],
      ]),
    );
    return anchorAt(group, [x, height, 0]);
  };
  const vdxDeck = deck(VDX_WORLD_X, DECK_VDX_M);
  const vmrDeck = deck(VMR_WORLD_X, DECK_VMR_M);
  yield;
  const onDeck = (x: number, z: number, centre: number): boolean =>
    Math.abs(x - centre) <= DECK_REACH_M && Math.abs(z) <= DECK_REACH_M;
  const surfaceAt = (x: number, z: number): SurfaceKind =>
    onDeck(x, z, VDX_WORLD_X) || onDeck(x, z, VMR_WORLD_X) ? 'deck' : 'ground';
  const groundHeightAt = (x: number, z: number): number => {
    if (onDeck(x, z, VDX_WORLD_X)) return DECK_VDX_M;
    return onDeck(x, z, VMR_WORLD_X) ? DECK_VMR_M : 0;
  };
  return {
    group,
    labels: new Map<PartId, Object3D>([['vertiport', vdxDeck]]),
    sun: null,
    vdxDeck,
    vmrDeck,
    update: () => false,
    surfaceAt,
    groundHeightAt,
    setScheme: () => undefined,
    dispose: () => undefined,
  };
}

function* placeholderEffects(context: PartContext): Steps<EffectsPart> {
  const forcesGroup = new Group();
  const worldGroup = new Group();
  const arrow = (color: string): Mesh => {
    const mesh = meshOf(
      context,
      new CylinderGeometry(ARROW_RADIUS_M, ARROW_RADIUS_M, 1, 8),
      materialOf(context, 'liftArrows', { color }),
    );
    forcesGroup.add(mesh);
    return mesh;
  };
  const wing = arrow('#5bb8f5');
  const props = arrow('#f2a33a');
  const weight = arrow('#e8e4dc');
  yield;
  const place = (mesh: Mesh, from: number, length: number): void => {
    mesh.visible = length > 0;
    mesh.scale.set(1, Math.max(length, 1e-3), 1);
    mesh.position.set(0, from + length * HALF, 0);
  };
  return {
    worldGroup,
    forcesGroup,
    labels: new Map<PartId, Object3D>([
      ['liftArrows', anchorAt(forcesGroup, [0, FORCE_M_PER_WEIGHT, 0])],
      ['airflow', anchorAt(worldGroup, [0, 0, 0])],
    ]),
    update(flight, view) {
      forcesGroup.visible = view.forces;
      const wingLength = flight.forces.wing * FORCE_M_PER_WEIGHT;
      place(wing, 0, wingLength);
      place(props, wingLength, flight.forces.propUp * FORCE_M_PER_WEIGHT);
      place(weight, -FORCE_M_PER_WEIGHT, FORCE_M_PER_WEIGHT);
      return false;
    },
    dispose: () => undefined,
  };
}

export const PLACEHOLDER_BUILDERS: PartBuilders = {
  airframe: placeholderAirframe,
  propulsion: placeholderPropulsion,
  world: placeholderWorld,
  effects: placeholderEffects,
};
