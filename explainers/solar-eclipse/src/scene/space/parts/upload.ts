import { Camera, Mesh, Scene, ShaderMaterial, WebGLRenderTarget } from 'three';
import type { Texture } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { ResourceTracker } from '@core/scene/resources';
import type { WorldResources } from '../../worlds';
import { geometryOf } from './strip';

const COVERING_TRIANGLE = [-1, -1, 0, 3, -1, 0, -1, 3, 0];
const COPY_VERTEX = `varying vec2 vAt;
void main() { vAt = position.xy; gl_Position = vec4(position, 1.); }`;
const COPY_FRAGMENT = `uniform sampler2D uMap;
varying vec2 vAt;
void main() { gl_FragColor = texture2D(uMap, vAt); }`;

export type Upload = (...textures: Texture[]) => Steps<void>;

export function covering(material: ShaderMaterial) {
  const geometry = geometryOf({ position: [3, COVERING_TRIANGLE] }, [0, 1, 2]);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { scene: new Scene().add(mesh), camera: new Camera(), geometry };
}

export function uploader(renderer: WorldResources['renderer'], tracker: ResourceTracker): Upload {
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
  const { scene, camera, geometry } = covering(material);
  tracker.track(geometry);
  return function* upload(...textures) {
    for (const texture of textures) {
      material.uniforms.uMap.value = texture;
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
      yield;
    }
    material.uniforms.uMap.value = null;
  };
}
