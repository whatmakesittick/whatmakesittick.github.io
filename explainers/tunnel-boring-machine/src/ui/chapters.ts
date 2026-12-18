import { requireElement } from '@core/ui/dom';
import type { ChapterId } from '../ids';

export function chapterElement(root: ParentNode, chapter: ChapterId): HTMLElement {
  return requireElement(root, `.chapter[data-preset="${chapter}"]`);
}
