import type { ExplainerStore } from '../explainer';
import { queryAll, requireElement } from './dom';
import { parseOption } from './parse';
import type { StageExpansion } from './stageExpansion';
import { debounce } from './throttle';

const DESKTOP_QUERY = '(min-width: 900px)';
const ACTIVE_CLASS = 'is-active';
const RESIZE_SETTLE_MS = 150;
const SCROLL_SETTLE_MS = 150;
const READING_BAND_PX = 1;

interface Chapter {
  element: HTMLElement;
  preset: string;
}

type ExpandableStage = Pick<StageExpansion, 'expanded' | 'onChange'>;

export interface ChapterSteps {
  next(): boolean;
  previous(): boolean;
}

export function chapterElement(root: ParentNode, preset: string): HTMLElement {
  return requireElement(root, `.chapter[data-preset="${preset}"]`);
}

function coveredHeight(stage: HTMLElement, isDesktop: boolean): number {
  return isDesktop ? 0 : stage.getBoundingClientRect().height;
}

function readingLineMargin(stage: HTMLElement, isDesktop: boolean): string {
  const viewportHeight = window.innerHeight;
  const covered = coveredHeight(stage, isDesktop);
  const line = covered + (viewportHeight - covered) / 2;
  const below = viewportHeight - line - READING_BAND_PX;
  return `${-Math.round(line)}px 0px ${-Math.round(below)}px 0px`;
}

function bringIntoView({ element }: Chapter, covered: number): void {
  const fits = element.offsetHeight <= window.innerHeight - covered;
  element.style.scrollMarginTop = `${covered}px`;
  element.scrollIntoView({ block: fits ? 'center' : 'start' });
  element.tabIndex = -1;
  element.focus({ preventScroll: true });
}

function markActive(chapters: Chapter[], active: Chapter): void {
  chapters.forEach((chapter) => chapter.element.classList.toggle(ACTIVE_CLASS, chapter === active));
}

export function mountSections(
  root: Document,
  store: ExplainerStore,
  presetIds: readonly string[],
  expansion: ExpandableStage,
): ChapterSteps {
  const stage = requireElement(root, '[data-stage]');
  const chapters: Chapter[] = queryAll(root, '[data-preset]').map((element) => ({
    element,
    preset: parseOption(element.dataset.preset, presetIds),
  }));
  const desktop = window.matchMedia(DESKTOP_QUERY);
  let observer: IntersectionObserver | undefined;
  let current = chapters.find((chapter) => chapter.preset === store.getState().preset);
  let target: Chapter | undefined;

  const activate = (chapter: Chapter) => {
    current = chapter;
    markActive(chapters, chapter);
    const state = store.getState();
    if (state.preset !== chapter.preset) state.applyPreset(chapter.preset);
  };

  const onIntersect = (entries: IntersectionObserverEntry[]) => {
    if (expansion.expanded) return;
    const crossing = entries.filter((entry) => entry.isIntersecting).at(-1);
    const chapter = chapters.find((candidate) => candidate.element === crossing?.target);
    if (chapter) activate(chapter);
  };

  const observe = () => {
    if (expansion.expanded) return;
    observer?.disconnect();
    observer = new IntersectionObserver(onIntersect, {
      rootMargin: readingLineMargin(stage, desktop.matches),
    });
    chapters.forEach((chapter) => observer?.observe(chapter.element));
  };

  const step = (distance: number): boolean => {
    const reached = target ?? (window.scrollY > 0 ? current : undefined);
    const chapter = chapters[chapters.findIndex((other) => other === reached) + distance];
    if (expansion.expanded || !chapter) return false;
    target = chapter;
    bringIntoView(chapter, coveredHeight(stage, desktop.matches));
    return true;
  };

  if (current) markActive(chapters, current);
  observe();
  desktop.addEventListener('change', observe);
  window.addEventListener('resize', debounce(observe, RESIZE_SETTLE_MS));
  window.addEventListener(
    'scroll',
    debounce(() => (target = undefined), SCROLL_SETTLE_MS),
    { passive: true },
  );
  expansion.onChange((expanded) => {
    if (!expanded) observe();
  });
  return { next: () => step(1), previous: () => step(-1) };
}
