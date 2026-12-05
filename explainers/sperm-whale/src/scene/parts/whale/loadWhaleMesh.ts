import type { WhaleMeshSet } from './meshData';

export async function loadWhaleMesh(): Promise<WhaleMeshSet> {
  const [{ decodeWhaleMesh }, { whaleMeshData }] = await Promise.all([
    import('./meshData'),
    import('./whaleMesh.data'),
  ]);
  return decodeWhaleMesh(whaleMeshData);
}
