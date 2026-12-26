import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { LanguageCode } from '../src/core/i18n/languages.ts';
import { trackFile } from '../src/core/narration/track.ts';
import type { NarrationTrack } from '../src/core/narration/track.ts';
import { PUBLIC_DIRECTORY, readJson } from './manifest.ts';

export type NarrationSeconds = Partial<Record<LanguageCode, number>>;

export function narrationSeconds(
  directory: string,
  locales: readonly LanguageCode[],
): NarrationSeconds {
  return Object.fromEntries(
    locales.flatMap((code) => {
      const file = join(directory, PUBLIC_DIRECTORY, trackFile(code));
      if (!existsSync(file)) return [];
      return [[code, Math.round((readJson(file) as NarrationTrack).seconds)]];
    }),
  );
}
