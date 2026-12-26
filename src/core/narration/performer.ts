import type { Explainer, ExplainerStore, Playback } from '../explainer';
import { REDUCED_MOTION_QUERY } from '../ui/motion';
import type { NarrationStep } from './script';

const PERFORMED_CLASS = 'is-performed';
const PRESS_MS = 900;
const DEFAULT_DRAG_SECONDS = 2;
const MILLISECONDS = 1000;
const WIDGET_SELECTOR = '.range-widget';

export type Announcement = () => string;

export interface PerformerHooks {
  announce(read: Announcement | undefined): void;
  pace(): number;
}

function easeInOut(share: number): number {
  return share < 0.5 ? 2 * share * share : 1 - (-2 * share + 2) ** 2 / 2;
}

function wait(seconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, seconds * MILLISECONDS);
    signal.addEventListener('abort', done);
  });
}

function isTimed(step: NarrationStep): boolean {
  return 'wait' in step || 'drag' in step;
}

function trimmed(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

export class Performer<S extends Playback> {
  private readonly root: Document;
  private readonly store: ExplainerStore<S>;
  private readonly explainer: Explainer<S>;
  private readonly hooks: PerformerHooks;

  constructor(
    root: Document,
    store: ExplainerStore<S>,
    explainer: Explainer<S>,
    hooks: PerformerHooks,
  ) {
    this.root = root;
    this.store = store;
    this.explainer = explainer;
    this.hooks = hooks;
  }

  async perform(
    steps: readonly NarrationStep[],
    signal: AbortSignal,
    repeat = false,
  ): Promise<void> {
    do {
      for (const step of steps) {
        if (signal.aborted) break;
        await this.run(step, signal);
      }
    } while (repeat && !signal.aborted && steps.some(isTimed));
    if (!signal.aborted) this.hooks.announce(undefined);
  }

  private run(step: NarrationStep, signal: AbortSignal): Promise<void> | void {
    const state = this.store.getState();
    if ('press' in step) return this.press(step.press, step.value);
    if ('choose' in step) return this.choose(step.choose, step.value);
    if ('drag' in step) return this.drag(step.drag, step.to, step.seconds, signal);
    if ('jump' in step) return state.jumpToPhase(step.jump);
    if ('play' in step) return state.play();
    if ('pause' in step) return state.pause();
    if ('reset' in step) return state.applyPreset(state.preset);
    return wait(step.wait / this.hooks.pace(), signal);
  }

  private flash(element: Element, read: Announcement): void {
    this.hooks.announce(read);
    element.classList.add(PERFORMED_CLASS);
    setTimeout(() => element.classList.remove(PERFORMED_CLASS), PRESS_MS);
  }

  private press(action: string, value: string): void {
    const button = this.root.querySelector<HTMLElement>(
      `[data-action="${action}"][data-value="${value}"]`,
    );
    if (!button) return;
    this.flash(button, () => trimmed(button.textContent));
    button.click();
  }

  private choose(id: string, value: string): void {
    const choice = this.explainer.dock.choices.find((candidate) => candidate.id === id);
    if (!choice) return;
    choice.apply(this.store.getState(), value);
    const button = this.root.querySelector(`[data-choice="${id}"] [data-value="${value}"]`);
    if (button) this.flash(button, () => trimmed(button.textContent));
  }

  private async drag(
    control: string,
    to: number,
    seconds = DEFAULT_DRAG_SECONDS,
    signal: AbortSignal,
  ): Promise<void> {
    const input = this.root.querySelector<HTMLInputElement>(
      `input[type="range"][data-control="${control}"]`,
    );
    if (!input) return;
    const widget = input.closest(WIDGET_SELECTOR) ?? input;
    const label = input.id ? this.root.querySelector(`label[for="${input.id}"]`) : null;
    const from = Number(input.value);
    const step = Number(input.step) || 1;
    const set = (share: number) => {
      const value = from + (to - from) * easeInOut(share);
      input.value = String(Math.round(value / step) * step);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    this.hooks.announce(() =>
      [trimmed(label?.textContent), input.getAttribute('aria-valuetext') ?? input.value]
        .filter(Boolean)
        .join(': '),
    );
    widget.classList.add(PERFORMED_CLASS);
    await this.animate(seconds / this.hooks.pace(), signal, set);
    widget.classList.remove(PERFORMED_CLASS);
  }

  private animate(
    seconds: number,
    signal: AbortSignal,
    frame: (share: number) => void,
  ): Promise<void> {
    const view = this.root.defaultView;
    if (
      !view ||
      seconds <= 0 ||
      this.root.hidden ||
      view.matchMedia(REDUCED_MOTION_QUERY).matches
    ) {
      frame(1);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const started = view.performance.now();
      const next = (now: number) => {
        if (signal.aborted) return resolve();
        const share = Math.min(1, (now - started) / (seconds * MILLISECONDS));
        frame(share);
        if (share < 1) view.requestAnimationFrame(next);
        else resolve();
      };
      view.requestAnimationFrame(next);
    });
  }
}
