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
import type { PartContext } from '../context';
import { registered } from '../context';
import type { WaterLight } from '../sea/waterLight';
import { headRemap, remapGeometry, remapJoints, surfaceCoordinates } from './bodyShape';
import type { BodyGeometry, WhaleMeshSet } from './meshData';
import { SkinMaterial } from './skin/skinMaterial';
import type { SkinLook } from './skin/skinMaterial';
import { SpineChain } from './spineChain';
import { StrokePose } from './strokePose';
import type { StrokeShape } from './strokePose';

const AXES = 3;
const COORDS = 2;
const BOUNDS_MARGIN = 1.25;

export interface WhaleVariant {
  readonly id: string;
  readonly lengthM: number;
  readonly headShare: number;
  readonly skin: SkinLook;
  readonly stroke: StrokeShape;
}

interface SkinnedPart {
  readonly source: BodyGeometry;
  readonly geometry: BufferGeometry;
  readonly mesh: Mesh;
}

const ROCK_PIVOT_SHARE = 0.42;

export class Whale implements WhaleBody {
  readonly root = new Group();
  readonly lengthM: number;
  readonly rockPivotShare = ROCK_PIVOT_SHARE;
  private readonly skins: SkinMaterial[];
  private readonly chain: SpineChain;
  private readonly stroke: StrokePose;
  private readonly parts: SkinnedPart[];
  private readonly context: PartContext;
  private readonly body = new Group();
  private readonly joints: Float32Array;
  private readonly map: (share: number) => number;
  private readonly sourceLengthM: number;

  constructor(context: PartContext, light: WaterLight, mesh: WhaleMeshSet, variant: WhaleVariant) {
    this.root.name = variant.id;
    this.lengthM = variant.lengthM;
    this.context = context;
    this.sourceLengthM = mesh.lengthM;
    this.map = headRemap(mesh.headShare, variant.headShare);
    this.joints = remapJoints(mesh, this.map);
    this.chain = new SpineChain(this.joints);
    this.stroke = new StrokePose(variant.stroke, mesh.jointShares.map(this.map), mesh.lengthM);
    this.body.scale.setScalar(variant.lengthM / mesh.lengthM);
    this.root.add(this.body);
    const skin = registered(context, variant.id, new SkinMaterial(light.uniforms, variant.skin));
    const eye = registered(
      context,
      variant.id,
      new SkinMaterial(light.uniforms, variant.skin, true),
    );
    this.skins = [skin, eye];
    this.parts = Object.entries(mesh.parts).map(([id, part]) =>
      this.skinnedPart(id, part, id === 'eyes' ? eye : skin),
    );
    this.setPose(0, 0);
  }

  attach(
    parts: Readonly<Record<string, BodyGeometry>>,
    materialOf: (id: string) => Material,
  ): Mesh[] {
    const added = Object.entries(parts).map(([id, part]) =>
      this.skinnedPart(id, part, materialOf(id)),
    );
    this.parts.push(...added);
    this.skinParts();
    return added.map((part) => part.mesh);
  }

  setBodyPose(pose: WhaleBodyPose): void {
    this.setPose(pose.strokePhase, 0);
  }

  setSkinView(view: BodyId): void {
    this.skins.forEach((skin) => skin.setView(view));
  }

  bodyPoint(restPoint: Vector3, target: Vector3): Vector3 {
    return target.copy(restPoint);
  }

  setPose(swimPhase: number, pitchRad: number): void {
    const frame = this.stroke.apply(swimPhase);
    this.chain.pose(frame);
    this.skinParts();
    this.root.rotation.z = pitchRad;
  }

  private skinnedPart(id: string, part: BodyGeometry, material: Material): SkinnedPart {
    const source = remapGeometry(part, this.map, this.sourceLengthM);
    const geometry = this.context.tracker.track(
      createGeometry(source, this.joints, this.sourceLengthM, this.body.scale.x),
    );
    const mesh = new Mesh(geometry, material);
    mesh.name = `${this.root.name}-${id}`;
    this.body.add(mesh);
    return { source, geometry, mesh };
  }

  private skinParts(): void {
    this.parts.forEach(({ source, geometry }) => {
      const position = geometry.getAttribute('position') as BufferAttribute;
      const normal = geometry.getAttribute('normal') as BufferAttribute;
      this.chain.skin(source, position.array as Float32Array, normal.array as Float32Array);
      position.needsUpdate = true;
      normal.needsUpdate = true;
    });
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
