import type { Explainer, ExplainerStore, Playback, Timeline } from '../explainer';
import { pageKey } from './keys';
import { jumpablePhases, phaseShortcut } from './phases';

type KeyHandler<S extends Playback> = (state: S, event: KeyboardEvent) => void;
type KeyBindings<S extends Playback> = Record<string, KeyHandler<S>>;

function keyBindings<S extends Playback>({ nudge, speed }: Timeline): KeyBindings<S> {
  const stepSize = (event: KeyboardEvent) => (event.shiftKey ? nudge.coarse : nudge.fine);
  return {
    ' ': (state) => state.togglePlaying(),
    arrowleft: (state, event) => state.step(-stepSize(event)),
    arrowright: (state, event) => state.step(stepSize(event)),
    arrowup: (state) => state.setSpeed(state.speed + speed.step),
    arrowdown: (state) => state.setSpeed(state.speed - speed.step),
    r: (state) => state.resetCamera(),
    l: (state) => state.toggleView('labels'),
  };
}

export type KeyboardHandler = (event: KeyboardEvent) => boolean;

export function createKeyHandler<S extends Playback>(
  store: ExplainerStore<S>,
  explainer: Explainer<S>,
): KeyboardHandler {
  const bindings = keyBindings<S>(explainer.timeline);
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
