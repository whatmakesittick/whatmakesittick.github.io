import { PerspectiveCamera } from 'three';
import type { Object3D, Vector2, WebGLRenderer } from 'three';
import { runNow } from '@core/scene/pacing';
import { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import { noiseVolume } from '../geometry/noiseVolume';
import { createAir } from './air';
import type { EffectContext } from './context';

export function createEffectContext(): EffectContext {
  const tracker = new ResourceTracker();
  return {
    tracker,
    materials: new MaterialLibrary(),
    air: createAir(),
    noise: tracker.track(runNow(noiseVolume(true))),
    software: true,
  };
}

const SCREEN = { width: 800, height: 500 };

export function createFakeRenderer(render = () => undefined): WebGLRenderer {
  return {
    getRenderTarget: () => null,
    setRenderTarget: () => undefined,
    getDrawingBufferSize: (size: Vector2) => size.set(SCREEN.width, SCREEN.height),
    render,
  } as unknown as WebGLRenderer;
}

export function createCamera(): PerspectiveCamera {
  return new PerspectiveCamera(40, SCREEN.width / SCREEN.height);
}

export function show(object: Object3D, camera: PerspectiveCamera, renderer: WebGLRenderer): void {
  camera.updateMatrixWorld();
  const none = null as never;
  object.onBeforeRender(renderer, none, camera, none, none, none);
}
