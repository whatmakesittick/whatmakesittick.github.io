import {
  Camera,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Texture,
  WebGLRenderTarget,
} from 'three';
import type { Steps } from '@core/scene/pacing';
import { geometryOf } from '../../field/context';
import type { OrbitContext } from '../context';

export const COVERING = [-1, -1, 0, 3, -1, 0, -1, 3, 0];
const ANISOTROPY = 8;
const COPY_VERTEX = 'void main() { gl_Position = vec4(position, 1.); }';
const COPY_FRAGMENT =
  'uniform sampler2D uMap; void main() { gl_FragColor = texture2D(uMap, vec2(.5)); }';

export function pictureOf(image: ImageBitmap, software: boolean, isColor: boolean): Texture {
  const texture = new Texture(image);
  texture.colorSpace = isColor ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = software ? 1 : ANISOTROPY;
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

export function* upload(
  { tracker, renderer }: Pick<OrbitContext, 'tracker' | 'renderer'>,
  textures: readonly Texture[],
): Steps<void> {
  const target = tracker.track(new WebGLRenderTarget(1, 1, { depthBuffer: false }));
  const material = tracker.track(
    new ShaderMaterial({
      uniforms: { uMap: { value: null } },
      vertexShader: COPY_VERTEX,
      fragmentShader: COPY_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const cover = new Mesh(
    tracker.track(geometryOf({ position: [3, COVERING] }, [0, 1, 2])),
    material,
  );
  cover.frustumCulled = false;
  const [scene, camera] = [new Scene().add(cover), new Camera()];
  for (const texture of textures) {
    material.uniforms.uMap.value = texture;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    yield;
  }
}
