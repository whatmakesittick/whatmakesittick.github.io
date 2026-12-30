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
import { ANISOTROPY } from '../constants';
import type { SpaceContext } from '../context';
import { WEATHER_FRAGMENT, WEATHER_VERTEX } from '../shaders/weather';
import { covering } from './upload';

export interface MapSize {
  readonly width: number;
  readonly strips: number;
}

export interface Weather {
  bake(clouds: Texture, size: MapSize, rough: boolean): Steps<WebGLRenderTarget>;
}

export function buildWeather({ renderer, tracker, software }: SpaceContext): Weather {
  const uniforms = {
    uClouds: { value: null as Texture | null },
    uSize: { value: new Vector2() },
    uRough: { value: 0 },
  };
  const material = tracker.track(
    new ShaderMaterial({
      uniforms,
      vertexShader: WEATHER_VERTEX,
      fragmentShader: WEATHER_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const { scene, camera, geometry } = covering(material);
  tracker.track(geometry);
  return {
    *bake(clouds, { width, strips }, rough) {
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
      uniforms.uClouds.value = clouds;
      uniforms.uSize.value.set(width, height);
      uniforms.uRough.value = rough ? 1 : 0;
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
      uniforms.uClouds.value = null;
      return target;
    },
  };
}
