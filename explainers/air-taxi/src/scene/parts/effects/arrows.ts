import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import type { BufferGeometry, IUniform, Object3D, WebGLRenderer } from 'three';
import { owned } from '../context';
import type { PartContext } from '../context';
import { ARROW_FRAGMENT, ARROW_VERTEX, RING_FRAGMENT, RING_VERTEX } from './arrowShaders';
import { ARROW_LOOK } from './constants';
import type { ArrowShape } from './constants';
import type { EffectsPalette } from './palette';

const NO_SPLIT = -1;
const HIDDEN_LENGTH = 1e-3;
const WHOLE_RING = -1;
const SOLID = 1;

export type ViewportUniform = IUniform<Vector2>;
type Uniforms = Record<string, IUniform>;

export function createViewportUniform(): ViewportUniform {
  return { value: new Vector2(1, 1) };
}

export function trackViewport(object: Object3D, viewport: ViewportUniform): void {
  object.onBeforeRender = (renderer: WebGLRenderer) => {
    renderer.getDrawingBufferSize(viewport.value);
  };
}

export function quadGeometry(context: PartContext): PlaneGeometry {
  return context.tracker.track(new PlaneGeometry(1, 1));
}

function overlayUniforms(
  viewport: ViewportUniform,
  minPx: number,
  near: number,
  extra: Uniforms,
): Uniforms {
  return {
    uViewport: viewport,
    uNear: { value: near },
    uXray: { value: SOLID },
    uOrigin: { value: new Vector3() },
    uDir: { value: new Vector3(0, 1, 0) },
    uMinPx: { value: minPx },
    uPadPx: { value: ARROW_LOOK.padPx },
    uOutline: { value: new Vector4() },
    uOutlinePx: { value: ARROW_LOOK.outlinePx },
    uGlow: { value: 0 },
    uGlowPx: { value: ARROW_LOOK.glowPx },
    uOpacity: { value: 1 },
    ...extra,
  };
}

function overlayMesh(
  context: PartContext,
  geometry: BufferGeometry,
  viewport: ViewportUniform,
  uniforms: Uniforms,
  shaders: readonly [string, string],
  renderOrder: number,
  depthTest = false,
): Mesh {
  const [vertexShader, fragmentShader] = shaders;
  const material = owned(
    context,
    'liftArrows',
    new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest,
      depthWrite: false,
    }),
  );
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;
  trackViewport(mesh, viewport);
  return mesh;
}

function styleOutline(uniforms: Uniforms, { outline, outlineAlpha, glow }: EffectsPalette): void {
  uniforms.uOutline.value.set(outline.r, outline.g, outline.b, outlineAlpha);
  uniforms.uGlow.value = glow;
}

export interface ArrowOptions {
  readonly shape: ArrowShape;
  readonly head: boolean;
  readonly dash: number;
  readonly hatch: number;
  readonly renderOrder: number;
  readonly near: number;
}

export class ArrowSprite {
  readonly meshes: readonly Mesh[];
  private readonly uniforms: Uniforms;

  constructor(
    context: PartContext,
    geometry: BufferGeometry,
    viewport: ViewportUniform,
    { shape, head, dash, hatch, renderOrder, near }: ArrowOptions,
  ) {
    this.uniforms = overlayUniforms(viewport, shape.minPx, near, {
      uLength: { value: 1 },
      uShape: {
        value: new Vector4(shape.shaftHalf, shape.headHalf, shape.headLength, head ? 1 : 0),
      },
      uColorLow: { value: new Color() },
      uColorHigh: { value: new Color() },
      uSplit: { value: NO_SPLIT },
      uDash: { value: dash },
      uHatch: { value: hatch },
    });
    const shaders = [ARROW_VERTEX, ARROW_FRAGMENT] as const;
    const solid = overlayMesh(
      context,
      geometry,
      viewport,
      this.uniforms,
      shaders,
      renderOrder,
      near > 0,
    );
    if (near <= 0) {
      this.meshes = [solid];
      return;
    }
    const seen = { ...this.uniforms, uXray: { value: ARROW_LOOK.xray } };
    const xray = overlayMesh(context, geometry, viewport, seen, shaders, renderOrder - 1);
    this.meshes = [xray, solid];
  }

  place(origin: Vector3, direction: Vector3, length: number, opacity = 1): void {
    const shown = length > HIDDEN_LENGTH && opacity > 0;
    this.meshes.forEach((mesh) => {
      mesh.visible = shown;
    });
    if (!shown) return;
    this.uniforms.uOrigin.value.copy(origin);
    this.uniforms.uDir.value.copy(direction);
    this.uniforms.uLength.value = length;
    this.uniforms.uOpacity.value = opacity;
  }

  colour(low: Color, high: Color = low, split = NO_SPLIT): void {
    this.uniforms.uColorLow.value.copy(low);
    this.uniforms.uColorHigh.value.copy(high);
    this.uniforms.uSplit.value = split;
  }

  style(palette: EffectsPalette): void {
    styleOutline(this.uniforms, palette);
  }
}

export interface RingOptions {
  readonly radius: readonly [number, number];
  readonly thicknessPx: number;
  readonly minPx: number;
  readonly renderOrders: readonly number[];
  readonly near: number;
}

export class RingSprite {
  readonly meshes: readonly Mesh[];
  private readonly uniforms: readonly Uniforms[];
  private readonly thicknessPx: number;

  constructor(
    context: PartContext,
    geometry: BufferGeometry,
    viewport: ViewportUniform,
    { radius, thicknessPx, minPx, renderOrders, near }: RingOptions,
  ) {
    this.thicknessPx = thicknessPx;
    const whole = renderOrders.length === 1;
    this.uniforms = renderOrders.map((_, front) =>
      overlayUniforms(viewport, minPx, near, {
        uRadius: { value: new Vector2(...radius) },
        uColor: { value: new Color() },
        uThicknessPx: { value: thicknessPx },
        uFront: { value: whole ? WHOLE_RING : front },
      }),
    );
    const shaders = [RING_VERTEX, RING_FRAGMENT] as const;
    this.meshes = this.uniforms.map((uniforms, index) =>
      overlayMesh(context, geometry, viewport, uniforms, shaders, renderOrders[index]),
    );
  }

  place(centre: Vector3, up: Vector3): void {
    this.uniforms.forEach((uniforms) => {
      uniforms.uOrigin.value.copy(centre);
      uniforms.uDir.value.copy(up);
    });
  }

  style(palette: EffectsPalette): void {
    this.uniforms.forEach((uniforms) => {
      uniforms.uColor.value.copy(palette.weight);
      uniforms.uThicknessPx.value = this.thicknessPx * palette.ringScale;
      styleOutline(uniforms, palette);
    });
  }
}
