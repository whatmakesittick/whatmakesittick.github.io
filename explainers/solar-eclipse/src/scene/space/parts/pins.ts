import { Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh } from 'three';
import type { Group } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { anchorAt } from '@core/scene/parts';
import { CITY_IDS } from '../../../ids';
import type { CityId, PartId, SpaceReading, Vec3 } from '../../../ids';
import { PLACES, fixedNormal, fixedPoint } from '../../../model';
import { normalised, scaled, sum } from '../../../model/vectors';
import { THEME } from '../../../theme';
import { EASE_S, LAYERS } from '../constants';
import { COVERING, shaded, unpicked } from '../context';
import type { SpaceContext } from '../context';
import { Ease } from '../easing';
import { PIN_FRAGMENT, PIN_VERTEX } from '../shaders/pins';
import { geometryOf } from './strip';

const PIN_PARTS: Readonly<Record<CityId, PartId>> = {
  tarifa: 'pinTarifa',
  luxor: 'pinLuxor',
  mecca: 'pinMecca',
  leon: 'pinLeon',
  madrid: 'pinMadrid',
  paris: 'pinParis',
  berlin: 'pinBerlin',
  kyiv: 'pinKyiv',
};
const KINDS = [0, 1, 2] as const;
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;
const HEAD = 0.05;
const OTHERS = 0.36;

interface Pin {
  readonly anchor: ReturnType<typeof anchorAt>;
  readonly ease: Ease;
  stand(at: Vec3, up: Vec3): void;
  paint(): void;
}

function buildPins(context: SpaceContext, parent: Group, count: number, color: string): Pin[] {
  const corners = KINDS.flatMap((kind) => CORNERS.flatMap(([x, y]) => [x, y, kind]));
  const plain = geometryOf(
    { position: [3, corners] },
    KINDS.flatMap((quad) => [0, 1, 2, 0, 2, 3].map((corner) => quad * CORNERS.length + corner)),
  );
  const geometry = context.tracker.track(new InstancedBufferGeometry());
  geometry.setAttribute('position', plain.getAttribute('position'));
  geometry.setIndex(plain.getIndex());
  geometry.instanceCount = count;
  const field = (name: string, width: number) => {
    const values = new InstancedBufferAttribute(new Float32Array(count * width), width);
    geometry.setAttribute(name, values);
    return values;
  };
  const [aAt, aUp, aPower] = [field('aAt', 3), field('aUp', 3), field('aPower', 1)];
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uTone: { value: new Color(color) } },
    { vertexShader: PIN_VERTEX, fragmentShader: PIN_FRAGMENT, ...COVERING },
  );
  const mesh = unpicked(new Mesh(geometry, material), LAYERS.pins);
  mesh.name = 'pins';
  parent.add(mesh);
  const pins: Pin[] = Array.from({ length: count }, (_, at) => {
    const anchor = anchorAt(parent, 0, 0, 0);
    const ease = new Ease(EASE_S.mark, context.stillness);
    return {
      anchor,
      ease,
      stand(place, up) {
        aAt.setXYZ(at, ...place);
        aUp.setXYZ(at, ...up);
        aAt.needsUpdate = aUp.needsUpdate = true;
        anchor.position.set(...sum(place, scaled(up, HEAD)));
      },
      paint() {
        aPower.setX(at, ease.value);
        aPower.needsUpdate = true;
        anchor.visible = ease.value > 0;
        mesh.visible = pins.some((pin) => pin.ease.value > 0);
      },
    };
  });
  return pins;
}

export interface Pins {
  setState(reading: SpaceReading, isFirst: boolean): void;
  update(deltaSeconds: number): boolean;
}

export function buildMarkers(context: SpaceContext, stage: Group, globe: Group): Pins {
  const cities = buildPins(context, globe, CITY_IDS.length, THEME.pin);
  const [probe] = buildPins(context, stage, 1, THEME.probe);
  CITY_IDS.forEach((id, at) => {
    cities[at].stand(fixedPoint(PLACES[id]), fixedNormal(PLACES[id]));
    context.anchors.set(PIN_PARTS[id], cities[at].anchor);
  });
  context.anchors.set('probe', probe.anchor);
  const all = [...cities, probe];
  return {
    setState({ pin, probe: marker, tracks }, isFirst) {
      const others = pin || tracks.shown ? OTHERS : 0;
      CITY_IDS.forEach((id, at) => cities[at].ease.aim(id === pin?.place ? 1 : others));
      probe.ease.aim(marker?.at ? 1 : 0);
      if (marker?.at) probe.stand(marker.at, normalised(marker.at));
      all.forEach((mark) => {
        if (isFirst) mark.ease.finish();
        mark.paint();
      });
    },
    update(deltaSeconds) {
      const moving = all.filter(({ ease }) => ease.advance(deltaSeconds));
      moving.forEach((mark) => mark.paint());
      return moving.length > 0;
    },
  };
}
