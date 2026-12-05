import {
  BoxGeometry,
  CapsuleGeometry,
  DoubleSide,
  Group,
  Mesh,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import type { Box3, BufferGeometry, Material } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { regionFromSpec } from '@core/scene/regions';
import { ResourceTracker } from '@core/scene/resources';
import { PART_IDS } from '../ids';
import type { AnchorId, AssemblyState, PartId, RegionId } from '../ids';
import {
  BODY_ANCHORS,
  GROUP_LAYOUT,
  REGION_SPECS,
  REST_SINK_M,
  anchorPosition,
  partShown,
} from '../model/layout';
import type { BodyPartId } from '../model/layout';
import { advanceClocks, EULER_ORDER, restingClocks, whalePose } from './pose';
import type { StrokeClocks } from './pose';
import {
  BABYSITTER_LENGTH_M,
  BODY_LENGTH_M,
  BODY_WIDTH_M,
  CALF_LENGTH_M,
  FLUKE_ROOT_X,
  FLUKE_SPAN_M,
  SNOUT_X,
  SQUID_LENGTH_M,
  bodyX,
} from '../model/scale';
import { THEME } from '../theme';
import type { Assembly, AssemblyResources } from './assembly';

const BODY_RADIUS_M = BODY_WIDTH_M / 2;
const TAIL_BEND_RAD = 0.35;
const SEA_SIZE_M = 600;
const HEAD_ANCHOR_SHARE = 0.12;
const SEA: MaterialFinish = {
  color: THEME.seaSurface,
  transparent: true,
  opacity: 0.35,
  side: DoubleSide,
};
const SKIN: MaterialFinish = { color: THEME.skin, roughness: 0.8 };
const CALF: MaterialFinish = { color: THEME.calf, roughness: 0.8 };
const SQUID: MaterialFinish = { color: THEME.squid, roughness: 0.6 };

function capsule(length: number, radius: number): BufferGeometry {
  const geometry = new CapsuleGeometry(radius, Math.max(length - 2 * radius, 0.1), 6, 12);
  geometry.rotateZ(-Math.PI / 2);
  return geometry;
}

function isBodyPart(id: PartId): id is BodyPartId {
  return id in BODY_ANCHORS;
}

class PlaceholderAssembly implements Assembly {
  readonly root = new Group();
  private readonly tracker = new ResourceTracker();
  private readonly whale = new Group();
  private readonly tail = new Group();
  private readonly group = new Group();
  private readonly sea: Mesh;
  private readonly squid: Mesh;
  private readonly headAnchor = new Object3D();
  private readonly anchors = new Map<PartId, Object3D>();
  private state: AssemblyState;
  private clocks: StrokeClocks;

  constructor(resources: AssemblyResources, state: AssemblyState) {
    this.state = state;
    this.clocks = restingClocks(state.phase);
    const { materials } = resources;
    const mesh = (geometry: BufferGeometry, group: string, finish: MaterialFinish): Mesh =>
      new Mesh(this.tracker.track(geometry), materials.get(group, finish) as Material);

    this.sea = mesh(new PlaneGeometry(SEA_SIZE_M, SEA_SIZE_M), UNDIMMED_GROUP, SEA);
    this.sea.rotation.x = -Math.PI / 2;
    this.whale.rotation.order = EULER_ORDER;
    this.whale.add(mesh(capsule(BODY_LENGTH_M * 0.75, BODY_RADIUS_M), 'skin', SKIN));
    this.whale.children[0].position.x = bodyX(0.375);
    this.tail.position.x = FLUKE_ROOT_X;
    const stock = mesh(capsule(BODY_LENGTH_M * 0.25, BODY_RADIUS_M * 0.5), 'skin', SKIN);
    stock.position.x = -BODY_LENGTH_M * 0.125;
    const flukes = mesh(new BoxGeometry(1, 0.12, FLUKE_SPAN_M), 'skin', SKIN);
    flukes.position.x = -BODY_LENGTH_M * 0.25;
    this.tail.add(stock, flukes);
    this.whale.add(this.tail);

    const calf = mesh(capsule(CALF_LENGTH_M, 0.4), 'calf', CALF);
    const babysitter = mesh(capsule(BABYSITTER_LENGTH_M, BODY_RADIUS_M), 'calf', CALF);
    calf.position.set(GROUP_LAYOUT.calf.x, 0, GROUP_LAYOUT.calf.z);
    babysitter.position.set(GROUP_LAYOUT.babysitter.x, 0, GROUP_LAYOUT.babysitter.z);
    this.group.add(calf, babysitter);

    this.squid = mesh(new SphereGeometry(SQUID_LENGTH_M / 2, 12, 8), 'squid', SQUID);
    this.whale.add(this.squid);
    this.headAnchor.position.x = bodyX(HEAD_ANCHOR_SHARE);
    this.whale.add(this.headAnchor);
    this.anchors.set('calf', calf);
    this.anchors.set('babysitter', babysitter);
    this.anchors.set('squid', this.squid);
    PART_IDS.filter(isBodyPart).forEach((id) => {
      const anchor = new Object3D();
      anchor.position.set(...anchorPosition(id));
      this.whale.add(anchor);
      this.anchors.set(id, anchor);
    });
    this.root.add(this.sea, this.whale, this.group);
    this.apply();
  }

  setState(state: AssemblyState): void {
    const moved = state.phase !== this.state.phase;
    if (moved && !state.playing) this.clocks = restingClocks(state.phase);
    this.state = state;
    this.apply();
  }

  update(deltaSeconds: number): boolean {
    if (!this.state.playing) return false;
    this.clocks = advanceClocks(this.clocks, deltaSeconds, this.state.dive.gait.periodS);
    this.apply();
    return true;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.anchors;
  }

  anchor(id: AnchorId): Object3D {
    const anchors: Record<AnchorId, Object3D> = {
      whale: this.whale,
      head: this.headAnchor,
      group: this.group,
      squid: this.squid,
    };
    return anchors[id];
  }

  region(id: RegionId): Box3 {
    this.root.updateMatrixWorld(true);
    const box = regionFromSpec(REGION_SPECS[id]);
    if (id === 'group') return box.translate(this.group.position);
    if (id === 'water') return box.translate(this.whale.position);
    return box.applyMatrix4(this.whale.matrixWorld);
  }

  chaseTarget(): Object3D | null {
    return this.squid.visible ? this.squid : null;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.tracker.dispose();
  }

  private apply(): void {
    const { dive, body, chase } = this.state;
    const pose = whalePose(dive, this.clocks);
    this.whale.position.set(...pose.position);
    this.whale.rotation.set(pose.roll, -pose.yaw, pose.pitch, EULER_ORDER);
    this.tail.rotation.z =
      pose.stroke.amplitude * TAIL_BEND_RAD * Math.sin(2 * Math.PI * pose.stroke.phase);
    this.group.position.set(dive.group.x, -REST_SINK_M, dive.group.z);
    this.sea.position.set(dive.x, 0, dive.z);
    this.squid.visible = chase !== null && chase.presence > 0;
    if (chase) {
      const direction = [
        Math.cos(chase.elevationRad) * Math.cos(chase.azimuthRad),
        Math.sin(chase.elevationRad),
        Math.cos(chase.elevationRad) * Math.sin(chase.azimuthRad),
      ] as const;
      this.squid.position.set(
        SNOUT_X + chase.distanceM * direction[0],
        chase.distanceM * direction[1],
        chase.distanceM * direction[2],
      );
    }
    this.anchors.forEach((anchor, id) => {
      if (id === 'squid') return;
      anchor.visible = partShown(id, body);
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
