import { Matrix4, Mesh, ShaderMaterial } from 'three';
import type { IUniform } from 'three';
import { LAYERS } from '../constants';
import { coveringTriangle } from '@core/scene/geometry/fullscreen';
import { SKY_FRAGMENT, SKY_VERTEX } from '../shaders/skyShader';

export interface Sky {
  readonly mesh: Mesh;
  dispose(): void;
}

export function buildSky(shared: Record<string, IUniform>): Sky {
  const uSkyRays = { value: new Matrix4() };
  const geometry = coveringTriangle();
  const material = new ShaderMaterial({
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    uniforms: { ...shared, uSkyRays },
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  mesh.renderOrder = LAYERS.sky;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    const turn = new Matrix4().extractRotation(camera.matrixWorld);
    uSkyRays.value.multiplyMatrices(turn, camera.projectionMatrixInverse);
  };
  return {
    mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
