import { requireElement } from '@core/ui/dom';
import type { PresetId } from '../ids';

export function chapterElement(root: ParentNode, preset: PresetId): HTMLElement {
  return requireElement(root, `.chapter[data-preset="${preset}"]`);
}
