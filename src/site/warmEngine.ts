import { readerConnection, savesData } from '@core/connection';
import { ENGINE_CHUNKS_META, splitEngineChunks } from './engineChunks';
import { whenIdle } from './idle';

type LinkRel = 'prefetch' | 'modulepreload';

export function engineChunks(root: Document): string[] {
  const meta = root.querySelector<HTMLMetaElement>(`meta[name="${ENGINE_CHUNKS_META}"]`);
  return splitEngineChunks(meta?.content ?? '');
}

export function fetchEngine(root: Document, rel: LinkRel): void {
  for (const href of engineChunks(root)) {
    const link = root.createElement('link');
    link.rel = rel;
    link.as = 'script';
    link.crossOrigin = 'anonymous';
    link.href = href;
    root.head.append(link);
  }
}

function supportedRel(root: Document): LinkRel {
  return root.createElement('link').relList.supports('prefetch') ? 'prefetch' : 'modulepreload';
}

export function warmEngine(root: Document): void {
  if (savesData(readerConnection())) return;
  whenIdle(() => fetchEngine(root, supportedRel(root)));
}
