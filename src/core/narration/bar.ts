import { t } from '../i18n';
import { html, setAttributes, setText } from '../ui/dom';
import {
  CLOSE_ICON,
  LISTEN_ICON,
  NEXT_ICON,
  PAUSE_ICON,
  PLAY_ICON,
  PREVIOUS_ICON,
  TOUCH_ICON,
  icon,
} from './icons';
import type { Announcement } from './performer';

const SHARE_PROPERTY = '--share';
const ACTION_LINGER_MS = 1600;

export interface BarHandlers {
  toggle(): void;
  previous(): void;
  next(): void;
  speed(): void;
  close(): void;
  seek(share: number): void;
}

function button(name: string, labelKey: string, children: Node[], handler: () => void) {
  const element = html(
    'button',
    { type: 'button', class: `narration-${name}`, 'aria-label': t(labelKey), title: t(labelKey) },
    children,
  );
  element.addEventListener('click', handler);
  return element;
}

function formatRate(rate: number): string {
  return `${rate}×`;
}

export class NarrationBar {
  readonly element: HTMLElement;
  private readonly progress = html('div', { class: 'narration-progress', 'aria-hidden': 'true' });
  private readonly marks = html('div', { class: 'narration-marks' });
  private readonly caption = html('p', { class: 'narration-caption', 'aria-hidden': 'true' });
  private readonly index = html('span', { class: 'number narration-index' });
  private readonly title = html('span', { class: 'narration-title' });
  private readonly actionText = html('span');
  private readonly action = html('p', { class: 'narration-action', hidden: true }, [
    icon(TOUCH_ICON),
    this.actionText,
  ]);
  private readonly toggle: HTMLButtonElement;
  private readonly rate: HTMLButtonElement;
  private read: Announcement | undefined;
  private lingering: number | undefined;

  constructor(handlers: BarHandlers) {
    this.toggle = button(
      'toggle',
      'narration.pause',
      [icon(PLAY_ICON, 'icon-play'), icon(PAUSE_ICON, 'icon-pause')],
      handlers.toggle,
    );
    this.rate = button('speed', 'narration.speed', [], handlers.speed);
    this.rate.classList.add('number');
    this.progress.append(this.marks);
    this.progress.addEventListener('click', (event) => {
      const { left, width } = this.progress.getBoundingClientRect();
      if (width > 0) handlers.seek(Math.min(1, Math.max(0, (event.clientX - left) / width)));
    });
    this.element = html(
      'div',
      { class: 'narration', role: 'group', 'aria-label': t('narration.label') },
      [
        this.progress,
        this.caption,
        html('div', { class: 'narration-row' }, [
          button('step', 'narration.previous', [icon(PREVIOUS_ICON)], handlers.previous),
          this.toggle,
          button('step', 'narration.next', [icon(NEXT_ICON)], handlers.next),
          html('p', { class: 'narration-place' }, [icon(LISTEN_ICON), this.index, this.title]),
          this.action,
          this.rate,
          button('close', 'narration.stop', [icon(CLOSE_ICON)], handlers.close),
        ]),
      ],
    );
  }

  setChapters(starts: readonly number[]): void {
    this.marks.replaceChildren(
      ...starts.map((share) => {
        const mark = html('span');
        mark.style.setProperty(SHARE_PROPERTY, String(share));
        return mark;
      }),
    );
  }

  setPlaying(playing: boolean): void {
    const label = t(playing ? 'narration.pause' : 'narration.resume');
    this.element.dataset.playing = String(playing);
    setAttributes(this.toggle, { 'aria-label': label, title: label });
  }

  setPlace(index: string, title: string): void {
    setText(this.index, index);
    setText(this.title, title);
  }

  setCaption(text: string): void {
    setText(this.caption, text);
  }

  setProgress(share: number): void {
    this.progress.style.setProperty(SHARE_PROPERTY, share.toFixed(4));
  }

  setRate(rate: number): void {
    setText(this.rate, formatRate(rate));
  }

  announce(read: Announcement | undefined): void {
    window.clearTimeout(this.lingering);
    if (read) {
      this.read = read;
      this.action.hidden = false;
      this.refresh();
      return;
    }
    this.lingering = window.setTimeout(() => {
      this.read = undefined;
      this.action.hidden = true;
    }, ACTION_LINGER_MS);
  }

  refresh(): void {
    if (this.read) setText(this.actionText, this.read());
  }

  dispose(): void {
    window.clearTimeout(this.lingering);
    this.element.remove();
  }
}
