import type { InstancedBufferAttribute, IUniform, Scene } from 'three';
import { LAYERS, POINTS } from '../constants';
import { GLOWING, drawn, instancedOf, level, quad, shaded } from '../context';
import type { FieldContext } from '../context';
import type { LineSheet } from '../lineSheet';
import { ARROW_FRAGMENT, ARROW_VERTEX } from '../shaders/lines';
import { ROWS_A_FOOT } from '../tracing';
import { WIND_ROWS } from './windRows';

const ARROW_RE = 0.3;
const ON_THE_WIND = [0.62, 0.82] as const;

export const ON_THE_FIELD = [
  { foot: 1, half: 0, noses: 1.216 },
  { foot: 1, half: 1, noses: 1.216 },
  { foot: 3, half: 0, noses: 0.765 },
  { foot: 5, half: 0, noses: 0.58 },
  { foot: 9, half: 0, noses: 0.78 },
  { foot: 9, half: 1, noses: 0.78 },
  { foot: 11, half: 0, noses: 0.64 },
  { foot: 11, half: 1, noses: 0.64 },
  { foot: 14, half: 0, noses: 1.2 },
] as const;
const NOWHERE = -1;

export function pointAtReach(sheet: LineSheet, row: number, reachRe: number): number {
  let before = sheet.reachOf(row, 0);
  for (let point = 1; point < POINTS; point += 1) {
    const reach = sheet.reachOf(row, point);
    if (reach >= reachRe) return point - 1 + (reachRe - before) / (reach - before);
    before = reach;
  }
  return NOWHERE;
}

function arrowsOnTheWind(firstRow: number): number[] {
  return Array.from({ length: WIND_ROWS }, (_, row) => {
    const way = row % 2 === 0 ? -1 : 1;
    return ON_THE_WIND.flatMap((share) => [firstRow + row, share * (POINTS - 1), way, 0]);
  }).flat();
}

function arrowsOnTheField(): number[] {
  return ON_THE_FIELD.flatMap(({ foot, half }) => [
    foot * ROWS_A_FOOT + half,
    NOWHERE,
    half === 0 ? -1 : 1,
    1,
  ]);
}

type ArrowUniforms = Readonly<Record<'uSheet' | 'uLines' | 'uSouth', IUniform>>;

export function buildArrows(
  context: FieldContext,
  scene: Scene,
  sheet: LineSheet,
  windRow: number,
  uniforms: ArrowUniforms,
): (noseRe: number) => void {
  const geometry = instancedOf(quad(), {
    aArrow: [4, [...arrowsOnTheField(), ...arrowsOnTheWind(windRow)]],
  });
  const material = shaded(
    context,
    { ...uniforms, uSize: level(ARROW_RE) },
    { vertexShader: ARROW_VERTEX, fragmentShader: ARROW_FRAGMENT, ...GLOWING },
  );
  scene.add(drawn(context, geometry, material, 'arrows', LAYERS.arrows));
  const places = geometry.getAttribute('aArrow') as InstancedBufferAttribute;
  return (noseRe) => {
    ON_THE_FIELD.forEach(({ foot, half, noses }, arrow) =>
      places.setY(arrow, pointAtReach(sheet, foot * ROWS_A_FOOT + half, noses * noseRe)),
    );
    places.needsUpdate = true;
  };
}
