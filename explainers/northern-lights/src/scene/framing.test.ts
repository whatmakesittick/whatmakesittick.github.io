import type { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  DESKTOP,
  EVERY_STAGE,
  LAPTOP,
  PHONE_EXPANDED,
  PHONE_PAGE,
} from '@core/scene/stages.testkit';
import type { ViewportSize } from '@core/scene/lens';
import type { AssemblyState, Inputs, ProbeId } from '../ids';
import {
  CITIES,
  CROWN,
  EARTH_KM,
  FLARE,
  OPENING,
  POLE,
  PROBES,
  SIDEREAL_DEG,
  VEGA,
  assemblyStateOf,
  placeAt,
  ringPlace,
} from '../model';
import { areaOf, isSmall, poseOf } from './framing';
import { cameraFor, onStage } from './framing.testkit';
import type { OnStage } from './framing.testkit';
import {
  auroraPlace,
  azel,
  earthToGround,
  fieldToStage,
  radiiAt,
  siteOn,
  skyToGround,
  starOn,
} from './stage';

const state = (change: Partial<Inputs> = {}, unit = 54) =>
  assemblyStateOf({ ...OPENING, ...change }, unit, false);

function seen(point: Vector3, from: AssemblyState, size: ViewportSize): OnStage {
  return onStage(point, cameraFor(from, size), size);
}

function expectNear([across, down]: OnStage, wanted: OnStage, within = 4): void {
  expect(Math.abs(across - wanted[0])).toBeLessThan(within);
  expect(Math.abs(down - wanted[1])).toBeLessThan(within);
}

function expectInside([across, down]: OnStage, room = 1): void {
  expect(across).toBeGreaterThan(room);
  expect(across).toBeLessThan(100 - room);
  expect(down).toBeGreaterThan(room);
  expect(down).toBeLessThan(100 - room);
}

function skyPoint(azimuthDeg: number, heightDeg: number): Vector3 {
  return azel(azimuthDeg, heightDeg).multiplyScalar(5000);
}

describe('the view from the ground', () => {
  const flareFrom = (at: AssemblyState) =>
    siteOn(FLARE, radiiAt(102)).applyMatrix4(earthToGround(at.place.site));

  it('shows the flare high up, the horizon low and Vega between', () => {
    const night = state();
    expectNear(seen(flareFrom(night), night, PHONE_PAGE), [53, 18]);
    expect(seen(skyPoint(18, 0), night, PHONE_PAGE)[1]).toBeCloseTo(87, -1);
    const vega = starOn(VEGA).applyMatrix4(skyToGround(SIDEREAL_DEG)).multiplyScalar(5000);
    expectNear(seen(vega, night, PHONE_PAGE), [58, 71], 5);
  });

  it.each(EVERY_STAGE)('keeps the light and the ice in the picture on %s', (_name, size) => {
    [0, 40, 82, 200, 300, 500, 800].forEach((standKm) => {
      const at = state({ standKm });
      const brightest = standKm > 250 ? 170 : 110;
      const point = auroraPlace(0, 0, brightest).applyMatrix4(earthToGround(at.place.site));
      expectInside(seen(point, at, size), 0);
      if (standKm >= 82) {
        const horizon = seen(skyPoint(18, 0), at, size)[1];
        expect(horizon).toBeGreaterThan(66);
        expect(horizon).toBeLessThan(94);
      }
    });
  });

  it('looks up into the crown from right under the light', () => {
    const under = state({ standKm: 0 });
    const crown = skyPoint(CROWN.azimuthDeg, CROWN.heightDeg);
    expectNear(seen(crown, under, PHONE_PAGE), [52, 23]);
    [PHONE_EXPANDED, LAPTOP, DESKTOP].forEach((size) => expectInside(seen(crown, under, size), 5));
  });

  it('looks further down with every step to the south', () => {
    const heights = [0, 10, 40, 80, 120, 300, 800].map((standKm) => {
      const { position, target } = poseOf(state({ standKm }), areaOf(DESKTOP));
      return target.y - position.y;
    });
    heights.slice(1).forEach((height, index) => expect(height).toBeLessThan(heights[index]));
  });
});

describe('the views from orbit', () => {
  const bay = state({ sight: 'orbit' });
  const curtain = state({ sight: 'orbit', preset: 'colours' });

  it.each(EVERY_STAGE)('shows the light over the bay on %s', (_name, size) => {
    expectInside(seen(auroraPlace(0, 0, 110), bay, size), 25);
    expectInside(seen(siteOn(CITIES.churchill), bay, size), 25);
    expectInside(seen(auroraPlace(0, 545, 300), bay, size), 5);
  });

  it('looks at the bay from the height of the space station', () => {
    const { position } = poseOf(bay, areaOf(DESKTOP));
    expect((position.length() - 1) * EARTH_KM).toBeCloseTo(420, 0);
  });

  it.each(EVERY_STAGE)('stands the curtain tall in the upper half on %s', (_name, size) => {
    const [hem, top] = [100, 300].map((km) => seen(auroraPlace(0, 0, km), bay, size)[1]);
    expect(hem).toBeLessThan(65);
    expect(hem - top).toBeGreaterThan(14);
    expect(top).toBeGreaterThan(5);
  });

  it('keeps the horizon level over the bay', () => {
    const [west, east] = [-300, 300].map((km) => seen(auroraPlace(km, 0, 100), bay, PHONE_PAGE)[1]);
    expect(Math.abs(west - east)).toBeLessThan(15);
  });

  it.each(EVERY_STAGE)('stands the curtain upright with its heights on %s', (_name, size) => {
    const heights = [0, 11, 100, 200, 300, 400].map(
      (km) => seen(siteOn(FLARE, radiiAt(km)), curtain, size)[1],
    );
    heights.slice(1).forEach((down, index) => expect(down).toBeLessThan(heights[index]));
    expect(heights[0]).toBeLessThan(90);
    expect(heights[5]).toBeGreaterThan(5);
  });

  it('puts the marks of the curtain where the spec has them', () => {
    [
      [0, 85],
      [100, 66],
      [200, 47],
      [300, 28],
      [400, 10],
    ].forEach(([km, down]) =>
      expectNear(seen(siteOn(FLARE, radiiAt(km)), curtain, PHONE_PAGE), [50, down]),
    );
  });

  it.each(EVERY_STAGE)('shows the whole ring on %s', (_name, size) => {
    [0, 2, 5, 9].forEach((kp) =>
      (['churchill', 'berlin', 'newYork', 'tokyo'] as const).forEach((city) => {
        const at = state({ sight: 'orbit', preset: 'ring', kp, city, turned: true });
        const camera = cameraFor(at, size);
        for (let hour = -6; hour <= 6; hour += 1) {
          const place = placeAt(ringPlace(at.ring, 0, (hour / 12) * Math.PI));
          expectInside(onStage(siteOn(place, radiiAt(110)), camera, size), 0);
        }
        expectInside(onStage(siteOn(POLE), camera, size), 5);
        expectInside(onStage(siteOn(CITIES[city]), camera, size), 5);
      }),
    );
  });

  it('fills two thirds of a phone with a strong ring', () => {
    (['churchill', 'berlin', 'newYork'] as const).forEach((city) => {
      const at = state({ sight: 'orbit', preset: 'ring', kp: 5, city, turned: true });
      const camera = cameraFor(at, PHONE_PAGE);
      const across = Array.from({ length: 49 }, (_, step) => {
        const place = placeAt(ringPlace(at.ring, 0, (step / 24 - 1) * Math.PI));
        return onStage(siteOn(place, radiiAt(110)), camera, PHONE_PAGE)[0];
      });
      const wide = Math.max(...across) - Math.min(...across);
      expect(wide).toBeGreaterThan(62);
      expect(wide).toBeLessThan(75);
    });
  });

  it('has evening on the left and morning on the right', () => {
    const at = state({ sight: 'orbit', preset: 'ring' });
    const [evening, morning] = [-90, 90].map((later) =>
      seen(siteOn({ latitude: 60, longitude: at.ring.midnightDeg + later }), at, PHONE_PAGE),
    );
    expect(evening[0]).toBeLessThan(45);
    expect(morning[0]).toBeGreaterThan(55);
  });
});

describe('the views of the field', () => {
  const whole = state({ sight: 'field', preset: 'wind' });
  const tail = state({ sight: 'field', preset: 'tail' });

  it.each(EVERY_STAGE)('shows shock, Earth and snap on %s', (_name, size) => {
    const marks = [13.6, 10.75, 0, -20].map((x) => seen(fieldToStage([x, 0]), whole, size));
    marks.forEach((mark) => expectInside(mark, 3));
    marks.slice(1).forEach(([across], index) => expect(across).toBeGreaterThan(marks[index][0]));
  });

  it.each(EVERY_STAGE)('shows all five spacecraft in a row on %s', (_name, size) => {
    const across = (['p5', 'p4', 'p3', 'p2', 'p1'] as const).map((id: ProbeId) => {
      const [x, y, z] = PROBES[id];
      const mark = seen(fieldToStage([x, z], y), tail, size);
      expectInside(mark, 3);
      return mark[0];
    });
    across.slice(1).forEach((value, index) => expect(value).toBeGreaterThan(across[index]));
    expectInside(seen(fieldToStage([0, 0]), tail, size), 3);
  });
});

describe('the size of the stage', () => {
  it('is small on every phone', () => {
    expect(EVERY_STAGE.map(([, size]) => isSmall(size))).toEqual([true, true, true, false, false]);
  });
});
