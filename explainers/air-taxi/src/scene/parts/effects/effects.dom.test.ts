import { Matrix4, Mesh, Texture, Vector3 } from 'three';
import type { ShaderMaterial } from 'three';
import type { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { ViewOptions } from '../../../ids';
import { flightAt } from '../../../model/flight';
import { SUN_POSITIONS, sunDirection } from '../../../theme';
import { discFrames } from '../../pose';
import type { EffectSources } from '../types';
import { buildEffects } from '.';

const ALL_ON: ViewOptions = { forces: true, airflow: true, cutaway: false, labels: true };
const HOVER_S = 12;
const HANDOVER_S = 44;
const FRAME_S = 1 / 30;

function setup(phase: number) {
  let flight = flightAt(phase, 'allSix', 0);
  const sun = new Vector3(...sunDirection(SUN_POSITIONS.dark));
  const sources: EffectSources = {
    discFrames: () => discFrames(flight),
    surfaceAt: () => 'deck',
    groundHeightAt: () => 20,
    aircraftMatrix: () => new Matrix4(),
    sunDirection: () => sun,
  };
  const tracker = new ResourceTracker();
  const part = runNow(
    buildEffects(
      {
        materials: new MaterialLibrary(),
        textures: {} as SceneTextures,
        tracker,
        environment: new Texture(),
        invalidate: () => {},
        scheme: 'dark',
        software: false,
      },
      sources,
    ),
  );
  return {
    part,
    tracker,
    sun,
    at: (next: number) => {
      flight = flightAt(next, 'allSix', 0);
      return flight;
    },
  };
}

function visibleMeshes(root: Object3D): number {
  let count = 0;
  root.traverseVisible((object) => {
    if (object instanceof Mesh) count += 1;
  });
  return count;
}

describe('buildEffects', () => {
  it('builds both groups with the two label anchors', () => {
    const { part } = setup(HOVER_S);
    expect(part.labels.has('liftArrows')).toBe(true);
    expect(part.labels.has('airflow')).toBe(true);
    expect(part.forcesGroup.children.length).toBeGreaterThan(0);
    expect(part.worldGroup.children.length).toBeGreaterThan(0);
  });

  it('moves only while playing and stays still when paused', () => {
    const { part, at } = setup(HOVER_S);
    expect(part.update(at(HOVER_S), ALL_ON, FRAME_S, true)).toBe(true);
    expect(part.update(at(HOVER_S), ALL_ON, FRAME_S, false)).toBe(false);
  });

  it('hides arrows and streams with the view options off', () => {
    const { part, at } = setup(HANDOVER_S);
    part.update(at(HANDOVER_S), ALL_ON, 0, false);
    const shown = visibleMeshes(part.forcesGroup);
    part.update(at(HANDOVER_S), { ...ALL_ON, forces: false, airflow: false }, 0, false);
    expect(shown).toBeGreaterThan(0);
    expect(visibleMeshes(part.forcesGroup)).toBe(0);
  });

  it('restyles the streams and arrows when the scheme changes', () => {
    const { part, at } = setup(HOVER_S);
    part.update(at(HOVER_S), ALL_ON, 0, false);
    const material = (mesh: Object3D | undefined) => (mesh as Mesh).material as ShaderMaterial;
    const streams = part.labels.get('airflow')?.parent?.children[0];
    const before = material(streams).uniforms.uColor.value.getHex();
    part.setScheme('light');
    expect(material(streams).uniforms.uColor.value.getHex()).not.toBe(before);
  });

  it('disposes every tracked resource', () => {
    const { part, tracker } = setup(HOVER_S);
    part.dispose();
    expect(() => tracker.dispose()).not.toThrow();
    expect(part.forcesGroup.parent).toBeNull();
  });
});
