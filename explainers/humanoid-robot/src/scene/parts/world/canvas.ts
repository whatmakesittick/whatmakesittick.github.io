import { CanvasTexture, SRGBColorSpace, Texture } from 'three';

export type Painter = (paint: CanvasRenderingContext2D, width: number, height: number) => void;

export function painted(width: number, height: number, painter: Painter): Texture {
  if (typeof document === 'undefined') return new Texture();
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const paint = element.getContext('2d');
  if (paint) painter(paint, width, height);
  const texture = new CanvasTexture(element);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
