import { PerspectiveCamera } from 'three';
import type { Object3D, Vector2, WebGLRenderer } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import { Air } from './air';
import type { PartContext, SceneGroup } from './context';

const SCREEN = { width: 800, height: 500 } as const;

export function createPartContext(): PartContext {
  const air = new Air(true);
  return {
    tracker: new ResourceTracker(),
    materials: new MaterialLibrary<SceneGroup>(),
    quality: 'software',
    stillness: true,
    air,
    shared: { ...air.uniforms },
    anchors: new Map(),
  };
}

export function createFakeRenderer(render = () => undefined): WebGLRenderer {
  return {
    getRenderTarget: () => null,
    setRenderTarget: () => undefined,
    getDrawingBufferSize: (size: Vector2) => size.set(SCREEN.width, SCREEN.height),
    compileAsync: () => Promise.resolve(),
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
