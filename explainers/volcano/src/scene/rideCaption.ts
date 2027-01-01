import { html, setText } from '@core/ui/dom';
import { altitudeText, depthText, frothText } from '../ui/format';
import type { RideReading } from './ride';

const HIDDEN = 'data-hidden';
const OUT_M = 5;

export class RideCaption {
  private readonly place = html('span', { class: 'ride-caption__place number' });
  private readonly state = html('span', { class: 'ride-caption__state' });
  private readonly caption = html('div', { class: 'ride-caption', 'aria-hidden': 'true' }, [
    this.place,
    this.state,
  ]);

  constructor(stage: HTMLElement) {
    this.caption.toggleAttribute(HIDDEN, true);
    stage.append(this.caption);
  }

  show(reading: RideReading | null): void {
    this.caption.toggleAttribute(HIDDEN, reading === null);
    if (!reading) return;
    const { depthM, heightM, froth } = reading;
    const isOut = heightM > OUT_M;
    setText(this.place, isOut ? altitudeText(heightM) : depthText(depthM));
    setText(this.state, isOut ? '' : frothText(froth));
  }

  dispose(): void {
    this.caption.remove();
  }
}
