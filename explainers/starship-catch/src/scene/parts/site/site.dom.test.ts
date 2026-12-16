import { Texture, Vector3 } from 'three';
import type { Mesh } from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState } from '../../../ids';
import { BOOSTER, CATCH, SITE } from '../../../model/layout';
import { runAt } from '../../../model/run';
import type { PartContext } from '../context';
import { poseShadows, shadowUniforms } from './shadows';
import { buildSite } from '.';

const FALL_PHASE = 5;
const OPEN_PHASE = 48;
const HANG_PHASE = 62;
const NEAR = new Vector3(300, 120, 300);
const FAR = new Vector3(9000, 20000, 0);
const FRAME = 0.016;
const ARM_PANEL = 9 * 3;

function stateAt(phase: number): AssemblyState {
  return {
    phase,
    playing: false,
    run: runAt(phase),
    view: { forces: false, path: false, arms: false, labels: true },
  };
}

function build() {
  const tracker = new ResourceTracker();
  const context: PartContext = {
    materials: new MaterialLibrary(),
    textures: {} as SceneTextures,
    tracker,
    environment: new Texture(),
    invalidate: () => {},
  };
  return { unit: runNow(buildSite(context)), tracker };
}

describe('site unit', () => {
  const { unit, tracker } = build();

  afterAll(() => {
    unit.dispose?.();
    tracker.dispose();
  });

  it('anchors the site on the tank farm', () => {
    const anchor = unit.anchors.get('site');
    expect(anchor).toBeDefined();
    unit.root.updateMatrixWorld(true);
    const at = anchor?.getWorldPosition(new Vector3());
    expect(at?.x).toBeCloseTo(SITE.tankFarm[0], 6);
    expect(at?.z).toBeCloseTo(SITE.tankFarm[2], 6);
  });

  it('builds a sky, a ground disc and a tile whose triangles face up', () => {
    ['sky', 'ground-disc', 'ground-tile'].forEach((name) =>
      expect(unit.root.getObjectByName(name)).toBeDefined(),
    );
    ['ground-disc', 'ground-tile'].forEach((name) => {
      const { geometry } = unit.root.getObjectByName(name) as Mesh;
      const index = geometry.getIndex()?.array ?? [];
      const position = geometry.getAttribute('position');
      const corner = (k: number) => new Vector3().fromBufferAttribute(position, index[k]);
      const [a, b, c] = [0, 1, 2].map(corner);
      expect(b.sub(a).cross(c.sub(a)).y).toBeGreaterThan(0);
    });
  });

  it('poses the shadow casters from the run', () => {
    const uniforms = shadowUniforms();
    poseShadows(uniforms, stateAt(FALL_PHASE));
    expect(uniforms.uCap.value.y).toBe(0);
    poseShadows(uniforms, stateAt(OPEN_PHASE));
    const open = uniforms.uPanels.value[ARM_PANEL].clone();
    poseShadows(uniforms, stateAt(HANG_PHASE));
    expect(uniforms.uCap.value.y).toBe(1);
    expect(uniforms.uCapA.value.y).toBeCloseTo(BOOSTER.hangBase, 0);
    expect(uniforms.uPanels.value[ARM_PANEL].equals(open)).toBe(false);
    expect(uniforms.uPanels.value[ARM_PANEL + 1].z).toBeCloseTo(CATCH.boosterBeamTop, 0);
    expect(() => unit.setState(stateAt(HANG_PHASE))).not.toThrow();
  });

  it('hides the small details far away and rests otherwise', () => {
    unit.setState(stateAt(OPEN_PHASE));
    const details = unit.root.getObjectByName('details');
    unit.update?.(FRAME, { camera: NEAR, seconds: OPEN_PHASE, playing: false });
    expect(unit.update?.(FRAME, { camera: NEAR, seconds: OPEN_PHASE, playing: false })).toBe(false);
    expect(details?.visible).toBe(true);
    expect(unit.update?.(FRAME, { camera: FAR, seconds: OPEN_PHASE, playing: false })).toBe(true);
    expect(details?.visible).toBe(false);
    expect(unit.update?.(FRAME, { camera: FAR, seconds: OPEN_PHASE, playing: false })).toBe(false);
  });
});
