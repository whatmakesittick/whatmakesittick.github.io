import './style.css';
import './scene/scene.css';
import type { Explainer, ExplainerStore, Playback } from './explainer';
import { initI18n, shippedLanguages } from './i18n';
import type { LocaleLoaders } from './i18n';
import { runPaced, yieldToMain } from './scene/pacing';
import { exposeDirector } from './scene/director';
import { createSceneHost } from './scene/shell';
import { activeScheme } from './theme';
import { mountActions } from './ui/actions';
import { mountSiteLinks } from './ui/siteLinks';
import { mountCardClips } from './ui/cardClips';
import { mountDock } from './ui/dock';
import { requireElement } from './ui/dom';
import { mountFooter } from './ui/footer';
import { mountKeyboard } from './ui/keyboard';
import { mountShellKeys } from './ui/keys';
import { mountLanguage } from './ui/language';
import { respectReducedMotion } from './ui/motion';
import { explainerShortcuts, modelShortcuts } from './ui/pageShortcuts';
import { mountReadouts } from './ui/readouts';
import { mountSafeArea } from './ui/safeArea';
import { mountSections } from './ui/sections';
import { mountShortcuts } from './ui/shortcuts';
import { mountStageExpansion } from './ui/stageExpansion';
import { stageShortcuts } from './ui/stageShortcuts';
import { mountThemeToggle } from './ui/themeToggle';
import { followSystemTextSize } from './ui/textSize';

const SITE_NAME_KEY = 'catalogue.title';
const SCENE_SELECTOR = '#scene';
const GAUGE_SELECTOR = '[data-gauge]';
const MORE_EXPLAINERS_SELECTOR = '.more-explainers';

async function mountScene<S extends Playback>(
  root: Document,
  store: ExplainerStore<S>,
  explainer: Explainer<S>,
): Promise<() => void> {
  const host = await runPaced(
    createSceneHost(
      requireElement(root, SCENE_SELECTOR),
      explainer.parts,
      activeScheme(),
      explainer.scene,
    ),
  );
  await yieldToMain();
  let unmount: () => void;
  try {
    unmount = await explainer.mountScene(host.shell, store);
  } catch (error) {
    host.dispose();
    throw error;
  }
  host.start(store);
  if (import.meta.env.DEV) exposeDirector(host.shell, store);
  return () => {
    unmount();
    host.dispose();
  };
}

export async function mountExplainer<S extends Playback>(
  explainer: Explainer<S>,
  locales: LocaleLoaders,
): Promise<() => void> {
  followSystemTextSize();
  await initI18n(locales);
  const languages = shippedLanguages(locales);
  const store = explainer.createStore();
  respectReducedMotion(store);
  mountDock(document, store, explainer);
  mountReadouts(document, store, explainer.readouts);
  const unmountGauge = explainer.mountGauge?.(requireElement(document, GAUGE_SELECTOR), store);
  mountThemeToggle(document);
  mountLanguage(document, languages);
  mountSiteLinks(document);
  mountCardClips(requireElement(document, MORE_EXPLAINERS_SELECTOR));
  mountFooter(document, SITE_NAME_KEY);
  explainer.mountUi?.(document, store);
  mountActions(document, store, explainer.actions);
  await yieldToMain();
  const stage = mountStageExpansion(document);
  const chapters = mountSections(document, store, Object.keys(explainer.presets), stage);
  const unmountKeys = [
    mountShellKeys(document, stageShortcuts(stage)),
    mountShortcuts(
      document,
      explainerShortcuts(document, chapters),
      modelShortcuts(explainer.timeline),
    ),
    mountKeyboard(document, store, explainer),
  ];
  mountSafeArea(document, explainer.scene?.gaugeSide);
  await yieldToMain();
  const unmountScene = await mountScene(document, store, explainer);
  return () => {
    unmountScene();
    unmountKeys.forEach((unmount) => unmount());
    stage.dispose();
    unmountGauge?.();
  };
}
