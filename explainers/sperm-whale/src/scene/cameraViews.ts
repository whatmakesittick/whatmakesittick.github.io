import { Box3, Vector3 } from 'three';
import type { CustomView } from '@core/scene/cameraViews';
import { frameBox } from '@core/scene/frameBox';
import type { AnchorId, CameraView, RegionId } from '../ids';
import { GROUP_LAYOUT } from '../model/layout';
import { BABYSITTER_LENGTH_M, CALF_LENGTH_M } from '../model/scale';

export type Frame = readonly [forward: number, up: number, right: number];

export interface ViewSource {
  headingRad(): number;
  box(id: RegionId): Box3 | null;
  anchor(id: AnchorId): Vector3 | null;
  depthM(): number;
}

interface ViewSpec {
  regions: readonly RegionId[];
  frame: Frame;
  margin: number;
  groupAboveM?: number;
  family?: boolean;
  aheadM?: number;
}

const NEAR_SURFACE_M = 12;
const MEMBER_HALF_HEIGHT_M = 1;
const AHEAD_REACH_M = 2;
const MEMBER_SHOWN_SHARE = 0.4;
const MEMBERS = [
  { ...GROUP_LAYOUT.calf, lengthM: CALF_LENGTH_M },
  { ...GROUP_LAYOUT.babysitter, lengthM: BABYSITTER_LENGTH_M },
] as const;

const BELOW_GROUP_REACH_M = 80;
const FOLLOWS_HEAD: ReadonlySet<CameraView> = new Set<CameraView>(['head']);

export const VIEW_SPECS: Readonly<Record<CameraView, ViewSpec>> = {
  surface: { regions: ['whale'], frame: [0.8, 0.12, -1], margin: 0.85, family: true },
  chase: { regions: ['chest'], frame: [-1, 0.35, 0.55], margin: 1.1 },
  wide: { regions: ['whale'], frame: [0.05, 0.06, -1], margin: 1.4 },
  head: { regions: ['head'], frame: [0.2, 0.08, -1], margin: 0.9 },
  hunt: { regions: ['chest', 'head'], frame: [-0.6, 0.4, -1], margin: 0.9, aheadM: 10 },
  below: {
    regions: ['whale'],
    frame: [-0.5, -0.85, 0.2],
    margin: 0.6,
    groupAboveM: BELOW_GROUP_REACH_M,
  },
};

export function worldDirection(frame: Frame, headingRad: number): Vector3 {
  const [forward, up, right] = frame;
  const cos = Math.cos(headingRad);
  const sin = Math.sin(headingRad);
  return new Vector3(forward * cos - right * sin, up, forward * sin + right * cos).normalize();
}

function regionsFor(view: CameraView, depthM: number): readonly RegionId[] {
  const spec = VIEW_SPECS[view];
  const nearSurface = spec.groupAboveM !== undefined && depthM < spec.groupAboveM;
  return nearSurface ? [...spec.regions, 'group'] : spec.regions;
}

function unionOf(source: ViewSource, ids: readonly RegionId[]): Box3 | null {
  const boxes = ids.map((id) => source.box(id));
  if (boxes.some((box) => box === null)) return null;
  return boxes.reduce<Box3>((all, box) => all.union(box as Box3), new Box3());
}

function withAhead(box: Box3, source: ViewSource, aheadM: number): Box3 {
  const head = source.anchor('head');
  if (!head) return box;
  const point = worldDirection([1, 0, 0], source.headingRad()).multiplyScalar(aheadM).add(head);
  return box.union(
    new Box3().setFromCenterAndSize(point, new Vector3().setScalar(AHEAD_REACH_M * 2)),
  );
}

function withFamily(box: Box3, source: ViewSource): Box3 {
  const group = source.anchor('group');
  if (!group || source.depthM() >= NEAR_SURFACE_M) return box;
  const corner = new Vector3();
  for (const member of MEMBERS) {
    for (const end of [-1, 1]) {
      for (const level of [-1, 1]) {
        const along = (end * member.lengthM * MEMBER_SHOWN_SHARE) / 2;
        corner.set(member.x + along, level * MEMBER_HALF_HEIGHT_M, member.z);
        box.expandByPoint(corner.add(group));
      }
    }
  }
  return box;
}

export function isHeadView(view: CameraView): boolean {
  return FOLLOWS_HEAD.has(view);
}

export function createCameraViews(source: ViewSource): Record<CameraView, CustomView> {
  const entries = (Object.keys(VIEW_SPECS) as CameraView[]).map((view) => {
    const spec = VIEW_SPECS[view];
    const custom: CustomView = {
      follow: 'heading',
      pose: (slopes) => {
        const regions = unionOf(source, regionsFor(view, source.depthM()));
        if (!regions) return null;
        const box = spec.family ? withFamily(regions, source) : regions;
        if (spec.aheadM) withAhead(box, source, spec.aheadM);
        const direction = worldDirection(spec.frame, source.headingRad());
        return frameBox(box, direction, slopes, spec.margin);
      },
    };
    return [view, custom] as const;
  });
  return Object.fromEntries(entries) as Record<CameraView, CustomView>;
}
