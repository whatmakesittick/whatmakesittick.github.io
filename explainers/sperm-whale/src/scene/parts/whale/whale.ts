import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Group,
  Mesh,
  Sphere,
  Vector3,
} from 'three';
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

export class Whale {
  readonly root = new Group();
  readonly lengthM: number;
  private readonly chain: SpineChain;
  private readonly stroke: StrokePose;
  private readonly parts: SkinnedPart[];

  constructor(context: PartContext, light: WaterLight, mesh: WhaleMeshSet, variant: WhaleVariant) {
    this.root.name = variant.id;
    this.lengthM = variant.lengthM;
    const map = headRemap(mesh.headShare, variant.headShare);
    const joints = remapJoints(mesh, map);
    this.chain = new SpineChain(joints);
    this.stroke = new StrokePose(variant.stroke, mesh.jointShares.map(map), mesh.lengthM);
    const scale = variant.lengthM / mesh.lengthM;
    const body = new Group();
    body.scale.setScalar(scale);
    this.root.add(body);
    const skin = registered(context, variant.id, new SkinMaterial(light.uniforms, variant.skin));
    const eye = registered(
      context,
      variant.id,
      new SkinMaterial(light.uniforms, variant.skin, true),
    );
    this.parts = Object.entries(mesh.parts).map(([id, part]) => {
      const source = remapGeometry(part, map, mesh.lengthM);
      const geometry = context.tracker.track(createGeometry(source, joints, mesh.lengthM, scale));
      const skinned = new Mesh(geometry, id === 'eyes' ? eye : skin);
      skinned.name = `${variant.id}-${id}`;
      body.add(skinned);
      return { source, geometry, mesh: skinned };
    });
    this.setPose(0, 0);
  }

  setPose(swimPhase: number, pitchRad: number): void {
    const frame = this.stroke.apply(swimPhase);
    this.chain.pose(frame);
    this.parts.forEach(({ source, geometry }) => {
      const position = geometry.getAttribute('position') as BufferAttribute;
      const normal = geometry.getAttribute('normal') as BufferAttribute;
      this.chain.skin(source, position.array as Float32Array, normal.array as Float32Array);
      position.needsUpdate = true;
      normal.needsUpdate = true;
    });
    this.root.rotation.z = pitchRad;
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
