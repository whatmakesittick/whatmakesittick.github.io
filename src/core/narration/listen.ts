import type { Explainer, ExplainerStore, Playback } from '../explainer';
import { currentLanguage, onLanguageChanged, t } from '../i18n';
import type { LocaleLoaders } from '../i18n';
import { html, queryAll, setPressed } from '../ui/dom';
import type { Sections } from '../ui/sections';
import type { StageExpansion } from '../ui/stageExpansion';
import { LISTEN_ICON, icon } from './icons';
import { NARRATION_LOCALES } from './locales';
import type { NarrationSession } from './narrator';
import type { NarrationOffer } from './script';
import { INTRO_CHAPTER } from './track';
import type { NarrationTrack } from './track';

const COMPACT_QUERY = '(max-width: 899px)';
const SECONDS_PER_MINUTE = 60;
const LISTEN_SELECTOR = '[data-listen]';
const ADDED_SELECTOR = '[data-listen], .listen-note';
const TAGLINE_SELECTOR = '.masthead .tagline';
const CHAPTER_SELECTOR = '.chapter[data-preset]';
const INDEX_SELECTOR = '.chapter-index';
const SILENT_SAMPLES = 53;
const SILENCE = `data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YaAAAACA${'gICA'.repeat(SILENT_SAMPLES)}`;

async function loadTrack(folder: string, language: string): Promise<NarrationTrack> {
  const response = await fetch(`${folder}${language}.json`);
  if (!response.ok) throw new Error(`No narration track for ${language}`);
  return (await response.json()) as NarrationTrack;
}

function listenButton(chapter: string, name: string, label: string): HTMLButtonElement {
  return html('button', { type: 'button', class: name, 'data-listen': chapter }, [
    icon(LISTEN_ICON),
    html('span', {}, [label]),
  ]);
}

export interface NarratedPage<S extends Playback> {
  root: Document;
  store: ExplainerStore<S>;
  explainer: Explainer<S>;
  stage: StageExpansion;
  sections: Sections;
}

export interface Listen {
  locales: LocaleLoaders;
  mount<S extends Playback>(page: NarratedPage<S>): () => void;
}

interface ListenOptions<S extends Playback> extends NarratedPage<S> {
  offer: NarrationOffer;
}

class Listening<S extends Playback> {
  private readonly options: ListenOptions<S>;
  private readonly root: Document;
  private readonly stage: StageExpansion;
  private readonly offer: NarrationOffer;
  private readonly stopWatchingLanguage: () => void;
  private audio: HTMLAudioElement | undefined;
  private session: NarrationSession | undefined;
  private loading = false;
  private expandedHere = false;

  constructor(options: ListenOptions<S>) {
    this.options = options;
    this.root = options.root;
    this.stage = options.stage;
    this.offer = options.offer;
    this.root.addEventListener('click', this.onClick);
    this.stopWatchingLanguage = onLanguageChanged(() => {
      this.session?.stop();
      this.render();
    });
    this.render();
  }

  dispose(): void {
    this.session?.stop();
    this.stopWatchingLanguage();
    this.root.removeEventListener('click', this.onClick);
    queryAll(this.root, ADDED_SELECTOR).forEach((element) => element.remove());
  }

  private render(): void {
    const { root } = this;
    queryAll(root, ADDED_SELECTOR).forEach((element) => element.remove());
    const seconds = this.offer.seconds[currentLanguage()];
    if (seconds === undefined) return;
    const minutes = Math.max(1, Math.round(seconds / SECONDS_PER_MINUTE));
    root
      .querySelector(TAGLINE_SELECTOR)
      ?.after(
        listenButton(INTRO_CHAPTER, 'listen', t('narration.listenFor', { minutes })),
        html('span', { class: 'listen-note' }, [t('narration.note')]),
      );
    for (const chapter of queryAll(root, CHAPTER_SELECTOR)) {
      chapter
        .querySelector(INDEX_SELECTOR)
        ?.append(
          listenButton(chapter.dataset.preset ?? '', 'listen-chapter', t('narration.listen')),
        );
    }
    this.showState();
  }

  private showState(): void {
    const active = this.session !== undefined;
    for (const button of queryAll(this.root, LISTEN_SELECTOR)) {
      button.toggleAttribute('aria-busy', this.loading);
      if (button.dataset.listen === INTRO_CHAPTER) setPressed(button, active);
    }
  }

  private unlockedAudio(): HTMLAudioElement {
    const audio = this.audio ?? new Audio();
    this.audio = audio;
    audio.preload = 'auto';
    audio.src = SILENCE;
    audio.play().catch(() => undefined);
    return audio;
  }

  private expandOnSmallScreens(): void {
    const view = this.root.defaultView;
    if (!view?.matchMedia(COMPACT_QUERY).matches || this.stage.expanded) return;
    this.stage.toggle();
    this.expandedHere = true;
  }

  private end(): void {
    this.session = undefined;
    if (this.expandedHere && this.stage.expanded) this.stage.collapse();
    this.expandedHere = false;
    this.showState();
  }

  private async start(chapter: string): Promise<void> {
    const { offer } = this;
    const language = currentLanguage();
    const audio = this.unlockedAudio();
    this.expandOnSmallScreens();
    this.loading = true;
    this.showState();
    try {
      const [{ startNarration }, track] = await Promise.all([
        import('./narrator'),
        loadTrack(offer.folder, language),
      ]);
      this.loading = false;
      if (language !== currentLanguage()) return this.end();
      this.session = startNarration({
        ...this.options,
        audio,
        track,
        folder: offer.folder,
        from: chapter,
        onEnd: () => this.end(),
      });
      this.showState();
    } catch {
      this.loading = false;
      this.end();
    }
  }

  private readonly onClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    const chapter = target?.closest<HTMLElement>(LISTEN_SELECTOR)?.dataset.listen;
    if (chapter === undefined || this.loading) return;
    if (!this.session) void this.start(chapter);
    else if (chapter === INTRO_CHAPTER) this.session.stop();
    else this.session.goTo(chapter);
  };
}

export function offerNarration(offer: NarrationOffer): Listen {
  return {
    locales: NARRATION_LOCALES,
    mount(page) {
      const listening = new Listening({ ...page, offer });
      return () => listening.dispose();
    },
  };
}
