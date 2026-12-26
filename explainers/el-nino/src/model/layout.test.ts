import { describe, expect, it } from 'vitest';
import { AREA_SHAPE_IDS, CAMERA_VIEW_IDS } from '../ids';
import {
  ANDES,
  BAY,
  BUOY_LONS_E,
  ISLANDS,
  PIURA,
  REGION_BOXES,
  SCHOOL,
  SLAB,
  THERMOMETER_BOX,
  UPWELLING_X,
  eastCoastX,
  westCoastX,
} from './layout';
import { HALF_WIDTH, SKY_HEIGHT, altitudeToY, lonToX, zToLat } from './scale';

const HIGHEST = 8;

describe('layout', () => {
  it('keeps the slab compact', () => {
    expect(SLAB.east - SLAB.west).toBeLessThanOrEqual(30);
    expect(SLAB.south - SLAB.north).toBe(8);
    expect(altitudeToY(ANDES.peakKm)).toBeLessThan(SKY_HEIGHT);
  });

  it('reaches from the philippines to south of peru', () => {
    expect(zToLat(SLAB.north)).toBeCloseTo(20);
    expect(zToLat(BAY.south)).toBeLessThan(-11);
  });

  it('ends the water at the coasts, with land behind them inside the slab', () => {
    [0, 5, 10, 15, 20].forEach((latN) => {
      expect(westCoastX(latN)).toBeGreaterThanOrEqual(SLAB.west);
      expect(eastCoastX(latN)).toBeLessThan(SLAB.east);
      expect(westCoastX(latN)).toBeLessThan(eastCoastX(latN));
    });
    expect(eastCoastX(0)).toBeCloseTo(HALF_WIDTH);
    expect(eastCoastX(-11)).toBeLessThan(SLAB.east);
  });

  it('puts piura on land beside the bay', () => {
    const [lonE, latN] = PIURA;
    expect(lonToX(lonE)).toBeGreaterThan(eastCoastX(latN));
  });

  it('puts the thermometer right of the centre', () => {
    const { west, east } = THERMOMETER_BOX;
    expect(west).toBeCloseTo(-1.5);
    expect(east).toBeCloseTo(6);
  });

  it('keeps the fish and the rising water in the bay', () => {
    expect(SCHOOL.x - SCHOOL.halfWidth).toBeGreaterThan(BAY.west);
    expect(SCHOOL.x + SCHOOL.halfWidth).toBeLessThan(eastCoastX(zToLat(BAY.south)));
    expect(UPWELLING_X).toBeLessThan(eastCoastX(zToLat(BAY.south)));
  });

  it('moors the buoys in the ocean and keeps the islands on the slab', () => {
    BUOY_LONS_E.forEach((lonE) => expect(Math.abs(lonToX(lonE))).toBeLessThan(HALF_WIDTH));
    ISLANDS.forEach(({ lonE, halfLon }) =>
      expect(lonToX(lonE - halfLon)).toBeGreaterThan(SLAB.west),
    );
  });

  it('frames a part of the slab in every region', () => {
    AREA_SHAPE_IDS.forEach((shape) =>
      CAMERA_VIEW_IDS.forEach((id) => {
        const { x, y, z } = REGION_BOXES[shape][id];
        [x, y, z].forEach(([from, to]) => expect(from).toBeLessThan(to));
        expect(x[0]).toBeGreaterThanOrEqual(SLAB.west);
        expect(x[1]).toBeLessThanOrEqual(SLAB.east);
        expect(y[0]).toBeGreaterThanOrEqual(SLAB.floor);
        expect(y[1]).toBeLessThan(HIGHEST);
        expect(z[0]).toBeGreaterThanOrEqual(SLAB.north);
        expect(z[1]).toBeLessThanOrEqual(BAY.south);
      }),
    );
  });
});
