import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import { AREA_SHAPE_IDS, CAMERA_VIEW_IDS, PART_IDS, ROUTE_IDS, SET_IDS } from '../ids';
import type { CameraView, SetId } from '../ids';
import { HEIGHTS } from './coverage';
import {
  BOAT_AT,
  DECK,
  DISH,
  LABEL_PRIORITY,
  LEFT_LABEL_PARTS,
  PLACES,
  REGION_BOXES,
  SATELLITE,
  SATELLITE_SPAN,
  SETS_OF_VIEW,
  SUN,
  VESSEL,
  VESSEL_SCALE,
  earthTurn,
  footprintRadius,
  ladderBox,
  ladderFrameHeight,
  ladderSatelliteSpan,
  lowOrbitLabelDeg,
  setsShown,
} from './layout';
import { SKY_RANGE } from './schedule';
import { readPath } from './path';
import { EARTH_RADIUS, directionOf, worldPoint } from './scale';

const LADDER_TABLE = [
  { heightKm: 480, frame: 7.2, halfWidth: 9.4, span: 1.5 },
  { heightKm: 1200, frame: 17.4, halfWidth: 18.8, span: 2 },
  { heightKm: 35_786, frame: 506.8, halfWidth: 101.4, span: 24 },
];

function viewsWith(set: SetId): CameraView[] {
  return CAMERA_VIEW_IDS.filter((view) => SETS_OF_VIEW[view].includes(set));
}

describe('layout', () => {
  it('turns the earth so that the boat of each route is on top', () => {
    ROUTE_IDS.forEach((route) => {
      const turn = new Quaternion(...earthTurn(route));
      expect(turn.length()).toBeCloseTo(1);
      [BOAT_AT[route], ...Object.values(PLACES)].forEach((place) => {
        const direction = directionOf(place);
        const turned = new Vector3(...direction).multiplyScalar(EARTH_RADIUS).applyQuaternion(turn);
        const [x, y, z] = worldPoint(direction, 0, BOAT_AT[route]);
        expect(turned.distanceTo(new Vector3(x, y + EARTH_RADIUS, z))).toBeCloseTo(0);
      });
    });
  });

  it('keeps the sun just above the western horizon', () => {
    expect(Math.hypot(...SUN)).toBeCloseTo(1);
    expect(SUN[0]).toBeLessThan(-0.99);
    expect(toDegrees(Math.asin(SUN[1]))).toBeCloseTo(1.5, 1);
  });

  it('puts the dish on deck in its real size, long side to the north-east', () => {
    expect(DISH.length).toBeCloseTo(2.97);
    expect(DISH.width).toBeCloseTo(1.915);
    expect(DISH.thickness).toBeCloseTo(0.2);
    expect(DISH.columns * DISH.rows).toBe(1380);
    expect(DECK.dishFaceY).toBeCloseTo(12);
    expect(DISH.along[0]).toBeCloseTo(0.7071);
    expect(DISH.along[2]).toBeCloseTo(-0.7071);
  });

  it('draws the boat in the world as long as a satellite is wide', () => {
    expect(VESSEL.length).toBeCloseTo(60);
    ROUTE_IDS.forEach((route) =>
      expect(VESSEL.length * VESSEL_SCALE[route]).toBeCloseTo(SATELLITE_SPAN[route], 2),
    );
    const { bodyLengthM, wingLengthM, spanM } = SATELLITE;
    expect(bodyLengthM + 2 * wingLengthM).toBeCloseTo(spanM, 0);
  });

  it('shows every set somewhere and each one only in its views', () => {
    SET_IDS.forEach((set) => expect(viewsWith(set).length).toBeGreaterThan(0));
    expect(viewsWith('earth')).toEqual(CAMERA_VIEW_IDS.filter((view) => view !== 'deck'));
    expect(viewsWith('vessel')).toEqual(['ladder', 'sky', 'route', 'near', 'atlantic']);
    expect(viewsWith('trip')).toEqual(['sky', 'route', 'near']);
    expect(viewsWith('race')).toEqual(['route', 'atlantic']);
    expect(viewsWith('life')).toEqual(['stack', 'column', 'craft']);
  });

  it('never shows the trip and a race together', () => {
    expect(setsShown('route', false)).toEqual(['earth', 'vessel', 'trip', 'net']);
    expect(setsShown('route', true)).toEqual(['earth', 'vessel', 'race', 'net']);
    expect(setsShown('sky', true)).toEqual(['earth', 'vessel', 'net']);
  });

  it('frames a box with room in it in every region', () => {
    AREA_SHAPE_IDS.forEach((shape) =>
      Object.values(REGION_BOXES[shape]).forEach(({ x, y, z }) =>
        [x, y, z].forEach(([from, to]) => expect(from).toBeLessThan(to)),
      ),
    );
  });

  it('keeps the whole trip inside its view at every step of the sky', () => {
    ROUTE_IDS.forEach((route) => {
      const { x, y, z } = REGION_BOXES.wide[route === 'near' ? 'near' : 'route'];
      for (let sky = SKY_RANGE.min; sky <= SKY_RANGE.max; sky += SKY_RANGE.step) {
        Object.values(readPath(route, sky).points).forEach((point) =>
          [x, y, z].forEach(([from, to], axis) => {
            expect(point[axis]).toBeGreaterThan(from);
            expect(point[axis]).toBeLessThan(to);
          }),
        );
      }
    });
  });

  it.each(LADDER_TABLE)('frames the ladder at $heightKm km', (row) => {
    const { x, y, z } = ladderBox(row.heightKm);
    expect(ladderFrameHeight(row.heightKm)).toBeCloseTo(row.frame, 1);
    expect(x[1]).toBeCloseTo(row.halfWidth, 1);
    expect(x[0]).toBe(-x[1]);
    expect(z[1]).toBe(Math.min(x[1], 20));
    expect(y[1] - y[0]).toBeCloseTo(row.frame + 0.4, 1);
    expect(footprintRadius(row.heightKm)).toBeLessThan(x[1]);
    expect(ladderSatelliteSpan(row.heightKm)).toBeCloseTo(row.span, 1);
  });

  it('moves the label of the low orbit away from the top as the satellite climbs', () => {
    expect(lowOrbitLabelDeg(HEIGHTS.low)).toBeCloseTo(6);
    expect(lowOrbitLabelDeg(HEIGHTS.far)).toBeCloseTo(40);
  });

  it('ranks every part label once', () => {
    expect([...LABEL_PRIORITY].sort()).toEqual([...PART_IDS].sort());
    LEFT_LABEL_PARTS.forEach((id) => expect(PART_IDS).toContain(id));
  });
});
