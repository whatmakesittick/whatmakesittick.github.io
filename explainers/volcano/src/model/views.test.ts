import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS, LOOK_IDS, PRESET_IDS } from '../ids';
import type { CameraView, VolcanoInputs } from '../ids';
import { OPENING } from './assemblyState';
import { COLUMN_AT, TOWER, VENTS } from './layout';
import { REGIONS, followsPipe, shapeOf, viewDirection, viewOf } from './views';

type Change = Partial<VolcanoInputs>;

function viewAt(change: Change, unit = 60): CameraView {
  return viewOf({ ...OPENING, ...change }, unit);
}

function rightward(view: CameraView, [x, , z]: readonly number[]): number {
  const [towardX, , towardZ] = viewDirection(view, 'whole');
  return towardZ * x - towardX * z;
}

describe('views', () => {
  it.each<[CameraView, Change, number]>([
    ['depths', {}, 72],
    ['crater', { look: 'whole' }, 72],
    ['pipe', { preset: 'gas' }, 55],
    ['upper', { preset: 'gas' }, 20],
    ['upper', { preset: 'gas' }, 88],
    ['crater', { preset: 'gas', look: 'whole' }, 55],
    ['fountain', { preset: 'height', look: 'whole' }, 59],
    ['throat', { preset: 'height' }, 59],
    ['downwindSw', { preset: 'fallout', look: 'whole' }, 55],
    ['downwindNe', { preset: 'fallout', wind: 'southwest' }, 55],
    ['upper', { preset: 'forecast' }, 85],
    ['crater', { preset: 'forecast', look: 'whole' }, 85],
    ['upper', {}, 20],
    ['depths', {}, 40],
    ['depths', {}, 72],
    ['crater', { preset: 'others', look: 'whole' }, 90],
    ['vents', { preset: 'others', look: 'whole' }, 96],
    ['throat', { preset: 'others' }, 96],
    ['helens', { preset: 'others', volcano: 'helens' }, 72],
    ['pinatubo', { preset: 'others', volcano: 'pinatubo', look: 'whole' }, 72],
    ['vents', { preset: 'gas', watch: 'overflow', look: 'whole' }, 34],
    ['crater', { preset: 'gas', watch: 'overflow', look: 'whole' }, 51],
    ['throat', { preset: 'forecast', watch: 'stop' }, 90],
    ['fountain', { preset: 'forecast', watch: 'stop', look: 'whole' }, 90],
    ['upper', { preset: 'forecast', watch: 'stop' }, 98],
  ])('shows %s for %o at %s', (view, change, unit) => {
    expect(viewAt(change, unit)).toBe(view);
  });

  it('changes the picture with the look in every chapter but the two seen from above', () => {
    PRESET_IDS.filter((preset) => preset !== 'fallout').forEach((preset) => {
      const [whole, cut] = LOOK_IDS.map((look) => viewAt({ preset, look }));
      expect(whole).not.toBe(cut);
    });
  });

  it('gives every view a box and a direction from above the horizon', () => {
    CAMERA_VIEW_IDS.forEach((view) => {
      Object.values(REGIONS[view]).forEach(([low, high]) => expect(low).toBeLessThan(high));
      LOOK_IDS.forEach((look) => expect(viewDirection(view, look)[1]).toBeGreaterThan(0));
    });
    expect(CAMERA_VIEW_IDS.filter(followsPipe)).toEqual(['pipe']);
  });

  it('stands the two fountains, the tower and the ash column side by side', () => {
    const [south, north, tower] = [VENTS.south, VENTS.north, TOWER.at].map((at) =>
      rightward('fountain', at),
    );
    expect(north - south).toBeGreaterThan(1);
    expect(tower - north).toBeGreaterThan(1);
    expect(rightward('helens', COLUMN_AT)).toBeGreaterThan(4);
  });

  it('knows wide from tall', () => {
    expect([shapeOf(380, 236), shapeOf(612, 755)]).toEqual(['wide', 'tall']);
  });
});
