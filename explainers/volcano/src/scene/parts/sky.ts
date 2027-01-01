import { Matrix4, Mesh } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { LAYERS } from '../constants';
import { coveringTriangle } from '@core/scene/geometry/fullscreen';
import { SKY_FRAGMENT, SKY_VERTEX } from '../shaders/skyShader';
import { shaded, unpicked } from './context';
import type { PartContext } from './context';

export function buildSky(context: PartContext): Mesh {
  const uUnproject = { value: new Matrix4() };
  const uCameraWorld = { value: new Matrix4() };
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uUnproject, uCameraWorld },
    { vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, depthWrite: false },
  );
  const mesh = unpicked(new Mesh(context.tracker.track(coveringTriangle()), material));
  mesh.name = 'sky';
  mesh.renderOrder = LAYERS.sky;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    uUnproject.value.copy(camera.projectionMatrixInverse);
    uCameraWorld.value.copy(camera.matrixWorld);
  };
  return mesh;
}
