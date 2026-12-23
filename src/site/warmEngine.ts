import { ENGINE_CHUNKS_META, splitEngineChunks } from './engineChunks';

export interface ConnectionHints {
  saveData?: boolean;
  effectiveType?: string;
}

type LinkRel = 'prefetch' | 'modulepreload';

const SLOW_CONNECTIONS = ['slow-2g', '2g'];
const IDLE_FALLBACK_MS = 2000;

export function engineChunks(root: Document): string[] {
  const meta = root.querySelector<HTMLMetaElement>(`meta[name="${ENGINE_CHUNKS_META}"]`);
  return splitEngineChunks(meta?.content ?? '');
}

export function savesData(connection: ConnectionHints | undefined): boolean {
  return (
    connection?.saveData === true || SLOW_CONNECTIONS.includes(connection?.effectiveType ?? '')
  );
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

function whenIdle(task: () => void): void {
  const schedule = () =>
    typeof window.requestIdleCallback === 'function'
      ? window.requestIdleCallback(task)
      : window.setTimeout(task, IDLE_FALLBACK_MS);
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });
}

export function warmEngine(root: Document): void {
  const { connection } = navigator as Navigator & { connection?: ConnectionHints };
  if (savesData(connection)) return;
  whenIdle(() => fetchEngine(root, supportedRel(root)));
}
