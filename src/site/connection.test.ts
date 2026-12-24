import { describe, expect, it } from 'vitest';
import { savesData } from './connection';

describe('savesData', () => {
  it('holds back for a reader on data saver or a slow connection', () => {
    expect(savesData({ saveData: true, effectiveType: '4g' })).toBe(true);
    expect(savesData({ effectiveType: '2g' })).toBe(true);
    expect(savesData({ effectiveType: 'slow-2g' })).toBe(true);
  });

  it('goes ahead on a fast connection or when the browser gives no hint', () => {
    expect(savesData({ saveData: false, effectiveType: '4g' })).toBe(false);
    expect(savesData({ effectiveType: '3g' })).toBe(false);
    expect(savesData(undefined)).toBe(false);
  });
});
