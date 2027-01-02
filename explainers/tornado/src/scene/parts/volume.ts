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
}

export class Volume {
  readonly target: WebGL3DRenderTarget;
  private readonly scene = new Scene();
  private readonly lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: ShaderMaterial;
  private readonly uSlice = { value: 0 };
  private next = 0;
  private stale = false;

  constructor(geometry: BufferGeometry, options: VolumeOptions) {
    const { size, fragmentShader, uniforms, tiled = false } = options;
    this.target = new WebGL3DRenderTarget(...size, {
      format: RGBAFormat,
      type: tiled ? UnsignedByteType : HalfFloatType,
      minFilter: tiled ? LinearMipmapNearestFilter : LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
    });
    const { texture } = this.target;
    if (tiled) {
      texture.wrapS = RepeatWrapping;
      texture.wrapT = RepeatWrapping;
      texture.wrapR = RepeatWrapping;
      texture.generateMipmaps = true;
    }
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
    return this.target.texture;
  }

  get isDone(): boolean {
    return this.next >= this.target.depth;
  }

  restart(): void {
    this.next = 0;
    this.stale = false;
  }

  renew(): void {
    if (this.isDone) this.restart();
    else this.stale = true;
  }

  compile(renderer: WebGLRenderer): Promise<unknown> {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target, 0);
    const compiled = renderer.compileAsync(this.scene, this.lens);
    renderer.setRenderTarget(before);
    return compiled;
  }

  draw(renderer: WebGLRenderer, slices: number): void {
    const { depth } = this.target;
    const end = Math.min(this.next + slices, depth);
    for (; this.next < end; this.next += 1) {
      this.texture.mipmapsAutoUpdate = this.next === depth - 1;
      this.uSlice.value = (this.next + 0.5) / depth;
      renderer.setRenderTarget(this.target, this.next);
      renderer.render(this.scene, this.lens);
    }
    if (this.isDone && this.stale) this.restart();
  }

  dispose(): void {
    this.target.dispose();
    this.material.dispose();
  }
}
