import {
  Box3,
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  Object3D,
  TorusGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import { STRUCTURE_GROUP, UNDIMMED_GROUP } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { ANCHOR_IDS, PART_IDS } from '../ids';
import type { AnchorId, AssemblyState, PartId, Point, RegionId, RunReading } from '../ids';
import {
  BACKUP,
  CUT,
  CUT_RADIUS_M,
  HEAD,
  JACK_LAYOUT,
  JACK_PAIRS,
  PEOPLE_SPOTS,
  PERSON_HEIGHT_M,
  PORTAL,
  RING,
  RING_FRONT_Z,
  SHAFT,
  SHAFT_GROUND_Y,
  SHIELD,
  SHIELD_LENGTH_M,
  anchorPoint,
  jackAzimuthDeg,
  regionBox,
  segmentCentre,
} from '../model';
import { THEME } from '../theme';
import type { Assembly, AssemblyResources } from './assembly';

const GROUND_REACH_M = 300;
const GROUND_WIDTH_M = 60;
const GROUND_DEPTH_M = 40;
const BLOCK = 1;
const HALF = Math.PI;
const QUARTER = Math.PI / 2;
const TUNNEL_LENGTH_M = 300;
const JACK_SIZE_M = 0.45;
const SEGMENT_SIZE: Point = [4.5, RING.thickness, RING.width];
const PERSON_WIDTH_M = 0.5;
const PORTAL_RADIUS = PORTAL.diameter / 2;
const HEAP_SIZE: Point = [8, 2.5, 5];
const MARKER_SIZE: Point = [1.2, 1.2, 0.6];
const MACHINE_BOUNDS = new Box3(new Vector3(-8, -8, BACKUP.end), new Vector3(8, 8, 1));

const LABEL_POINTS: Readonly<Record<PartId, Point>> = {
  cutterhead: [5.5, 5.5, -0.5],
  cutters: [4, -4, 0],
  slurryChamber: [2.5, -3, -2.5],
  airCushion: [0, 5.5, -3.9],
  mainDrive: [3, 3, -5.5],
  shield: [6.5, 4, -8],
  jacks: [5, 4.6, -11],
  erector: [2, 1, -12.4],
  ring: [4.5, -4, -14.5],
  keySegment: [3, 6.5, -12.4],
  tailSeal: [0, 7.55, -14.7],
  grout: [0, 7.55, -17],
  slurryPipes: [-3, -5, -30],
  gantries: [3, 3, -70],
  river: [0, 20, 0],
  ground: [0, 10, 10],
  portal: [6, 6, 0],
  shaft: [10, 15, 9],
  forceArrows: [0, 0, 1],
};

function boxGeometry([x, y, z]: Point): BufferGeometry {
  return new BoxGeometry(x, y, z);
}

function setBox(mesh: Mesh, min: Point, max: Point): void {
  mesh.scale.set(
    Math.max(max[0] - min[0], 1e-3),
    Math.max(max[1] - min[1], 1e-3),
    Math.max(max[2] - min[2], 1e-3),
  );
  mesh.position.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
}

class PlaceholderAssembly implements Assembly {
  readonly root = new Group();
  readonly bounds = MACHINE_BOUNDS.clone();
  private readonly parts = new Map<PartId, Object3D>();
  private readonly anchors = new Map<AnchorId, Object3D>();
  private readonly head = new Group();
  private readonly groundBlocks: Mesh[] = [];
  private readonly river: Mesh;
  private readonly jacks: Mesh[] = [];
  private readonly segments: Mesh[] = [];
  private readonly shaft = new Group();
  private readonly plug: Mesh;
  private readonly heap: Mesh;
  private readonly people: Mesh[] = [];
  private readonly shieldWhole: Mesh;
  private readonly shieldHalf: Mesh;
  private run: RunReading;

  private readonly resources: AssemblyResources;

  constructor(resources: AssemblyResources, state: AssemblyState) {
    this.resources = resources;
    this.run = state.run;
    const steel = this.material(STRUCTURE_GROUP, THEME.shieldSteel);
    const ground = this.material(UNDIMMED_GROUP, THEME.cutFace);
    const concrete = this.material(UNDIMMED_GROUP, THEME.concrete);
    this.buildHead();
    this.shieldWhole = this.cylinder(SHIELD.outerDiameter / 2, SHIELD_LENGTH_M, steel, 2 * HALF);
    this.shieldHalf = this.cylinder(SHIELD.outerDiameter / 2, SHIELD_LENGTH_M, steel, HALF);
    for (let i = 0; i < 4; i += 1)
      this.groundBlocks.push(this.mesh(boxGeometry([BLOCK, BLOCK, BLOCK]), ground));
    this.river = this.mesh(
      boxGeometry([BLOCK, BLOCK, BLOCK]),
      this.material(UNDIMMED_GROUP, THEME.water),
    );
    this.buildJacks(steel);
    this.buildSegments(concrete);
    this.buildTunnel(concrete);
    this.plug = this.mesh(
      new CylinderGeometry(PORTAL_RADIUS, PORTAL_RADIUS, 1, 32),
      this.material(UNDIMMED_GROUP, THEME.strengthened),
    );
    this.plug.rotation.x = QUARTER;
    this.heap = this.mesh(boxGeometry(HEAP_SIZE), ground);
    this.buildShaft(concrete);
    this.buildPeople();
    for (const id of PART_IDS) this.parts.set(id, this.point(LABEL_POINTS[id]));
    for (const id of ANCHOR_IDS) this.anchors.set(id, this.point([0, 0, 0]));
    this.setState(state);
  }

  private material(group: string, color: string): Material {
    return this.resources.materials.get(group, { color, roughness: 0.8 });
  }

  private mesh(geometry: BufferGeometry, material: Material, parent: Object3D = this.root): Mesh {
    const mesh = new Mesh(geometry, material);
    parent.add(mesh);
    return mesh;
  }

  private point(position: Point): Object3D {
    const object = new Object3D();
    object.position.set(...position);
    this.root.add(object);
    return object;
  }

  private cylinder(radius: number, length: number, material: Material, arc: number): Mesh {
    const geometry = new CylinderGeometry(radius, radius, length, 32, 1, true, Math.PI, arc);
    const mesh = this.mesh(geometry, material);
    mesh.rotation.x = QUARTER;
    mesh.position.z = SHIELD.frontZ - length / 2;
    return mesh;
  }

  private buildHead(): void {
    const paint = this.material(STRUCTURE_GROUP, THEME.headPaint);
    const disc = this.mesh(
      new CylinderGeometry(CUT_RADIUS_M, CUT_RADIUS_M, -HEAD.rimBackZ, 48),
      paint,
      this.head,
    );
    disc.rotation.x = QUARTER;
    disc.position.z = HEAD.rimBackZ / 2;
    const marker = this.mesh(
      boxGeometry(MARKER_SIZE),
      this.material(STRUCTURE_GROUP, THEME.bareSteel),
      this.head,
    );
    marker.position.set(0, CUT_RADIUS_M - 1, 0);
    this.root.add(this.head);
  }

  private buildJacks(steel: Material): void {
    for (let pair = 0; pair < JACK_PAIRS; pair += 1) {
      const jack = this.mesh(boxGeometry([JACK_SIZE_M, JACK_SIZE_M, BLOCK]), steel);
      const angle = (jackAzimuthDeg(pair) * Math.PI) / 180;
      jack.position.set(
        Math.sin(angle) * JACK_LAYOUT.radius,
        Math.cos(angle) * JACK_LAYOUT.radius,
        0,
      );
      this.jacks.push(jack);
    }
  }

  private buildSegments(concrete: Material): void {
    for (let index = 0; index < RING.segments; index += 1) {
      this.segments.push(this.mesh(boxGeometry(SEGMENT_SIZE), concrete));
    }
  }

  private buildTunnel(concrete: Material): void {
    const radius = RING.outer / 2;
    const tunnel = this.mesh(
      new CylinderGeometry(radius, radius, TUNNEL_LENGTH_M, 32, 1, true, Math.PI, HALF),
      concrete,
    );
    tunnel.rotation.x = QUARTER;
    tunnel.position.z = RING_FRONT_Z - TUNNEL_LENGTH_M / 2;
    const gantry = this.material(STRUCTURE_GROUP, THEME.bareSteel);
    for (let i = 0; i < BACKUP.gantries; i += 1) {
      const box = this.mesh(boxGeometry([8, 8, BACKUP.gantryLength - 1]), gantry);
      box.position.set(0, -2, BACKUP.bridge[1] - BACKUP.gantryLength * (i + 0.5));
    }
  }

  private buildShaft(concrete: Material): void {
    const wall = SHAFT.wallThickness;
    const height = SHAFT_GROUND_Y - SHAFT.floorY;
    const middleY = (SHAFT_GROUND_Y + SHAFT.floorY) / 2;
    const portalWall = this.mesh(
      boxGeometry([2 * SHAFT.halfWidth, height, wall]),
      concrete,
      this.shaft,
    );
    portalWall.position.set(0, middleY, -wall / 2);
    for (const side of [-1, 1]) {
      const sideWall = this.mesh(boxGeometry([wall, height, SHAFT.length]), concrete, this.shaft);
      sideWall.position.set(side * (SHAFT.halfWidth + wall / 2), middleY, SHAFT.length / 2);
    }
    const floor = this.mesh(
      boxGeometry([2 * SHAFT.halfWidth, wall, SHAFT.length]),
      concrete,
      this.shaft,
    );
    floor.position.set(0, SHAFT.floorY - wall / 2, SHAFT.length / 2);
    const ring = this.mesh(
      new TorusGeometry(PORTAL_RADIUS + PORTAL.flangeWidth / 2, PORTAL.flangeWidth / 2, 8, 48),
      this.material(STRUCTURE_GROUP, THEME.portalRed),
      this.shaft,
    );
    ring.position.z = PORTAL.flangeProud;
    this.root.add(this.shaft);
  }

  private buildPeople(): void {
    const clothes = this.material(STRUCTURE_GROUP, THEME.fence);
    for (const spot of PEOPLE_SPOTS) {
      const person = this.mesh(
        boxGeometry([PERSON_WIDTH_M, PERSON_HEIGHT_M, PERSON_WIDTH_M]),
        clothes,
      );
      this.people.push(person);
      person.userData.spot = spot;
    }
  }

  setState(state: AssemblyState): void {
    const run = state.run;
    this.run = run;
    this.head.rotation.z = run.headAngle;
    const cutAway = state.cut !== 'none';
    this.shieldWhole.visible = !cutAway;
    this.shieldHalf.visible = cutAway;
    this.placeGround(state);
    this.placeJacks(run);
    this.placeSegments(run);
    this.placeShaft(run);
    this.placePeople(state);
    this.placeAnchors(run);
  }

  private surfaceTop(run: RunReading): number {
    return (run.surface.waterY ?? run.surface.groundY) - run.axisY;
  }

  private placeGround(state: AssemblyState): void {
    const { run, cut } = state;
    const groundTop = run.surface.groundY - run.axisY;
    const bottom = -GROUND_DEPTH_M;
    const ahead = cut === 'face' ? CUT.faceZ : GROUND_REACH_M;
    const shaftNear = cut === 'none' ? Math.min(run.distance, GROUND_REACH_M) : ahead;
    const [back, ledge, faceSlab, far] = this.groundBlocks;
    setBox(
      back,
      [-GROUND_WIDTH_M, bottom, -GROUND_REACH_M],
      [cut === 'none' ? GROUND_WIDTH_M : CUT.x, groundTop, shaftNear],
    );
    setBox(ledge, [CUT.x, bottom, -GROUND_REACH_M], [GROUND_WIDTH_M, CUT.floorY, ahead]);
    setBox(
      faceSlab,
      [-GROUND_WIDTH_M, bottom, CUT.faceZ],
      [GROUND_WIDTH_M, CUT.faceFloorY, GROUND_REACH_M],
    );
    faceSlab.visible = cut === 'face';
    far.visible = cut === 'none';
    setBox(
      far,
      [SHAFT.halfWidth, bottom, run.distance],
      [GROUND_WIDTH_M, groundTop, run.distance + SHAFT.length],
    );
    this.river.visible = run.surface.waterY !== null && state.view.ground;
    setBox(
      this.river,
      [-GROUND_WIDTH_M, groundTop, -GROUND_REACH_M],
      [cut === 'none' ? GROUND_WIDTH_M : CUT.x, this.surfaceTop(run), ahead],
    );
    for (const block of this.groundBlocks) block.visible &&= state.view.ground;
  }

  private placeJacks(run: RunReading): void {
    this.jacks.forEach((jack, pair) => {
      const stroke = run.jackStrokes[pair];
      jack.scale.z = stroke;
      jack.position.z = SHIELD.thrustRingZ - stroke / 2;
    });
  }

  private placeSegments(run: RunReading): void {
    this.segments.forEach((mesh, index) => {
      const pose = run.segments[index];
      mesh.visible = pose.state !== 'hidden';
      mesh.position.set(...segmentCentre(pose));
      mesh.rotation.z = -pose.azimuth;
    });
  }

  private placeShaft(run: RunReading): void {
    this.shaft.position.z = run.distance;
    this.shaft.visible = run.distance < GROUND_REACH_M;
    const plugLength = Math.max(run.distance - PORTAL.plugRecess, 0);
    this.plug.visible = !run.plug.open && plugLength > 0 && this.shaft.visible;
    this.plug.scale.set(1 - run.plug.fallen, plugLength, 1 - run.plug.fallen);
    this.plug.position.z = plugLength / 2;
    this.heap.visible = run.plug.heap > 0;
    this.heap.scale.setScalar(Math.max(run.plug.heap, 1e-3));
    this.heap.position.set(
      0,
      SHAFT.floorY + (HEAP_SIZE[1] * run.plug.heap) / 2,
      run.distance + HEAP_SIZE[2] / 2,
    );
  }

  private placePeople(state: AssemblyState): void {
    for (const person of this.people) {
      const spot = person.userData.spot as (typeof PEOPLE_SPOTS)[number];
      const [x, y, z] = spot.position;
      const offset = spot.frame === 'portal' ? state.run.distance : 0;
      person.position.set(x, y + PERSON_HEIGHT_M / 2, z + offset);
      person.visible = !spot.shown || (state.phase >= spot.shown[0] && state.phase < spot.shown[1]);
    }
  }

  private placeAnchors(run: RunReading): void {
    for (const id of ANCHOR_IDS) {
      const position =
        id === 'key'
          ? segmentCentre(run.segments[RING.segments - 1])
          : anchorPoint(id, run.distance);
      this.anchors.get(id)?.position.set(...position);
    }
    const portal = this.parts.get('portal');
    portal?.position.set(LABEL_POINTS.portal[0], LABEL_POINTS.portal[1], run.distance);
    const shaft = this.parts.get('shaft');
    shaft?.position.set(
      LABEL_POINTS.shaft[0],
      LABEL_POINTS.shaft[1],
      run.distance + LABEL_POINTS.shaft[2],
    );
    this.parts.get('river')?.position.set(0, this.surfaceTop(run) - 5, 0);
  }

  update(): boolean {
    return false;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.parts;
  }

  anchor(id: AnchorId): Object3D {
    const anchor = this.anchors.get(id);
    if (!anchor) throw new Error(`Missing anchor ${id}`);
    return anchor;
  }

  region(id: RegionId): Box3 {
    const spec = regionBox(id, {
      distance: this.run.distance,
      surfaceTop: this.surfaceTop(this.run),
    });
    return new Box3(new Vector3(...spec.min), new Vector3(...spec.max));
  }

  dispose(): void {
    this.root.traverse((object) => {
      if (object instanceof Mesh) object.geometry.dispose();
    });
  }
}

export function* createPlaceholderAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  yield;
  return new PlaceholderAssembly(resources, state);
}
