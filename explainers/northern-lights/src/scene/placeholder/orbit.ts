import type { Vector3 } from 'three';
import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Points,
  PointsMaterial,
  SphereGeometry,
} from 'three';
import { readCities, readCoast } from '@core/earth/earthData';
import type { EarthData } from '@core/earth/earthData';
import type { Steps } from '@core/scene/pacing';
import { CITY_IDS, CITY_PINS } from '../../ids';
import type { AssemblyState, PartId, Site } from '../../ids';
import {
  AIRLINER_KM,
  CITIES,
  FLARE,
  GILLAM,
  HEIGHT_MARKS_KM,
  POLE,
  RANKIN,
  STATION_KM,
  placeAt,
  ringPlace,
  stopKm,
} from '../../model';
import { NIGHT_EARTH } from '../../theme';
import { auroraPlace, radiiAt, siteOn } from '../stage';
import type { World, WorldResources } from '../worlds';
import { Curtains, Ring } from './curtains';
import { Anchors, lines, rootNamed, setPath, worldOf } from './shared';

const AIRGLOW_KM = 95;
const PIN_RADIUS = { near: 0.0016, far: 0.012 } as const;
const SCALE_EAST_KM = -190;
const TICK_KM = 14;
const RING_LINES = 10;
const RING_LINE_KM = 1500;
const RED_KM = 235;
const LAND_RADII = 1.0006;

const PINS: readonly (readonly [PartId, Site])[] = [
  ...CITY_IDS.map((city) => [CITY_PINS[city], CITIES[city]] as const),
  ['pinGillam', GILLAM],
  ['pinRankin', RANKIN],
];

function coastLines(coast: string): Vector3[] {
  return readCoast(coast).flatMap((ring) =>
    ring.flatMap(([longitude, latitude], index) => {
      const [nextLongitude, nextLatitude] = ring[(index + 1) % ring.length];
      return [
        siteOn({ latitude, longitude }, LAND_RADII),
        siteOn({ latitude: nextLatitude, longitude: nextLongitude }, LAND_RADII),
      ];
    }),
  );
}

function besideTheArc(eastKm: number, heightKm: number): Vector3 {
  const across = Math.cos((FLARE.latitude * Math.PI) / 180) * 111.2;
  return siteOn(
    { latitude: FLARE.latitude, longitude: FLARE.longitude + eastKm / across },
    radiiAt(heightKm),
  );
}

function heightScale(): Vector3[] {
  const ticks = HEIGHT_MARKS_KM.flatMap((km) => [
    besideTheArc(SCALE_EAST_KM - TICK_KM, km),
    besideTheArc(SCALE_EAST_KM + TICK_KM, km),
  ]);
  return [besideTheArc(SCALE_EAST_KM, 0), besideTheArc(SCALE_EAST_KM, STATION_KM), ...ticks];
}

function airglowPlace({ view, ring }: AssemblyState): Vector3 {
  const site =
    view === 'ring'
      ? { latitude: 47, longitude: ring.midnightDeg + 180 }
      : { latitude: 76, longitude: -110 };
  return siteOn(site, radiiAt(AIRGLOW_KM));
}

export function* composeOrbit(
  _resources: WorldResources,
  first: AssemblyState,
  { coast, cities }: EarthData,
): Steps<World> {
  const root = rootNamed('orbit');
  const anchors = new Anchors('orbit', root);
  const sun = new DirectionalLight('#ffffff', 3);
  const globe = new Mesh(
    new SphereGeometry(1, 96, 64),
    new MeshLambertMaterial({ color: NIGHT_EARTH.sea, emissive: NIGHT_EARTH.sea }),
  );
  const air = new Mesh(
    new SphereGeometry(radiiAt(AIRGLOW_KM), 96, 64),
    new MeshBasicMaterial({
      color: NIGHT_EARTH.airglow,
      side: BackSide,
      transparent: true,
      opacity: 0.14,
    }),
  );
  root.add(sun, sun.target, new AmbientLight('#ffffff', 0.4), globe, air);
  yield;
  root.add(lines(coastLines(coast), NIGHT_EARTH.coast, 0.8));
  yield;
  const lights = readCities(cities).map(({ at: [longitude, latitude] }) =>
    siteOn({ latitude, longitude }, LAND_RADII),
  );
  root.add(
    new Points(
      new BufferGeometry().setFromPoints(lights),
      new PointsMaterial({ color: NIGHT_EARTH.cityLight, size: 1.5, sizeAttenuation: false }),
    ),
  );
  yield;

  const pinMaterial = new MeshBasicMaterial({ color: NIGHT_EARTH.pin });
  const pins = PINS.map(([part, site]) => {
    const pin = new Mesh(new SphereGeometry(1, 8, 6), pinMaterial);
    pin.position.copy(siteOn(site));
    anchors.put(part, pin.position);
    return [part, pin] as const;
  });
  const craft = new MeshBasicMaterial({ color: NIGHT_EARTH.scale });
  const marks = rootNamed('heights');
  const airliner = new Mesh(new BoxGeometry(0.004, 0.001, 0.001), craft);
  const station = new Mesh(new BoxGeometry(0.005, 0.0012, 0.0012), craft);
  airliner.position.copy(besideTheArc(120, AIRLINER_KM));
  station.position.copy(besideTheArc(60, STATION_KM));
  marks.add(lines(heightScale(), NIGHT_EARTH.scale), airliner, station);
  const curtains = new Curtains((point) => point);
  const ring = new Ring();
  const ringLines = lines([], NIGHT_EARTH.scale, 0.4);
  root.add(...pins.map(([, pin]) => pin), marks, curtains.group, ring.group, ringLines);
  anchors.put('pole', siteOn(POLE));
  anchors.put('airliner', airliner.position);
  anchors.put('station', station.position);
  HEIGHT_MARKS_KM.forEach((km) =>
    anchors.put(`height${km}`, besideTheArc(SCALE_EAST_KM - TICK_KM, km)),
  );

  const show = (state: AssemblyState): void => {
    const { ring: oval, view, light, arcs } = state;
    const far = view === 'ring';
    sun.position.copy(siteOn(state.sun, 10));
    ring.show(state);
    curtains.group.visible = oval.night;
    if (oval.night) curtains.show(state);
    marks.visible = view === 'curtain';
    ring.group.visible = view !== 'curtain';
    pins.forEach(([part, pin]) => {
      const chosen = part === CITY_PINS[oval.city];
      const size = far ? PIN_RADIUS.far : PIN_RADIUS.near;
      pin.scale.setScalar(chosen ? size * 1.6 : size);
      pin.visible = view !== 'curtain';
    });
    ringLines.visible = state.lines;
    if (state.lines) {
      const ends = Array.from({ length: RING_LINES }, (_, index) => {
        const hour = ((index + 0.5) / RING_LINES - 0.5) * Math.PI;
        const foot = ringPlace(oval, 0.5, hour);
        const lean = { ...foot, latitude: foot.latitude - 4 };
        return [
          siteOn(placeAt(foot), radiiAt(AIRGLOW_KM)),
          siteOn(placeAt(lean), radiiAt(RING_LINE_KM)),
        ];
      });
      setPath(ringLines, ends.flat());
    }
    const stop = stopKm(light.energyKeV ?? 5);
    const north = arcs[0].northKm;
    anchors.put('oval', siteOn(placeAt(ringPlace(oval, 0.5, far ? -0.5 : 0)), radiiAt(110)));
    anchors.put('airglow', airglowPlace(state));
    anchors.put('green', auroraPlace(70, north, stop + 8));
    anchors.put('violet', auroraPlace(-60, north, stop));
    anchors.put('pinkHem', auroraPlace(20, north, Math.min(stop, 105) - 8));
    anchors.put('red', auroraPlace(30, north, RED_KM));
  };
  show(first);
  yield;
  return worldOf(root, anchors, show);
}
