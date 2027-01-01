import { Mesh, ShaderMaterial } from 'three';
import type { IUniform } from 'three';
import { smoothstep } from '@core/math';
import { coveringTriangle } from '@core/scene/geometry/fullscreen';
import { LAYERS } from '../constants';
import { DROPLET_FRAGMENT, DROPLET_VERTEX } from '../shaders/dropletShader';

const WETS = { from: 5.95, full: 6.35 } as const;
const DRIES = { from: 6.8, dry: 7.9 } as const;

export function wetnessAt(ride: number | null): number {
  if (ride === null) return 0;
  return smoothstep(ride, WETS.from, WETS.full) * (1 - smoothstep(ride, DRIES.from, DRIES.dry));
}

export interface Droplets {
  readonly mesh: Mesh;
  take(ride: number | null): void;
  dispose(): void;
}

export function buildDroplets(shared: Readonly<Record<string, IUniform>>): Droplets {
  const geometry = coveringTriangle();
  const uWet = { value: 0 };
  const uWide = { value: 1 };
  const material = new ShaderMaterial({
    vertexShader: DROPLET_VERTEX,
    fragmentShader: DROPLET_FRAGMENT,
    uniforms: { uOld: shared.uOld, uWet, uWide },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'droplets';
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  mesh.renderOrder = LAYERS.lens;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    const { elements } = camera.projectionMatrix;
    uWide.value = elements[5] / elements[0];
  };
  return {
    mesh,
    take(ride) {
      uWet.value = wetnessAt(ride);
      mesh.visible = uWet.value > 0;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
