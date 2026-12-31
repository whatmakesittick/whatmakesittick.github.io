import '@core/style.css';
import './site.css';
import './hero.css';
import { entries, metaLoader } from 'virtual:explainer-catalogue';
import { LANGUAGES, initI18n } from '@core/i18n';
import { mountSiteLinks } from '@core/ui/siteLinks';
import { mountCardClips } from '@core/ui/cardClips';
import { requireElement } from '@core/ui/dom';
import { mountFooter } from '@core/ui/footer';
import { SEARCH_HASH, searchShortcut } from '@core/ui/pageShortcuts';
import { mountShortcuts } from '@core/ui/shortcuts';
import { followSystemTextSize } from '@core/ui/textSize';
import { mountLanguage } from '@core/ui/language';
import { IN_PLACE, mountThemeToggle } from '@core/ui/themeToggle';
import { CARD_SHORTCUTS } from './cardKeys';
import { CATALOGUE_SELECTOR, mountCards, searchInput } from './cards';
import { mountHeroLoop } from './heroLoop';
import { warmEngine } from './warmEngine';

const TITLE_KEY = 'catalogue.title';
const CATALOGUE_LANGUAGES = LANGUAGES.map((language) => language.code);

function focusSearch(): void {
  searchInput(document).focus();
}

function answerSearchLink(): void {
  const { hash, pathname, search } = window.location;
  if (hash !== SEARCH_HASH) return;
  window.history.replaceState(window.history.state, '', `${pathname}${search}`);
  focusSearch();
}

function mountCatalogue(): void {
  void mountCards(document, entries, metaLoader);
  mountCardClips(requireElement(document, CATALOGUE_SELECTOR));
  mountThemeToggle(document, IN_PLACE);
  mountLanguage(document, CATALOGUE_LANGUAGES);
  mountSiteLinks(document);
  mountFooter(document, TITLE_KEY);
  mountShortcuts(document, [searchShortcut(focusSearch), ...CARD_SHORTCUTS]);
}

followSystemTextSize();
await initI18n();
answerSearchLink();
mountCatalogue();
mountHeroLoop(document);
warmEngine(document);
