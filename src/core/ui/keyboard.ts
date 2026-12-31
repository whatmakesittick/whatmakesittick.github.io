import type { Explainer, ExplainerStore, Playback } from '../explainer';
import { nextOption } from './choices';
import { pageKey } from './keys';
import { jumpablePhases, phaseShortcut } from './phases';

type KeyHandler<S extends Playback> = (state: S, event: KeyboardEvent) => void;
type KeyBindings<S extends Playback> = Record<string, KeyHandler<S>>;

function explainerBindings<S extends Playback>(explainer: Explainer<S>): KeyBindings<S> {
  const { dock, shortcuts = [] } = explainer;
  const bindings: KeyBindings<S> = {};
  const bind = (key: string | undefined, handler: KeyHandler<S>) => {
    if (key) bindings[key.toLowerCase()] = handler;
  };
  dock.toggles.forEach((toggle) => bind(toggle.shortcut, (state) => state.toggleView(toggle.view)));
  dock.choices.forEach((choice) =>
    bind(choice.shortcut, (state) => choice.apply(state, nextOption(choice, state))),
  );
  shortcuts
    .flatMap(({ keys }) => Object.entries(keys))
    .forEach(([key, handler]) => bind(key, handler));
  return bindings;
}

function keyBindings<S extends Playback>(explainer: Explainer<S>): KeyBindings<S> {
  const { nudge, speed } = explainer.timeline;
  const stepSize = (event: KeyboardEvent) => (event.shiftKey ? nudge.coarse : nudge.fine);
  return {
    ' ': (state) => state.togglePlaying(),
    arrowleft: (state, event) => state.step(-stepSize(event)),
    arrowright: (state, event) => state.step(stepSize(event)),
    arrowup: (state) => state.setSpeed(state.speed + speed.step),
    arrowdown: (state) => state.setSpeed(state.speed - speed.step),
    r: (state) => state.resetCamera(),
    ...explainerBindings(explainer),
  };
}

export type KeyboardHandler = (event: KeyboardEvent) => boolean;

export function createKeyHandler<S extends Playback>(
  store: ExplainerStore<S>,
  explainer: Explainer<S>,
): KeyboardHandler {
  const bindings = keyBindings(explainer);
  const phases = jumpablePhases(explainer.timeline);
  const phaseJump = (key: string): KeyHandler<S> | undefined => {
    const phase = phases().find((_, index) => phaseShortcut(index) === key);
    return phase && ((state) => state.jumpToPhase(phase.id));
  };
  return (event) => {
    const key = pageKey(event);
    if (key === undefined) return false;
    const handler = bindings[key] ?? phaseJump(key);
    if (!handler) return false;
    handler(store.getState(), event);
    event.preventDefault();
    return true;
  };
}

export function mountKeyboard<S extends Playback>(
  root: Document,
  store: ExplainerStore<S>,
  explainer: Explainer<S>,
): () => void {
  const onKeyDown = createKeyHandler(store, explainer);
  root.addEventListener('keydown', onKeyDown);
  return () => root.removeEventListener('keydown', onKeyDown);
}
