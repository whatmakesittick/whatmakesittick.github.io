import { pinScheme } from './pinScheme.ts';
import { preferredScheme } from './scheme.ts';

const { scheme, stored } = preferredScheme({
  storage: () => localStorage,
  matchMedia: (query) => matchMedia(query),
});
if (stored) pinScheme(document, scheme);
else document.documentElement.dataset.theme = scheme;
