import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n, setLanguage } from '@core/i18n';
import en from '../../locales/en.json';
import fr from '../../locales/fr.json';
import { CloseUpCard } from './closeUpCard';

const STAGE = { left: 40, top: 60 };
const INSET = 16;
const PICTURE_WIDTH = 148;

class ManualResizeObserver {
  static latest: ManualResizeObserver;
  private readonly callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    ManualResizeObserver.latest = this;
  }

  observe(): void {}

  disconnect(): void {}

  resize(): void {
    this.callback([], this as unknown as ResizeObserver);
  }
}

function place(element: Element, box: () => DOMRect): void {
  vi.spyOn(element, 'getBoundingClientRect').mockImplementation(box);
}

function onStage(left: number, top: number, width: number, height: number): DOMRect {
  return new DOMRect(STAGE.left + left, STAGE.top + top, width, height);
}

describe('the card', () => {
  let stage: HTMLElement;
  let card: CloseUpCard;

  beforeAll(() => initI18n({ en: () => Promise.resolve(en), fr: () => Promise.resolve(fr) }));

  beforeEach(() => vi.stubGlobal('ResizeObserver', ManualResizeObserver));

  afterEach(async () => {
    card.dispose();
    stage.remove();
    vi.unstubAllGlobals();
    await setLanguage('en');
  });

  function mount(html: string): void {
    document.body.insertAdjacentHTML('beforeend', html);
    stage = document.body.lastElementChild as HTMLElement;
    card = new CloseUpCard(find('.viewport'));
  }

  function find(selector: string): HTMLElement {
    const found = stage.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(selector);
    return found;
  }

  function layOut(width: number, height: number): void {
    const figure = find('figure');
    place(find('.viewport'), () => onStage(0, 0, 800, 600));
    place(figure, () => {
      const drop = Number.parseFloat(figure.style.marginTop || '0');
      return onStage(INSET, INSET + drop, width, height);
    });
    vi.spyOn(find('.close-up-picture'), 'clientWidth', 'get').mockReturnValue(PICTURE_WIDTH);
    ManualResizeObserver.latest.resize();
  }

  describe('on the page', () => {
    beforeEach(() => mount('<section data-stage><div class="viewport"></div></section>'));

    it('says what it shows in the language of the page', async () => {
      const caption = find('figcaption');
      expect(caption.textContent).toBe(en.stage.closeUp);
      await setLanguage('fr');
      expect(caption.textContent).toBe(fr.stage.closeUp);
      expect(card.canvas.getAttribute('aria-hidden')).toBe('true');
    });

    it('is out of sight and out of reach until it fades in', () => {
      const { style } = find('figure');
      expect(style.visibility).toBe('hidden');
      card.fade(0.4);
      expect(style).toMatchObject({ opacity: '0.4', visibility: 'visible' });
      card.fade(0);
      expect(style).toMatchObject({ opacity: '0', visibility: 'hidden' });
    });

    it('tells its place in the stage, and tells it again only when it changes', () => {
      const moved = vi.fn();
      card.onResize(moved);
      layOut(152, 174);
      expect(card.area).toEqual({ left: 16, top: 16, right: 168, bottom: 190 });
      expect(card.pictureWidth).toBe(PICTURE_WIDTH);
      ManualResizeObserver.latest.resize();
      expect(moved).toHaveBeenCalledOnce();
      layOut(200, 224);
      expect(card.area).toMatchObject({ right: 216, bottom: 240 });
      expect(card.overlays).toEqual([]);
      expect(moved).toHaveBeenCalledTimes(2);
    });

    it('leaves the scene the only canvas on the page while it is out of sight', () => {
      const canvases = () => [...stage.querySelectorAll('canvas')];
      expect(canvases()).toEqual([]);
      card.fade(0.4);
      card.fade(1);
      expect(canvases()).toEqual([card.canvas]);
      card.fade(0);
      expect(canvases()).toEqual([]);
    });

    it('leaves the stage as it found it', () => {
      card.fade(1);
      card.dispose();
      expect(find('.viewport').childElementCount).toBe(0);
    });
  });

  describe('in the page of a host', () => {
    beforeEach(() =>
      mount('<div data-stage><div class="viewport"></div><span data-gauge></span></div>'),
    );

    it('goes below a chip in its corner, and back up when the chip is gone', () => {
      const chip = vi.fn(() => onStage(12, 12, 130, 36));
      place(find('[data-gauge]'), chip);
      layOut(152, 174);
      expect(card.area).toMatchObject({ top: 56, bottom: 230 });
      ManualResizeObserver.latest.resize();
      expect(card.area).toMatchObject({ top: 56, bottom: 230 });
      chip.mockReturnValue(onStage(0, 0, 0, 0));
      ManualResizeObserver.latest.resize();
      expect(card.area).toMatchObject({ top: 16, bottom: 190 });
    });
  });
});
