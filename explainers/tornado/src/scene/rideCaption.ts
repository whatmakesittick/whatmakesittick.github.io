import { html, setText } from '@core/ui/dom';
import type { RideStageId } from '../ids';
import type { RideReading } from '../model/ride';
import { rideHeightText, rideWindText } from '../ui/format';

const HIDDEN = 'data-hidden';
const WINDY: ReadonlySet<RideStageId> = new Set(['grass', 'round', 'inside']);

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
    const { stage, heightM, windMs } = reading;
    setText(this.height, rideHeightText(heightM));
    setText(this.wind, WINDY.has(stage) ? rideWindText(windMs) : '');
  }

  dispose(): void {
    this.caption.remove();
  }
}
