import type { WhaleMeshSet } from '../whale/meshData';

const INDEX_BYTES = 2;
const CORNERS = 3;

export async function loadAnatomyMesh(): Promise<WhaleMeshSet> {
  const [{ decodeWhaleMesh }, { anatomyMeshData }, { MeshoptDecoder }] = await Promise.all([
    import('../whale/meshData'),
    import('./anatomyMesh.data'),
    import('meshoptimizer/decoder'),
  ]);
  await MeshoptDecoder.ready;
  return decodeWhaleMesh(anatomyMeshData, (bytes, count) => {
    const out = new Uint16Array(count * CORNERS);
    MeshoptDecoder.decodeIndexBuffer(
      new Uint8Array(out.buffer),
      count * CORNERS,
      INDEX_BYTES,
      bytes,
    );
    return out;
  });
}
