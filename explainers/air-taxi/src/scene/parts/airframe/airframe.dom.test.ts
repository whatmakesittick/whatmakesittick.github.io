import { Group, Mesh, Sprite, Texture } from 'three';
import type { Material, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { ViewOptions } from '../../../ids';
import { flightAt } from '../../../model/flight';
import type { PartContext } from '../context';
import { buildAirframe } from '.';

const HOVER_S = 10;
const VIEW: ViewOptions = { forces: false, airflow: false, cutaway: false, labels: true };
const TRIANGLE_BUDGET = 90_000;

function build(software = false) {
  const texture = new Texture();
  const tracker = new ResourceTracker();
  const context: PartContext = {
    materials: new MaterialLibrary(),
    textures: { dot: texture, glow: texture, shadow: texture } as SceneTextures,
    tracker,
    environment: null,
    invalidate: () => {},
    scheme: 'dark',
    software,
  };
  return { part: runNow(buildAirframe(context)), tracker };
}

function meshes(root: Object3D): Mesh[] {
  const found: Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh && !(object instanceof Sprite)) found.push(object);
  });
  return found;
}

function triangles(root: Object3D): number {
  return meshes(root).reduce((sum, mesh) => {
    const count = mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count;
    return sum + count / 3;
  }, 0);
}

function flash(root: Object3D): Material {
  const sprites: Sprite[] = [];
  root.traverse((object) => {
    if (object instanceof Sprite) sprites.push(object);
  });
  return sprites.sort((a, b) => b.scale.x - a.scale.x)[0].material;
}

function shown(material: Material): number {
  return material.visible ? material.opacity : 0;
}

describe('airframe', () => {
  it('builds the body, wing, tail, cabin and gear inside the triangle budget', () => {
    const { part } = build();
    expect(meshes(part.group).length).toBeGreaterThan(8);
    expect(triangles(part.group)).toBeLessThan(TRIANGLE_BUDGET);
    expect([...part.labels.keys()]).toEqual(
      expect.arrayContaining(['cabin', 'wing', 'vTail', 'gear']),
    );
  });

  it('builds a lighter body for software rendering', () => {
    expect(triangles(build(true).part.group)).toBeLessThan(triangles(build().part.group) / 2);
  });

  it('turns the body and inner wing skin to glass in the cutaway and back', () => {
    const { part } = build();
    const before = meshes(part.group).map((mesh) => mesh.material);
    part.update(flightAt(HOVER_S, 'allSix', 0), { ...VIEW, cutaway: true });
    const during = meshes(part.group).map((mesh) => mesh.material);
    expect(during.filter((material, i) => material !== before[i])).toHaveLength(2);
    part.update(flightAt(HOVER_S, 'allSix', 0), VIEW);
    expect(meshes(part.group).map((mesh) => mesh.material)).toEqual(before);
  });

  it('flashes the strobe only while the flight clock runs', () => {
    const { part } = build();
    const seen = new Set<number>();
    for (let s = HOVER_S; s < HOVER_S + 3; s += 0.05) {
      part.update(flightAt(s, 'allSix', 0), VIEW);
      seen.add(Math.round(shown(flash(part.group)) * 10));
    }
    expect(seen.size).toBeGreaterThan(1);
    const still = shown(flash(part.group));
    part.update(flightAt(HOVER_S + 3, 'allSix', 0), VIEW);
    part.update(flightAt(HOVER_S + 3, 'allSix', 0), VIEW);
    expect(shown(flash(part.group))).toBe(still);
  });

  it('switches scheme and disposes', () => {
    const { part, tracker } = build();
    const parent = new Group().add(part.group);
    part.setScheme('light');
    part.dispose();
    tracker.dispose();
    expect(parent.children).toHaveLength(0);
  });
});
