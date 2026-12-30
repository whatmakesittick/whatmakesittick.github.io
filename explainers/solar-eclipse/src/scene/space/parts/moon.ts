import { Mesh, SphereGeometry } from 'three';
import type { Group, IUniform, Texture } from 'three';
import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import { MOON_RADIUS } from '../../../model';
import type { SpaceMaps } from '../../worlds';
import { LAYERS } from '../constants';
import { level, shaded } from '../context';
import type { SpaceContext } from '../context';
import { MOON_FRAGMENT, MOON_VERTEX } from '../shaders/moon';
import { canvasOf, pictureOf } from './pictures';

type Bowl = readonly (readonly [offset: number, tone: string])[];

const SEGMENTS = [112, 72] as const;
const PAINTED = { width: 1024, height: 512, craters: 1100, batch: 200, seed: 1969 } as const;
const GROUND = { color: '#a8a198', relief: '#808080' } as const;
const BRIGHT_SHARE = 0.2;
const SOIL = { bright: '232,226,214', dull: '104,100,96' } as const;
const BOWL_REACH = 1.5;

function reliefBowl(deep: number): Bowl {
  return [
    [0, `rgba(40,40,40,${deep})`],
    [0.5, `rgba(60,60,60,${deep})`],
    [0.68, `rgba(215,215,215,${deep})`],
    [1, 'rgba(160,160,160,0)'],
  ];
}

function* paintedMoon(): Steps<Record<'color' | 'relief', HTMLCanvasElement>> {
  const { width, height, craters, batch, seed } = PAINTED;
  const [color, relief] = [canvasOf(width, height), canvasOf(width, height)];
  const random = seededRandom(seed);
  const pictures = { color: color.canvas, relief: relief.canvas };
  if (!color.context || !relief.context) return pictures;
  color.context.fillStyle = GROUND.color;
  color.context.fillRect(0, 0, width, height);
  relief.context.fillStyle = GROUND.relief;
  relief.context.fillRect(0, 0, width, height);
  for (let crater = 0; crater < craters; crater += 1) {
    const latitude = Math.asin(2 * random() - 1);
    const [x, y] = [random() * width, (0.5 - latitude / Math.PI) * height];
    const radius = 1.6 + 26 * random() ** 7;
    const wide = radius / Math.max(0.15, Math.cos(latitude));
    const paint = (context: CanvasRenderingContext2D, bowl: Bowl) => {
      const tones = context.createRadialGradient(0, 0, 0, 0, 0, BOWL_REACH);
      bowl.forEach(([offset, tone]) => tones.addColorStop(offset, tone));
      context.setTransform(wide, 0, 0, radius, x, y);
      context.fillStyle = tones;
      context.fillRect(-BOWL_REACH, -BOWL_REACH, 2 * BOWL_REACH, 2 * BOWL_REACH);
    };
    const deep = 0.2 + 0.3 * random();
    paint(relief.context, reliefBowl(deep));
    const soil = random() < BRIGHT_SHARE ? SOIL.bright : SOIL.dull;
    paint(color.context, [
      [0, `rgba(${soil},${0.35 * deep})`],
      [1, `rgba(${soil},0)`],
    ]);
    if (crater % batch === batch - 1) yield;
  }
  return pictures;
}

export interface Moon {
  readonly mesh: Mesh;
  readonly colour: IUniform<Texture>;
  dress(maps: SpaceMaps): Steps<void>;
  show(dressed: number): void;
}

export function* buildMoon(context: SpaceContext, stage: Group): Steps<Moon> {
  const { tracker, software } = context;
  const painted = yield* paintedMoon();
  const picture = (image: ImageBitmap | HTMLCanvasElement, isColor: boolean) =>
    tracker.track(pictureOf(image, software, isColor));
  const [color, relief] = [picture(painted.color, true), picture(painted.relief, false)];
  yield* context.upload(color, relief);
  const uniforms = {
    uColour: { value: color },
    uRelief: { value: relief },
    uColourWas: { value: color },
    uReliefWas: { value: relief },
    uDressed: level(),
  };
  const material = shaded(context, 'moon', uniforms, {
    vertexShader: MOON_VERTEX,
    fragmentShader: MOON_FRAGMENT,
  });
  const mesh = new Mesh(tracker.track(new SphereGeometry(MOON_RADIUS, ...SEGMENTS)), material);
  mesh.name = 'moon';
  mesh.renderOrder = LAYERS.moon;
  stage.add(mesh);
  return {
    mesh,
    colour: uniforms.uColour,
    *dress({ moon }) {
      const [real, heights] = [picture(moon.color, true), picture(moon.relief, false)];
      yield* context.upload(real, heights);
      uniforms.uColour.value = real;
      uniforms.uRelief.value = heights;
    },
    show(dressed) {
      uniforms.uDressed.value = dressed;
      if (dressed < 1 || uniforms.uColourWas.value === uniforms.uColour.value) return;
      uniforms.uColourWas.value = uniforms.uColour.value;
      uniforms.uReliefWas.value = uniforms.uRelief.value;
      color.dispose();
      relief.dispose();
    },
  };
}
