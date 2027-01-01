import { html, setText } from '@core/ui/dom';
import type { RideReading } from '../model/ride';
import { rideHeightText, rideWindText } from '../ui/format';

const HIDDEN = 'data-hidden';
const WIND_BELOW_M = 2000;

export class RideCaption {
  private readonly height = html('span', { class: 'ride-caption__height number' });
  private readonly wind = html('span', { class: 'ride-caption__wind number' });
  private readonly caption = html('div', { class: 'ride-caption', 'aria-hidden': 'true' }, [
    this.height,
    this.wind,
  ]);

  constructor(stage: HTMLElement) {
    this.caption.toggleAttribute(HIDDEN, true);
    stage.append(this.caption);
  }

  show(reading: RideReading | null): void {
    this.caption.toggleAttribute(HIDDEN, reading === null);
    if (!reading) return;
    const { heightM, windMs } = reading;
    setText(this.height, rideHeightText(heightM));
    setText(this.wind, heightM < WIND_BELOW_M ? rideWindText(windMs) : '');
  }

  dispose(): void {
    this.caption.remove();
  }
}
