import { Mesh, Vector4 } from 'three';
import type { Material, Object3D } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';

const COLD = { value: new Vector4() };

export function keepWallHeatOut(root: Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    chainShaderPatch(object.material as Material, 'cold-side', (shader) => {
      if (shader.uniforms.uTouch) shader.uniforms.uTouch = COLD;
    });
  });
}
