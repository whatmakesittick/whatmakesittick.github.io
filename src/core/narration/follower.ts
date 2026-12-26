import { REDUCED_MOTION_QUERY } from '../ui/motion';

const USER_HOLD_MS = 4000;
const BAND_TOP = 0.12;
const BAND_BOTTOM = 0.68;
const REST = 0.3;
const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' ']);
const USER_EVENTS = ['wheel', 'touchmove'] as const;

export interface FollowOptions {
  force?: boolean;
  instant?: boolean;
}

export function scrollNeeded(
  rect: Pick<DOMRect, 'top' | 'bottom'>,
  covered: number,
  viewportHeight: number,
): number {
  const room = viewportHeight - covered;
  const top = covered + room * BAND_TOP;
  const bottom = covered + room * BAND_BOTTOM;
  if (rect.top >= top && rect.bottom <= bottom) return 0;
  return rect.top - (covered + room * REST);
}

export class Follower {
  private readonly view: Window;
  private readonly stage: HTMLElement;
  private lastUserScroll = Number.NEGATIVE_INFINITY;

  constructor(view: Window, stage: HTMLElement) {
    this.view = view;
    this.stage = stage;
    USER_EVENTS.forEach((type) => view.addEventListener(type, this.onUser, { passive: true }));
    view.addEventListener('keydown', this.onKey);
  }

  show(rect: DOMRect, { force = false, instant = false }: FollowOptions = {}): void {
    const { view } = this;
    if (!force && view.performance.now() - this.lastUserScroll < USER_HOLD_MS) return;
    const top = scrollNeeded(rect, this.covered(rect), view.innerHeight);
    if (Math.abs(top) < 1) return;
    const still = instant || view.matchMedia(REDUCED_MOTION_QUERY).matches;
    view.scrollBy({ top, behavior: still ? 'instant' : 'smooth' });
  }

  dispose(): void {
    USER_EVENTS.forEach((type) => this.view.removeEventListener(type, this.onUser));
    this.view.removeEventListener('keydown', this.onKey);
  }

  private covered(rect: DOMRect): number {
    const stage = this.stage.getBoundingClientRect();
    const beside = stage.height >= this.view.innerHeight;
    if (beside || rect.bottom <= stage.top) return 0;
    return Math.min(stage.height, Math.max(0, stage.bottom));
  }

  private readonly onUser = (): void => {
    this.lastUserScroll = this.view.performance.now();
  };

  private readonly onKey = (event: KeyboardEvent): void => {
    if (SCROLL_KEYS.has(event.key)) this.onUser();
  };
}
