import { describe, expect, it } from 'vitest';
import { REGION_IDS, STOP_IDS } from '../ids';
import {
  BLOWER,
  CASE,
  CHEST,
  CHEST_TOP_Y,
  KEYBOARD,
  KEY_NOTES,
  ROW_WIDTH_M,
  isBlack,
  keyX,
  pipeX,
  pipeZ,
  regionBox,
  slotWidth,
} from './layout';
import { noteHz, pipeSize } from './scale';

describe('layout', () => {
  it('has 61 keys, 36 of them white, low on the left', () => {
    expect(KEY_NOTES).toHaveLength(61);
    expect(KEY_NOTES.filter((note) => !isBlack(note))).toHaveLength(36);
    KEY_NOTES.slice(1).forEach((note) => expect(keyX(note)).toBeGreaterThan(keyX(note - 1)));
    expect(keyX(36)).toBeCloseTo(-keyX(96), 5);
    expect(keyX(37)).toBeCloseTo((keyX(36) + keyX(38)) / 2, 5);
  });

  it('stands the pipes in one row without overlap inside the case', () => {
    KEY_NOTES.slice(1).forEach((note) =>
      expect(pipeX(note) - pipeX(note - 1)).toBeCloseTo(
        (slotWidth(note) + slotWidth(note - 1)) / 2,
        8,
      ),
    );
    expect(ROW_WIDTH_M).toBeGreaterThan(4);
    expect(ROW_WIDTH_M / 2).toBeLessThanOrEqual(CASE.halfWidthM);
    expect(BLOWER.centre[0] - BLOWER.size[0] / 2).toBeGreaterThan(CASE.halfWidthM - 0.05);
  });

  it('fits the tallest pipe under the cornice', () => {
    const tallest = pipeSize('principal', noteHz(36));
    expect(CHEST_TOP_Y + tallest.footM + tallest.lengthM).toBeLessThan(CASE.topY);
  });

  it('keeps every rank over the chest', () => {
    STOP_IDS.forEach((stop) => {
      expect(pipeZ(stop, 0)).toBeGreaterThan(CHEST.z[0]);
      expect(pipeZ(stop, 0)).toBeLessThan(CHEST.z[1]);
    });
    expect(KEYBOARD.jointZ).toBeLessThan(CHEST.z[1]);
  });

  it('gives every region a size, following the note where it must', () => {
    REGION_IDS.forEach((id) => {
      const { x, y, z } = regionBox(id, 48);
      [x, y, z].forEach(([min, max]) => expect(max).toBeGreaterThan(min));
    });
    expect(regionBox('chest', 36).x).not.toEqual(regionBox('chest', 60).x);
    const action = regionBox('action', 36).x;
    expect(action[0]).toBeLessThan(pipeX(36));
    expect(action[1]).toBeGreaterThan(keyX(36));
  });
});
