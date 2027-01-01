import {
  Camera,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RGBAFormat,
  RedFormat,
  SRGBColorSpace,
  Scene,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import type { ShaderMaterial, WebGLRenderer } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { ResourceTracker } from '@core/scene/resources';
import { toUnits } from '../../model';
import { FADE_S } from '../constants';
import { coveringTriangle } from '@core/scene/geometry/fullscreen';
import type { GroundAt, SummitBox, SummitGround } from '../geometry/summitGround';
import { PASS_VERTEX, RELIEF_FRAGMENT, SHADE_FRAGMENT } from '../shaders/terrainShader';
import type { Air } from './air';
import { shaded, unpicked } from './context';
import type { PartContext, Quality, Uniforms } from './context';
import { Easing } from './easing';

const COARSE_SIDE = 128;
const RELIEF_SIDE = 512;
const SHADES: Readonly<Record<Quality, { readonly side: number; readonly steps: number }>> = {
  software: { side: 192, steps: 16 },
  small: { side: 256, steps: 20 },
  full: { side: 384, steps: 28 },
};
const SUN_MOVED = 0.006;

function boxUniform({ westM, northM, eastM, southM }: SummitBox): Vector4 {
  return new Vector4(
    -toUnits(westM),
    -toUnits(northM),
    1 / toUnits(westM + eastM),
    1 / toUnits(northM + southM),
  );
}

function heightMap(side: number, heightOf: (column: number, row: number) => number): DataTexture {
  const heights = new Uint16Array(side * side);
  for (let row = 0; row < side; row += 1)
    for (let column = 0; column < side; column += 1)
      heights[row * side + column] = DataUtils.toHalfFloat(heightOf(column, row));
  const map = new DataTexture(heights, side, side, RedFormat, HalfFloatType);
  map.minFilter = LinearFilter;
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

function sampled({ box, groundAt }: SummitGround): DataTexture {
  const { x: west, y: north, z: perEast, w: perSouth } = boxUniform(box);
  return heightMap(COARSE_SIDE, (column, row) =>
    groundAt(
      west + (column + 0.5) / COARSE_SIDE / perEast,
      north + (row + 0.5) / COARSE_SIDE / perSouth,
    ),
  );
}

function pictureOf(image: ImageBitmap): Texture {
  const picture = new Texture(image);
  picture.colorSpace = SRGBColorSpace;
  picture.flipY = false;
  picture.minFilter = LinearMipmapLinearFilter;
  picture.magFilter = LinearFilter;
  picture.needsUpdate = true;
  return picture;
}

export class Terrain {
  readonly uniforms: Uniforms;
  private readonly air: Air;
  private readonly tracker: ResourceTracker;
  private readonly relief = new WebGLRenderTarget(RELIEF_SIDE, RELIEF_SIDE, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  });
  private readonly shade: WebGLRenderTarget;
  private readonly laid: Easing;
  private readonly passes: readonly [relief: Scene, shade: Scene];
  private readonly reliefLook: ShaderMaterial;
  private readonly flat = new Camera();
  private readonly shadedFor = new Vector3();
  private stale = true;
  private readHeight: GroundAt;

  constructor(context: PartContext, coarse: SummitGround) {
    const { tracker, air, quality, stillness, shared } = context;
    const { side, steps } = SHADES[quality];
    const { x, y, z, w } = boxUniform(coarse.box);
    const old = tracker.track(sampled(coarse));
    this.air = air;
    this.tracker = tracker;
    this.readHeight = coarse.groundAt;
    this.laid = new Easing(FADE_S.laid, stillness);
    this.shade = new WebGLRenderTarget(side, side, { depthBuffer: false });
    this.uniforms = {
      uRelief: { value: this.relief.texture },
      uShade: { value: this.shade.texture },
      uBox: { value: new Vector4(x, y, z, w) },
      uColours: { value: tracker.track(new Texture()) },
      uLaid: { value: 0 },
    };
    Object.assign(shared, this.uniforms);
    const flatLook = { vertexShader: PASS_VERTEX, depthTest: false, depthWrite: false } as const;
    this.reliefLook = shaded(
      context,
      UNDIMMED_GROUP,
      {
        uOld: { value: old },
        uNew: { value: old },
        uShare: { value: 0 },
        uCell: { value: new Vector2(1 / z, 1 / w).divideScalar(COARSE_SIDE) },
      },
      { ...flatLook, fragmentShader: RELIEF_FRAGMENT },
    );
    const shadeLook = shaded(
      context,
      UNDIMMED_GROUP,
      {},
      { ...flatLook, fragmentShader: SHADE_FRAGMENT, defines: { STEPS: steps } },
    );
    const triangle = tracker.track(coveringTriangle());
    const sceneOf = (material: ShaderMaterial): Scene => {
      const scene = new Scene();
      scene.add(unpicked(new Mesh(triangle, material)));
      return scene;
    };
    this.passes = [sceneOf(this.reliefLook), sceneOf(shadeLook)];
    tracker.track(this.relief);
    tracker.track(this.shade);
  }

  readonly groundAt: GroundAt = (x, z) => this.readHeight(x, z);

  landAt(x: number, z: number, inSeconds: number): number {
    const { air } = this;
    return air.isOpen(x, z, inSeconds) ? -Infinity : this.groundAt(x, z) + air.liftAt(x, z);
  }

  lay({ box, columns, rows, heights, colours, groundAt }: SummitGround): void {
    this.readHeight = groundAt;
    const { uniforms } = this.reliefLook;
    const { z, w } = boxUniform(box);
    uniforms.uNew.value = this.tracker.track(
      heightMap(columns, (column, row) => heights[row * columns + column]),
    );
    uniforms.uCell.value.set(1 / z / columns, 1 / w / rows);
    if (colours) {
      this.uniforms.uColours.value = this.tracker.track(pictureOf(colours));
      this.tracker.track({ dispose: () => colours.close() });
    }
    this.laid.restart();
    this.spread(colours !== null);
  }

  update(deltaSeconds: number): boolean {
    if (!this.laid.advance(deltaSeconds)) return false;
    this.spread(this.uniforms.uColours.value.image !== null);
    return true;
  }

  forget(): void {
    this.stale = true;
  }

  private spread(hasColours: boolean): void {
    this.reliefLook.uniforms.uShare.value = this.laid.value;
    this.uniforms.uLaid.value = hasColours ? this.laid.value : 0;
    this.stale = true;
  }

  draw(renderer: WebGLRenderer): void {
    const sun: Vector3 = this.air.uniforms.uSun.value;
    const moved = this.shadedFor.distanceTo(sun) > SUN_MOVED;
    if (!this.stale && !moved) return;
    const [relief, shade] = this.passes;
    const before = renderer.getRenderTarget();
    if (this.stale) {
      renderer.setRenderTarget(this.relief);
      renderer.render(relief, this.flat);
    }
    renderer.setRenderTarget(this.shade);
    renderer.render(shade, this.flat);
    renderer.setRenderTarget(before);
    this.shadedFor.copy(sun);
    this.stale = false;
  }
}
