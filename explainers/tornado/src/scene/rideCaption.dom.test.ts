import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RideReading } from '../model/ride';
import { rideHeightText, rideWindText } from '../ui/format';
import { initTestLocale } from '../ui/testing';
import { RideCaption } from './rideCaption';

const LOW = { heightM: 40, windMs: 60 } as RideReading;
const HIGH = { heightM: 9000, windMs: 60 } as RideReading;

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

  it('tells the height and the wind, and only the height above the storm', () => {
    caption.show(LOW);
    expect(shown()?.textContent).toBe(rideHeightText(40) + rideWindText(60));
    caption.show(HIGH);
    expect(shown()?.textContent).toBe(rideHeightText(9000));
  });
});
