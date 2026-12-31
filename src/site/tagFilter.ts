import { TAG_GROUPS, TAG_GROUP_IDS } from '../core/manifest.ts';
import type { TagGroup } from '../core/manifest.ts';
import type { CatalogueCard } from './catalogue.ts';

export type TagSelection = TagGroup | undefined;

export const TAG_QUERY_KEY = 'tag';

function holdsTag(group: TagGroup, value: string | null): boolean {
  return TAG_GROUPS[group].some((tag) => tag === value);
}

export function cardGroups({ manifest }: CatalogueCard): TagGroup[] {
  return TAG_GROUP_IDS.filter((group) => manifest.tags.some((tag) => holdsTag(group, tag)));
}

export function usedGroups(cards: readonly CatalogueCard[]): TagGroup[] {
  const used = new Set(cards.flatMap(cardGroups));
  return TAG_GROUP_IDS.filter((group) => used.has(group));
}

export function filterByGroup(
  cards: readonly CatalogueCard[],
  selection: TagSelection,
): CatalogueCard[] {
  if (selection === undefined) return [...cards];
  return cards.filter((card) => cardGroups(card).includes(selection));
}

export function toggleTag(selection: TagSelection, choice: TagSelection): TagSelection {
  return choice === selection ? undefined : choice;
}

export function readTagQuery(search: string, available: readonly TagGroup[]): TagSelection {
  const value = new URLSearchParams(search).get(TAG_QUERY_KEY);
  return available.find((group) => holdsTag(group, value));
}
