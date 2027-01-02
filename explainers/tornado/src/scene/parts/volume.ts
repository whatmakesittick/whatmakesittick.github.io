import {
  HalfFloatType,
  LinearFilter,
  LinearMipmapNearestFilter,
  Mesh,
  OrthographicCamera,
  RGBAFormat,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  WebGL3DRenderTarget,
} from 'three';
import type { BufferGeometry, IUniform, WebGLRenderer } from 'three';
import { COVER_VERTEX } from '../shaders/noiseShader';

export interface VolumeOptions {
  readonly size: readonly [number, number, number];
  readonly fragmentShader: string;
  readonly uniforms: Record<string, IUniform>;
  readonly tiled?: boolean;
  readonly paired?: boolean;
}

function sliced({ size, tiled = false }: VolumeOptions): WebGL3DRenderTarget {
  const target = new WebGL3DRenderTarget(...size, {
    format: RGBAFormat,
    type: tiled ? UnsignedByteType : HalfFloatType,
    minFilter: tiled ? LinearMipmapNearestFilter : LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  });
  if (!tiled) return target;
  const { texture } = target;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.wrapR = RepeatWrapping;
  texture.generateMipmaps = true;
  return target;
}

export class Volume {
  private readonly targets: WebGL3DRenderTarget[];
  private readonly scene = new Scene();
  private readonly lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: ShaderMaterial;
  private readonly uSlice = { value: 0 };
  private next = 0;

  constructor(geometry: BufferGeometry, options: VolumeOptions) {
    const { fragmentShader, uniforms, paired = false } = options;
    this.targets = Array.from({ length: paired ? 2 : 1 }, () => sliced(options));
    this.material = new ShaderMaterial({
      vertexShader: COVER_VERTEX,
      fragmentShader,
      uniforms: { ...uniforms, uSlice: this.uSlice },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const sheet = new Mesh(geometry, this.material);
    sheet.frustumCulled = false;
    this.scene.add(sheet);
  }

  get texture() {
    return this.targets[0].texture;
  }

  get baked() {
    return this.canvas.texture;
  }

  get isDone(): boolean {
    return this.next >= this.canvas.depth;
  }

  restart(): void {
    this.next = 0;
  }

  show(): void {
    this.targets.reverse();
  }

  private get canvas(): WebGL3DRenderTarget {
    return this.targets[this.targets.length - 1];
  }

  compile(renderer: WebGLRenderer): Promise<unknown> {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.canvas, 0);
    const compiled = renderer.compileAsync(this.scene, this.lens);
    renderer.setRenderTarget(before);
    return compiled;
  }

  draw(renderer: WebGLRenderer, slices: number): void {
    const { canvas } = this;
    const { depth, texture } = canvas;
    const end = Math.min(this.next + slices, depth);
    for (; this.next < end; this.next += 1) {
      texture.mipmapsAutoUpdate = this.next === depth - 1;
      this.uSlice.value = (this.next + 0.5) / depth;
      renderer.setRenderTarget(canvas, this.next);
      renderer.render(this.scene, this.lens);
    }
  }

  dispose(): void {
    this.targets.forEach((target) => target.dispose());
    this.material.dispose();
  }
}
