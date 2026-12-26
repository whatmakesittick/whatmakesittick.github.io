const BREAK_AFTER = /[,;:，、；：]\s*$/;
const SOFT_BREAK = /\s/;

export interface CaptionChunk {
  start: number;
  end: number;
}

function breakBefore(text: string, from: number, limit: number): number {
  const reach = Math.min(text.length, from + limit);
  if (reach === text.length) return reach;
  let soft = -1;
  for (let index = reach; index > from + limit / 2; index -= 1) {
    if (BREAK_AFTER.test(text.slice(from, index))) return index;
    if (soft < 0 && SOFT_BREAK.test(text[index - 1])) soft = index;
  }
  return soft > 0 ? soft : reach;
}

export function captionChunks(text: string, limit: number): CaptionChunk[] {
  const chunks: CaptionChunk[] = [];
  let start = 0;
  while (start < text.length) {
    const end = breakBefore(text, start, Math.max(1, limit));
    chunks.push({ start, end });
    start = end;
  }
  return chunks;
}

export function chunkAt(chunks: readonly CaptionChunk[], share: number, length: number): number {
  const position = Math.min(Math.max(share, 0), 1) * length;
  const index = chunks.findIndex(({ end }) => position < end);
  return index < 0 ? chunks.length - 1 : index;
}
