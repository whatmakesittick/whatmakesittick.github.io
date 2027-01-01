import { Color } from 'three';
import { clamp, lerp } from '@core/math';
import { SKY, SUNLIGHT } from '../../theme';
import { undeveloped } from '../shaders/filmShader';

interface Tone {
  readonly tone: string;
  readonly power: number;
}

interface Hour {
  readonly sun: Tone;
  readonly sky: Tone;
  readonly earth: Tone;
  readonly top: string;
  readonly low: string;
  readonly band: string;
  readonly middle: string;
  readonly glow: number;
  readonly night: number;
  readonly stars: number;
  readonly daySky: number;
  readonly duskSky: number;
  readonly hazeKm: number;
}

type Row = readonly [elevationDeg: number, hour: Hour];

const NIGHT: Hour = {
  sun: { tone: SUNLIGHT.low, power: 0 },
  sky: { tone: '#32446e', power: 0.13 },
  earth: { tone: '#140d0a', power: 0.05 },
  top: SKY.nightTop,
  low: SKY.nightLow,
  band: SKY.nightLow,
  middle: SKY.nightLow,
  glow: 0,
  night: 1,
  stars: 1,
  daySky: 0,
  duskSky: 0.003,
  hazeKm: 60,
};

const DEEP_DUSK: Hour = {
  ...NIGHT,
  sky: { tone: '#3b4a78', power: 0.18 },
  top: '#10172f',
  low: '#2b2c4a',
  band: '#8a4a3c',
  middle: '#3d3452',
  glow: 0.55,
  stars: 0.5,
  daySky: 0,
  duskSky: 0.03,
};

const DUSK: Hour = {
  sun: { tone: SUNLIGHT.low, power: 0 },
  sky: { tone: '#7c86b4', power: 0.34 },
  earth: { tone: '#2a1c1a', power: 0.08 },
  top: SKY.duskTop,
  low: '#6d5f7c',
  band: SKY.duskLow,
  middle: SKY.duskMiddle,
  glow: 1,
  night: 0.9,
  stars: 0,
  daySky: 0,
  duskSky: 0.16,
  hazeKm: 60,
};

const SUNSET: Hour = {
  sun: { tone: '#ff8a4a', power: 0.7 },
  sky: { tone: '#93a2c6', power: 0.62 },
  earth: { tone: '#4a3a33', power: 0.24 },
  top: '#33508c',
  low: '#b59a9a',
  band: '#ffb27a',
  middle: '#b0869a',
  glow: 0.9,
  night: 0.55,
  stars: 0,
  daySky: 0,
  duskSky: 0.3,
  hazeKm: 45,
};

const LOW_SUN: Hour = {
  sun: { tone: SUNLIGHT.low, power: 1.9 },
  sky: { tone: '#adbedb', power: 1.25 },
  earth: { tone: '#5a4f48', power: 0.5 },
  top: '#3a6aa6',
  low: '#c6cbcf',
  band: '#ffd9ad',
  middle: '#c3c0c8',
  glow: 0.5,
  night: 0.15,
  stars: 0,
  daySky: 0.3,
  duskSky: 0,
  hazeKm: 34,
};

const DAY: Hour = {
  sun: { tone: SUNLIGHT.high, power: 2.7 },
  sky: { tone: '#bccfe8', power: 1 },
  earth: { tone: '#6b655f', power: 0.4 },
  top: SKY.dayTop,
  low: SKY.dayLow,
  band: SKY.dayLow,
  middle: SKY.dayLow,
  glow: 0,
  night: 0,
  stars: 0,
  daySky: 0.36,
  duskSky: 0,
  hazeKm: 34,
};

const HOURS: readonly Row[] = [
  [-18, NIGHT],
  [-9, DEEP_DUSK],
  [-3, DUSK],
  [1, SUNSET],
  [10, LOW_SUN],
  [28, DAY],
];

type ColorKey = 'top' | 'low' | 'band' | 'middle';
type ToneKey = 'sun' | 'sky' | 'earth';
type NumberKey = 'glow' | 'night' | 'stars' | 'daySky' | 'duskSky' | 'hazeKm';

const COLOR_KEYS: readonly ColorKey[] = ['top', 'low', 'band', 'middle'];
const TONE_KEYS: readonly ToneKey[] = ['sun', 'sky', 'earth'];
const NUMBER_KEYS: readonly NumberKey[] = ['glow', 'night', 'stars', 'daySky', 'duskSky', 'hazeKm'];

export type Daylight = Record<ColorKey | ToneKey, Color> & Record<NumberKey, number>;

interface ReadHour extends Daylight {
  readonly from: number;
}

function read([from, hour]: Row): ReadHour {
  const light = { from } as Record<string, Color | number>;
  COLOR_KEYS.forEach((key) => {
    light[key] = undeveloped(hour[key]);
  });
  TONE_KEYS.forEach((key) => {
    light[key] = new Color(hour[key].tone).multiplyScalar(hour[key].power);
  });
  NUMBER_KEYS.forEach((key) => {
    light[key] = hour[key];
  });
  return light as unknown as ReadHour;
}

const READ_HOURS = HOURS.map(read);

export function createDaylight(): Daylight {
  return read(HOURS[0]);
}

export function lightInto(light: Daylight, elevationDeg: number): Daylight {
  const next = READ_HOURS.findIndex(({ from }) => from > elevationDeg);
  const over = next < 0 ? READ_HOURS.length - 1 : Math.max(1, next);
  const [low, high] = [READ_HOURS[over - 1], READ_HOURS[over]];
  const share = clamp((elevationDeg - low.from) / (high.from - low.from), 0, 1);
  [...COLOR_KEYS, ...TONE_KEYS].forEach((key) => light[key].lerpColors(low[key], high[key], share));
  NUMBER_KEYS.forEach((key) => {
    light[key] = lerp(low[key], high[key], share);
  });
  return light;
}
