import type { Explainer, ExplainerStore, Playback } from '../explainer';
import { t } from '../i18n';
import { requireElement } from '../ui/dom';
import type { Sections } from '../ui/sections';
import type { StageExpansion } from '../ui/stageExpansion';
import { NarrationBar } from './bar';
import { captionChunks, chunkAt } from './captions';
import type { CaptionChunk } from './captions';
import { firstCueFrom, timedCues } from './cues';
import type { TimedCue } from './cues';
import { Follower } from './follower';
import type { FollowOptions } from './follower';
import { SentenceMarker } from './marker';
import { Performer } from './performer';
import { positionOf, rangeOf } from './ranges';
import { INTRO_CHAPTER, NARRATED_BLOCKS, digest, sentenceAt, sentencesOf } from './track';
import type { NarratedChapter, NarrationTrack, Sentence } from './track';

const NARRATING_ATTRIBUTE = 'data-narrating';
const DOCK_SELECTOR = '[data-dock]';
const STAGE_SELECTOR = '[data-stage]';
const HEADING_SELECTOR = '.masthead h1';
const COVER_SELECTOR = 'meta[property="og:image"]';
const INTERACTIVE = 'a, button, input, select, label, summary';
const COMPACT_QUERY = '(max-width: 899px)';
const CAPTION_LIMIT = { compact: 62, wide: 96 } as const;
const RATES = [1, 1.25, 1.5, 0.85] as const;
const RATE_STORAGE_KEY = 'wmit-voice-speed';
const SITE_NAME_KEY = 'catalogue.title';
const RESTART_AFTER_SECONDS = 3;
const NONE = -2;
const INDEX_WIDTH = 2;

interface Passage {
  chapter: NarratedChapter;
  offset: number;
  sentences: Sentence[];
  elements: (HTMLElement | null)[];
  texts: string[];
  fresh: boolean[];
  cues: TimedCue[];
}

interface Place {
  passage: number;
  block: number;
}

export interface NarrationOptions<S extends Playback> {
  root: Document;
  store: ExplainerStore<S>;
  explainer: Explainer<S>;
  stage: StageExpansion;
  sections: Sections;
  audio: HTMLAudioElement;
  track: NarrationTrack;
  folder: string;
  from: string;
  onEnd(): void;
}

export interface NarrationSession {
  goTo(chapter: string): void;
  stop(): void;
}

function blockElement(root: Document, key: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(
    `.masthead [data-i18n="${key}"], .chapter [data-i18n="${key}"], .chapter [data-i18n-html="${key}"]`,
  );
}

function storedRate(view: Window): number {
  try {
    const stored = Number(view.localStorage.getItem(RATE_STORAGE_KEY));
    return RATES.find((rate) => rate === stored) ?? RATES[0];
  } catch {
    return RATES[0];
  }
}

function storeRate(view: Window, rate: number): void {
  try {
    view.localStorage.setItem(RATE_STORAGE_KEY, String(rate));
  } catch {
    return;
  }
}

function caretOffset(root: Document, element: Element, x: number, y: number): number | undefined {
  const position = root.caretPositionFromPoint?.(x, y);
  if (position) return positionOf(element, position.offsetNode, position.offset);
  const range = root.caretRangeFromPoint?.(x, y);
  return range ? positionOf(element, range.startContainer, range.startOffset) : undefined;
}

class Narrator<S extends Playback> implements NarrationSession {
  private readonly options: NarrationOptions<S>;
  private readonly view: Window;
  private readonly bar: NarrationBar;
  private readonly marker = new SentenceMarker();
  private readonly follower: Follower;
  private readonly performer: Performer<S>;
  private readonly passages: Passage[];
  private readonly places = new Map<Element, Place>();
  private readonly stopWatchingStage: () => void;
  private index = 0;
  private sentence = NONE;
  private chunks: readonly CaptionChunk[] = [];
  private chunk = NONE;
  private nextCue = 0;
  private startAt = 0;
  private playing = true;
  private modelWasPlaying = false;
  private stopped = false;
  private follow: FollowOptions = { force: true };
  private rate: number;
  private frame = 0;
  private run = new AbortController();
  private lastCue: TimedCue | undefined;

  constructor(options: NarrationOptions<S>) {
    const { root, store, explainer, stage, audio, track } = options;
    this.options = options;
    this.view = root.defaultView ?? window;
    this.rate = storedRate(this.view);
    this.passages = this.readPassages();
    this.follower = new Follower(this.view, requireElement(root, STAGE_SELECTOR));
    this.performer = new Performer(root, store, explainer, {
      announce: (read) => this.bar.announce(read),
      pace: () => this.rate,
    });
    this.bar = new NarrationBar({
      toggle: this.toggle,
      previous: this.previous,
      next: this.next,
      speed: this.changeRate,
      close: () => this.stop(),
      seek: this.seekShare,
    });
    this.bar.setChapters(this.passages.slice(1).map(({ offset }) => offset / track.seconds));
    this.bar.setRate(this.rate);
    this.bar.setPlaying(true);
    requireElement(root, DOCK_SELECTOR).prepend(this.bar.element);
    root.documentElement.setAttribute(NARRATING_ATTRIBUTE, '');
    root.addEventListener('click', this.onClick);
    audio.addEventListener('ended', this.onEnded);
    audio.addEventListener('loadedmetadata', this.onMetadata);
    this.stopWatchingStage = stage.onChange(this.onStageChange);
    options.sections.follow(false);
    this.controlFromSystem();
    this.open(Math.max(0, this.passageOf(options.from)));
    this.frame = this.view.requestAnimationFrame(this.onFrame);
  }

  goTo(chapter: string): void {
    const index = this.passageOf(chapter);
    if (index < 0) return;
    this.wake();
    this.open(index);
  }

  stop(): void {
    if (this.stopped) return;
    const { options } = this;
    const { root, audio, onEnd } = options;
    this.stopped = true;
    this.interrupt();
    this.view.cancelAnimationFrame(this.frame);
    audio.pause();
    audio.removeEventListener('ended', this.onEnded);
    audio.removeEventListener('loadedmetadata', this.onMetadata);
    root.removeEventListener('click', this.onClick);
    root.documentElement.removeAttribute(NARRATING_ATTRIBUTE);
    this.stopWatchingStage();
    options.sections.follow(true);
    this.releaseSystem();
    this.marker.clear();
    this.follower.dispose();
    this.bar.dispose();
    onEnd();
  }

  private get passage(): Passage {
    return this.passages[this.index];
  }

  private readPassages(): Passage[] {
    const { root, track, explainer } = this.options;
    const cues = explainer.narration?.cues ?? [];
    let offset = 0;
    return track.chapters.map((chapter, passage) => {
      const elements = chapter.blocks.map((block) => blockElement(root, block.key));
      const texts = elements.map((element) => element?.textContent ?? '');
      elements.forEach((element, block) => {
        if (element) this.places.set(element, { passage, block });
      });
      const entry: Passage = {
        chapter,
        offset,
        sentences: sentencesOf(chapter),
        elements,
        texts,
        fresh: chapter.blocks.map((block, index) => digest(texts[index]) === block.digest),
        cues: timedCues(chapter, texts, cues, (key) => t(key)),
      };
      offset += chapter.seconds;
      return entry;
    });
  }

  private passageOf(chapter: string): number {
    return this.passages.findIndex((passage) => passage.chapter.id === chapter);
  }

  private open(index: number, seconds = 0): void {
    const { audio, folder } = this.options;
    this.interrupt();
    this.index = index;
    this.startAt = seconds;
    this.showChapter(seconds === 0);
    this.resumeAt(seconds);
    audio.defaultPlaybackRate = this.rate;
    audio.src = folder + this.passage.chapter.audio;
    audio.playbackRate = this.rate;
    this.showPlace();
    if (this.playing) this.play();
  }

  private seek(seconds: number): void {
    this.interrupt();
    this.options.audio.currentTime = seconds;
    this.resumeAt(seconds);
    if (this.playing) this.play();
  }

  private jump(index: number, seconds: number): void {
    if (index === this.index) this.seek(seconds);
    else this.open(index, seconds);
  }

  private showChapter(fromItsStart: boolean): void {
    const { store, sections } = this.options;
    const { id } = this.passage.chapter;
    if (id === INTRO_CHAPTER) return;
    const state = store.getState();
    if (fromItsStart || state.preset !== id) state.applyPreset(id);
    sections.mark(id);
  }

  private resumeAt(seconds: number): void {
    const { cues } = this.passage;
    this.sentence = NONE;
    this.follow = { force: true };
    this.nextCue = firstCueFrom(cues, seconds);
    const ambient = cues[this.nextCue - 1];
    this.lastCue = ambient?.repeat ? ambient : undefined;
    if (this.playing && this.lastCue) this.perform(this.lastCue);
  }

  private wake(): void {
    if (this.playing) return;
    this.playing = true;
    this.bar.setPlaying(true);
    this.options.sections.follow(false);
  }

  private play(): void {
    this.options.audio.play().catch((error: unknown) => {
      if (!(error instanceof DOMException) || error.name !== 'NotAllowedError') return;
      this.playing = false;
      this.bar.setPlaying(false);
    });
  }

  private interrupt(): void {
    this.run.abort();
    this.run = new AbortController();
    this.lastCue = undefined;
    this.bar.announce(undefined);
  }

  private showPlace(): void {
    const { root } = this.options;
    const { chapter, elements } = this.passage;
    const intro = chapter.id === INTRO_CHAPTER;
    const title = (elements[0]?.textContent ?? '').trim();
    this.bar.setPlace(intro ? '' : String(this.index).padStart(INDEX_WIDTH, '0'), title);
    if (!('mediaSession' in this.view.navigator)) return;
    const cover = root.querySelector<HTMLMetaElement>(COVER_SELECTOR)?.content;
    this.view.navigator.mediaSession.metadata = new MediaMetadata({
      title,
      album: (root.querySelector(HEADING_SELECTOR)?.textContent ?? '').trim(),
      artist: t(SITE_NAME_KEY),
      artwork: cover ? [{ src: cover }] : [],
    });
  }

  private controlFromSystem(): void {
    if (!('mediaSession' in this.view.navigator)) return;
    const session = this.view.navigator.mediaSession;
    session.setActionHandler('play', () => this.setPlaying(true));
    session.setActionHandler('pause', () => this.setPlaying(false));
    session.setActionHandler('previoustrack', this.previous);
    session.setActionHandler('nexttrack', this.next);
  }

  private releaseSystem(): void {
    if (!('mediaSession' in this.view.navigator)) return;
    const session = this.view.navigator.mediaSession;
    (['play', 'pause', 'previoustrack', 'nexttrack'] as const).forEach((action) =>
      session.setActionHandler(action, null),
    );
    session.metadata = null;
  }

  private setPlaying(playing: boolean): void {
    if (playing === this.playing) return;
    const { store, sections, audio } = this.options;
    const state = store.getState();
    this.playing = playing;
    this.bar.setPlaying(playing);
    sections.follow(!playing);
    if (!playing) {
      const { lastCue } = this;
      this.modelWasPlaying = state.playing;
      this.interrupt();
      this.lastCue = lastCue;
      state.pause();
      audio.pause();
      return;
    }
    this.showChapter(false);
    if (this.modelWasPlaying) state.play();
    if (this.lastCue?.repeat) this.perform(this.lastCue);
    this.follow = { force: true };
    this.sentence = NONE;
    this.play();
  }

  private readonly toggle = (): void => this.setPlaying(!this.playing);

  private readonly previous = (): void => {
    const restart = this.options.audio.currentTime > RESTART_AFTER_SECONDS || this.index === 0;
    this.open(restart ? this.index : this.index - 1);
  };

  private readonly next = (): void => {
    if (this.index + 1 < this.passages.length) this.open(this.index + 1);
    else this.stop();
  };

  private readonly changeRate = (): void => {
    const { audio } = this.options;
    this.rate = RATES[(RATES.indexOf(this.rate as (typeof RATES)[number]) + 1) % RATES.length];
    audio.defaultPlaybackRate = this.rate;
    audio.playbackRate = this.rate;
    this.bar.setRate(this.rate);
    storeRate(this.view, this.rate);
  };

  private readonly seekShare = (share: number): void => {
    const seconds = share * this.options.track.seconds;
    const index = this.passages.findLastIndex((passage) => passage.offset <= seconds);
    const { sentences, offset } = this.passages[index];
    const sentence = sentences[Math.max(0, sentenceAt(sentences, seconds - offset))];
    this.jump(index, sentence?.from ?? 0);
  };

  private readonly onMetadata = (): void => {
    const { audio } = this.options;
    if (this.startAt > 0) audio.currentTime = this.startAt;
    this.startAt = 0;
  };

  private readonly onEnded = (): void => this.next();

  private readonly onStageChange = (expanded: boolean): void => {
    if (expanded) return;
    this.follow = { force: true, instant: true };
    this.showSentence(this.sentence);
  };

  private readonly onClick = (event: MouseEvent): void => {
    const { root } = this.options;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest(INTERACTIVE)) return;
    if (root.getSelection()?.isCollapsed === false) return;
    const element = target.closest(NARRATED_BLOCKS);
    const place = element && this.places.get(element);
    if (!element || !place) return;
    const { sentences, fresh } = this.passages[place.passage];
    const inBlock = sentences.filter((sentence) => sentence.block === place.block);
    const offset = fresh[place.block]
      ? caretOffset(root, element, event.clientX, event.clientY)
      : undefined;
    const sentence =
      inBlock.find(({ start, end }) => offset !== undefined && offset >= start && offset < end) ??
      inBlock[0];
    if (!sentence) return;
    this.wake();
    this.jump(place.passage, sentence.from);
  };

  private readonly onFrame = (): void => {
    this.frame = this.view.requestAnimationFrame(this.onFrame);
    const { audio, track } = this.options;
    const now = audio.readyState === 0 ? this.startAt : audio.currentTime;
    const at = sentenceAt(this.passage.sentences, now);
    if (at !== this.sentence) this.showSentence(at);
    this.showCaption(now);
    this.bar.setProgress((this.passage.offset + now) / track.seconds);
    this.bar.refresh();
    if (!audio.paused && !audio.seeking) this.fireCues(now);
  };

  private showSentence(at: number): void {
    const { sentences, elements, texts, fresh } = this.passage;
    const sentence = sentences[at];
    this.sentence = at;
    this.chunk = NONE;
    if (!sentence) {
      this.chunks = [];
      this.marker.clear();
      this.bar.setCaption('');
      return;
    }
    const element = elements[sentence.block] ?? undefined;
    const exact = element && fresh[sentence.block];
    const range = exact ? rangeOf(element, sentence.start, sentence.end) : undefined;
    const compact = this.view.matchMedia(COMPACT_QUERY).matches;
    const limit = compact ? CAPTION_LIMIT.compact : CAPTION_LIMIT.wide;
    this.chunks = exact ? captionChunks(this.sentenceText(sentence, texts), limit) : [];
    this.marker.show(element, range);
    if (this.options.stage.expanded) return;
    const rect = (range ?? element)?.getBoundingClientRect();
    if (rect) this.follower.show(rect, this.follow);
    this.follow = {};
  }

  private sentenceText(sentence: Sentence, texts: readonly string[]): string {
    return texts[sentence.block].slice(sentence.start, sentence.end);
  }

  private showCaption(now: number): void {
    const { sentences, texts } = this.passage;
    const sentence = sentences[this.sentence];
    if (!sentence || this.chunks.length === 0) return;
    const text = this.sentenceText(sentence, texts);
    const share = (now - sentence.from) / Math.max(sentence.to - sentence.from, Number.EPSILON);
    const chunk = chunkAt(this.chunks, share, text.length);
    if (chunk === this.chunk) return;
    this.chunk = chunk;
    const { start, end } = this.chunks[chunk];
    this.bar.setCaption(text.slice(start, end).trim());
  }

  private fireCues(now: number): void {
    const { cues, chapter } = this.passage;
    const shown = this.options.store.getState().preset === chapter.id;
    while (this.nextCue < cues.length && cues[this.nextCue].time <= now) {
      const cue = cues[this.nextCue];
      this.nextCue += 1;
      if (!shown) continue;
      this.perform(cue);
      if (cue.hold) return;
    }
  }

  private perform(cue: TimedCue): void {
    this.run.abort();
    this.run = new AbortController();
    this.lastCue = cue;
    const { signal } = this.run;
    if (cue.hold) this.options.audio.pause();
    void this.performer.perform(cue.steps, signal, cue.repeat).then(() => {
      if (!cue.hold || signal.aborted) return;
      if (this.playing) this.play();
    });
  }
}

export function startNarration<S extends Playback>(options: NarrationOptions<S>): NarrationSession {
  return new Narrator(options);
}
