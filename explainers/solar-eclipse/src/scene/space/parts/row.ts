import { Color, Mesh, Vector3 } from 'three';
import type { Group } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { MOON_RADIUS } from '../../../model';
import { SPACE } from '../../../theme';
import { EASE_S, LAYERS } from '../constants';
import { BRIGHTEST, level, shaded, unpicked } from '../context';
import type { SpaceContext } from '../context';
import { Ease } from '../easing';
import { ARRIVING, ROW_FRAGMENT, ROW_VERTEX } from '../shaders/row';
import { geometryOf } from './strip';

const EARTH_WIDTH = 2;
const MOST = 32;
const BLUE_SHARE = 0.45;
const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;
const INDICES_OF_ONE = [0, 1, 2, 2, 1, 3] as const;

export function earthsBetween(distance: number): number {
  return Math.floor((distance - 1 - MOON_RADIUS) / EARTH_WIDTH);
}

function rowGeometry() {
  const places = Array.from({ length: MOST }, (_, at) =>
    CORNERS.flatMap(([x, y]) => [x, y, at + 1]),
  ).flat();
  const index = Array.from({ length: MOST }, (_, at) =>
    INDICES_OF_ONE.map((corner) => at * CORNERS.length + corner),
  ).flat();
  return geometryOf({ position: [3, places] }, index);
}

export interface Row {
  place(moon: Vector3, isThere: boolean): void;
  update(deltaSeconds: number): boolean;
}

export function buildRow(context: SpaceContext, root: Group): Row {
  const uniforms = {
    uStep: { value: new Vector3() },
    uCounted: level(),
    uPower: level(),
    uDots: level(1),
    uTone: { value: new Color(SPACE.ghost).lerp(new Color(SPACE.airDay), BLUE_SHARE) },
  };
  const geometry = context.tracker.track(rowGeometry());
  const material = shaded(context, UNDIMMED_GROUP, uniforms, {
    vertexShader: ROW_VERTEX,
    fragmentShader: ROW_FRAGMENT,
    ...BRIGHTEST,
  });
  const mesh = unpicked(new Mesh(geometry, material), LAYERS.lines);
  mesh.name = 'row';
  mesh.onBeforeRender = (renderer) => {
    uniforms.uDots.value = renderer.getPixelRatio();
  };
  root.add(mesh);
  const counted = new Ease(EASE_S.count, context.stillness);
  const present = new Ease(EASE_S.mark, context.stillness);
  let count = 0;
  const show = () => {
    uniforms.uCounted.value = counted.value * (count + ARRIVING - 1);
    uniforms.uPower.value = present.value;
    mesh.visible = present.value > 0;
  };
  show();
  return {
    place(moon, isThere) {
      if (isThere) {
        count = earthsBetween(moon.length());
        uniforms.uStep.value.copy(moon).setLength(EARTH_WIDTH);
        geometry.setDrawRange(0, count * INDICES_OF_ONE.length);
        present.aim(1);
        present.finish();
        counted.aim(1);
      } else present.aim(0);
      show();
    },
    update(deltaSeconds) {
      const moves = [present, counted].filter((ease) => ease.advance(deltaSeconds)).length > 0;
      if (present.value === 0) counted.restart();
      if (moves) show();
      return moves;
    },
  };
}
