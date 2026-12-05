import { Box3, Vector3 } from 'three';
import type { CustomView } from '@core/scene/cameraViews';
import { frameBox } from '@core/scene/frameBox';
import type { CameraView, RegionId } from '../ids';

export type Frame = readonly [forward: number, up: number, right: number];

export interface ViewSource {
  headingRad(): number;
  box(id: RegionId): Box3 | null;
  depthM(): number;
}

interface ViewSpec {
  regions: readonly RegionId[];
  frame: Frame;
  margin: number;
  groupAboveM?: number;
}

const NEAR_SURFACE_M = 12;
const BELOW_GROUP_REACH_M = 80;
const FOLLOWS_HEAD: ReadonlySet<CameraView> = new Set<CameraView>(['head']);

export const VIEW_SPECS: Readonly<Record<CameraView, ViewSpec>> = {
  surface: {
    regions: ['whale'],
    frame: [0.15, 0.22, -1],
    margin: 0.85,
    groupAboveM: NEAR_SURFACE_M,
  },
  chase: { regions: ['chest'], frame: [-1, 0.3, 0.6], margin: 0.9 },
  wide: { regions: ['water'], frame: [0.1, 0.1, -1], margin: 0.5 },
  head: { regions: ['head'], frame: [0.5, 0.1, -1], margin: 0.95 },
  hunt: { regions: ['chase'], frame: [0.2, 0.7, -0.8], margin: 0.9 },
  below: {
    regions: ['whale'],
    frame: [-0.6, -0.8, 0.2],
    margin: 0.9,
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

export function isHeadView(view: CameraView): boolean {
  return FOLLOWS_HEAD.has(view);
}

export function createCameraViews(source: ViewSource): Record<CameraView, CustomView> {
  const entries = (Object.keys(VIEW_SPECS) as CameraView[]).map((view) => {
    const spec = VIEW_SPECS[view];
    const custom: CustomView = {
      follow: 'heading',
      pose: (slopes) => {
        const box = unionOf(source, regionsFor(view, source.depthM()));
        if (!box) return null;
        const direction = worldDirection(spec.frame, source.headingRad());
        return frameBox(box, direction, slopes, spec.margin);
      },
    };
    return [view, custom] as const;
  });
  return Object.fromEntries(entries) as Record<CameraView, CustomView>;
}
