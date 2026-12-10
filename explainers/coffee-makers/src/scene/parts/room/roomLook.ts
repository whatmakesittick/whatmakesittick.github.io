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
  readonly tiles: Sheen;
  readonly cabinet: string;
  readonly light: RoomLightLook;
}

const LOOKS: Readonly<Record<Scheme, RoomLook>> = {
  dark: {
    wideShadow: { blur: 0.035, opacity: 0.5, lean: 0.1 },
    tightShadow: { blur: 0.006, opacity: 0.65, lean: 0 },
    stone: { base: '#2b2826', cloud: '#4d4741', vein: '#b9ad9e', grain: '#141210' },
    counter: { roughness: 0.4, envMapIntensity: 0.9 },
    tile: { glaze: '#28363b', grout: '#1a1f22', shade: 0.07 },
    tiles: { roughness: 0.16, envMapIntensity: 0.8 },
    cabinet: '#2a2622',
    light: { window: '#ffbd7a', gain: 1.6, corner: 0.45, lip: 0.55, falloff: 0.4 },
  },
  light: {
    wideShadow: { blur: 0.045, opacity: 0.3, lean: 0.1 },
    tightShadow: { blur: 0.007, opacity: 0.45, lean: 0 },
    stone: { base: '#ebe7e1', cloud: '#fbfaf7', vein: '#8e867b', grain: '#b8b1a6' },
    counter: { roughness: 0.32, envMapIntensity: 0.6 },
    tile: { glaze: '#f6f4f0', grout: '#d8d3ca', shade: 0.04 },
    tiles: { roughness: 0.14, envMapIntensity: 0.5 },
    cabinet: '#e7e2d9',
    light: { window: '#fff0da', gain: 0.6, corner: 0.3, lip: 0.4, falloff: 0.15 },
  },
};

export const ROOM_LOOK = LOOKS[activeScheme()];
