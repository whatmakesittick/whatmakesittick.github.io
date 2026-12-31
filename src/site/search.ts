export const SEARCH_QUERY_KEY = 'q';

const COMBINING_MARKS = /\p{M}/gu;
const SPACES = /\s+/;

export interface SearchText {
  name: string;
  details: string;
}

function normalized(text: string): string {
  return text.normalize('NFKD').replace(COMBINING_MARKS, '').toLowerCase();
}

export function searchTerms(query: string): string[] {
  return normalized(query).split(SPACES).filter(Boolean);
}

export function searchItems<T>(
  items: readonly T[],
  query: string,
  textOf: (item: T) => SearchText,
): T[] {
  const terms = searchTerms(query);
  if (terms.length === 0) return [...items];
  const named: T[] = [];
  const mentioned: T[] = [];
  for (const item of items) {
    const { name, details } = textOf(item);
    const inName = normalized(name);
    const inAll = `${inName} ${normalized(details)}`;
    if (terms.every((term) => inName.includes(term))) named.push(item);
    else if (terms.every((term) => inAll.includes(term))) mentioned.push(item);
  }
  return [...named, ...mentioned];
}

export function readSearchQuery(search: string): string {
  return new URLSearchParams(search).get(SEARCH_QUERY_KEY)?.trim() ?? '';
}
