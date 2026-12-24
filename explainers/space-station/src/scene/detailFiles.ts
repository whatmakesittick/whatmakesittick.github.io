import type { DetailBuilder, DetailId } from './parts/detail';

export const DETAIL_FILES: Readonly<Record<DetailId, () => Promise<DetailBuilder>>> = {
  inside: async () => (await import('./parts/inside')).buildInside,
  site: async () => (await import('./parts/site')).buildSite,
};
