import {
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  Texture,
  WebGLRenderTarget,
} from 'three';
import type { WebGLRenderer } from 'three';
import type { ResourceTracker } from '@core/scene/resources';
import { FADE_S } from '../constants';
import { coveringTriangle } from '@core/scene/geometry/fullscreen';
import type { PictureId, Pictures } from '../geometry/pictures';
import { PRINT_FRAGMENT, PRINT_VERTEX } from '../shaders/printShader';
import type { Uniforms } from './context';
import { Easing } from './easing';

const SHARPNESS = { software: 1, full: 4 } as const;
const PRINT_SIZE = 1024;

interface Plate {
  readonly uniform: string;
  readonly tone: PictureId;
  readonly height: PictureId;
  readonly toneShare: number;
}

const PLATES: readonly Plate[] = [
  { uniform: 'uLayers', tone: 'layers', height: 'layersHeight', toneShare: 0.4 },
  { uniform: 'uBlocks', tone: 'blocks', height: 'blocksHeight', toneShare: 0.4 },
  { uniform: 'uCrust', tone: 'crust', height: 'crustHeight', toneShare: 0 },
];
const SKIES = { uDaySky: 'day', uDuskSky: 'dusk' } as const satisfies Record<string, PictureId>;
const MELT = 'uMelt';

function textureOf(image: ImageBitmap): Texture {
  const texture = new Texture(image);
  texture.flipY = false;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export class Gallery {
  readonly uniforms: Uniforms;
  private readonly tracker: ResourceTracker;
  private readonly hung: Easing;
  private readonly sharpness: number;
  private readonly prints = new Map<Plate, WebGLRenderTarget>();
  private pictures: Pictures | null = null;

  constructor(tracker: ResourceTracker, stillness: boolean, software: boolean) {
    const blank = tracker.track(new DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1));
    blank.needsUpdate = true;
    this.tracker = tracker;
    this.hung = new Easing(FADE_S.hung, stillness);
    this.sharpness = software ? SHARPNESS.software : SHARPNESS.full;
    this.uniforms = { uHung: { value: 0 } };
    [...Object.keys(SKIES), ...PLATES.map(({ uniform }) => uniform), MELT].forEach((name) => {
      this.uniforms[name] = { value: blank };
    });
  }

  hang(pictures: Pictures, renderer: WebGLRenderer): void {
    const { tracker, uniforms } = this;
    this.pictures = pictures;
    Object.values(pictures).forEach((picture) => tracker.track({ dispose: () => picture.close() }));
    Object.entries(SKIES).forEach(([name, id]) => {
      const sky = tracker.track(textureOf(pictures[id]));
      sky.wrapT = ClampToEdgeWrapping;
      uniforms[name].value = sky;
    });
    const melt = tracker.track(textureOf(pictures.melt));
    melt.format = RedFormat;
    melt.anisotropy = this.sharpness;
    uniforms[MELT].value = melt;
    PLATES.forEach((plate) => {
      const print = new WebGLRenderTarget(PRINT_SIZE, PRINT_SIZE, {
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: LinearMipmapLinearFilter,
        magFilter: LinearFilter,
        wrapS: RepeatWrapping,
        wrapT: RepeatWrapping,
        anisotropy: this.sharpness,
      });
      this.prints.set(plate, tracker.track(print));
      uniforms[plate.uniform].value = print.texture;
    });
    this.print(renderer);
    this.hung.restart();
    uniforms.uHung.value = this.hung.value;
  }

  print(renderer: WebGLRenderer): void {
    const { pictures } = this;
    if (!pictures) return;
    const press = new ShaderMaterial({
      vertexShader: PRINT_VERTEX,
      fragmentShader: PRINT_FRAGMENT,
      uniforms: { uTone: { value: null }, uHeight: { value: null }, uToneShare: { value: 0 } },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const sheet = new Mesh(coveringTriangle(), press);
    sheet.frustumCulled = false;
    const lens = new OrthographicCamera();
    const shown = renderer.getRenderTarget();
    this.prints.forEach((print, { tone, height, toneShare }) => {
      const plates = [textureOf(pictures[tone]), textureOf(pictures[height])];
      [press.uniforms.uTone.value, press.uniforms.uHeight.value] = plates;
      press.uniforms.uToneShare.value = toneShare;
      renderer.setRenderTarget(print);
      renderer.render(sheet, lens);
      plates.forEach((plate) => plate.dispose());
    });
    renderer.setRenderTarget(shown);
    sheet.geometry.dispose();
    press.dispose();
  }

  update(deltaSeconds: number): boolean {
    if (!this.hung.advance(deltaSeconds)) return false;
    this.uniforms.uHung.value = this.hung.value;
    return true;
  }
}
