import { onLanguageChanged, t } from '@core/i18n';
import { keepOutOverlays, watchKeepOut } from '@core/scene/keepOut';
import type { Rect } from '@core/scene/labelLayout';
import { Listeners } from '@core/scene/listeners';
import { CLOSE_UP } from '../theme';
import { dropBelow } from './cardPlace';

const CAPTION_KEY = 'stage.closeUp';
const NOT_LAID_OUT: Rect = { left: 0, right: 0, top: 0, bottom: 0 };

function sameRect(a: Rect, b: Rect): boolean {
  return a.left === b.left && a.right === b.right && a.top === b.top && a.bottom === b.bottom;
}

export class CloseUpCard {
  readonly canvas = document.createElement('canvas');
  private readonly layer = document.createElement('div');
  private readonly figure = document.createElement('figure');
  private readonly caption = document.createElement('figcaption');
  private readonly picture = document.createElement('div');
  private readonly changes = new Listeners<[]>();
  private readonly stopTranslating: () => void;
  private readonly stopWatching: () => void;
  private drop = 0;
  private place = NOT_LAID_OUT;
  private others: readonly Rect[] = [];
  private width = 0;
  private opacity = Number.NaN;

  constructor(viewport: HTMLElement) {
    this.layer.className = 'close-up-layer';
    this.figure.className = 'close-up';
    this.figure.style.setProperty('--close-up-ground', CLOSE_UP.ground);
    this.figure.style.setProperty('--close-up-frame', CLOSE_UP.frame);
    this.picture.className = 'close-up-picture';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.figure.append(this.caption, this.picture);
    this.layer.append(this.figure);
    viewport.append(this.layer);
    this.fade(0);
    this.translate();
    this.stopTranslating = onLanguageChanged(() => this.translate());
    this.stopWatching = watchKeepOut(
      viewport,
      [this.figure, ...keepOutOverlays(viewport)],
      ([card, ...overlays]) => {
        if (card) this.settle(card, overlays);
      },
    );
  }

  get area(): Rect {
    return this.place;
  }

  get overlays(): readonly Rect[] {
    return this.others;
  }

  get pictureWidth(): number {
    return this.width;
  }

  onResize(listener: () => void): () => void {
    return this.changes.add(listener);
  }

  fade(opacity: number): void {
    if (opacity === this.opacity) return;
    this.opacity = opacity;
    this.figure.style.opacity = String(opacity);
    this.show(opacity > 0);
  }

  dispose(): void {
    this.stopWatching();
    this.stopTranslating();
    this.changes.clear();
    this.layer.remove();
  }

  private show(visible: boolean): void {
    this.figure.style.visibility = visible ? 'visible' : 'hidden';
    if (!visible) this.canvas.remove();
    else if (!this.canvas.parentElement) this.picture.append(this.canvas);
  }

  private translate(): void {
    this.caption.textContent = t(CAPTION_KEY);
  }

  private settle(card: Rect, overlays: readonly Rect[]): void {
    const corner = { ...card, top: card.top - this.drop, bottom: card.bottom - this.drop };
    this.others = overlays;
    this.drop = dropBelow(corner, overlays);
    this.figure.style.marginTop = `${this.drop}px`;
    this.width = this.picture.clientWidth;
    const place = { ...corner, top: corner.top + this.drop, bottom: corner.bottom + this.drop };
    if (sameRect(place, this.place)) return;
    this.place = place;
    this.changes.notify();
  }
}
