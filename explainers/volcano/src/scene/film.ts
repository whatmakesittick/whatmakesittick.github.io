import {
  AdditiveBlending,
  HalfFloatType,
  Mesh,
  OrthographicCamera,
  RGBAFormat,
  ShaderMaterial,
  Scene,
  Vector2,
  WebGLRenderTarget,
} from 'three';
import type { WebGLRenderer } from 'three';
import type { Film, Viewport } from '@core/scene/viewport';
import { coveringTriangle } from '@core/scene/geometry/fullscreen';
import type { LiveFilm } from './assembly';
import {
  DEVELOP_FRAGMENT,
  DEVELOP_VERTEX,
  FILM_VERTEX,
  SHRINK_FRAGMENT,
  SPREAD_FRAGMENT,
} from './shaders/filmShader';

const HALO = 0.07;
const LEVELS = 6;
const SPREAD = 0.72;
const WHOLE = (1 - SPREAD ** LEVELS) / (1 - SPREAD);
const SAMPLES = 4;
const GRAIN_FRAMES = 32;
const SHARES = { software: [0.75], hardware: [1, 0.75, 0.6] } as const;

const flat = { depthTest: false, depthWrite: false, toneMapped: false } as const;

function lightTarget(samples = 0, depthBuffer = false): WebGLRenderTarget {
  return new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    format: RGBAFormat,
    samples,
    depthBuffer,
  });
}

export class VolcanoFilm implements Film, LiveFilm {
  readonly target: WebGLRenderTarget;
  private readonly halves = Array.from({ length: LEVELS }, () => lightTarget());
  private readonly geometry = coveringTriangle();
  private readonly lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly shrink = new ShaderMaterial({
    ...flat,
    vertexShader: FILM_VERTEX,
    fragmentShader: SHRINK_FRAGMENT,
    uniforms: {
      uImage: { value: null },
      uTexel: { value: new Vector2() },
      uFirst: { value: 0 },
    },
  });
  private readonly spread = new ShaderMaterial({
    ...flat,
    vertexShader: FILM_VERTEX,
    fragmentShader: SPREAD_FRAGMENT,
    transparent: true,
    blending: AdditiveBlending,
    uniforms: {
      uImage: { value: null },
      uTexel: { value: new Vector2() },
      uShare: { value: SPREAD },
    },
  });
  private readonly last = new ShaderMaterial({
    ...flat,
    vertexShader: DEVELOP_VERTEX,
    fragmentShader: DEVELOP_FRAGMENT,
    uniforms: {
      uImage: { value: null },
      uGlow: { value: null },
      uWide: { value: null },
      uClock: { value: 0 },
      uHalo: { value: HALO },
      uWhole: { value: WHOLE },
      uFrame: { value: 0 },
      uView: { value: new Vector2(1, 1) },
    },
  });
  private readonly scene = new Scene();
  private readonly sheet = new Mesh(this.geometry, this.last);
  private readonly size = new Vector2();
  private readonly viewport: Viewport;
  private readonly shares: readonly number[];
  private level = 0;
  private readonly removeResize: () => void;

  constructor(viewport: Viewport) {
    this.viewport = viewport;
    this.shares = viewport.quality.software ? SHARES.software : SHARES.hardware;
    this.target = lightTarget(viewport.quality.antialias ? SAMPLES : 0, true);
    this.sheet.frustumCulled = false;
    this.scene.add(this.sheet);
    this.removeResize = viewport.onResize(() => this.fit(viewport.renderer));
    viewport.load(this);
  }

  async prepare(): Promise<void> {
    const { renderer } = this.viewport;
    const compile = (material: ShaderMaterial, target: WebGLRenderTarget | null) => {
      this.sheet.material = material;
      renderer.setRenderTarget(target);
      return renderer.compileAsync(this.scene, this.lens);
    };
    const compiled = [
      compile(this.shrink, this.halves[0]),
      compile(this.spread, this.halves[0]),
      compile(this.last, null),
    ];
    renderer.setRenderTarget(null);
    await Promise.all(compiled);
  }

  simplify(): boolean {
    return this.goTo(this.level + 1);
  }

  enrich(): boolean {
    return this.goTo(this.level - 1);
  }

  breathe(seconds: number): void {
    this.last.uniforms.uClock.value = seconds;
  }

  develop(renderer: WebGLRenderer): void {
    const { autoClear } = renderer;
    renderer.autoClear = false;
    const { shrink, spread, last, halves } = this;
    halves.forEach((half, level) => {
      const from = level ? halves[level - 1] : this.target;
      shrink.uniforms.uFirst.value = level ? 0 : 1;
      this.print(renderer, shrink, from, half);
    });
    for (let level = LEVELS - 1; level > 0; level -= 1)
      this.print(renderer, spread, halves[level], halves[level - 1]);
    last.uniforms.uGlow.value = halves[0].texture;
    last.uniforms.uWide.value = halves[LEVELS - 1].texture;
    last.uniforms.uFrame.value = (last.uniforms.uFrame.value + 1) % GRAIN_FRAMES;
    last.uniforms.uView.value.copy(this.size);
    this.print(renderer, last, this.target, null);
    renderer.autoClear = autoClear;
  }

  dispose(): void {
    this.removeResize();
    this.viewport.load(null);
    this.target.dispose();
    this.halves.forEach((half) => half.dispose());
    [this.shrink, this.spread, this.last].forEach((material) => material.dispose());
    this.geometry.dispose();
  }

  private print(
    renderer: WebGLRenderer,
    material: ShaderMaterial,
    from: WebGLRenderTarget,
    to: WebGLRenderTarget | null,
  ): void {
    material.uniforms.uImage.value = from.texture;
    material.uniforms.uTexel?.value.set(1 / from.width, 1 / from.height);
    this.sheet.material = material;
    renderer.setRenderTarget(to);
    renderer.render(this.scene, this.lens);
  }

  private goTo(level: number): boolean {
    if (this.shares[level] === undefined) return false;
    this.level = level;
    this.fit(this.viewport.renderer);
    return true;
  }

  private fit(renderer: WebGLRenderer): void {
    const share = this.shares[this.level];
    const shown = renderer.getDrawingBufferSize(this.size);
    const [x, y] = [Math.ceil(shown.x * share), Math.ceil(shown.y * share)];
    this.target.setSize(x, y);
    this.halves.forEach((half, level) => {
      const part = 2 ** (level + 1);
      half.setSize(Math.max(1, Math.ceil(x / part)), Math.max(1, Math.ceil(y / part)));
    });
  }
}
