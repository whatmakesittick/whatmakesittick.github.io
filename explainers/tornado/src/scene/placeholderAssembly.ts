import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  Object3D,
  PlaneGeometry,
  TorusGeometry,
} from 'three';
import type { BufferGeometry } from 'three';
import { lerp, toRadians } from '@core/math';
import type { MaterialFinish } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import { regionFromSpec } from '@core/scene/regions';
import { ResourceTracker } from '@core/scene/resources';
import { compileHidden } from '@core/scene/warmUp';
import { PART_IDS } from '../ids';
import type { AssemblyState, LandAt, PartId } from '../ids';
import {
  HOUSE,
  HOUSE_AT,
  TOWER,
  TRUCK_AT,
  WALL_CLOUD,
  coverBox,
  headHeightM,
  isPresent,
  markPlace,
  regionBox,
  stormAxisAt,
  wallDropM,
} from '../model';
import type { Assembly, AssemblyResources, Surroundings } from './assembly';

const LAND = { sizeM: 60_000, cells: 160, highM: 9, eastM: 700, southM: 900 } as const;
const SIDES = 32;
const RING_TUBE = 0.03;
const ANVIL_HIGH_M = 900;
const TRUCK_M = [3, 4, 10] as const;
const SLAB_M = 40_000;
const STORM_TURN_PER_S = 0.006;

const FINISHES = {
  land: { color: '#7c9a4c', roughness: 1 },
  cloud: { color: '#9aa4b0', roughness: 1, transparent: true, opacity: 0.55, depthWrite: false },
  funnel: { color: '#d9dde2', roughness: 1, flatShading: true },
  air: { color: '#f0a050', roughness: 0.8 },
  slab: { color: '#3fa05a', roughness: 1, transparent: true, opacity: 0.4, depthWrite: false },
  thing: { color: '#e4e2da', roughness: 0.8 },
} as const satisfies Record<string, MaterialFinish>;

const rolling: LandAt = (x, z) =>
  LAND.highM * (1 + Math.sin(x / LAND.eastM) * Math.cos(z / LAND.southM));

export function placeholderSurroundings(): Promise<Surroundings> {
  return Promise.resolve({ landAt: rolling });
}

function landGeometry(landAt: LandAt): BufferGeometry {
  const { sizeM, cells } = LAND;
  const geometry = new PlaneGeometry(sizeM, sizeM, cells, cells).rotateX(-Math.PI / 2);
  const places = geometry.getAttribute('position');
  for (let at = 0; at < places.count; at += 1)
    places.setY(at, landAt(places.getX(at), places.getZ(at)));
  geometry.computeVertexNormals();
  return geometry;
}

function between(mesh: Mesh, lowM: number, highM: number): void {
  mesh.scale.y = Math.max(1, highM - lowM);
  mesh.position.y = (lowM + highM) / 2;
}

export function* composePlaceholder(
  { materials }: AssemblyResources,
  { landAt }: Surroundings,
  first: AssemblyState,
): Steps<Assembly> {
  const tracker = new ResourceTracker();
  const root = namedGroup('tornado');
  const piece = (geometry: BufferGeometry, group: PartId | 'structure', finish: MaterialFinish) => {
    const mesh = new Mesh(tracker.track(geometry), materials.get(group, finish));
    root.add(mesh);
    return mesh;
  };
  const tube = () => new CylinderGeometry(1, 1, 1, SIDES);
  piece(landGeometry(landAt), 'structure', FINISHES.land);
  yield;
  const tower = piece(tube(), 'updraft', FINISHES.cloud);
  const anvil = piece(tube(), 'anvil', FINISHES.cloud);
  const wallCloud = piece(tube(), 'wallCloud', FINISHES.cloud);
  const funnel = piece(new CylinderGeometry(1, 1, 1, SIDES / 4), 'funnel', FINISHES.funnel);
  const ring = piece(
    new TorusGeometry(1, RING_TUBE, SIDES / 4, SIDES * 2).rotateX(Math.PI / 2),
    'airRing',
    FINISHES.air,
  );
  const slab = piece(new BoxGeometry(SLAB_M, 1, SLAB_M), 'beam', FINISHES.slab);
  const truck = piece(new BoxGeometry(...TRUCK_M), 'radarTruck', FINISHES.thing);
  const house = piece(
    new BoxGeometry(HOUSE.lengthM, HOUSE.ridgeM, HOUSE.depthM),
    'roof',
    FINISHES.thing,
  );
  truck.position.set(TRUCK_AT[0], landAt(...TRUCK_AT) + TRUCK_M[1] / 2, TRUCK_AT[1]);
  house.position.set(HOUSE_AT[0], landAt(...HOUSE_AT) + HOUSE.ridgeM / 2, HOUSE_AT[1]);
  house.rotation.y = toRadians(HOUSE.turnDeg);
  const anchors = new Map(PART_IDS.map((part) => [part, new Object3D()]));
  const marks = new Group();
  marks.add(...anchors.values());
  root.add(marks);
  yield;
  let state = first;

  const drawStorm = ({ storm, glass }: AssemblyState) => {
    const [x, z] = stormAxisAt(storm.lean, storm.baseM, lerp(storm.baseM, storm.topM, 1 / 2));
    tower.scale.set(TOWER.radiusM, 1, TOWER.radiusM);
    tower.position.set(x, 0, z);
    between(tower, storm.baseM, storm.topM);
    const [anvilX, anvilZ] = stormAxisAt(storm.lean, storm.baseM, storm.topM);
    anvil.scale.set(storm.anvilM / 2, 1, storm.anvilM / 4);
    anvil.position.set(anvilX, 0, anvilZ);
    between(anvil, storm.topM - ANVIL_HIGH_M, storm.topM);
    wallCloud.scale.set(WALL_CLOUD.radiusM, 1, WALL_CLOUD.radiusM);
    between(wallCloud, storm.baseM - wallDropM(storm.baseM), storm.baseM);
    [tower, anvil, wallCloud].forEach((cloud) => (cloud.visible = glass < 1));
  };

  const drawTornado = ({ storm, tornado }: AssemblyState) => {
    funnel.scale.set(tornado.headM / 2, 1, tornado.headM / 2);
    funnel.position.set(tornado.foot[0] / 2, 0, tornado.foot[1] / 2);
    between(funnel, Math.max(0, tornado.tipM), headHeightM(storm.baseM));
    funnel.visible = isPresent('tornado', state);
  };

  const setState = (next: AssemblyState) => {
    state = next;
    drawStorm(next);
    drawTornado(next);
    ring.visible = next.ring !== null;
    ring.scale.setScalar(next.ring?.radiusM ?? 1);
    ring.position.set(next.tornado.foot[0], (next.ring?.highM ?? 0) / 2, next.tornado.foot[1]);
    slab.visible = next.radar.slab;
    slab.scale.y = next.radar.topM - next.radar.bottomM;
    slab.position.y = next.radar.centreM;
    house.visible = next.house !== null;
    anchors.forEach((anchor, part) => anchor.position.set(...markPlace(part, next, landAt)));
  };
  setState(first);

  return {
    root,
    landAt,
    setState,
    update(deltaSeconds, _cameraDistance, playing) {
      if (!playing) return false;
      const { tornado, pace } = state;
      const strongestM = Math.max(tornado.ringM / 2, 1);
      funnel.rotation.y += (tornado.windMs / strongestM) * pace.tornado * deltaSeconds;
      tower.rotation.y += STORM_TURN_PER_S * pace.storm * deltaSeconds;
      return true;
    },
    labelAnchors: () => anchors,
    region: (id, shape) => regionFromSpec(regionBox({ ...state, view: id }, shape, landAt)),
    cover() {
      const box = coverBox(state, landAt);
      return box && regionFromSpec(box);
    },
    prepare: () => Promise.resolve(),
    furnish: () => Promise.resolve(),
    redraw: () => undefined,
    warmUp: (compile) => compileHidden(root, compile),
    dispose: () => tracker.dispose(),
  };
}
