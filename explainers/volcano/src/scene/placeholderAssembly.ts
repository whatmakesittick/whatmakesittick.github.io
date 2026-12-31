import {
  BoxGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  PlaneGeometry,
  RingGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Mesh, Object3D } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import { finishMesh } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import { VENT_IDS } from '../ids';
import type { AssemblyState, PartId, Point, VentId } from '../ids';
import {
  BLOCK,
  COLUMNS,
  COLUMN_AT,
  COLUMN_FOOT_RADIUS,
  CRATER,
  CUT_Z,
  FIRST_BUBBLES_M,
  FRAGMENTATION_M,
  MAIN,
  NEAR_ZONE_RADIUS,
  PIPE,
  PIPE_CLOSE_UP,
  TOWER,
  UEKAHUNA,
  UPPER,
  VENTS,
  blockEdgeM,
  downwindPoint,
  liftUnits,
  pipePoint,
  toMetres,
  toUnits,
} from '../model';
import type { Body } from '../model';
import { CLOUD, DRAWING, LAVA, MAGMA, ROCK } from '../theme';
import type { Assembly, AssemblyResources } from './assembly';
import { coarseGround } from './geometry/summitGround';
import type { GroundAt } from './geometry/summitGround';
import { SUMMIT_SMALL } from './geometry/summitSmall';
import { PipeAnchor, conduitLabelM, regionBox } from './pose';

const SIDES = 32;
const GROUND_CELLS = 64;
const PIPE_POINTS = 24;
const FLAT = -Math.PI / 2;
const ABOVE_GROUND = 0.05;
const FACE_STEP = 0.02;
const MANTLE_LABEL: Point = [16.5, -52, CUT_Z];
const FOUNTAIN_FOOT = 0.55;
const LABEL_SHARE = 0.7;
const PLUME = { radius: 1.6, labelY: 5.8, seenFrom: 0.2 } as const;
const LEAST_HEIGHT = 0.01;
const FOUNTAIN_PARTS: Readonly<Record<VentId, readonly [vent: PartId, fountain: PartId]>> = {
  south: ['southVent', 'southFountain'],
  north: ['northVent', 'northFountain'],
};

const FINISHES = {
  ground: { color: ROCK.plain, roughness: 1 },
  rock: { color: ROCK.face, roughness: 1 },
  soaked: { color: ROCK.warm, roughness: 1 },
  melt: { color: MAGMA.melt, emissive: MAGMA.melt, emissiveIntensity: 1 },
  core: { color: MAGMA.core, emissive: MAGMA.core, emissiveIntensity: 1 },
  floor: { color: ROCK.crust, roughness: 1 },
  fountain: { color: LAVA.orange, emissive: LAVA.orange, emissiveIntensity: 1 },
  steel: { color: DRAWING.steel, roughness: 0.8 },
  cloud: { color: CLOUD.white, transparent: true, opacity: 0.35 },
  mark: { color: DRAWING.mark, emissive: DRAWING.mark, emissiveIntensity: 0.6 },
} as const satisfies Record<string, MaterialFinish>;

type FinishId = keyof typeof FINISHES;

function groundGeometry(from: number, to: number): BufferGeometry {
  const { west, east } = BLOCK;
  return new PlaneGeometry(east - west, to - from, GROUND_CELLS, GROUND_CELLS)
    .rotateX(FLAT)
    .translate((west + east) / 2, 0, (from + to) / 2);
}

function drape({ geometry }: Mesh, groundAt: GroundAt): void {
  const places = geometry.getAttribute('position');
  for (let index = 0; index < places.count; index += 1) {
    places.setY(index, groundAt(places.getX(index), places.getZ(index)));
  }
  places.needsUpdate = true;
  geometry.computeVertexNormals();
}

function pipeCurve(): CatmullRomCurve3 {
  const points = Array.from(
    { length: PIPE_POINTS + 1 },
    (_, index) => new Vector3(...pipePoint((PIPE.endM * index) / PIPE_POINTS)),
  );
  return new CatmullRomCurve3(points);
}

export function* composePlaceholder(
  { materials, stillness }: AssemblyResources,
  first: AssemblyState,
): Steps<Assembly> {
  const tracker = new ResourceTracker();
  const root = namedGroup('volcanoPlaceholder');
  const summit = namedGroup('summit', root);
  const underground = namedGroup('underground', root);
  const anchors = new Map<PartId, Object3D>();
  const pipe = new PipeAnchor(first.froth?.depthM ?? 0, stillness);
  let groundAt: GroundAt = coarseGround(SUMMIT_SMALL).groundAt;

  const add = (parent: Object3D, geometry: BufferGeometry, finish: FinishId, at?: Point): Mesh => {
    const mesh = finishMesh({ materials, tracker }, geometry, UNDIMMED_GROUP, FINISHES[finish]);
    if (at) mesh.position.set(...at);
    parent.add(mesh);
    return mesh;
  };
  const label = (part: PartId, parent: Object3D, at: Point = [0, 0, 0]): Object3D => {
    const anchor = anchorAt(parent, ...at);
    anchors.set(part, anchor);
    return anchor;
  };
  const addBody = ({ center, soaked, core }: Body, part: PartId): void => {
    const [x, y, z] = center;
    [soaked, core].forEach((half, layer) => {
      const cut = Math.sqrt(1 - ((CUT_Z - z) / half[2]) ** 2);
      const at: Point = [x, y, CUT_Z + FACE_STEP * (layer + 1)];
      const disc = add(underground, new CircleGeometry(1, SIDES), layer ? 'core' : 'soaked', at);
      disc.scale.set(half[0] * cut, half[1] * cut, 1);
    });
    label(part, underground, [x, y, CUT_Z]);
  };

  const north = add(summit, groundGeometry(BLOCK.north, CUT_Z), 'ground');
  const south = add(summit, groundGeometry(CUT_Z, BLOCK.south), 'ground');
  const grounds = [north, south];
  grounds.forEach((ground) => drape(ground, groundAt));
  yield;

  const { west, east, bottom } = BLOCK;
  const rockTop = CRATER.floorY - 1;
  add(underground, new BoxGeometry(east - west, rockTop - bottom, CUT_Z - BLOCK.north), 'rock', [
    (west + east) / 2,
    (rockTop + bottom) / 2,
    (CUT_Z + BLOCK.north) / 2,
  ]);
  addBody(UPPER, 'upperReservoir');
  addBody(MAIN, 'mainReservoir');
  add(underground, new TubeGeometry(pipeCurve(), PIPE_POINTS * 4, PIPE.radius, SIDES / 4), 'melt');
  yield;

  const floor = add(summit, new CircleGeometry(1, SIDES), 'floor', [
    CRATER.x,
    CRATER.floorY + ABOVE_GROUND,
    CRATER.z,
  ]);
  floor.rotation.x = FLAT;
  floor.scale.set(CRATER.halfX, CRATER.halfZ, 1);
  const fountains = VENT_IDS.map((vent) => {
    const [ventPart, fountainPart] = FOUNTAIN_PARTS[vent];
    const cone = add(
      summit,
      new ConeGeometry(FOUNTAIN_FOOT, 1, SIDES).translate(0, 0.5, 0),
      'fountain',
      VENTS[vent],
    );
    label(ventPart, summit, VENTS[vent]);
    label(fountainPart, cone, [0, LABEL_SHARE, 0]);
    return { vent, cone };
  });
  const tower = add(summit, new BoxGeometry(TOWER.foot, TOWER.height, TOWER.foot), 'steel', [
    TOWER.at[0],
    TOWER.at[1] + TOWER.height / 2,
    TOWER.at[2],
  ]);
  label('eiffel', tower, [0, TOWER.height / 2, 0]);
  const cloud = namedGroup('cloud', root);
  const plume = add(
    cloud,
    new CylinderGeometry(PLUME.radius * 2, PLUME.radius, 1, SIDES, 1, true).translate(0, 0.5, 0),
    'cloud',
  );
  const column = add(
    root,
    new CylinderGeometry(COLUMN_FOOT_RADIUS * 4, COLUMN_FOOT_RADIUS, 1, SIDES).translate(0, 0.5, 0),
    'cloud',
    COLUMN_AT,
  );
  label('helens', column, [0, LABEL_SHARE, 0]);
  label('pinatubo', column, [0, LABEL_SHARE, 0]);
  label('plume', cloud, [-1, PLUME.labelY, -1]);
  yield;

  const zone = add(
    summit,
    new RingGeometry(NEAR_ZONE_RADIUS - 0.2, NEAR_ZONE_RADIUS, SIDES * 2).rotateX(FLAT),
    'mark',
  );
  const nearZone = label('nearZone', zone);
  const fallout = label('fallout', zone);
  const landing = add(summit, new CylinderGeometry(0.5, 0.5, 0.2, SIDES), 'mark');
  label('landing', landing);
  const arrow = add(summit, new ConeGeometry(0.8, 2, SIDES), 'mark');
  label('pahala', arrow);
  label('hilo', arrow);
  const closeUp = add(
    pipe.object,
    new CircleGeometry(PIPE_CLOSE_UP.radius, SIDES),
    'melt',
    PIPE_CLOSE_UP.offset,
  );
  label('closeUp', closeUp);
  root.add(pipe.object);

  label('crater', summit, [CRATER.x + 5, CRATER.floorY, CRATER.z - 3]);
  label('lavaFill', underground, [CRATER.x - 5, CRATER.floorY - 1.4, CUT_Z]);
  label('cone', summit, [-2, 0.8, -1.5]);
  label('uekahuna', summit, UEKAHUNA);
  const groundLift = label('groundLift', summit, [CRATER.x, 0.5, CRATER.z]);
  label('mantle', underground, MANTLE_LABEL);
  label('firstBubbles', underground, pipePoint(FIRST_BUBBLES_M));
  label('fragmentation', underground, pipePoint(FRAGMENTATION_M));
  const conduit = label('conduit', underground);

  const onGround = (object: Object3D, [x, , z]: Point): void => {
    object.position.set(x, groundAt(x, z) + ABOVE_GROUND, z);
  };

  const showPiece = ({ piece, wind }: AssemblyState): void => {
    zone.visible = piece !== null;
    landing.visible = piece?.onBlock === true;
    arrow.visible = piece?.onBlock === false;
    if (!piece) return;
    onGround(landing, downwindPoint(wind, piece.landsM));
    onGround(arrow, downwindPoint(wind, blockEdgeM(wind)));
    nearZone.position.set(...downwindPoint(wind, toMetres(NEAR_ZONE_RADIUS)));
    fallout.position.set(...downwindPoint(wind, toMetres(NEAR_ZONE_RADIUS) / 2));
  };

  const [southX, , southZ] = VENTS.south;
  let shown = first;
  const setState = (state: AssemblyState): void => {
    shown = state;
    south.visible = state.look === 'whole';
    underground.visible = state.look === 'cut';
    summit.position.y = state.show.ground ? liftUnits(southX, southZ, state.tilt) : 0;
    groundLift.visible = state.show.ground;
    fountains.forEach(({ vent, cone }) => {
      const { fountainM, domeM } = state.vents[vent];
      const height = toUnits(Math.max(fountainM, domeM));
      cone.visible = height > LEAST_HEIGHT;
      cone.scale.y = Math.max(LEAST_HEIGHT, height);
    });
    tower.visible = state.tower;
    cloud.visible = state.show.cloud && state.plume.strength > PLUME.seenFrom;
    plume.scale.y = toUnits(state.plume.topM);
    column.visible = state.column !== null;
    if (state.column) column.scale.y = toUnits(COLUMNS[state.column].topM);
    closeUp.visible = state.froth !== null;
    if (state.froth) pipe.goTo(state.froth.depthM);
    conduit.position.set(...pipePoint(conduitLabelM(state)));
    showPiece(state);
  };
  setState(first);

  return {
    root,
    groundAt: (x, z) => groundAt(x, z),
    setState,
    update: (deltaSeconds) => pipe.update(deltaSeconds),
    labelAnchors: () => anchors,
    region: (id) => regionBox(id, pipe.object.position),
    chaseTarget: () => pipe.object,
    layGround(ground) {
      groundAt = ground.groundAt;
      grounds.forEach((mesh) => drape(mesh, groundAt));
      setState(shown);
    },
    warmUp: (compile) => compile(root),
    dispose() {
      root.removeFromParent();
      tracker.dispose();
    },
  };
}
