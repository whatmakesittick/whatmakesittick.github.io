import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { PartId } from '../ids';
import { MODULES, toScene } from '../model';
import { createAssemblyState, createStationStore } from '../state';
import { LabelPlaces } from './labelPlaces';

const PARTS = new Map<PartId, Object3D>([
  ['radiatorsA', new Object3D()],
  ['modules', new Object3D()],
  ['pump', new Object3D()],
]);

describe('label places', () => {
  it('moves the radiator labels with the joints', () => {
    const store = createStationStore();
    store.getState().applyPreset('shine');
    const places = new LabelPlaces();
    const heights = [1, 5, 12].map((phase) => {
      store.getState().setPhase(phase);
      places.setState(createAssemblyState(store.getState()));
      return places.over(PARTS, 'wings').get('radiatorsA')?.position.y ?? 0;
    });
    expect(heights[0]).toBeGreaterThan(10);
    expect(heights[1]).toBeLessThan(heights[0]);
    expect(heights[2]).toBeCloseTo(0.35);
  });

  it('spreads the labels of the loops over the station', () => {
    const places = new LabelPlaces().over(PARTS, 'loops');
    const [a, b, modules] = (['loopA', 'loopB', 'modules'] as const).map(
      (id) => places.get(id)?.position ?? new Vector3(),
    );
    expect(a.distanceTo(b)).toBeGreaterThan(20);
    expect(modules.distanceTo(a)).toBeGreaterThan(10);
    expect(modules.distanceTo(b)).toBeGreaterThan(10);
  });

  it('points at the open modules when the lines are shown from above', () => {
    const modules = new LabelPlaces().over(PARTS, 'loops').get('modules')?.position;
    const [x, , z] = toScene(MODULES.columbus.from);
    expect(modules?.x).toBe(x);
    expect(modules?.z).toBeGreaterThan(z);
  });

  it('takes places of its own for the views from afar only', () => {
    const places = new LabelPlaces();
    expect(places.over(PARTS, 'wall').get('modules')).toBe(PARTS.get('modules'));
    expect(places.over(PARTS, 'station').get('modules')).not.toBe(PARTS.get('modules'));
    expect(places.over(PARTS, 'station').get('pump')).toBe(PARTS.get('pump'));
  });
});
