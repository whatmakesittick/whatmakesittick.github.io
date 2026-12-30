import type { BufferGeometry, IUniform, Mesh, MeshStandardMaterial } from 'three';
import { DoubleSide } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { meshOf } from '@core/scene/meshes';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { skinPatch } from '../shaders/skin';
import type { SkinLook } from '../shaders/skin';
import { level } from './context';
import type { PartContext, SceneGroup } from './context';

const FILL = 1.15;

export class Skins {
  private readonly context: PartContext;
  private readonly fade: IUniform<number>;
  private readonly numbers = new Map<MaterialFinish, number>();
  private readonly made = new Map<string, MeshStandardMaterial>();

  constructor(context: PartContext, fade: IUniform<number> = level(1)) {
    this.context = context;
    this.fade = fade;
  }

  material(part: SceneGroup, finish: MaterialFinish, look: SkinLook): MeshStandardMaterial {
    const { materials, air } = this.context;
    const key = `${part}|${look.key}|${this.numberOf(finish)}`;
    const known = this.made.get(key);
    if (known) return known;
    const material = materials.get(part, { ...finish });
    const { uUp, uSkyLow, uSkyHigh, uSkyGlow, uGroundTone, uGlowWay, uNoise, uShade, uRim } =
      air.uniforms;
    const { uSun, uStars } = air.uniforms;
    const uniforms = {
      uUp,
      uSkyLow,
      uSkyHigh,
      uSkyGlow,
      uGroundTone,
      uGlowWay,
      uNoise,
      uShade,
      uRim,
      uSun,
      uStars,
      uFade: this.fade,
      uFill: level(FILL),
    };
    chainShaderPatch(material, `artemis-${look.key}`, skinPatch(look, uniforms));
    this.made.set(key, material);
    return material;
  }

  private numberOf(finish: MaterialFinish): number {
    const known = this.numbers.get(finish) ?? this.numbers.size;
    this.numbers.set(finish, known);
    return known;
  }

  mesh(part: SceneGroup, geometry: BufferGeometry, finish: MaterialFinish, look: SkinLook): Mesh {
    const mesh = meshOf(this.context, geometry, this.material(part, finish, look));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

export const BOTH_SIDES = { side: DoubleSide } as const;
