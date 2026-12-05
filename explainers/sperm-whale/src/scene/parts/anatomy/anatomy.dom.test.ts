import { BufferAttribute, BufferGeometry, Group, Mesh, Vector3 } from 'three';
import type { Material } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import { createSceneTextures } from '@core/scene/textures';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BodyId } from '../../../ids';
import type { PartContext } from '../context';
import { WaterLight } from '../sea/waterLight';
import type { BodyGeometry, WhaleMeshSet } from '../whale/meshData';
import { WhaleAnatomy } from './anatomy';
import type { AnatomyMaterial } from './anatomyMaterial';
import type { AttachableWhale } from './anatomy';
import { loadAnatomyMesh } from './loadAnatomyMesh';

const AXES = 3;
const NOSE_STEPS = ['lips', 'back', 'bounce', 'forward', 'out'] as const;
const FRAME_S = 1 / 60;

const ORGANS_SOLID = [
  'lungs',
  'airway',
  'heart',
  'spermacetiOrgan',
  'junk',
  'phonicLips',
  'frontalSac',
  'distalSac',
  'ribs',
];
const ORGANS_FAINT = ['skull', 'spine', 'stomachs', 'liver', 'intestines'];
const BONES = ['skull', 'jaw', 'spine', 'ribs', 'shoulderBlades', 'flipperBones'];
const ORGANS_ONLY = ['lungs', 'heart', 'spermacetiOrgan', 'junk', 'phonicLips', 'airway'];

class FakeWhale implements AttachableWhale {
  readonly root = new Group();
  readonly lengthM = 13.5;
  readonly rockPivotShare = 0.42;
  readonly meshes = new Map<string, Mesh>();

  setBodyPose(): void {}

  setSkinView(): void {}

  detach(meshes: readonly Mesh[]): void {
    meshes.forEach((mesh) => mesh.removeFromParent());
  }

  skinShown(): void {}

  bodyPoint(restPoint: Vector3, target: Vector3): Vector3 {
    return target.copy(restPoint);
  }

  attach(
    parts: Readonly<Record<string, BodyGeometry>>,
    materialOf: (id: string) => Material,
  ): Mesh[] {
    return Object.entries(parts).map(([id, part]) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(part.positions.slice(), AXES));
      geometry.setAttribute('normal', new BufferAttribute(part.normals.slice(), AXES));
      geometry.setIndex(new BufferAttribute(part.indices, 1));
      const mesh = new Mesh(geometry, materialOf(id));
      mesh.name = id;
      this.meshes.set(id, mesh);
      this.root.add(mesh);
      return mesh;
    });
  }
}

function context(): PartContext {
  return {
    materials: new MaterialLibrary(),
    tracker: new ResourceTracker(),
    textures: createSceneTextures(),
  };
}

function shown(whale: FakeWhale): string[] {
  return [...whale.meshes].filter(([, mesh]) => mesh.visible).map(([id]) => id);
}

function opacityOf(mesh: Mesh): number {
  return (mesh.material as AnatomyMaterial).uniforms.uOpacity.value as number;
}

describe('whale anatomy views', () => {
  let mesh: WhaleMeshSet;
  let whale: FakeWhale;
  let anatomy: WhaleAnatomy;

  beforeAll(async () => {
    mesh = await loadAnatomyMesh();
  });

  beforeEach(() => {
    whale = new FakeWhale();
    anatomy = new WhaleAnatomy(context(), whale, new WaterLight(), mesh);
  });

  it('attaches every part to the whale and hides them all in the skin view', () => {
    expect(whale.root.children).toContain(anatomy.group);
    for (const id of Object.keys(mesh.parts)) expect(whale.meshes.has(id), id).toBe(true);
    expect(shown(whale)).toEqual([]);
    expect(anatomy.group.children.every((child) => !child.visible)).toBe(true);
  });

  it('shows the breathing and sound organs solid and the rest faint in the organs view', () => {
    anatomy.setView('organs');
    const visible = shown(whale);
    for (const id of [...ORGANS_SOLID, ...ORGANS_FAINT]) expect(visible, id).toContain(id);
    for (const id of ORGANS_SOLID)
      expect(opacityOf(whale.meshes.get(id)!), id).toBeGreaterThan(0.5);
    for (const id of ORGANS_FAINT) expect(opacityOf(whale.meshes.get(id)!), id).toBeLessThan(0.5);
    for (const id of ['jaw', 'shoulderBlades', 'flipperBones']) expect(visible).not.toContain(id);
  });

  it('shows only the skeleton in the bones view', () => {
    anatomy.setView('bones');
    expect(shown(whale).sort()).toEqual([...BONES].sort());
    for (const id of ORGANS_ONLY) expect(whale.meshes.get(id)!.visible, id).toBe(false);
  });

  it('switches views without moving anything', () => {
    anatomy.setSqueeze(0.09, 1);
    const before = [...whale.meshes.values()].map((part) => part.matrixWorld.clone());
    const ribShift = Float32Array.from(
      whale.meshes.get('ribs')!.geometry.getAttribute('aShift').array,
    );
    for (const view of ['organs', 'bones', 'skin', 'organs'] satisfies BodyId[])
      anatomy.setView(view);
    const after = [...whale.meshes.values()].map((part) => part.matrixWorld);
    after.forEach((matrix, k) => expect(matrix.equals(before[k])).toBe(true));
    expect(whale.meshes.get('ribs')!.geometry.getAttribute('aShift').array).toEqual(ribShift);
  });

  it('runs the click only for a set nose step in the organs view', () => {
    anatomy.setView('organs');
    expect(anatomy.update(FRAME_S)).toBe(false);
    expect(whale.meshes.get('clickPath')!.visible).toBe(false);
    for (const step of NOSE_STEPS) {
      anatomy.setNoseStep(step);
      expect(anatomy.update(FRAME_S), step).toBe(true);
      expect(whale.meshes.get('clickPath')!.visible, step).toBe(true);
    }
    anatomy.setView('bones');
    expect(anatomy.update(FRAME_S)).toBe(false);
    expect(whale.meshes.get('clickPath')!.visible).toBe(false);
    anatomy.setView('organs');
    anatomy.setNoseStep(null);
    expect(anatomy.update(FRAME_S)).toBe(false);
    expect(
      anatomy.group.children.filter((child) => child instanceof Mesh && child.visible),
    ).toEqual([]);
  });

  it('offers an anchor for every labelled part and none for others', () => {
    for (const part of [
      'spermacetiOrgan',
      'junk',
      'phonicLips',
      'airSacs',
      'skull',
      'lungs',
      'ribcage',
      'heart',
      'spine',
    ] as const) {
      expect(anatomy.anchor(part), part).not.toBeNull();
    }
    expect(anatomy.anchor('flukes')).toBeNull();
  });

  it('moves the lungs anchor toward the airway as the lungs shrink', () => {
    const open = anatomy.anchor('lungs')!.position.clone();
    anatomy.setSqueeze(0.012, 1);
    const pivot = new Vector3().fromArray(mesh.points.lungLeft);
    expect(anatomy.anchor('lungs')!.position.distanceTo(pivot)).toBeLessThan(
      open.distanceTo(pivot),
    );
  });

  it('removes itself from the whale on dispose', () => {
    anatomy.dispose();
    expect(whale.root.children).toEqual([]);
  });
});
