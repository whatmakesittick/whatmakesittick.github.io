import { Box3, Vector3 } from 'three';
import type { CustomView } from '@core/scene/cameraViews';
import { frameBox } from '@core/scene/frameBox';
import type { AnchorId, CameraView, RegionId } from '../ids';

export type Frame = readonly [forward: number, up: number, right: number];

export interface ViewSource {
  headingRad(): number;
  box(id: RegionId): Box3 | null;
  anchor(id: AnchorId): Vector3 | null;
  depthM(): number;
}

interface Lead {
  forwardM: number;
  upM: number;
}

interface Framing {
  regions: readonly RegionId[];
  frame: Frame;
  margin: number;
  lead?: Lead;
}

interface ViewSpec extends Framing {
  tall?: Partial<Framing>;
  nearSurfaceM?: number;
  nearSurfaceFrame?: Frame;
  nearSurfaceMargin?: number;
}

const LEAD_REACH_M = 2;
const FOLLOWS_HEAD: ReadonlySet<CameraView> = new Set<CameraView>(['head']);

export const VIEW_SPECS: Readonly<Record<CameraView, ViewSpec>> = {
  surface: {
    regions: ['whale'],
    frame: [0.35, 0.2, -1],
    margin: 0.9,
    lead: { forwardM: 3, upM: 4 },
    tall: { margin: 1.05 },
  },
  chase: { regions: ['chest'], frame: [-1, 0.35, 0.55], margin: 1.1 },
  wide: { regions: ['whale'], frame: [0.1, -0.25, -1], margin: 1.05 },
  head: { regions: ['head'], frame: [0.2, 0.08, -1], margin: 0.9 },
  hunt: {
    regions: ['chest', 'head'],
    frame: [0.1, 0.35, -1],
    margin: 0.9,
    lead: { forwardM: 11, upM: 0 },
    tall: { regions: ['head'], frame: [-0.8, 0.3, -1], margin: 0.9, lead: { forwardM: 7, upM: 0 } },
  },
  below: {
    regions: ['whale'],
    frame: [-0.3, -0.6, -1],
    margin: 0.9,
    nearSurfaceM: 40,
    nearSurfaceFrame: [-0.25, -1, 0.1],
    nearSurfaceMargin: 0.9,
  },
};

export function worldDirection(frame: Frame, headingRad: number): Vector3 {
  const [forward, up, right] = frame;
  const cos = Math.cos(headingRad);
  const sin = Math.sin(headingRad);
  return new Vector3(forward * cos - right * sin, up, forward * sin + right * cos).normalize();
}

function unionOf(source: ViewSource, ids: readonly RegionId[]): Box3 | null {
  const boxes = ids.map((id) => source.box(id));
  if (boxes.some((box) => box === null)) return null;
  return boxes.reduce<Box3>((all, box) => all.union(box as Box3), new Box3());
}

function withLead(box: Box3, source: ViewSource, lead: Lead): Box3 {
  const head = source.anchor('head');
  if (!head) return box;
  const point = worldDirection([1, 0, 0], source.headingRad())
    .multiplyScalar(lead.forwardM)
    .add(head);
  point.y += lead.upM;
  return box.union(
    new Box3().setFromCenterAndSize(point, new Vector3().setScalar(LEAD_REACH_M * 2)),
  );
}

export function nearSurface(view: CameraView, depthM: number): boolean {
  const { nearSurfaceM } = VIEW_SPECS[view];
  return nearSurfaceM !== undefined && depthM < nearSurfaceM;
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
        const framing = slopes.horizontal < slopes.vertical ? { ...spec, ...spec.tall } : spec;
        const regions = unionOf(source, framing.regions);
        if (!regions) return null;
        const box = framing.lead ? withLead(regions, source, framing.lead) : regions;
        const near = nearSurface(view, source.depthM());
        const frame = near ? (spec.nearSurfaceFrame ?? framing.frame) : framing.frame;
        const margin = near ? (spec.nearSurfaceMargin ?? framing.margin) : framing.margin;
        return frameBox(box, worldDirection(frame, source.headingRad()), slopes, margin);
      },
    };
    return [view, custom] as const;
  });
  return Object.fromEntries(entries) as Record<CameraView, CustomView>;
}
