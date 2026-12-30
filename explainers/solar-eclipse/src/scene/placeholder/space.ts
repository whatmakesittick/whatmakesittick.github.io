import {
  AdditiveBlending,
  BufferGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { EarthData } from '@core/earth/earthData';
import { readCoast } from '@core/earth/earthData';
import { FULL_TURN, easeInOutCubic } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { CITY_IDS, MONTH_IDS } from '../../ids';
import type { CityId, MonthId, PartId, SpaceReading, SpaceView } from '../../ids';
import {
  EARTH_KM,
  EARTH_POLE,
  EVENTS,
  MOON_DISTANCE_SHRINK,
  MOON_RADIUS,
  PLACES,
  SHRINK_S,
  coneRadius,
  fixedPoint,
  pathHeight,
  trackOf,
} from '../../model';
import type { ConeId, DrawnTrackId } from '../../model';
import { SPACE, THEME } from '../../theme';
import { LEFT_AT, createShadowUniforms, setShadow } from '../shadowGlsl';
import { moonOnStage, turnEarth, turnMoon, vectorOf } from '../stage';
import type { SpaceWorld, WorldResources } from '../worlds';
import { PlaceholderKit } from './shared';

const SIDES = 48;
const PATH_STEPS = 128;
const BEHIND_EARTH = -6;
const ABOVE_GROUND = 1.004;
const PIN_SIZE = 0.012;
const HITS: ReadonlySet<MonthId> = new Set(['feb6', 'aug2']);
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

const GROUND_VERTEX = `
varying vec3 vStage;
void main() {
  vec4 stage = modelMatrix * vec4(position, 1.0);
  vStage = stage.xyz;
  gl_Position = projectionMatrix * viewMatrix * stage;
}
`;

const GROUND_FRAGMENT = `
varying vec3 vStage;
${LEFT_AT}
void main() {
  float day = smoothstep(-0.05, 0.25, normalize(vStage).z);
  vec3 colour = mix(vec3(0.01, 0.015, 0.03), vec3(0.12, 0.3, 0.48), day);
  gl_FragColor = vec4(pow(colour * mix(0.03, 1.0, leftAt(vStage)), vec3(1.0 / 2.2)), 1.0);
}
`;

interface Cone {
  readonly mesh: Mesh;
  draw(reading: SpaceReading, moon: Vector3, view: SpaceView): void;
}

function coastPositions(coast: string): number[] {
  return readCoast(coast).flatMap((ring) =>
    ring.flatMap(([longitude, latitude], index) => {
      const [nextLongitude, nextLatitude] = ring[(index + 1) % ring.length];
      return [
        ...fixedPoint({ latitude, longitude }),
        ...fixedPoint({ latitude: nextLatitude, longitude: nextLongitude }),
      ].map((value) => value * ABOVE_GROUND);
    }),
  );
}

function buildCone(cone: ConeId, color: string, opacity: number): Cone {
  const geometry = new BufferGeometry();
  const positions = new Float32BufferAttribute((SIDES + 1) * 6, 3);
  geometry.setAttribute('position', positions);
  geometry.setIndex(
    Array.from({ length: SIDES }, (_, side) => {
      const at = side * 2;
      return [at, at + 1, at + 2, at + 1, at + 3, at + 2];
    }).flat(),
  );
  const material = new MeshBasicMaterial({
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return {
    mesh,
    draw({ shadow, spot }, moon, view) {
      const ground = spot?.at[2] ?? 0;
      const end = view === 'months' && !spot ? BEHIND_EARTH : ground;
      const slope = (coneRadius(shadow, cone, ground) - MOON_RADIUS) / (moon.z - ground);
      const radius = MOON_RADIUS + slope * (moon.z - end);
      for (let side = 0; side <= SIDES; side += 1) {
        const turn = (side / SIDES) * FULL_TURN;
        const [x, y] = [Math.cos(turn), Math.sin(turn)];
        positions.setXYZ(side * 2, moon.x + x * MOON_RADIUS, moon.y + y * MOON_RADIUS, moon.z);
        positions.setXYZ(side * 2 + 1, moon.x + x * radius, moon.y + y * radius, end);
      }
      positions.needsUpdate = true;
    },
  };
}

function trackPoints(event: DrawnTrackId): Vector3[] {
  return trackOf(event).middle.map((site) =>
    vectorOf(fixedPoint(site)).multiplyScalar(ABOVE_GROUND),
  );
}

export function* composeSpace(
  { stillness }: WorldResources,
  first: SpaceReading,
  firstView: SpaceView,
  { coast }: EarthData,
): Steps<SpaceWorld> {
  const kit = new PlaceholderKit('space');
  const earth = new Group();
  kit.root.add(earth);
  const uniforms = createShadowUniforms();
  const ground = new Mesh(
    new SphereGeometry(1, 96, 64),
    new ShaderMaterial({
      uniforms: { ...uniforms },
      vertexShader: GROUND_VERTEX,
      fragmentShader: GROUND_FRAGMENT,
    }),
  );
  ground.scale.y = EARTH_POLE;
  earth.add(ground);
  kit.segments(coastPositions(coast), SPACE.trackLast, earth);
  yield;
  const tracks = {
    aug2: kit.line(trackPoints('aug2'), SPACE.trackNow, 0.9, earth),
    last: kit.line(trackPoints('last'), SPACE.trackLast, 0.6, earth),
    feb6: kit.line(trackPoints('feb6'), SPACE.trackNow, 0.9, earth),
  };
  const middleOf = (event: DrawnTrackId) => {
    const points = trackPoints(event);
    return points[Math.floor(points.length / 2)].toArray();
  };
  kit.anchor('trackNow', tracks.aug2, ...middleOf('aug2'));
  kit.anchor('trackLast', tracks.last, ...middleOf('last'));
  yield;
  const pinColour = kit.colour(THEME.pin);
  const pins = CITY_IDS.map((id) => {
    const pin = kit.ball(PIN_SIZE, pinColour, earth);
    pin.position.copy(vectorOf(fixedPoint(PLACES[id])));
    kit.anchor(PIN_PARTS[id], pin);
    return { id, pin };
  });
  const probe = kit.ball(PIN_SIZE * 2, kit.colour(THEME.probe));
  kit.anchor('probe', probe);
  const spotMark = new Object3D();
  kit.root.add(spotMark);
  kit.anchor('spot', spotMark);
  const moon = kit.ball(MOON_RADIUS, new MeshLambertMaterial({ color: '#cfc9bd' }));
  kit.anchor('moon', moon, 0, MOON_RADIUS);
  kit.anchor('earth', kit.root, 0, -0.98, 0);
  const cones = [
    buildCone('pale', SPACE.penumbra, 0.1),
    buildCone('dark', SPACE.penumbra, 0.16),
  ] as const;
  cones.forEach(({ mesh }) => kit.root.add(mesh));
  const umbra = kit.anchor('umbra', cones[1].mesh);
  const penumbra = kit.anchor('penumbra', cones[0].mesh);
  yield;
  const level = new Group();
  kit.root.add(level);
  const path = kit.line([new Vector3(), new Vector3()], SPACE.orbit, 0.9, level);
  kit.line([new Vector3(0, 0, 14), new Vector3(0, 0, -7)], SPACE.sunLine, 0.6, level);
  kit.anchor('orbit', path, 0, pathHeight(FULL_TURN / 4, 0), 0);
  kit.anchor('sunLine', level, 0, 0, 7);
  MONTH_IDS.forEach((id) => {
    const { missKm, moonKm } = EVENTS[id];
    const hit = HITS.has(id);
    const ghost = kit.ball(MOON_RADIUS, kit.colour(hit ? SPACE.trackNow : SPACE.ghost, 0.3), level);
    ghost.position.set(0, missKm / EARTH_KM, moonKm / EARTH_KM / MOON_DISTANCE_SHRINK);
    if (id === 'feb6') kit.anchor('moonFebruary', ghost);
    if (id === 'aug2') kit.anchor('moonAugust', ghost);
  });
  const sunLight = new DirectionalLight('#ffffff', 3);
  sunLight.position.set(0, 0, 20);
  kit.root.add(sunLight, sunLight.target);

  let reading = first;
  let view = firstView;
  let shareTrue = first.distance === 'true' ? 1 : 0;

  const place = () => {
    const at = vectorOf(moonOnStage(reading, easeInOutCubic(shareTrue)));
    moon.position.copy(at);
    turnMoon(moon, moonOnStage(reading, 1), reading.axes);
    cones.forEach((cone) => cone.draw(reading, at, view));
    umbra.position.set(at.x, at.y + 0.12, at.z * 0.55);
    penumbra.position.set(at.x, at.y + 0.42, at.z * 0.4);
  };

  const setState = (next: SpaceReading, nextView: SpaceView) => {
    [reading, view] = [next, nextView];
    const { axes, shadow, spot, pin, months, tracks: shown } = next;
    if (stillness) shareTrue = next.distance === 'true' ? 1 : 0;
    turnEarth(earth, axes);
    setShadow(uniforms, shadow);
    kit.root.rotation.z = months ? -months.roll : 0;
    spotMark.visible = spot !== null;
    if (spot) spotMark.position.copy(vectorOf(spot.at));
    pins.forEach(({ id, pin: mark }) => (mark.visible = pin?.place === id));
    probe.visible = Boolean(next.probe?.at);
    if (next.probe?.at) probe.position.copy(vectorOf(next.probe.at));
    tracks.feb6.visible = shown.shown && shown.chosen === 'feb6';
    tracks.aug2.visible = shown.shown && !tracks.feb6.visible;
    tracks.last.visible = tracks.aug2.visible;
    level.visible = months !== null;
    if (months) {
      level.rotation.z = months.roll;
      const away = next.moon.distance / MOON_DISTANCE_SHRINK;
      const points = Array.from({ length: PATH_STEPS + 1 }, (_, step) => {
        const turn = (step / PATH_STEPS) * FULL_TURN;
        const height = pathHeight(turn, months.node);
        return new Vector3(away * Math.sin(turn), height, away * Math.cos(turn));
      });
      path.geometry.dispose();
      path.geometry = new BufferGeometry().setFromPoints(points);
      path.visible = months.ring > 0.02;
    }
    place();
  };

  setState(first, firstView);
  return {
    root: kit.root,
    sunLight,
    setState,
    update(deltaSeconds) {
      const wanted = reading.distance === 'true' ? 1 : 0;
      if (shareTrue === wanted) return false;
      const step = deltaSeconds / SHRINK_S;
      shareTrue =
        wanted > shareTrue ? Math.min(1, shareTrue + step) : Math.max(0, shareTrue - step);
      place();
      return true;
    },
    labelAnchors: () => kit.anchors,
    *dress() {
      yield;
    },
    warmUp: (compile) => kit.compile(compile),
    dispose() {
      sunLight.dispose();
      kit.dispose();
    },
  };
}
