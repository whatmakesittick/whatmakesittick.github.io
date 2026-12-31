import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Points,
  PointsMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry as Geometry, Material } from 'three';
import type { Steps } from '@core/scene/pacing';
import { seededRandom } from '@core/random';
import type { AssemblyState, PartId } from '../../ids';
import { ARC_COUNT, CROWN, PATCH_ARC, POLARIS, VEGA } from '../../model';
import { SKY, SNOW } from '../../theme';
import type { StarCatalogue } from '../geometry/starData';
import { auroraPlace, azel, earthToGround, skyToGround, starOn } from '../stage';
import type { GroundWorld, WorldResources } from '../worlds';
import { Curtains } from './curtains';
import { Anchors, lines, rootNamed, setPath, worldOf } from './shared';

const DOME_M = 15_000;
const STARS_M = 12_000;
const SHRINK = 1e-2;
const TREES = 70;
const RAYS = 18;
const RAY_KM = { low: 105, high: 420, apart: 22 } as const;
const ANCHOR_KM = { arc: 125, rays: 210, patch: 115, line: 300 } as const;

function solid(geometry: Geometry, material: Material, place: Vector3): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.copy(place);
  return mesh;
}

function onTheIce(azimuthDeg: number, metres: number, height = 0): Vector3 {
  return azel(azimuthDeg, 0).multiplyScalar(metres).setY(height);
}

function landscape(): Mesh[] {
  const snow = new MeshLambertMaterial({ color: SNOW.lit });
  const wood = new MeshLambertMaterial({ color: SNOW.log });
  const spruce = new MeshLambertMaterial({ color: SNOW.spruce });
  const flat = new Mesh(new CircleGeometry(DOME_M, 48), snow);
  const ice = new Mesh(new CircleGeometry(9, 32), new MeshLambertMaterial({ color: SNOW.ice }));
  flat.rotateX(-Math.PI / 2);
  ice.rotateX(-Math.PI / 2);
  ice.position.copy(onTheIce(14, 16, 0.02));
  const random = seededRandom(4);
  const trees = Array.from({ length: TREES }, () => {
    const height = 3 + 5 * random();
    const cone = new ConeGeometry(height * 0.16, height, 6);
    return solid(cone, spruce, onTheIce(-65 + 170 * random(), 260 + 160 * random(), height / 2));
  });
  const cabin = onTheIce(352, 46);
  const legs = [-0.25, 0, 0.25].map((aside) =>
    solid(
      new CylinderGeometry(0.02, 0.02, 1.3, 6),
      wood,
      onTheIce(38, 3.2, 0.65).add(new Vector3(aside, 0, Math.abs(aside))),
    ),
  );
  return [
    flat,
    ice,
    ...trees,
    ...legs,
    solid(new BoxGeometry(6, 3, 5), wood, cabin.clone().setY(1.5)),
    solid(new ConeGeometry(4.9, 1.8, 4).rotateY(Math.PI / 4), snow, cabin.clone().setY(3.9)),
    solid(
      new BoxGeometry(1.1, 1, 0.1),
      new MeshBasicMaterial({ color: SNOW.window }),
      cabin.clone().add(new Vector3(0.9, 1.6, 2.55)),
    ),
    solid(new BoxGeometry(0.18, 0.13, 0.12), wood, onTheIce(38, 3.2, 1.36)),
  ];
}

function starPoints({ count, rightAscensionDeg, declinationDeg, magnitude }: StarCatalogue) {
  const places = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    const star = {
      rightAscensionDeg: rightAscensionDeg[index],
      declinationDeg: declinationDeg[index],
    };
    starOn(star)
      .multiplyScalar(STARS_M)
      .toArray(places, index * 3);
    new Color(SKY.star)
      .multiplyScalar(Math.min(1, 1.1 - magnitude[index] / 7))
      .toArray(colors, index * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(places, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const material = new PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true });
  return new Points(geometry, material);
}

export function* composeGround(
  _resources: WorldResources,
  first: AssemblyState,
): Steps<GroundWorld> {
  const root = rootNamed('ground');
  const anchors = new Anchors('ground', root);
  const dome = new Mesh(
    new SphereGeometry(DOME_M, 24, 16),
    new MeshBasicMaterial({ color: SKY.zenith, side: BackSide, depthWrite: false }),
  );
  dome.renderOrder = -1;
  const night = new HemisphereLight(SKY.horizon, SNOW.shade, 1);
  root.add(dome, night, ...landscape());
  yield;

  const auroraLight = new Color('#5cf0a0');
  let toGround = earthToGround(first.place.site);
  const place = (point: Vector3) => point.applyMatrix4(toGround).multiplyScalar(SHRINK);
  const curtains = new Curtains(place);
  const rays = lines([], SKY.fieldLine, 0.5);
  const sky = rootNamed('stars');
  root.add(curtains.group, rays, sky);

  const show = (state: AssemblyState): void => {
    const { place: stand, arcs, burst, capture, lines: showLines } = state;
    toGround = earthToGround(stand.site);
    const turn = skyToGround(stand.siderealDeg);
    curtains.show(state);
    sky.quaternion.setFromRotationMatrix(turn);
    const shown = Math.min(1, burst.kilorayleigh * capture.gain);
    night.color.set(SNOW.shade).lerp(auroraLight, 0.5 * shown);
    night.intensity = 0.5 + 0.6 * shown;
    const at = (index: number, east: number, km: number) =>
      place(auroraPlace(east, arcs[index % ARC_COUNT].northKm, km));
    rays.visible = showLines;
    if (showLines) {
      const ends = Array.from({ length: RAYS }, (_, index) => {
        const east = (index - (RAYS - 1) / 2) * RAY_KM.apart;
        return [at(0, east, RAY_KM.low), at(0, east, RAY_KM.high)];
      });
      setPath(rays, ends.flat());
    }
    const marks: readonly (readonly [PartId, Vector3])[] = [
      ['arc', at(0, -35, ANCHOR_KM.arc)],
      ['rays', at(0, 45, ANCHOR_KM.rays)],
      ['patch', at(PATCH_ARC, 30, ANCHOR_KM.patch)],
      ['fieldLine', at(0, RAY_KM.apart * 1.5, ANCHOR_KM.line)],
      ['corona', azel(CROWN.azimuthDeg, CROWN.heightDeg).multiplyScalar(STARS_M)],
      ['polaris', starOn(POLARIS).applyMatrix4(turn).multiplyScalar(STARS_M)],
      ['vega', starOn(VEGA).applyMatrix4(turn).multiplyScalar(STARS_M)],
    ];
    marks.forEach(([part, point]) => anchors.put(part, point));
  };
  show(first);
  yield;

  return {
    ...worldOf(root, anchors, show),
    *dress(stars: StarCatalogue) {
      sky.add(starPoints(stars));
      yield;
    },
  };
}
