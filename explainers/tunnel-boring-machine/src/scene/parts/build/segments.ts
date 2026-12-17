import {
  CanvasTexture,
  Float32BufferAttribute,
  Matrix4,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import type { BufferGeometry, MeshStandardMaterial } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { RING } from '../../../model/constants';
import { KEY_INDEX, KEY_TAPER_DEG, SEGMENTS } from '../../../model/layout';
import type { SegmentPose } from '../../../ids';
import { merged } from '../context';
import { KEPT, REMOVED, TAU, hash, sweep, v2 } from './geometry';
import type { Angle, Rgb, Window } from './geometry';

export const R_IN = RING.inner / 2;
export const R_OUT = RING.outer / 2;
const HALF = RING.width / 2;
const CHAMFER = 0.03;
const JOINT = 0.006;
const TAPER = Math.tan((KEY_TAPER_DEG * Math.PI) / 180);
const STD_SPAN = (SEGMENTS[0].spanDeg * Math.PI) / 180;
const GASKET = { r: [R_OUT - 0.17, R_OUT - 0.08], proud: 0.004 } as const;
const STREAK_ROW = 0.31;
const GASKET_RGB: Rgb = [0.05, 0.05, 0.05];

const PROFILE = v2([
  [R_IN + CHAMFER, -HALF],
  [R_IN, -HALF + CHAMFER],
  [R_IN, HALF - CHAMFER],
  [R_IN + CHAMFER, HALF],
  [R_OUT, HALF],
  [R_OUT, -HALF],
]);

export type RingCut = 'whole' | 'kept' | 'removed';

interface PieceSides {
  from: Angle;
  to: Angle;
  mid: number;
}

function sides(index: number): PieceSides {
  const { azimuthDeg, spanDeg } = SEGMENTS[index];
  const centre = Math.PI / 2 - (azimuthDeg * Math.PI) / 180;
  const half = (spanDeg * Math.PI) / 360;
  const key = SEGMENTS[KEY_INDEX];
  const keyLow = Math.PI / 2 - ((key.azimuthDeg + key.spanDeg / 2) * Math.PI) / 180;
  const keyHigh = keyLow + (key.spanDeg * Math.PI) / 180;
  const near = (a: number, b: number) =>
    Math.abs(Math.cos(a) - Math.cos(b)) + Math.abs(Math.sin(a) - Math.sin(b)) < 1e-3;
  const lowTaper = index === KEY_INDEX ? -1 : near(centre - half, keyHigh) ? 1 : 0;
  const highTaper = index === KEY_INDEX ? 1 : near(centre + half, keyLow) ? -1 : 0;
  return {
    from: (r, z) => centre - half + (lowTaper * TAPER * z + JOINT) / r,
    to: (r, z) => centre + half + (highTaper * TAPER * z - JOINT) / r,
    mid: centre,
  };
}

function clipped(piece: PieceSides, window: Window | null): Window | null {
  if (!window) return [piece.from, piece.to];
  const [w0, w1] = window;
  const probe = (R_IN + R_OUT) / 2;
  const centreW = (w0(probe, 0) + w1(probe, 0)) / 2;
  const shift = Math.round((centreW - piece.mid) / TAU) * TAU;
  const from: Angle = (r, z) => Math.max(piece.from(r, z) + shift, w0(r, z));
  const to: Angle = (r, z) => Math.min(piece.to(r, z) + shift, w1(r, z));
  return to(probe, 0) - from(probe, 0) > 1e-3 ? [from, to] : null;
}

function pieceTone(index: number, ring: number): Rgb {
  const base = 0.9 + 0.1 * hash(index * 7.3 + ring * 13.1);
  const warm = 0.02 * (hash(index * 3.7 + ring) - 0.5);
  return [base + warm, base, base - warm];
}

function pieceGeometry(index: number, window: Window, detail: boolean): BufferGeometry[] {
  const piece = sides(index);
  const tone = pieceTone(index, 0);
  const uv = (phi: number, r: number, z: number) =>
    [
      0.5 - (phi - piece.mid) / STD_SPAN,
      r > R_IN + 0.1 ? STREAK_ROW : (z + HALF) / RING.width,
    ] as const;
  const parts = [
    sweep(PROFILE, window, { steps: index === KEY_INDEX ? 2 : 6, shade: () => tone, uv }),
  ];
  [-1, 1].forEach((side) => {
    const z = side * (HALF + GASKET.proud);
    parts.push(
      sweep(
        v2([
          [GASKET.r[0], z],
          [GASKET.r[1], z],
        ]),
        window,
        {
          steps: 2,
          caps: false,
          shade: () => GASKET_RGB,
          uv: () => [0, 0],
        },
      ),
    );
  });
  if (!detail) return parts;
  const strip = v2([
    [GASKET.r[0], -HALF + 0.03],
    [GASKET.r[1], -HALF + 0.03],
    [GASKET.r[1], HALF - 0.03],
    [GASKET.r[0], HALF - 0.03],
  ]);
  const [from, to] = window;
  const edges: Window[] = [
    [(r, z) => from(r, z) - (GASKET.proud + JOINT) / r, (r, z) => from(r, z) + 0.002 / r],
    [(r, z) => to(r, z) - 0.002 / r, (r, z) => to(r, z) + (GASKET.proud + JOINT) / r],
  ];
  edges.forEach((edge) =>
    parts.push(sweep(strip, edge, { steps: 1, shade: () => GASKET_RGB, uv: () => [0, 0] })),
  );
  return parts;
}

const WINDOWS: Record<RingCut, Window | null> = { whole: null, kept: KEPT, removed: REMOVED };

export function ringGeometry(cut: RingCut, detail: boolean): BufferGeometry {
  const parts: BufferGeometry[] = [];
  SEGMENTS.forEach((_, index) => {
    const window = clipped(sides(index), WINDOWS[cut]);
    if (window) parts.push(...pieceGeometry(index, window, detail));
  });
  return merged(parts);
}

export function buildRingGeometry(): BufferGeometry {
  const parts = SEGMENTS.map((_, index) => {
    const piece = merged(pieceGeometry(index, [sides(index).from, sides(index).to], true));
    const count = piece.getAttribute('position').count;
    return piece.setAttribute(
      'piece',
      new Float32BufferAttribute(new Float32Array(count).fill(index), 1),
    );
  });
  return merged(parts);
}

function paintConcrete(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = '#f2f1ee';
    g.fillRect(0, 0, width, height);
    for (let i = 0; i < (width * height) / 24; i += 1) {
      const shade = 200 + Math.floor(hash(i * 1.37) * 55);
      g.fillStyle = `rgba(${shade}, ${shade - 2}, ${shade - 6}, 0.35)`;
      g.fillRect(
        hash(i * 2.11) * width,
        hash(i * 3.17) * height,
        1 + hash(i) * 3,
        1 + hash(i * 5.3) * 2,
      );
    }
    draw(g);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function pocket(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.fillStyle = 'rgba(255, 255, 255, 0.6)';
  g.fillRect(x - w / 2 - 1, y - h / 2 - 1, w + 2, h + 2);
  g.fillStyle = 'rgba(112, 108, 102, 0.8)';
  g.fillRect(x - w / 2, y - h / 2, w, h);
  g.fillStyle = 'rgba(60, 58, 55, 0.9)';
  g.fillRect(x - 1, y - 1, 2, 2);
}

function hole(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.fillStyle = 'rgba(90, 88, 84, 0.9)';
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(40, 40, 40, 0.9)';
  g.beginPath();
  g.arc(x, y, r * 0.45, 0, TAU);
  g.fill();
}

export function pieceTexture(): CanvasTexture {
  const [w, h] = [256, 128];
  return paintConcrete(w, h, (g) => {
    g.fillStyle = 'rgba(120, 118, 112, 0.35)';
    g.fillRect(0, 0, w, 2);
    g.fillRect(0, h - 2, w, 2);
    g.fillRect(0, 0, 2, h);
    g.fillRect(w - 2, 0, 2, h);
    [0.3, 0.7].forEach((v) => [0.045, 0.955].forEach((u) => pocket(g, u * w, v * h, 9, 14)));
    [0.2, 0.5, 0.8].forEach((u) => [0.07, 0.93].forEach((v) => pocket(g, u * w, v * h, 12, 9)));
    hole(g, w / 2, h / 2, 5);
  });
}

export function tunnelTexture(): CanvasTexture {
  const [w, h] = [512, 64];
  return paintConcrete(w, h, (g) => {
    g.fillStyle = 'rgba(60, 58, 54, 0.8)';
    g.fillRect(0, 0, w, 1);
    SEGMENTS.forEach(({ azimuthDeg, spanDeg }) => {
      const phi = Math.PI / 2 - ((azimuthDeg + spanDeg / 2) * Math.PI) / 180;
      const u = ((((phi / TAU) % 1) + 1) % 1) * w;
      g.fillRect(u, 0, 1, h);
      const mid = ((((Math.PI / 2 - (azimuthDeg * Math.PI) / 180) / TAU) % 1) + 1) % 1;
      g.fillStyle = 'rgba(80, 78, 74, 0.7)';
      g.fillRect(mid * w - 1, h / 2 - 1, 3, 3);
      [0.25, 0.5, 0.75].forEach((f) => g.fillRect(mid * w + (f - 0.5) * 40, 3, 3, 2));
      g.fillStyle = 'rgba(60, 58, 54, 0.8)';
    });
  });
}

export interface StreakUniforms {
  readonly uStreak: { value: number };
  readonly uPoolPhase: { value: number };
}

export function streaked(
  material: MeshStandardMaterial,
  uniforms: StreakUniforms,
  key: string,
  period: number,
  glow: number,
): MeshStandardMaterial {
  return chainShaderPatch(material, `build-streak-${key}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vPoolZ;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 poolAt = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  poolAt = instanceMatrix * poolAt;
#endif
vPoolZ = (modelMatrix * poolAt).z;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vPoolZ;\nuniform float uStreak;\nuniform float uPoolPhase;',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
#ifdef USE_MAP
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * texture2D(map, vec2(vMapUv.x, ${STREAK_ROW})).rgb, uStreak);
#endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float poolWave = 0.5 + 0.5 * cos(6.2831853 * (vPoolZ - uPoolPhase) / ${period.toFixed(1)});
totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * diffuseColor.rgb * ${glow.toFixed(3)} * pow(poolWave, 6.0) * (1.0 - 0.6 * uStreak);`,
      );
  });
}

export interface PieceUniforms {
  readonly uPieces: { value: Matrix4[] };
}

export function pieceMatrices(): PieceUniforms {
  return { uPieces: { value: SEGMENTS.map(() => new Matrix4()) } };
}

export function posed(
  material: MeshStandardMaterial,
  uniforms: PieceUniforms,
): MeshStandardMaterial {
  return chainShaderPatch(material, 'build-pieces', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute float piece;\nuniform mat4 uPieces[${SEGMENTS.length}];`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nmat4 pieceM = uPieces[int(piece + 0.5)];\nobjectNormal = mat3(pieceM) * objectNormal;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed = (pieceM * vec4(transformed, 1.0)).xyz;',
      );
  });
}

const rotation = new Matrix4();
const offset = new Matrix4();

export function poseMatrix(index: number, pose: SegmentPose, target: Matrix4): Matrix4 {
  if (pose.state === 'hidden') return target.makeScale(0, 0, 0);
  const placed = (SEGMENTS[index].azimuthDeg * Math.PI) / 180;
  offset.makeTranslation(-pose.radial * Math.sin(placed), -pose.radial * Math.cos(placed), 0);
  rotation.makeRotationZ(placed - pose.azimuth);
  return target
    .makeTranslation(0, 0, pose.z + pose.axial)
    .multiply(rotation)
    .multiply(offset);
}
