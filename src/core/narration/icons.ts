import { svg } from '../ui/dom';

export const LISTEN_ICON =
  '<path d="M4 14.5V12a8 8 0 0 1 16 0v2.5" /><path d="M4 14.5h2.4a1 1 0 0 1 1 1v3.6a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2Z" /><path d="M20 14.5h-2.4a1 1 0 0 0-1 1v3.6a1 1 0 0 0 1 1h.4a2 2 0 0 0 2-2Z" />';
export const PLAY_ICON =
  '<path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.4-6.8a.8.8 0 0 0 0-1.4L9.2 4.5a.8.8 0 0 0-1.2.7Z" />';
export const PAUSE_ICON =
  '<rect x="6" y="5" width="4.2" height="14" rx="1.2" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.2" />';
export const PREVIOUS_ICON = '<path d="M6.5 5.5v13" /><path d="M18 6v12l-8.5-6Z" />';
export const NEXT_ICON = '<path d="M17.5 5.5v13" /><path d="M6 6v12l8.5-6Z" />';
export const CLOSE_ICON = '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />';
export const TOUCH_ICON =
  '<circle cx="12" cy="12" r="3.2" /><path d="M12 3.5v2.4M12 18.1v2.4M3.5 12h2.4M18.1 12h2.4" />';

export function icon(markup: string, name?: string): SVGSVGElement {
  const element = svg('svg', {
    class: name ? `icon ${name}` : 'icon',
    viewBox: '0 0 24 24',
    'aria-hidden': 'true',
  });
  element.innerHTML = markup;
  return element;
}
