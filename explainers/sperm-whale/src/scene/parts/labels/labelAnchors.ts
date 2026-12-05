import { Object3D, Vector3 } from 'three';
import { PART_IDS } from '../../../ids';
import type { BodyId, PartId } from '../../../ids';
import { BODY_ANCHORS, anchorPosition, partShown } from '../../../model/layout';
import type { BodyPartId } from '../../../model/layout';
import type { Anatomy, WhaleBody } from '../contracts';
import type { BodyGeometry } from '../whale/meshData';
import {
  coveredFromAbove,
  hiddenFromAbove,
  seeThroughFade,
  submergedFade,
} from '../whale/skin/submergedFade';

type Region = 'flipper' | 'fluke';

interface SurfaceRule {
  readonly region?: Region;
  readonly leftSide: boolean;
}

export interface OtherAnchors {
  readonly calf: Object3D;
  readonly babysitter: Object3D;
  readonly squid: Object3D;
}

const AXES = 3;
const REGION_CHANNELS = 2;
const REGION_CHANNEL: Readonly<Record<Region, number>> = { flipper: 0, fluke: 1 };
const SKIN_LIFT_M = 0.03;
const MIDLINE_M = 0.05;

const SURFACE_RULES: Partial<Readonly<Record<BodyPartId, SurfaceRule>>> = {
  blowhole: { leftSide: true },
  eye: { leftSide: true },
  lowerJaw: { leftSide: false },
  flippers: { region: 'flipper', leftSide: true },
  flukes: { region: 'fluke', leftSide: true },
};

const BODY_PARTS = Object.keys(BODY_ANCHORS) as BodyPartId[];

function isBodyPart(id: PartId): id is BodyPartId {
  return id in BODY_ANCHORS;
}

function accepts(skin: BodyGeometry, vertex: number, rule: SurfaceRule): boolean {
  if (rule.leftSide && skin.positions[vertex * AXES + 2] > MIDLINE_M) return false;
  if (!rule.region) return true;
  return skin.regions[vertex * REGION_CHANNELS + REGION_CHANNEL[rule.region]] > 0;
}

function nearestVertex(skin: BodyGeometry, point: Vector3, rule: SurfaceRule): number {
  let best = -1;
  let bestDistance = Infinity;
  for (let vertex = 0; vertex < skin.vertexCount; vertex++) {
    if (!accepts(skin, vertex, rule)) continue;
    const at = vertex * AXES;
    const distance =
      (skin.positions[at] - point.x) ** 2 +
      (skin.positions[at + 1] - point.y) ** 2 +
      (skin.positions[at + 2] - point.z) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = vertex;
    }
  }
  return best;
}

function onSkin(skin: BodyGeometry, point: Vector3, rule: SurfaceRule): Vector3 {
  const vertex = nearestVertex(skin, point, rule);
  if (vertex < 0) return point;
  const at = vertex * AXES;
  return new Vector3(
    skin.positions[at] + skin.normals[at] * SKIN_LIFT_M,
    skin.positions[at + 1] + skin.normals[at + 1] * SKIN_LIFT_M,
    skin.positions[at + 2] + skin.normals[at + 2] * SKIN_LIFT_M,
  );
}

export function restAnchorPoints(skin: BodyGeometry | undefined): Record<BodyPartId, Vector3> {
  return Object.fromEntries(
    BODY_PARTS.map((id) => {
      const frozen = new Vector3(...anchorPosition(id));
      const rule = SURFACE_RULES[id];
      return [id, skin && rule ? onSkin(skin, frozen, rule) : frozen];
    }),
  ) as Record<BodyPartId, Vector3>;
}

export class LabelAnchors {
  readonly anchors = new Map<PartId, Object3D>();
  private readonly frame: Object3D;
  private readonly rest: Readonly<Record<BodyPartId, Vector3>>;
  private readonly world = new Vector3();
  private readonly camera = new Vector3(0, -1, 0);
  private view: BodyId = 'skin';
  private readonly inside = new Set<BodyPartId>();

  constructor(frame: Object3D, rest: Record<BodyPartId, Vector3>, others: OtherAnchors) {
    this.frame = frame;
    this.rest = rest;
    PART_IDS.forEach((id) => {
      if (!isBodyPart(id)) {
        this.anchors.set(id, others[id]);
        return;
      }
      const anchor = new Object3D();
      anchor.name = `label-${id}`;
      anchor.position.copy(rest[id]);
      frame.add(anchor);
      this.anchors.set(id, anchor);
    });
  }

  follow(whale: WhaleBody, view: BodyId, anatomy: Anatomy | null): void {
    this.view = view;
    BODY_PARTS.forEach((id) => {
      const anchor = this.anchors.get(id) as Object3D;
      anchor.visible = partShown(id, view);
      if (!anchor.visible) return;
      const inner = anatomy?.anchor(id) ?? null;
      if (inner) {
        this.inside.add(id);
        this.followInner(anchor, inner);
      } else {
        this.inside.delete(id);
        whale.bodyPoint(this.rest[id], anchor.position);
      }
    });
    this.hideSunk();
  }

  watch(camera: Vector3): void {
    this.camera.copy(camera);
    this.hideSunk();
  }

  private hideSunk(): void {
    const seeThrough = this.view !== 'skin';
    const fade = seeThrough ? seeThroughFade : submergedFade;
    BODY_PARTS.forEach((id) => {
      if (!partShown(id, this.view)) return;
      const anchor = this.anchors.get(id) as Object3D;
      const point = anchor.getWorldPosition(this.world);
      const covered = seeThrough && this.inside.has(id) && coveredFromAbove(point, this.camera);
      anchor.visible = !covered && !hiddenFromAbove(point, this.camera, fade);
    });
  }

  private followInner(anchor: Object3D, inner: Object3D): void {
    inner.getWorldPosition(this.world);
    anchor.position.copy(this.frame.worldToLocal(this.world));
  }
}
