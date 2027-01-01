import { ACESFilmicToneMapping, SRGBColorSpace, WebGLRenderer } from 'three';
import type { Camera, Object3D, Scene, WebGLRenderTarget } from 'three';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { TONE_MAPPING_EXPOSURE } from './constants';
import type { SafeArea, ViewportSize } from './lens';
import { Listeners } from './listeners';
import { detectRenderQuality } from './renderQuality';
import type { RenderQuality } from './renderQuality';

export interface Film {
  readonly target: WebGLRenderTarget;
  develop(renderer: WebGLRenderer): void;
}

export interface Viewport {
  renderer: WebGLRenderer;
  quality: RenderQuality;
  element: HTMLElement;
  onResize(listener: (size: ViewportSize) => void): () => void;
  load(film: Film | null): void;
  compile(object: Object3D, camera: Camera, scene?: Scene): Promise<unknown>;
  render(scene: Scene, camera: Camera): void;
  dispose(): void;
}

const ROOT_CLASS = 'scene-root';
const LABEL_LAYER_CLASS = 'scene-label-layer';
const SAFE_AREA_PROPERTY = '--scene-safe-';
const MIN_SAFE_FRACTION = 0.3;

function createRenderer(antialias: boolean): WebGLRenderer {
  const renderer = new WebGLRenderer({ antialias, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = TONE_MAPPING_EXPOSURE;
  return renderer;
}

function readInset(style: CSSStyleDeclaration, side: keyof SafeArea): number {
  const value = parseFloat(style.getPropertyValue(`${SAFE_AREA_PROPERTY}${side}`));
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function clampPair(start: number, end: number, extent: number): [number, number] {
  const available = extent * (1 - MIN_SAFE_FRACTION);
  const total = start + end;
  if (total <= available) return [start, end];
  const scale = available / total;
  return [start * scale, end * scale];
}

function readSafeArea(container: HTMLElement, width: number, height: number): SafeArea {
  const style = getComputedStyle(container);
  const [top, bottom] = clampPair(readInset(style, 'top'), readInset(style, 'bottom'), height);
  const [left, right] = clampPair(readInset(style, 'left'), readInset(style, 'right'), width);
  return { top, right, bottom, left };
}

export function createViewport(container: HTMLElement, filmed = false): Viewport {
  const element = document.createElement('div');
  element.className = ROOT_CLASS;
  const quality = detectRenderQuality();
  const renderer = createRenderer(quality.antialias && !filmed);
  const labels = new CSS2DRenderer();
  labels.domElement.className = LABEL_LAYER_CLASS;
  element.append(renderer.domElement, labels.domElement);
  container.append(element);

  const listeners = new Listeners<[size: ViewportSize]>();
  let film: Film | null = null;
  let size: ViewportSize = { width: 1, height: 1, safe: readSafeArea(container, 1, 1) };
  const resize = () => {
    const width = Math.max(1, element.clientWidth);
    const height = Math.max(1, element.clientHeight);
    size = { width, height, safe: readSafeArea(container, width, height) };
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.maxPixelRatio));
    renderer.setSize(width, height, false);
    labels.setSize(width, height);
    listeners.notify(size);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  const safeAreaObserver = new MutationObserver(resize);
  safeAreaObserver.observe(container, { attributes: true, attributeFilter: ['style'] });
  resize();

  return {
    renderer,
    quality,
    element,
    onResize: (listener) => {
      listener(size);
      return listeners.add(listener);
    },
    load: (next) => {
      film = next;
    },
    compile: (object, camera, scene) => {
      renderer.setRenderTarget(film?.target ?? null);
      const compiled = renderer.compileAsync(object, camera, scene);
      renderer.setRenderTarget(null);
      return compiled;
    },
    render: (scene, camera) => {
      renderer.setRenderTarget(film?.target ?? null);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      film?.develop(renderer);
      labels.render(scene, camera);
    },
    dispose: () => {
      observer.disconnect();
      safeAreaObserver.disconnect();
      listeners.clear();
      renderer.dispose();
      renderer.forceContextLoss();
      element.remove();
    },
  };
}
