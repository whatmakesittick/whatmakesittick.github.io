import { Mesh, SphereGeometry, Texture, Vector3, Vector4 } from 'three';
import type { Group } from 'three';
import { readCoast } from '@core/earth/earthData';
import type { EarthData } from '@core/earth/earthData';
import type { Steps } from '@core/scene/pacing';
import type { Axes } from '../../../ids';
import { EARTH_POLE } from '../../../model';
import type { SpaceMaps } from '../../worlds';
import { LAYERS, WEATHER_MAP } from '../constants';
import { level, shaded } from '../context';
import type { SpaceContext } from '../context';
import { EARTH_FRAGMENT, EARTH_VERTEX } from '../shaders/earth';
import { firstClouds } from './firstClouds';
import { cityMap, paintedMaps, pictureOf } from './pictures';
import { buildWeather } from './weather';

const SEGMENTS = [144, 96] as const;
const PAINTED_BOX = [-25, 6, 63, 50] as const;

function earthGeometry(): SphereGeometry {
  const geometry = new SphereGeometry(1, ...SEGMENTS);
  const { position, normal } = geometry.attributes;
  const out = new Vector3();
  for (let at = 0; at < position.count; at += 1) {
    out.fromBufferAttribute(position, at);
    position.setY(at, out.y * EARTH_POLE);
    out.setY(out.y / EARTH_POLE).normalize();
    normal.setXYZ(at, out.x, out.y, out.z);
  }
  return geometry;
}

export interface Earth {
  readonly drift: { value: number };
  readonly bold: { value: number };
  turn(axes: Axes): void;
  dress(maps: SpaceMaps): Steps<void>;
  show(dressed: number): void;
}

export function* buildEarth(context: SpaceContext, globe: Group, data: EarthData): Steps<Earth> {
  const { tracker, software } = context;
  const size = software ? 'software' : 'full';
  const weather = buildWeather(context);
  const thumbnail = tracker.track(firstClouds());
  const sky = yield* weather.bake(thumbnail, WEATHER_MAP.first[size], true);
  const [west, south, east, north] = PAINTED_BOX;
  const maps = yield* paintedMaps(readCoast(data.coast), { west, south, east, north }, software);
  tracker.track(maps.whole);
  tracker.track(maps.track);
  yield* context.upload(maps.whole, maps.track);
  const uniforms = {
    uWhole: { value: maps.whole },
    uTrack: { value: maps.track },
    uWholeWas: { value: maps.whole },
    uTrackWas: { value: maps.track },
    uWeather: { value: sky.texture },
    uWeatherWas: { value: sky.texture },
    uCities: { value: tracker.track(new Texture()) },
    uTrackBox: { value: new Vector4(...PAINTED_BOX) },
    uDressed: level(),
    uDrift: level(),
    uBold: level(1),
    uSun: { value: new Vector3() },
  };
  const material = shaded(context, 'earth', uniforms, {
    vertexShader: EARTH_VERTEX,
    fragmentShader: EARTH_FRAGMENT,
    defines: software ? { PLAIN: 1 } : {},
  });
  const mesh = new Mesh(tracker.track(earthGeometry()), material);
  mesh.name = 'earth';
  mesh.renderOrder = LAYERS.earth;
  globe.add(mesh);
  return {
    drift: uniforms.uDrift,
    bold: uniforms.uBold,
    turn({ prime, pole, east90 }) {
      uniforms.uSun.value.set(prime[2], pole[2], -east90[2]);
    },
    *dress({ earth, trackBox }) {
      const cities = tracker.track(yield* cityMap(data.cities, software));
      const whole = tracker.track(pictureOf(earth.whole, software));
      const track = tracker.track(pictureOf(earth.track, software));
      const clouds = tracker.track(pictureOf(earth.clouds, software, false));
      yield* context.upload(cities, whole, track, clouds);
      const realSky = yield* weather.bake(clouds, WEATHER_MAP.dressed[size], false);
      clouds.dispose();
      uniforms.uWeather.value = realSky.texture;
      uniforms.uCities.value = cities;
      uniforms.uWhole.value = whole;
      uniforms.uTrack.value = track;
      uniforms.uTrackBox.value.set(...trackBox);
    },
    show(dressed) {
      uniforms.uDressed.value = dressed;
      if (dressed < 1 || uniforms.uWholeWas.value === uniforms.uWhole.value) return;
      uniforms.uWholeWas.value = uniforms.uWhole.value;
      uniforms.uTrackWas.value = uniforms.uTrack.value;
      uniforms.uWeatherWas.value = uniforms.uWeather.value;
      sky.dispose();
      maps.whole.dispose();
      maps.track.dispose();
    },
  };
}
