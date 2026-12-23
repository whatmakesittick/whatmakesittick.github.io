export const ENGINE_CHUNKS_META = 'engine-chunks';

const SEPARATOR = ' ';

export function joinEngineChunks(hrefs: readonly string[]): string {
  return hrefs.join(SEPARATOR);
}

export function splitEngineChunks(content: string): string[] {
  return content.split(SEPARATOR).filter(Boolean);
}
