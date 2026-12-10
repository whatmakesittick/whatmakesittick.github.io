import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { StonePaint, TilePaint } from './canvasTexture';
import type { ShadowLayer } from './contactShadows';
import type { RoomLightLook } from './roomLight';

interface Sheen {
  readonly roughness: number;
  readonly envMapIntensity: number;
}

interface RoomLook {
  readonly wideShadow: ShadowLayer;
  readonly tightShadow: ShadowLayer;
  readonly stone: StonePaint;
  readonly counter: Sheen;
  readonly tile: TilePaint;
  readonly floor: TilePaint;
  readonly tiles: Sheen;
  readonly cabinet: string;
  readonly seam: string;
  readonly light: RoomLightLook;
  readonly beans: string;
}

const LOOKS: Readonly<Record<Scheme, RoomLook>> = {
  dark: {
    wideShadow: [0.035, 0.5, 0.1],
    tightShadow: [0.006, 0.65, 0],
    stone: ['#2b2826', '#4d4741', '#958a7d'],
    counter: { roughness: 0.34, envMapIntensity: 0.9 },
    tile: ['#28363b', '#1a1f22', 0.07],
    floor: ['#36312d', '#2a2623', 0.05],
    tiles: { roughness: 0.16, envMapIntensity: 0.8 },
    cabinet: '#2a2622',
    seam: '#151311',
    light: ['#ffbd7a', 3, 0.45, 0.55, 0.4],
    beans: '#3d2518',
  },
  light: {
    wideShadow: [0.045, 0.4, 0.1],
    tightShadow: [0.007, 0.62, 0],
    stone: ['#ebe7e1', '#fbfaf7', '#8e867b'],
    counter: { roughness: 0.3, envMapIntensity: 0.6 },
    tile: ['#f6f4f0', '#d8d3ca', 0.04],
    floor: ['#e6e1d9', '#d8d2c8', 0.03],
    tiles: { roughness: 0.14, envMapIntensity: 0.5 },
    cabinet: '#e7e2d9',
    seam: '#8f877b',
    light: ['#fff0da', 1.1, 0.3, 0.4, 0.15],
    beans: '#4a2d1b',
  },
};

export const ROOM_LOOK = LOOKS[activeScheme()];
export const FLOOR_Y = -0.9;
export const RUN = { half: 0.775, front: 0.275, panel: 0.018, gap: 0.0015 } as const;
