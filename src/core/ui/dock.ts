import type { Explainer, ExplainerStore, Playback, Timeline } from '../explainer';
import { t } from '../i18n';
import { translateDom } from '../i18n/dom';
import { requireElement } from './dom';
import { bindChoice, createChoice } from './choices';
import { disposeAll } from './disposers';
import type { Disposer } from './disposers';
import { jumpablePhases, phaseBands, phaseColumns } from './phases';
import { wrapPhaseButtons } from './phaseWrap';
import { bindPhaseButtons, bindPhaseStatus, bindScrubber, createPhaseButtons } from './scrubber';
import { bindSpeedSlider } from './speedSlider';
import { watch, watchLocalized } from './subscribe';
import { bindViewToggles, createViewToggles } from './viewToggles';

const PHASE_BANDS_PROPERTY = '--phase-bands';
const PHASE_COLUMNS_PROPERTY = '--phase-columns';
const PLAY_KEY = 'controls.play';
const PAUSE_KEY = 'controls.pause';

function bindPlayButton(button: HTMLButtonElement, store: ExplainerStore): Disposer {
  button.addEventListener('click', () => store.getState().togglePlaying());
  return watchLocalized(
    store,
    (state) => state.playing,
    (playing) => {
      const key = playing ? PAUSE_KEY : PLAY_KEY;
      button.dataset.playing = String(playing);
      button.dataset.i18nAttr = `aria-label:${key}`;
      button.setAttribute('aria-label', t(key));
    },
  );
}

function bindCameraReset(button: HTMLButtonElement, store: ExplainerStore): void {
  button.addEventListener('click', () => store.getState().resetCamera());
}

function bindDisclosure(dock: HTMLElement, button: HTMLButtonElement): void {
  button.addEventListener('click', () => {
    const expanded = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(expanded));
    dock.dataset.expanded = String(expanded);
  });
}

function mountPhases(
  dock: HTMLElement,
  scrubber: HTMLInputElement,
  store: ExplainerStore,
  timeline: Timeline,
): Disposer {
  const group = requireElement(dock, '[data-phase-buttons]');
  group.dataset.i18nAttr = `aria-label:${timeline.phasesLabelKey}`;
  let release: Disposer = () => undefined;
  const unwatch = watch(store, jumpablePhases(timeline), (phases) => {
    release();
    const { cycle } = timeline;
    const buttons = createPhaseButtons({ phases });
    group.replaceChildren(...buttons);
    translateDom(group);
    group.style.setProperty(PHASE_COLUMNS_PROPERTY, phaseColumns({ phases, cycle }));
    scrubber.style.setProperty(PHASE_BANDS_PROPERTY, phaseBands({ phases, cycle }));
    release = disposeAll([bindPhaseButtons(buttons, store, timeline), wrapPhaseButtons(dock)]);
  });
  return disposeAll([unwatch, () => release()]);
}

function mountPlayback<S extends Playback>(
  dock: HTMLElement,
  store: ExplainerStore<S>,
  explainer: Explainer<S>,
): Disposer {
  const { timeline } = explainer;
  const find = <T extends HTMLElement>(selector: string) => requireElement<T>(dock, selector);
  const scrubber = find<HTMLInputElement>('[data-control="scrubber"]');
  find('[data-scrubber-label]').dataset.i18n = timeline.labelKey;
  find('[data-speed-label]').dataset.i18n = timeline.speed.labelKey;

  return disposeAll([
    bindPlayButton(find<HTMLButtonElement>('[data-control="play"]'), store),
    bindScrubber(scrubber, store, timeline),
    mountPhases(dock, scrubber, store, timeline),
    bindPhaseStatus(find('[data-status="phase"]'), find('[data-status="name"]'), store, timeline),
    bindSpeedSlider(
      find<HTMLInputElement>('[data-control="speed"]'),
      find('[data-speed-value]'),
      store,
      timeline.speed,
    ),
  ]);
}

function mountExtras<S extends Playback>(
  dock: HTMLElement,
  store: ExplainerStore<S>,
  explainer: Explainer<S>,
): Disposer {
  const { choices, toggles } = explainer.dock;
  const disposers: Disposer[] = [];
  const groups = choices.map((choice) => {
    const group = createChoice(choice);
    disposers.push(bindChoice(group, store, choice));
    return group;
  });
  if (toggles.length > 0) {
    const group = createViewToggles(toggles);
    disposers.push(bindViewToggles(group, store, toggles));
    groups.push(group);
  }
  requireElement(dock, '[data-speed-field]').after(...groups);
  return disposeAll(disposers);
}

export function mountDock<S extends Playback>(
  root: ParentNode,
  store: ExplainerStore<S>,
  explainer: Explainer<S>,
): Disposer {
  const dock = requireElement(root, '[data-dock]');
  const unmountPlayback = mountPlayback(dock, store, explainer);
  const unmountExtras = mountExtras(dock, store, explainer);
  bindCameraReset(requireElement<HTMLButtonElement>(dock, '[data-control="reset-camera"]'), store);
  bindDisclosure(dock, requireElement<HTMLButtonElement>(dock, '[data-control="more"]'));
  dock.style.removeProperty('visibility');
  return disposeAll([unmountPlayback, unmountExtras]);
}
