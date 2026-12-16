import { InstancedMesh, Matrix4, Texture, Vector3 } from 'three';
import type { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, ViewOptions } from '../../../ids';
import { runAt } from '../../../model';
import { buildOverlays } from '.';

const FALLING_S = 20;
const HANGING_S = 62;
const SHIP_S = 90;
const WEIGHT_INDEX = 0;
const AIR_INDEX = 1;
const ARM_INDEX = 3;
const ALL_ON: ViewOptions = { forces: true, path: true, arms: false, labels: true };
const CAMERA = new Vector3(400, 300, 500);

function stateAt(phase: number, view: ViewOptions = ALL_ON): AssemblyState {
  return { phase, playing: false, run: runAt(phase), view };
}

function build() {
  const texture = new Texture();
  const textures = { dot: texture, glow: texture, shadow: texture } as SceneTextures;
  return runNow(
    buildOverlays({
      materials: new MaterialLibrary(),
      textures,
      tracker: new ResourceTracker(),
      environment: texture,
      invalidate: () => {},
    }),
  );
}

function arrowLength(root: Object3D, index: number): number {
  const shafts: InstancedMesh[] = [];
  root.traverse((object) => {
    if (object instanceof InstancedMesh) shafts.push(object);
  });
  const matrix = new Matrix4();
  shafts[0].getMatrixAt(index, matrix);
  return new Vector3().setFromMatrixScale(matrix).y;
}

function shownUnder(anchor: Object3D, root: Object3D): boolean {
  let shown = anchor.visible;
  for (let parent = anchor.parent; parent && parent !== root; parent = parent.parent) {
    shown &&= parent.visible;
  }
  return shown;
}

describe('overlays', () => {
  it('anchors the force arrows and the path under the objects that hide them', () => {
    const overlays = build();
    overlays.setState(stateAt(FALLING_S));
    const arrows = overlays.anchors.get('forceArrows');
    const path = overlays.anchors.get('path');
    expect(arrows && path).toBeTruthy();
    expect(shownUnder(arrows!, overlays.root)).toBe(true);
    expect(shownUnder(path!, overlays.root)).toBe(true);
    overlays.setState(stateAt(FALLING_S, { ...ALL_ON, forces: false, path: false }));
    expect(shownUnder(arrows!, overlays.root)).toBe(false);
    expect(shownUnder(path!, overlays.root)).toBe(false);
  });

  it('sizes the arrows from the forces of the phase', () => {
    const overlays = build();
    overlays.setState(stateAt(FALLING_S));
    expect(arrowLength(overlays.root, AIR_INDEX)).toBeGreaterThan(
      arrowLength(overlays.root, WEIGHT_INDEX),
    );
    expect(arrowLength(overlays.root, ARM_INDEX)).toBe(0);
    overlays.setState(stateAt(HANGING_S));
    expect(arrowLength(overlays.root, AIR_INDEX)).toBe(0);
    expect(arrowLength(overlays.root, ARM_INDEX)).toBeGreaterThan(0);
  });

  it('shows the path of the current run only', () => {
    const overlays = build();
    const shownPaths = () =>
      overlays.root
        .getObjectByName('path')!
        .children.filter((child) => child.name && child.visible);
    overlays.setState(stateAt(FALLING_S));
    expect(shownPaths().map((child) => child.name)).toEqual(['boosterPath']);
    overlays.setState(stateAt(SHIP_S));
    expect(shownPaths().map((child) => child.name)).toEqual(['shipPath']);
  });

  it('settles after the camera stops', () => {
    const overlays = build();
    overlays.setState(stateAt(FALLING_S));
    overlays.update?.(1 / 60, { camera: CAMERA, seconds: 0, playing: false });
    expect(overlays.update?.(1 / 60, { camera: CAMERA, seconds: 1, playing: false })).toBe(false);
    overlays.setState(stateAt(FALLING_S, { ...ALL_ON, forces: false }));
    expect(
      overlays.update?.(1 / 60, { camera: new Vector3(1, 2, 3), seconds: 2, playing: false }),
    ).toBe(false);
  });
});
