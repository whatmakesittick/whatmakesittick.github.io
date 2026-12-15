import {
  CanvasTexture,
  Color,
  DataTexture,
  EquirectangularReflectionMapping,
  RGBAFormat,
  SRGBColorSpace,
} from 'three';
import type { Texture } from 'three';
import { FULL_TURN } from '@core/math';
import type { ResourceTracker } from '@core/scene/resources';
import { LOOK, PALETTE, SUN_DIRECTION } from './look';
import { SKY_DOME } from './sky';

const SIZE = { width: 512, height: 256 } as const;
const HORIZON = SIZE.height / 2;
const SKY_STOPS = 16;
const COLUMN = 4;
const WALLS = { heel: 2.6, toe: 0.45, floor: 0.1 } as const;
const GLOW = { width: 0.4, height: 0.3 } as const;
const SHADE = { top: 1.15, foot: 0.55, water: 0.7, deep: 0.35 } as const;
const BYTE = 255;

function style(hex: string, scale = 1): string {
  return new Color(hex).multiplyScalar(scale).getStyle();
}

function skyBand(context: CanvasRenderingContext2D): void {
  const gradient = context.createLinearGradient(0, 0, 0, HORIZON);
  const zenith = new Color(PALETTE.zenith);
  const horizon = new Color(PALETTE.horizon);
  const band = new Color(LOOK.sky.band);
  const line = new Color(LOOK.sky.line);
  for (let stop = 0; stop <= SKY_STOPS; stop += 1) {
    const share = stop / SKY_STOPS;
    const up = Math.cos((share * Math.PI) / 2);
    gradient.addColorStop(
      share,
      horizon
        .clone()
        .lerp(zenith, up ** LOOK.sky.curve)
        .lerp(band, Math.exp(-up * SKY_DOME.bandFalloff) * LOOK.sky.bandStrength)
        .lerp(line, Math.exp(-up * SKY_DOME.lineFalloff) * LOOK.sky.lineStrength)
        .getStyle(),
    );
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, SIZE.width, HORIZON);
}

function glow(context: CanvasRenderingContext2D): void {
  const [x, , z] = SUN_DIRECTION;
  const centre = (Math.atan2(z, x) / FULL_TURN + 0.5) * SIZE.width;
  const radius = GLOW.width * SIZE.width;
  [-1, 0, 1].forEach((turn) => {
    const at = centre + turn * SIZE.width;
    const gradient = context.createRadialGradient(at, HORIZON, 0, at, HORIZON, radius);
    gradient.addColorStop(0, new Color(LOOK.sky.glow).getStyle());
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.save();
    context.globalAlpha = LOOK.sky.glowStrength;
    context.translate(at, HORIZON);
    context.scale(1, (GLOW.height * SIZE.height) / radius);
    context.translate(-at, -HORIZON);
    context.fillStyle = gradient;
    context.fillRect(at - radius, HORIZON - radius, 2 * radius, radius);
    context.restore();
  });
}

function wallTop(column: number): number {
  const across = Math.sin((column / SIZE.width - 0.5) * FULL_TURN);
  const elevation = Math.max(
    Math.atan(WALLS.heel * Math.max(-across, 0)),
    Math.atan(WALLS.toe * Math.max(across, 0)),
    WALLS.floor,
  );
  return HORIZON - (elevation / Math.PI) * SIZE.height;
}

function walls(context: CanvasRenderingContext2D, from: number, to: number, hex: string): void {
  const gradient = context.createLinearGradient(0, 0, 0, HORIZON);
  gradient.addColorStop(0, style(hex, LOOK.wallLight * SHADE.top));
  gradient.addColorStop(1, style(hex, LOOK.wallLight * SHADE.foot));
  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(from, HORIZON);
  for (let column = from; column <= to; column += COLUMN) context.lineTo(column, wallTop(column));
  context.lineTo(to, HORIZON);
  context.closePath();
  context.fill();
}

function river(context: CanvasRenderingContext2D): void {
  const gradient = context.createLinearGradient(0, HORIZON, 0, SIZE.height);
  gradient.addColorStop(0, style(PALETTE.haze, SHADE.water));
  gradient.addColorStop(0.3, style(PALETTE.water));
  gradient.addColorStop(1, style(PALETTE.water, SHADE.deep));
  context.fillStyle = gradient;
  context.fillRect(0, HORIZON, SIZE.width, SIZE.height - HORIZON);
}

function paintGorge(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  skyBand(context);
  glow(context);
  walls(context, 0, SIZE.width / 2, PALETTE.rock);
  walls(context, SIZE.width / 2, SIZE.width, PALETTE.forest);
  river(context);
}

function flatEnvironment(): Texture {
  const { r, g, b } = new Color(PALETTE.haze).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
  const texture = new DataTexture(
    new Uint8Array([r, g, b, 1].map((channel) => Math.round(channel * BYTE))),
    1,
    1,
    RGBAFormat,
  );
  texture.needsUpdate = true;
  return texture;
}

export function gorgeEnvironment(tracker: ResourceTracker): Texture {
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  const texture = canvas ? new CanvasTexture(canvas) : flatEnvironment();
  if (canvas) {
    canvas.width = SIZE.width;
    canvas.height = SIZE.height;
    paintGorge(canvas);
  }
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = SRGBColorSpace;
  return tracker.track(texture);
}
