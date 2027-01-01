import { describe, expect, it } from 'vitest';
import { FLARE, SIDEREAL_DEG, CHURCHILL } from '../../../model';
import { readBrightStars } from './brightStars';
import { GLOBE_SIZE, readGlobe } from './globe';

describe('the bright stars', () => {
  it('hold Sirius first and the Plough over the north', () => {
    const stars = readBrightStars();
    const greenwich = SIDEREAL_DEG - CHURCHILL.longitude;
    expect(stars.length).toBeGreaterThan(400);
    stars.forEach(({ magnitude }) => expect(magnitude).toBeLessThan(4.1));
    expect(stars[0].over.latitude).toBeCloseTo(-16.7, 0);
    expect(stars[0].over.longitude + greenwich).toBeCloseTo(101.3, 0);
    const dubhe = stars.find(
      ({ over }) =>
        Math.abs(over.latitude - 61.75) < 0.2 && Math.abs(over.longitude + greenwich - 165.9) < 0.2,
    );
    expect(dubhe?.magnitude).toBeCloseTo(1.8, 0);
  });
});

describe('the small globe', () => {
  const pixels = readGlobe();
  const at = (latitude: number, longitude: number) => {
    const column = Math.floor(((longitude + 180) / 360) * GLOBE_SIZE.width);
    const row = Math.floor(((latitude + 90) / 180) * GLOBE_SIZE.height);
    return (row * GLOBE_SIZE.width + column) * 2;
  };

  it('knows land from sea', () => {
    expect(pixels[at(FLARE.latitude - 6, FLARE.longitude - 8)]).toBe(255);
    expect(pixels[at(-25, 134)]).toBe(255);
    expect(pixels[at(0, -150)]).toBe(0);
    expect(pixels[at(60, -86)]).toBe(0);
  });

  it('lights the great cities', () => {
    expect(pixels[at(35.7, 139.7) + 1]).toBeGreaterThan(60);
    expect(pixels[at(0, -150) + 1]).toBe(0);
  });
});
