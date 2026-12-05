import { BufferAttribute, NormalBlending } from 'three';
import type { Blending, PointsMaterial, Texture } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { PointCloud, createPointMaterial } from '@core/scene/pointCloud';

const SIZE_PATCH_KEY = 'sperm-whale-sized-points';

export function createSizedPointMaterial(
  texture: Texture,
  size: number,
  blending: Blending = NormalBlending,
): PointsMaterial {
  return chainShaderPatch(
    createPointMaterial(texture, size, blending),
    SIZE_PATCH_KEY,
    (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'attribute float aSize;\nvoid main() {')
        .replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;');
    },
  );
}

export class SizedPointCloud extends PointCloud {
  readonly sizes: Float32Array;
  private readonly sizeAttribute: BufferAttribute;

  constructor(count: number, material: PointsMaterial, renderOrder?: number) {
    super(count, material, renderOrder);
    this.sizes = new Float32Array(count);
    this.sizeAttribute = new BufferAttribute(this.sizes, 1);
    this.points.geometry.setAttribute('aSize', this.sizeAttribute);
  }

  setSize(index: number, size: number): void {
    this.sizes[index] = size;
  }

  override commit(): void {
    super.commit();
    this.sizeAttribute.needsUpdate = true;
  }
}
