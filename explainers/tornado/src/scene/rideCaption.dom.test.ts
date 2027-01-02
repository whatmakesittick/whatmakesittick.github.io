import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RideReading } from '../model/ride';
import { rideHeightText, rideWindText } from '../ui/format';
import { initTestLocale } from '../ui/testing';
import { RideCaption } from './rideCaption';

const LOW: RideReading = { stage: 'round', heightM: 40, windMs: 60 };
const OUTSIDE: RideReading = { stage: 'above', heightM: 1400, windMs: 60 };

describe('the caption of the ride', () => {
  let caption: RideCaption;
  const shown = () => document.querySelector('.ride-caption');

  beforeAll(() => initTestLocale());
  beforeEach(() => {
    caption = new RideCaption(document.body);
  });
  afterEach(() => caption.dispose());

  it('is there only during the ride', () => {
    expect(shown()?.hasAttribute('data-hidden')).toBe(true);
    caption.show(LOW);
    expect(shown()?.hasAttribute('data-hidden')).toBe(false);
    caption.show(null);
    expect(shown()?.hasAttribute('data-hidden')).toBe(true);
    caption.dispose();
    expect(shown()).toBeNull();
  });

  it('tells the wind only until the camera leaves the tornado', () => {
    caption.show(LOW);
    expect(shown()?.textContent).toBe(rideHeightText(40) + rideWindText(60));
    caption.show(OUTSIDE);
    expect(shown()?.textContent).toBe(rideHeightText(1400));
  });
});
