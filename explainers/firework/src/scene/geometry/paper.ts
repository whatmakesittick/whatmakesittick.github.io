import { RepeatWrapping, SphereGeometry, Vector3 } from 'three';
import type { CanvasTexture } from 'three';
import { FULL_TURN, clamp, lerp } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import { paintedTexture } from './canvas';

const SEED = 811;
const WIDTH = 1024;
const HEIGHT = 512;
const STRIPS = 74;
const STRIP = { halfWidth: 0.16, shortest: 0.9, longest: 1.7, steps: 14 } as const;
const FIBRES = 7;
const KRAFT = [178, 138, 88] as const;
const BASE = '#a37d4d';
const CAP = '#b08a57';
const TONE = { darkest: 0.8, lightest: 1.12 } as const;
const COPIES = [-WIDTH, 0, WIDTH];
const EDGE_ROWS = 40;
const POLE_HEIGHT = 0.93;
const CAP_ROWS = 44;
const CAP_FOLDS = 22;

type Spot = readonly [x: number, y: number];

function randomDirection(random: Random): Vector3 {
  const y = random() * 2 - 1;
  const turn = random() * FULL_TURN;
  const flat = Math.sqrt(1 - y * y);
  return new Vector3(Math.cos(turn) * flat, y, Math.sin(turn) * flat);
}

function spotOf({ x, y, z }: Vector3, beside: number): Spot {
  const raw = (Math.atan2(z, -x) / FULL_TURN) * WIDTH;
  const wrapped = raw - WIDTH * Math.round((raw - beside) / WIDTH);
  return [wrapped, (Math.acos(clamp(y, -1, 1)) / Math.PI) * HEIGHT];
}

function meetsPole(start: Vector3, side: Vector3, length: number): boolean {
  return Array.from({ length: STRIP.steps + 1 }, (_, step) => {
    const turn = (step / STRIP.steps) * length;
    return Math.abs(start.y * Math.cos(turn) + side.y * Math.sin(turn));
  }).some((height) => height > POLE_HEIGHT);
}

function strip(random: Random): (across: number) => Spot[] {
  const axis = randomDirection(random);
  const along = new Vector3().crossVectors(axis, randomDirection(random)).normalize();
  const side = new Vector3().crossVectors(axis, along);
  const length = lerp(STRIP.shortest, STRIP.longest, random());
  if (meetsPole(along, side, length)) return strip(random);
  return (across) => {
    let beside = spotOf(along, 0)[0];
    return Array.from({ length: STRIP.steps + 1 }, (_, step) => {
      const turn = (step / STRIP.steps) * length;
      const place = along
        .clone()
        .multiplyScalar(Math.cos(turn))
        .addScaledVector(side, Math.sin(turn))
        .addScaledVector(axis, across * STRIP.halfWidth)
        .normalize();
      const spot = spotOf(place, beside);
      beside = spot[0];
      return spot;
    });
  };
}

function trace(context: CanvasRenderingContext2D, spots: readonly Spot[], shift: number): void {
  context.beginPath();
  spots.forEach(([x, y]) => context.lineTo(x + shift, y));
}

function paintStrip(context: CanvasRenderingContext2D, random: Random): void {
  const line = strip(random);
  const outline = [...line(1), ...line(-1).reverse()];
  const tone = lerp(TONE.darkest, TONE.lightest, random());
  const fibres = Array.from({ length: FIBRES }, () => line(random() * 1.9 - 0.95));
  const [red, green, blue] = KRAFT.map((channel) => Math.round(channel * tone));
  COPIES.forEach((shift) => {
    trace(context, outline, shift);
    context.closePath();
    context.fillStyle = `rgb(${red},${green},${blue})`;
    context.lineWidth = 5;
    context.strokeStyle = 'rgba(48,29,10,.2)';
    context.stroke();
    context.lineWidth = 2;
    context.stroke();
    context.fill();
    context.lineWidth = 0.7;
    fibres.forEach((spots, index) => {
      trace(context, spots, shift);
      context.strokeStyle = index % 2 ? 'rgba(70,44,18,.16)' : 'rgba(255,232,190,.13)';
      context.stroke();
    });
  });
}

function paintCap(context: CanvasRenderingContext2D, top: number): void {
  context.fillStyle = 'rgba(48,29,10,.35)';
  context.fillRect(0, top - 2, WIDTH, CAP_ROWS + 4);
  context.fillStyle = CAP;
  context.fillRect(0, top, WIDTH, CAP_ROWS);
  context.fillStyle = 'rgba(70,44,18,.22)';
  for (let fold = 0; fold < CAP_FOLDS; fold += 1) {
    context.fillRect((fold / CAP_FOLDS) * WIDTH, top, 5, CAP_ROWS);
  }
}

export function woundTexture(): CanvasTexture {
  const texture = paintedTexture(64, 64, (context) => {
    context.fillStyle = '#c8bfb4';
    context.fillRect(0, 0, 64, 64);
    context.lineWidth = 1.6;
    [-64, 0, 64].forEach((shift) => {
      context.beginPath();
      context.moveTo(shift - 8, -8);
      context.lineTo(shift + 72, 72);
      context.strokeStyle = 'rgba(20,15,10,.75)';
      context.stroke();
    });
  });
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(2, 9);
  return texture;
}

export function kraftTexture(): CanvasTexture {
  const random = seededRandom(SEED);
  return paintedTexture(WIDTH, HEIGHT, (context) => {
    context.fillStyle = BASE;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    for (let count = 0; count < STRIPS; count += 1) paintStrip(context, random);
    [0, HEIGHT - CAP_ROWS].forEach((top) => paintCap(context, top));
  });
}

export function layeredEdgeTexture(paperShare: number): CanvasTexture {
  const random = seededRandom(SEED);
  return paintedTexture(4, 128, (context) => {
    const paper = 128 * paperShare;
    context.fillStyle = '#c79f68';
    context.fillRect(0, 0, 4, 128);
    context.fillStyle = '#b18a55';
    context.fillRect(0, 0, 4, paper);
    for (let row = 0; row < EDGE_ROWS; row += 1) {
      const isPaper = row % 2 === 0;
      const y = isPaper ? random() * paper : lerp(paper, 128, random());
      context.fillStyle = `rgba(72,44,18,${(isPaper ? 0.25 : 0.12) + random() * 0.3})`;
      context.fillRect(0, y, 4, 0.8 + random() * 1.8);
    }
    context.fillStyle = 'rgba(52,30,10,.75)';
    context.fillRect(0, paper - 1.5, 4, 2.5);
  });
}

export function sphereSide(
  radius: number,
  start: number,
  turns: number,
  rows: number,
): SphereGeometry {
  const geometry = new SphereGeometry(radius, turns, rows, start, Math.PI);
  const uv = geometry.getAttribute('uv');
  for (let index = 0; index < uv.count; index += 1) {
    uv.setX(index, (start + uv.getX(index) * Math.PI) / FULL_TURN);
  }
  return geometry;
}
