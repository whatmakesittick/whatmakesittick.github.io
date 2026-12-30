import { afterEach, describe, expect, it, vi } from 'vitest';
import { FULL_TURN, toRadians } from '@core/math';
import { webpOf } from '@core/moon/moonData';
import { earthData } from './earth.data';
import { readEarth } from './earthPictures';
import { moonRimData } from './moonRim.data';
import { readRimHeights } from './moonRimData';
import { straitData } from './strait.data';
import { strait } from './strait.testkit';

const MOST_PICTURE_BYTES = 180_000;
const JEBEL_MUSA = { azimuth: 123, km: 20.5 } as const;

describe('Earth pictures', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stay small together and cover the path of the shadow over land', () => {
    const pictures = [earthData.whole, earthData.track, earthData.clouds];
    const bytes = pictures.reduce((sum, picture) => sum + webpOf(picture).size, 0);
    expect(bytes).toBeLessThan(MOST_PICTURE_BYTES);
    const [west, south, east, north] = earthData.trackBox;
    expect([west < -6, south < 13, east > 52, north > 49]).toEqual([true, true, true, true]);
  });

  it('decode into the whole Earth and the sharper piece', async () => {
    vi.stubGlobal('createImageBitmap', (blob: Blob) => Promise.resolve({ size: blob.size }));
    const { whole, track, clouds } = await readEarth(earthData);
    expect([whole, track, clouds]).toEqual([
      { size: webpOf(earthData.whole).size },
      { size: webpOf(earthData.track).size },
      { size: webpOf(earthData.clouds).size },
    ]);
  });
});

describe('land round Tarifa', () => {
  it('grows its rings from the viewer to the far mountains', () => {
    const { grid } = strait();
    expect(grid.distanceOf(0)).toBeCloseTo(straitData.nearestM);
    expect(grid.distanceOf(grid.rings - 1)).toBeCloseTo(straitData.farthestM, 0);
    expect(grid.azimuthOf(grid.azimuths / 4)).toBeCloseTo(FULL_TURN / 4);
  });

  it('puts Jebel Musa where it stands across the Strait', () => {
    const { highestNear } = strait();
    const { height, km } = highestNear(JEBEL_MUSA.azimuth, 2, [2, 30]);
    expect(height).toBeGreaterThan(780);
    expect(height).toBeLessThan(860);
    expect(Math.abs(km - JEBEL_MUSA.km)).toBeLessThan(2.5);
  });

  it('leaves open sea under the Sun in the east', () => {
    const { highestNear } = strait();
    expect(highestNear(95, 12, [2, 120]).height).toBe(0);
  });
});

describe('rim of the Moon', () => {
  it('has mountains and valleys of a few kilometres', () => {
    const heights = readRimHeights(moonRimData);
    expect(heights).toHaveLength(moonRimData.steps);
    expect(Math.max(...heights)).toBeGreaterThan(4);
    expect(Math.max(...heights)).toBeLessThan(7);
    expect(Math.min(...heights)).toBeLessThan(-3);
    expect(toRadians(360) / moonRimData.steps).toBeLessThan(toRadians(0.2));
  });
});
