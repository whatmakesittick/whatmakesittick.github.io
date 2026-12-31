import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { REGION_IDS } from '../ids';
import { OPENING, REGIONS, assemblyStateOf, pipePoint } from '../model';
import { PipeAnchor, conduitLabelM, regionBox } from './pose';

const FRAME = 1 / 60;

describe('PipeAnchor', () => {
  it('glides to the chosen depth and comes to rest there', () => {
    const anchor = new PipeAnchor(1500, false);
    expect(anchor.update(FRAME)).toBe(false);
    anchor.goTo(300);
    expect(anchor.update(FRAME)).toBe(true);
    expect(anchor.depthM).toBeLessThan(1500);
    expect(anchor.depthM).toBeGreaterThan(300);
    let frames = 0;
    while (anchor.update(FRAME)) frames += 1;
    expect(frames).toBeLessThan(90);
    expect(anchor.depthM).toBeCloseTo(300, 6);
    expect(anchor.object.position.toArray()).toEqual([...pipePoint(anchor.depthM)]);
  });

  it('jumps when the reader wants no motion', () => {
    const anchor = new PipeAnchor(1500, true);
    anchor.goTo(0);
    expect(anchor.update(FRAME)).toBe(false);
    expect(anchor.object.position.length()).toBeCloseTo(0, 9);
  });
});

describe('regionBox', () => {
  it('moves only the box of the pipe', () => {
    const at = new Vector3(3, -8, 0);
    REGION_IDS.forEach((id) => {
      const { min, max } = regionBox(id, at);
      const shift = id === 'pipe' ? at.y : 0;
      expect(min.y).toBeCloseTo(REGIONS[id].y[0] + shift, 9);
      expect(max.y).toBeCloseTo(REGIONS[id].y[1] + shift, 9);
    });
  });
});

describe('conduitLabelM', () => {
  it('keeps the label of the pipe in the picture', () => {
    const labelY = (change: Partial<typeof OPENING>, unit: number): number =>
      -conduitLabelM(assemblyStateOf({ ...OPENING, ...change }, unit)) / 100;
    expect(labelY({}, 72)).toBeGreaterThan(REGIONS.upper.y[0]);
    expect(labelY({ preset: 'height' }, 59)).toBeGreaterThan(REGIONS.throat.y[0]);
    expect(labelY({ preset: 'gas', depthM: 320 }, 55)).toBeGreaterThan(-3.2 + REGIONS.pipe.y[0]);
  });
});
