import {
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
} from 'three';
import type { Texture } from 'three';
import type { Steps } from '@core/scene/pacing';
import { ANISOTROPY, WEATHER_MAP } from '../constants';
import type { SpaceContext } from '../context';
import { WEATHER_FRAGMENT, WEATHER_VERTEX } from '../shaders/weather';
import { covering } from './upload';

export function* weatherMap({ renderer, tracker, software }: SpaceContext): Steps<Texture> {
  const { width, strips } = software ? WEATHER_MAP.software : WEATHER_MAP.full;
  const height = width / 2;
  const target = tracker.track(
    new WebGLRenderTarget(width, height, {
      depthBuffer: false,
      wrapS: RepeatWrapping,
      magFilter: LinearFilter,
      minFilter: LinearMipmapLinearFilter,
      anisotropy: software ? 1 : ANISOTROPY,
    }),
  );
  const material = new ShaderMaterial({
    uniforms: { uSize: { value: new Vector2(width, height) } },
    vertexShader: WEATHER_VERTEX,
    fragmentShader: WEATHER_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  const { scene, camera, geometry } = covering(material);
  target.scissorTest = true;
  for (let strip = 0; strip < strips; strip += 1) {
    target.scissor.set(0, (strip * height) / strips, width, height / strips);
    target.texture.generateMipmaps = strip === strips - 1;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    yield;
  }
  geometry.dispose();
  material.dispose();
  return target.texture;
}
