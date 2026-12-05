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
import type { BodyId } from '../../../ids';
import type { WhaleBody, WhaleBodyPose } from '../contracts';
import { NEUTRAL_BODY_POSE } from '../contracts';
import type { PartContext } from '../context';
import { registered } from '../context';
import type { WaterLight } from '../sea/waterLight';
import { headRemap, remapGeometry, remapJoints, surfaceCoordinates } from './bodyShape';
import type { BodyGeometry, WhaleMeshSet } from './meshData';
import { BodyRig } from './motion/bodyRig';
import type { RigPart } from './motion/localRig';
import { SkinMaterial } from './skin/skinMaterial';
import type { SkinLook } from './skin/skinMaterial';
import type { StrokeShape } from './strokePose';

const AXES = 3;
const COORDS = 2;
const BOUNDS_MARGIN = 1.25;
const SKIN_PART = 'skin';
const EYE_PART = 'eyes';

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
  readonly rig: RigPart;
  readonly geometry: BufferGeometry;
  readonly mesh: Mesh;
}

export const ROCK_PIVOT_SHARE = 0.42;

export class Whale implements WhaleBody {
  readonly root = new Group();
  readonly lengthM: number;
  readonly rockPivotShare = ROCK_PIVOT_SHARE;
  readonly strokePeriodScale: number;
  private readonly skins: SkinMaterial[];
  private readonly rig: BodyRig;
  private readonly parts: SkinnedPart[];
  private readonly context: PartContext;
  private readonly body = new Group();
  private readonly joints: Float32Array;
  private readonly map: (share: number) => number;
  private readonly sourceLengthM: number;
  private readonly scale: number;
  private readonly point = new Float32Array(AXES);

  constructor(context: PartContext, light: WaterLight, mesh: WhaleMeshSet, variant: WhaleVariant) {
    this.root.name = variant.id;
    this.lengthM = variant.lengthM;
    this.strokePeriodScale = variant.strokePeriodScale;
    this.context = context;
    this.sourceLengthM = mesh.lengthM;
    this.scale = variant.lengthM / mesh.lengthM;
    this.map = headRemap(mesh.headShare, variant.headShare);
    this.joints = remapJoints(mesh, this.map);
    const sources = Object.fromEntries(
      Object.entries(mesh.parts).map(([id, part]) => [
        id,
        remapGeometry(part, this.map, mesh.lengthM),
      ]),
    );
    this.rig = new BodyRig({
      joints: this.joints,
      jointShares: mesh.jointShares.map(this.map),
      lengthM: mesh.lengthM,
      skin: sources[SKIN_PART],
      stroke: variant.stroke,
      jawHingeShare: variant.jawHingeShare,
      rockPivotShare: this.rockPivotShare,
    });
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
      this.skinnedPart(id, source, id === EYE_PART ? eye : skin, id === SKIN_PART),
    );
    this.setBodyPose(NEUTRAL_BODY_POSE);
  }

  attach(
    parts: Readonly<Record<string, BodyGeometry>>,
    materialOf: (id: string) => Material,
  ): Mesh[] {
    const added = Object.entries(parts).map(([id, part]) =>
      this.skinnedPart(
        id,
        remapGeometry(part, this.map, this.sourceLengthM),
        materialOf(id),
        false,
      ),
    );
    this.parts.push(...added);
    added.forEach((part) => this.skinPart(part));
    return added.map((part) => part.mesh);
  }

  setBodyPose(pose: WhaleBodyPose): void {
    this.rig.pose(pose);
    this.parts.forEach((part) => this.skinPart(part));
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
    ownMasks: boolean,
  ): SkinnedPart {
    const geometry = this.context.tracker.track(
      createGeometry(source, this.joints, this.sourceLengthM, this.scale),
    );
    const mesh = new Mesh(geometry, material);
    mesh.name = `${this.root.name}-${id}`;
    this.body.add(mesh);
    return { rig: this.rig.prepare(source, ownMasks), geometry, mesh };
  }

  private skinPart({ rig, geometry }: SkinnedPart): void {
    const position = geometry.getAttribute('position') as BufferAttribute;
    const normal = geometry.getAttribute('normal') as BufferAttribute;
    this.rig.skin(rig, position.array as Float32Array, normal.array as Float32Array);
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }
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
