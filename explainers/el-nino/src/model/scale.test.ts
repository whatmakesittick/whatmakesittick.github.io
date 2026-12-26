import { describe, expect, it } from 'vitest';
import {
  EAST_EDGE_E,
  HALF_WIDTH,
  KM_PER_UNIT,
  LEVEL_STRETCH,
  OCEAN_DEPTH_M,
  OCEAN_HEIGHT,
  OCEAN_WIDTH_DEG,
  SAMPLE_COUNT,
  SAMPLE_LONS,
  SKY_HEIGHT,
  SKY_TOP_KM,
  TRUE_OCEAN_SCALE,
  TRUE_SKY_SCALE,
  UPPER_DEPTH_M,
  UPPER_HEIGHT,
  WEST_EDGE_E,
  altitudeToY,
  depthToY,
  flattenedScale,
  latToZ,
  levelToY,
  lonToX,
  sampleAt,
  xToLon,
  zToLat,
} from './scale';

const DATE_LINE_E = 180;
const CM_PER_METRE = 100;
const METRES_PER_KM = 1000;

describe('scale', () => {
  it('puts the west on the left, the east on the right and the north away from the reader', () => {
    expect(lonToX(WEST_EDGE_E)).toBe(-HALF_WIDTH);
    expect(lonToX(EAST_EDGE_E)).toBe(HALF_WIDTH);
    expect(lonToX(DATE_LINE_E)).toBeLessThan(0);
    expect(latToZ(5)).toBeLessThan(0);
    expect(xToLon(lonToX(DATE_LINE_E))).toBeCloseTo(DATE_LINE_E);
    expect(zToLat(latToZ(-7))).toBeCloseTo(-7);
  });

  it('makes the scene about 17,800 km wide', () => {
    expect(2 * HALF_WIDTH * KM_PER_UNIT).toBeCloseTo(17_811, -1);
  });

  it('stretches the warm water and squeezes the deep ocean below it', () => {
    expect(depthToY(0)).toBeCloseTo(0);
    expect(depthToY(UPPER_DEPTH_M)).toBeCloseTo(-UPPER_HEIGHT);
    expect(depthToY(OCEAN_DEPTH_M)).toBeCloseTo(-OCEAN_HEIGHT);
    const upper = depthToY(100) - depthToY(101);
    const deep = depthToY(2000) - depthToY(2001);
    expect(upper / deep).toBeGreaterThan(20);
  });

  it('stretches the sea level a further eighty times', () => {
    const levelMetre = levelToY(CM_PER_METRE);
    const layerMetre = -depthToY(1);
    expect(levelMetre / layerMetre).toBeCloseTo(LEVEL_STRETCH);
  });

  it('gives the sky one scale up to the lid of the weather', () => {
    expect(altitudeToY(SKY_TOP_KM)).toBeCloseTo(SKY_HEIGHT);
  });

  it('flattens the ocean and the sky to their true shape', () => {
    const { ocean, sky } = {
      ocean: OCEAN_HEIGHT * flattenedScale(TRUE_OCEAN_SCALE, 1),
      sky: altitudeToY(SKY_TOP_KM) * flattenedScale(TRUE_SKY_SCALE, 1),
    };
    expect(ocean * KM_PER_UNIT * METRES_PER_KM).toBeCloseTo(OCEAN_DEPTH_M);
    expect(sky * KM_PER_UNIT).toBeCloseTo(SKY_TOP_KM);
    expect((2 * HALF_WIDTH) / ocean).toBeGreaterThan(4000);
    expect(flattenedScale(TRUE_OCEAN_SCALE, 0)).toBe(1);
    expect(flattenedScale(TRUE_OCEAN_SCALE, 0.5)).toBeLessThan(1);
  });

  it('reads samples between their longitudes and holds the ends', () => {
    expect(SAMPLE_LONS).toHaveLength(SAMPLE_COUNT);
    expect(SAMPLE_LONS[0]).toBe(WEST_EDGE_E);
    expect(SAMPLE_LONS[SAMPLE_COUNT - 1]).toBe(EAST_EDGE_E);
    const slope = SAMPLE_LONS.map((lonE) => lonE - WEST_EDGE_E);
    expect(sampleAt(slope, 201.3)).toBeCloseTo(81.3);
    expect(sampleAt(slope, 90)).toBe(0);
    expect(sampleAt(slope, 300)).toBe(OCEAN_WIDTH_DEG);
  });
});
