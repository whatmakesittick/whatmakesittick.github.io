import { Color, PerspectiveCamera, Vector4 } from 'three';
import type { SceneShell } from '@core/scene/shell';
import { toRadians } from '@core/math';
import { CLOSE_UP } from '../theme';
import type { CloseUpSubject } from './assembly';
import type { FireworkLight } from './lighting';

type PictureShell = Pick<SceneShell, 'scene' | 'viewport'>;

const LENS_DEGREES = 20;
const FRAME = { height: 172, middle: -5 } as const;
const REACH = 200;
const LEAST_PIXEL_RATIO = 2;

function straightOn(): PerspectiveCamera {
  const distance = FRAME.height / 2 / Math.tan(toRadians(LENS_DEGREES / 2));
  const camera = new PerspectiveCamera(LENS_DEGREES, 1, distance - REACH, distance + REACH);
  camera.position.set(0, FRAME.middle, distance);
  camera.updateMatrixWorld();
  return camera;
}

export class CloseUpPicture {
  private readonly shell: PictureShell;
  private readonly light: FireworkLight;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D | null;
  private readonly camera = straightOn();
  private readonly ground = new Color(CLOSE_UP.ground);
  private readonly fullView = new Vector4();
  private drawn = '';

  constructor(shell: PictureShell, light: FireworkLight, canvas: HTMLCanvasElement) {
    this.shell = shell;
    this.light = light;
    this.canvas = canvas;
    this.context = canvas.getContext('2d', { alpha: false });
  }

  refresh(subject: CloseUpSubject, width: number): boolean {
    const side = this.sideFor(width);
    const wanted = `${subject.look()} ${side}`;
    if (side === 0 || wanted === this.drawn) return false;
    this.drawn = wanted;
    subject.showAlone(() => this.light.asIn('bench', () => this.draw(side)));
    return true;
  }

  private sideFor(width: number): number {
    const { renderer, quality } = this.shell.viewport;
    const { width: most, height: tallest } = renderer.domElement;
    const ratio = quality.software
      ? renderer.getPixelRatio()
      : Math.max(devicePixelRatio, LEAST_PIXEL_RATIO);
    return Math.min(Math.round(width * ratio), most, tallest);
  }

  private draw(side: number): void {
    const { scene, viewport } = this.shell;
    const { renderer } = viewport;
    const { background } = scene;
    const corner = side / renderer.getPixelRatio();
    renderer.getViewport(this.fullView);
    scene.background = this.ground;
    renderer.setViewport(0, 0, corner, corner);
    renderer.setScissor(0, 0, corner, corner);
    renderer.setScissorTest(true);
    renderer.render(scene, this.camera);
    renderer.setScissorTest(false);
    renderer.setViewport(this.fullView);
    scene.background = background;
    this.copy(renderer.domElement, side);
  }

  private copy(buffer: HTMLCanvasElement, side: number): void {
    const { canvas, context } = this;
    if (canvas.width !== side) canvas.width = side;
    if (canvas.height !== side) canvas.height = side;
    context?.drawImage(buffer, 0, buffer.height - side, side, side, 0, 0, side, side);
  }
}
