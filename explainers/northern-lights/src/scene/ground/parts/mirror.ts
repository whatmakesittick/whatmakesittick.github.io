import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NoBlending,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
} from 'three';
import type { MapRenderer } from '../../worlds';
import { MIRROR } from '../constants';
import { MIRROR_FRAGMENT, MIRROR_VERTEX } from '../shaders/mirror';
import type { GroundContext } from './context';
import { COVER } from './surfaces';

export interface Mirror {
  readonly mesh: Mesh;
  draw(renderer: MapRenderer): void;
}

export function buildMirror({ tracker, uniforms, software }: GroundContext): Mirror {
  const { width, height, taps } = software ? MIRROR.software : MIRROR.full;
  const target = tracker.track(
    new WebGLRenderTarget(width, height, {
      type: HalfFloatType,
      format: RGBAFormat,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
    }),
  );
  const { uPicture, uGlow, uLens, uRight, uAhead, uHush } = uniforms;
  const geometry = tracker.track(new BufferGeometry());
  geometry.setAttribute('position', new BufferAttribute(COVER, 3));
  const material = tracker.track(
    new ShaderMaterial({
      vertexShader: MIRROR_VERTEX,
      fragmentShader: MIRROR_FRAGMENT,
      uniforms: { uPicture, uGlow, uLens, uRight, uAhead, uHush },
      defines: { TAPS: taps },
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    }),
  );
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const [scene, camera] = [new Scene().add(mesh), new Camera()];
  uniforms.uMirror.value = target.texture;
  return {
    mesh,
    draw(renderer) {
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
    },
  };
}
