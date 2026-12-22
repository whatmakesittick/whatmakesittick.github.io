import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Group,
  Mesh,
  Sphere,
  Vector3,
} from 'three';
import type { Material } from 'three';
import { registered } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import type { BodyId } from '../../../ids';
import type { WhaleBody, WhaleBodyPose } from '../contracts';
import { NEUTRAL_BODY_POSE } from '../contracts';
import type { PartContext } from '../context';
import type { WaterLight } from '../sea/waterLight';
import { headRemap, remapGeometry, remapJoints, surfaceCoordinates } from './bodyShape';
import type { BodyGeometry, WhaleMeshSet } from './meshData';
import { buildBodyRig } from './motion/bodyRig';
import type { BodyRig } from './motion/bodyRig';
import type { LocalFollow, RigPart } from './motion/localRig';
import { SkinMaterial } from './skin/skinMaterial';
import type { SkinLook } from './skin/skinMaterial';
import type { StrokeShape } from './strokePose';

const AXES = 3;
const COORDS = 2;
const BOUNDS_MARGIN = 1.25;
const SKIN_PART = 'skin';
const EYE_PART = 'eyes';
const GLASS_SKIN_ORDER = 1;

export interface WhaleVariant {
  readonly id: string;
  readonly lengthM: number;
  readonly headShare: number;
  readonly jawHingeShare: number;
  readonly strokePeriodScale: number;
  readonly skin: SkinLook;
  readonly stroke: StrokeShape;
}

interface SkinnedPart {
  readonly id: string;
  readonly rig: RigPart;
  readonly geometry: BufferGeometry;
  readonly mesh: Mesh;
  posedVersion: number;
}

function eyeSpot(geometry: BufferGeometry): [along: number, around: number] {
  const surface = geometry.getAttribute('aSurface').array;
  const count = surface.length / COORDS;
  let along = 0;
  let around = 0;
  for (let v = 0; v < count; v++) {
    along += surface[v * COORDS];
    around += Math.abs(surface[v * COORDS + 1]);
  }
  return [along / count, around / count];
}

export const ROCK_PIVOT_SHARE = 0.42;

interface WhaleRigging {
  readonly sourceLengthM: number;
  readonly map: (share: number) => number;
  readonly joints: Float32Array;
  readonly sources: Readonly<Record<string, BodyGeometry>>;
  readonly rig: BodyRig;
}

export function* buildWhale(
  context: PartContext,
  light: WaterLight,
  mesh: WhaleMeshSet,
  variant: WhaleVariant,
): Steps<Whale> {
  const map = headRemap(mesh.headShare, variant.headShare);
  const joints = remapJoints(mesh, map);
  const sources = Object.fromEntries(
    Object.entries(mesh.parts).map(([id, part]) => [id, remapGeometry(part, map, mesh.lengthM)]),
  );
  yield;
  const rig = yield* buildBodyRig({
    joints,
    jointShares: mesh.jointShares.map(map),
    lengthM: mesh.lengthM,
    skin: sources[SKIN_PART],
    stroke: variant.stroke,
    jawHingeShare: variant.jawHingeShare,
    rockPivotShare: ROCK_PIVOT_SHARE,
  });
  yield;
  return new Whale(context, light, variant, {
    sourceLengthM: mesh.lengthM,
    map,
    joints,
    sources,
    rig,
  });
}

export class Whale implements WhaleBody {
  readonly root = new Group();
  readonly lengthM: number;
  readonly rockPivotShare = ROCK_PIVOT_SHARE;
  readonly strokePeriodScale: number;
  private readonly skins: SkinMaterial[];
  private readonly rig: BodyRig;
  private parts: SkinnedPart[];
  private poseVersion = 0;
  private readonly context: PartContext;
  private readonly body = new Group();
  private readonly joints: Float32Array;
  private readonly map: (share: number) => number;
  private readonly sourceLengthM: number;
  private readonly scale: number;
  private readonly point = new Float32Array(AXES);

  constructor(
    context: PartContext,
    light: WaterLight,
    variant: WhaleVariant,
    rigging: WhaleRigging,
  ) {
    this.root.name = variant.id;
    this.lengthM = variant.lengthM;
    this.strokePeriodScale = variant.strokePeriodScale;
    this.context = context;
    this.sourceLengthM = rigging.sourceLengthM;
    this.scale = variant.lengthM / rigging.sourceLengthM;
    this.map = rigging.map;
    this.joints = rigging.joints;
    this.rig = rigging.rig;
    const { sources } = rigging;
    this.body.scale.setScalar(this.scale);
    this.root.add(this.body);
    const skin = registered(context, variant.id, new SkinMaterial(light.uniforms, variant.skin));
    const eye = registered(
      context,
      variant.id,
      new SkinMaterial(light.uniforms, variant.skin, true),
    );
    this.skins = [skin, eye];
    this.parts = Object.entries(sources).map(([id, source]) =>
      this.skinnedPart(id, source, id === EYE_PART ? eye : skin, ownFollow(id)),
    );
    this.parts.forEach((part) => (part.mesh.renderOrder = GLASS_SKIN_ORDER));
    const eyes = this.parts.find((part) => part.id === EYE_PART);
    if (eyes) this.skins.forEach((material) => material.setEyeSpot(...eyeSpot(eyes.geometry)));
    this.setBodyPose(NEUTRAL_BODY_POSE);
  }

  attach(
    parts: Readonly<Record<string, BodyGeometry>>,
    materialOf: (id: string) => Material,
    followOf: (id: string) => LocalFollow,
  ): Mesh[] {
    const added = Object.entries(parts).map(([id, part]) =>
      this.skinnedPart(
        id,
        remapGeometry(part, this.map, this.sourceLengthM),
        materialOf(id),
        followOf(id),
      ),
    );
    added.forEach((part) => (part.mesh.visible = false));
    this.parts.push(...added);
    return added.map((part) => part.mesh);
  }

  detach(meshes: readonly Mesh[]): void {
    const leaving = new Set(meshes);
    this.parts
      .filter((part) => leaving.has(part.mesh))
      .forEach((part) => {
        part.mesh.removeFromParent();
        part.geometry.dispose();
      });
    this.parts = this.parts.filter((part) => !leaving.has(part.mesh));
  }

  setBodyPose(pose: WhaleBodyPose): void {
    this.rig.pose(pose);
    this.poseVersion += 1;
    this.skinShown();
  }

  skinShown(): void {
    this.parts.forEach((part) => {
      if (part.mesh.visible && part.posedVersion !== this.poseVersion) this.skinPart(part);
    });
  }

  setSkinView(view: BodyId): void {
    this.skins.forEach((skin) => skin.setView(view));
  }

  bodyPoint(restPoint: Vector3, target: Vector3): Vector3 {
    const { scale, point } = this;
    this.rig.point(restPoint.x / scale, restPoint.y / scale, restPoint.z / scale, point);
    return target.set(point[0] * scale, point[1] * scale, point[2] * scale);
  }

  private skinnedPart(
    id: string,
    source: BodyGeometry,
    material: Material,
    follow: LocalFollow,
  ): SkinnedPart {
    const geometry = this.context.tracker.track(
      createGeometry(source, this.joints, this.sourceLengthM, this.scale),
    );
    const mesh = new Mesh(geometry, material);
    mesh.name = `${this.root.name}-${id}`;
    this.body.add(mesh);
    return { id, rig: this.rig.prepare(source, follow), geometry, mesh, posedVersion: -1 };
  }

  private skinPart(part: SkinnedPart): void {
    const { rig, geometry } = part;
    const position = geometry.getAttribute('position') as BufferAttribute;
    const normal = geometry.getAttribute('normal') as BufferAttribute;
    this.rig.skin(rig, position.array as Float32Array, normal.array as Float32Array);
    position.needsUpdate = true;
    normal.needsUpdate = true;
    part.posedVersion = this.poseVersion;
  }
}

function ownFollow(id: string): LocalFollow {
  return id === SKIN_PART ? 'skin' : 'surface';
}

function createGeometry(
  source: BodyGeometry,
  joints: Float32Array,
  lengthM: number,
  scale: number,
): BufferGeometry {
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(source.positions.slice(), AXES).setUsage(DynamicDrawUsage);
  const normal = new BufferAttribute(source.normals.slice(), AXES).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('aBody', new BufferAttribute(source.coordinates, COORDS));
  geometry.setAttribute('aRegion', new BufferAttribute(Float32Array.from(source.regions), COORDS));
  geometry.setAttribute(
    'aSurface',
    new BufferAttribute(surfaceCoordinates(source, joints, lengthM, scale), COORDS),
  );
  geometry.setIndex(new BufferAttribute(source.indices, 1));
  geometry.boundingSphere = new Sphere(new Vector3(), (lengthM / 2) * BOUNDS_MARGIN);
  return geometry;
}
