import {
  Camera,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
} from 'three';
import type { IUniform, PixelFormat, Texture } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { MapRenderer } from '../worlds';
import { FLAT_VERTEX } from './shaders/noise';

export interface Bake {
  readonly width: number;
  readonly height: number;
  readonly strips: number;
  readonly format: PixelFormat;
  readonly fragmentShader: string;
  readonly uniforms: Record<string, IUniform>;
}

export interface Baked {
  readonly texture: Texture;
  dispose(): void;
}

export function* bake(renderer: MapRenderer, job: Bake): Steps<Baked> {
  const { width, height, strips, format, fragmentShader, uniforms } = job;
  const target = new WebGLRenderTarget(width, height, {
    format,
    wrapS: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
  });
  target.scissorTest = true;
  const geometry = new PlaneGeometry(2, 2);
  const material = new ShaderMaterial({ vertexShader: FLAT_VERTEX, fragmentShader, uniforms });
  const sheet = new Mesh(geometry, material);
  sheet.frustumCulled = false;
  const scene = new Scene();
  scene.add(sheet);
  const camera = new Camera();
  const tall = Math.ceil(height / strips);
  for (let from = 0; from < height; from += tall) {
    target.scissor.set(0, from, width, Math.min(tall, height - from));
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(previous);
    yield;
  }
  geometry.dispose();
  material.dispose();
  return target;
}
