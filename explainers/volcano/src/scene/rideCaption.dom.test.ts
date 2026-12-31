import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { frothAtDepth } from '../model';
import { altitudeText, depthText, frothText } from '../ui/format';
import { initTestLocale } from '../ui/testing';
import { RideCaption } from './rideCaption';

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
    caption.show({ depthM: 900, heightM: 0, froth: frothAtDepth(900) });
    expect(shown()?.hasAttribute('data-hidden')).toBe(false);
    caption.show(null);
    expect(shown()?.hasAttribute('data-hidden')).toBe(true);
    caption.dispose();
    expect(shown()).toBeNull();
  });

  it('tells the depth and the froth, then the height', () => {
    const froth = frothAtDepth(200);
    caption.show({ depthM: 200, heightM: 0, froth });
    expect(shown()?.textContent).toBe(depthText(200) + frothText(froth));
    caption.show({ depthM: 0, heightM: 240, froth: frothAtDepth(0) });
    expect(shown()?.textContent).toBe(altitudeText(240));
    expect(altitudeText(240)).toBe(t('units.above', { value: '240' }));
  });
});
