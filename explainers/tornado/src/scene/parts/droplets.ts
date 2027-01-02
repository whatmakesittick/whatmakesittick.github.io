import { Mesh, ShaderMaterial, Vector2 } from 'three';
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

interface Veil {
  readonly comes: number;
  readonly full: number;
  readonly lifts: number;
  readonly gone: number;
  readonly light: number;
}

const WALL: Veil = { comes: 5.98, full: 6.16, lifts: 6.28, gone: 6.55, light: 0.3 };
const TOP: Veil = { comes: 9.25, full: 9.48, lifts: 9.52, gone: 9.72, light: 1.15 };

export function mistAt(ride: number | null): { readonly share: number; readonly light: number } {
  if (ride === null) return { share: 0, light: 0 };
  const { comes, full, lifts, gone, light } = ride < (WALL.gone + TOP.comes) / 2 ? WALL : TOP;
  return { share: smoothstep(ride, comes, full) * (1 - smoothstep(ride, lifts, gone)), light };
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
  const uMist = { value: new Vector2() };
  const material = new ShaderMaterial({
    vertexShader: DROPLET_VERTEX,
    fragmentShader: DROPLET_FRAGMENT,
    uniforms: { uOld: shared.uOld, uWet, uWide, uMist },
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
      const { share, light } = mistAt(ride);
      uMist.value.set(share, light);
      mesh.visible = Math.max(uWet.value, share) > 0;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
