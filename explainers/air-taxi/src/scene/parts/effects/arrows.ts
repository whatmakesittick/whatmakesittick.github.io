import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import type { BufferGeometry, IUniform, Object3D, WebGLRenderer } from 'three';
import { owned } from '../context';
import type { PartContext } from '../context';
import {
  ARROW_FRAGMENT,
  ARROW_VERTEX,
  CENTRE_FRAGMENT,
  RING_FRAGMENT,
  RING_VERTEX,
} from './arrowShaders';
import { ARROW_LOOK, CENTRE_MARK, RING } from './constants';
import type { ArrowShape } from './constants';
import type { EffectsPalette } from './palette';

const NO_SPLIT = -1;
const HIDDEN_LENGTH = 1e-3;

export type ViewportUniform = IUniform<Vector2>;

export function createViewportUniform(): ViewportUniform {
  return { value: new Vector2(1, 1) };
}

export function trackViewport(object: Object3D, viewport: ViewportUniform): void {
  object.onBeforeRender = (renderer: WebGLRenderer) => {
    renderer.getDrawingBufferSize(viewport.value);
  };
}

export interface ArrowOptions {
  readonly shape: ArrowShape;
  readonly head: boolean;
  readonly dash: number;
  readonly hatch?: number;
  readonly renderOrder: number;
}

export class ArrowSprite {
  readonly mesh: Mesh;
  private readonly uniforms: Record<string, IUniform>;

  constructor(
    context: PartContext,
    geometry: BufferGeometry,
    viewport: ViewportUniform,
    options: ArrowOptions,
  ) {
    const { shape } = options;
    this.uniforms = {
      uViewport: viewport,
      uOrigin: { value: new Vector3() },
      uDir: { value: new Vector3(0, 1, 0) },
      uLength: { value: 1 },
      uShape: {
        value: new Vector4(shape.shaftHalf, shape.headHalf, shape.headLength, options.head ? 1 : 0),
      },
      uMinPx: { value: shape.minPx },
      uPadPx: { value: ARROW_LOOK.padPx },
      uColorLow: { value: new Color() },
      uColorHigh: { value: new Color() },
      uSplit: { value: NO_SPLIT },
      uOutline: { value: new Vector4() },
      uOutlinePx: { value: ARROW_LOOK.outlinePx },
      uGlow: { value: 0 },
      uGlowPx: { value: ARROW_LOOK.glowPx },
      uDash: { value: options.dash },
      uHatch: { value: options.hatch ?? 0 },
      uOpacity: { value: 1 },
    };
    this.mesh = overlayMesh(context, geometry, this.uniforms, ARROW_VERTEX, ARROW_FRAGMENT);
    this.mesh.renderOrder = options.renderOrder;
    trackViewport(this.mesh, viewport);
  }

  place(origin: Vector3, direction: Vector3, length: number, opacity = 1): void {
    const shown = length > HIDDEN_LENGTH && opacity > 0;
    this.mesh.visible = shown;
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
    const { outline, outlineAlpha, glow } = palette;
    this.uniforms.uOutline.value.set(outline.r, outline.g, outline.b, outlineAlpha);
    this.uniforms.uGlow.value = glow;
  }
}

export class RingSprite {
  readonly meshes: readonly [Mesh, Mesh];
  private readonly uniforms: readonly Record<string, IUniform>[];

  constructor(
    context: PartContext,
    geometry: BufferGeometry,
    viewport: ViewportUniform,
    renderOrders: readonly [number, number],
  ) {
    const half = (front: number): Record<string, IUniform> => ({
      uViewport: viewport,
      uOrigin: { value: new Vector3() },
      uDir: { value: new Vector3(0, 1, 0) },
      uRadius: { value: new Vector2(RING.radiusX, RING.radiusY) },
      uMinPx: { value: RING.minPx },
      uPadPx: { value: ARROW_LOOK.padPx },
      uColor: { value: new Color() },
      uOutline: { value: new Vector4() },
      uThicknessPx: { value: RING.thicknessPx },
      uOutlinePx: { value: ARROW_LOOK.outlinePx },
      uGlow: { value: 0 },
      uGlowPx: { value: ARROW_LOOK.glowPx },
      uFront: { value: front },
      uOpacity: { value: 1 },
    });
    this.uniforms = [half(0), half(1)];
    const make = (uniforms: Record<string, IUniform>, order: number): Mesh => {
      const mesh = overlayMesh(context, geometry, uniforms, RING_VERTEX, RING_FRAGMENT);
      mesh.renderOrder = order;
      trackViewport(mesh, viewport);
      return mesh;
    };
    this.meshes = [
      make(this.uniforms[0], renderOrders[0]),
      make(this.uniforms[1], renderOrders[1]),
    ];
  }

  place(centre: Vector3, up: Vector3): void {
    this.uniforms.forEach((uniforms) => {
      uniforms.uOrigin.value.copy(centre);
      uniforms.uDir.value.copy(up);
    });
  }

  style(palette: EffectsPalette): void {
    const { outline, outlineAlpha, glow, weight } = palette;
    this.uniforms.forEach((uniforms) => {
      uniforms.uColor.value.copy(weight);
      uniforms.uOutline.value.set(outline.r, outline.g, outline.b, outlineAlpha);
      uniforms.uGlow.value = glow;
    });
  }
}

export class CentreMark {
  readonly mesh: Mesh;
  private readonly uniforms: Record<string, IUniform>;

  constructor(
    context: PartContext,
    geometry: BufferGeometry,
    viewport: ViewportUniform,
    order: number,
  ) {
    this.uniforms = {
      uViewport: viewport,
      uOrigin: { value: new Vector3() },
      uDir: { value: new Vector3(0, 1, 0) },
      uRadius: { value: new Vector2(CENTRE_MARK.radius, CENTRE_MARK.radius) },
      uMinPx: { value: CENTRE_MARK.minPx },
      uPadPx: { value: ARROW_LOOK.padPx },
      uColor: { value: new Color() },
      uOutline: { value: new Vector4() },
      uOutlinePx: { value: ARROW_LOOK.outlinePx },
      uGlow: { value: 0 },
      uGlowPx: { value: ARROW_LOOK.glowPx },
      uOpacity: { value: 1 },
    };
    this.mesh = overlayMesh(context, geometry, this.uniforms, RING_VERTEX, CENTRE_FRAGMENT);
    this.mesh.renderOrder = order;
    trackViewport(this.mesh, viewport);
  }

  place(centre: Vector3): void {
    this.uniforms.uOrigin.value.copy(centre);
  }

  style(palette: EffectsPalette): void {
    const { outline, outlineAlpha, glow, weight } = palette;
    this.uniforms.uColor.value.copy(weight);
    this.uniforms.uOutline.value.set(outline.r, outline.g, outline.b, outlineAlpha);
    this.uniforms.uGlow.value = glow;
  }
}

export function quadGeometry(context: PartContext): PlaneGeometry {
  return context.tracker.track(new PlaneGeometry(1, 1));
}

function overlayMesh(
  context: PartContext,
  geometry: BufferGeometry,
  uniforms: Record<string, IUniform>,
  vertexShader: string,
  fragmentShader: string,
): Mesh {
  const material = owned(
    context,
    'liftArrows',
    new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}
