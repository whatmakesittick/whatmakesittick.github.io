import {
  BackSide,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { clamp, toRadians } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { GroundReading, GroundView, SkyBodyId, Vec3 } from '../../ids';
import { EARTH_KM, STANDPOINT, curveDropM, seaHorizonM } from '../../model';
import { SKY, SUN } from '../../theme';
import type { StraitGrid } from '../geometry/straitData';
import { LEFT_AT, createShadowUniforms, setShadow } from '../shadowGlsl';
import { azel, vectorOf } from '../stage';
import type { GroundWorld, WorldResources } from '../worlds';
import { PlaceholderKit } from './shared';

const DOME_M = 125_000;
const SKY_M = 100_000;
const SUN_DEG = 0.2625;
const COLUMN_STEP = 4;
const RING_STEP = 2;
const SHORE_M = 6;
const TWILIGHT = 0.02;
const CRESCENTS = 14;

const DOME_VERTEX = `
varying vec3 vAway;
void main() {
  vAway = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const DOME_FRAGMENT = `
varying vec3 vAway;
uniform vec3 uStand;
uniform vec3 uEast;
uniform vec3 uNorth;
uniform vec3 uUp;
uniform float uBrightness;
uniform vec3 uHigh;
uniform vec3 uLow;
${LEFT_AT}
void main() {
  vec3 away = normalize(vAway);
  float reach = min(8.0 / max(away.y, 0.02), 250.0) / ${EARTH_KM.toFixed(3)};
  vec3 there = uStand + (uEast * away.x - uNorth * away.z + uUp * away.y) * reach;
  vec3 colour = mix(uLow, uHigh, sqrt(max(away.y, 0.0)));
  float light = (leftAt(there) + 4.0e-5) * uBrightness;
  gl_FragColor = vec4(pow(1.0 - exp(-colour * light), vec3(1.0 / 2.2)), 1.0);
}
`;

const BODY_PARTS = ['venus', 'mercury', 'jupiter', 'saturn', 'sirius'] as const;

type NamedBody = (typeof BODY_PARTS)[number];

function isNamed(id: SkyBodyId): id is NamedBody {
  return BODY_PARTS.some((name) => name === id);
}

function landGeometry({
  azimuths,
  rings,
  heights,
  distanceOf,
  azimuthOf,
}: StraitGrid): BufferGeometry {
  const columns = azimuths / COLUMN_STEP;
  const rows = Math.floor(rings / RING_STEP);
  const positions: number[] = [];
  const index: number[] = [];
  for (let row = 0; row < rows; row += 1) {
    const ring = row * RING_STEP;
    const distance = distanceOf(ring);
    for (let column = 0; column < columns; column += 1) {
      const azimuth = azimuthOf(column * COLUMN_STEP);
      const height = heights[ring * azimuths + column * COLUMN_STEP];
      const top = (height > 0 ? height : -SHORE_M) - curveDropM(distance);
      positions.push(distance * Math.sin(azimuth), top, -distance * Math.cos(azimuth));
      if (row === 0) continue;
      const [here, next] = [row * columns + column, row * columns + ((column + 1) % columns)];
      index.push(here - columns, next - columns, here, next - columns, next, here);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function* composeGround(
  _resources: WorldResources,
  first: GroundReading,
  firstView: GroundView,
  strait: StraitGrid,
): Steps<GroundWorld> {
  const kit = new PlaceholderKit('ground');
  const uniforms = {
    ...createShadowUniforms(),
    uStand: { value: new Vector3() },
    uEast: { value: new Vector3() },
    uNorth: { value: new Vector3() },
    uUp: { value: new Vector3() },
    uBrightness: { value: 1 },
    uHigh: { value: new Color(SKY.noon) },
    uLow: { value: new Color(SKY.noonLow) },
  };
  const dome = new Mesh(
    new SphereGeometry(DOME_M, 64, 48),
    new ShaderMaterial({
      uniforms,
      vertexShader: DOME_VERTEX,
      fragmentShader: DOME_FRAGMENT,
      side: BackSide,
      depthWrite: false,
    }),
  );
  dome.renderOrder = -1;
  kit.root.add(dome);
  const tones: { material: MeshBasicMaterial; color: Color }[] = [];
  const lit = (color: string) => {
    const material = new MeshBasicMaterial({ color, side: DoubleSide });
    tones.push({ material, color: new Color(color) });
    return material;
  };
  const outside = new Group();
  kit.root.add(outside);
  const sea = new Mesh(new CircleGeometry(seaHorizonM(STANDPOINT.eyeM), 64), lit(SKY.sea));
  sea.rotation.x = -Math.PI / 2;
  outside.add(sea);
  yield;
  outside.add(new Mesh(landGeometry(strait), lit(SKY.pine)));
  yield;
  const { azimuthDeg, distanceM, baseM, heightM } = STANDPOINT.lighthouse;
  const tower = new Mesh(new CylinderGeometry(2.4, 3.9, heightM, 24), lit(SKY.plaster));
  tower.position.copy(azel(azimuthDeg, 0).multiplyScalar(distanceM)).setY(baseM + heightM / 2);
  outside.add(tower);
  kit.anchor('lighthouse', tower, 0, heightM / 2, 0);
  kit.anchor('morocco', outside, ...azel(123, 2.2).multiplyScalar(20_000).toArray());
  kit.anchor('spain', outside, ...azel(62, 0.8).multiplyScalar(20_000).toArray());
  kit.anchor('glow', outside, ...azel(84, 4).multiplyScalar(20_000).toArray());

  const size = SKY_M * Math.tan(toRadians(SUN_DEG)) * STANDPOINT.sunEnlarged;
  const picture = new Group();
  outside.add(picture);
  const corona = new Mesh(new RingGeometry(size, size * 2.2, 64), kit.colour(SUN.corona, 0.35));
  const face = new Mesh(new CircleGeometry(size, 64), kit.colour(SUN.face));
  const moon = new Mesh(new CircleGeometry(size, 64), kit.colour(SKY.twilight));
  [corona, face, moon].forEach((mesh, order) => {
    mesh.renderOrder = order + 1;
    mesh.material.depthTest = false;
    mesh.material.transparent = true;
    picture.add(mesh);
  });
  kit.anchor('groundSun', picture, 0, size, 0);
  const bodies = BODY_PARTS.map((id) => {
    const mesh = kit.ball(SKY_M * 0.0022, kit.colour('#ffffff'), outside);
    kit.anchor(id, mesh);
    return { id, mesh };
  });

  const terrace = new Group();
  terrace.position.y = STANDPOINT.eyeM - STANDPOINT.terraceEyeM;
  kit.root.add(terrace);
  const slab = new Mesh(new PlaneGeometry(16, 16), lit(SKY.limestone));
  slab.rotation.x = -Math.PI / 2;
  terrace.add(slab);
  const crescents = new Group();
  crescents.position.copy(azel(275, 0).multiplyScalar(2.4)).setY(0.01);
  terrace.add(crescents);
  for (let index = 0; index < CRESCENTS; index += 1) {
    const crescent = new Mesh(new CircleGeometry(0.03, 24), kit.colour(SUN.face));
    crescent.rotation.x = -Math.PI / 2;
    crescent.position.set(((index * 0.37) % 1) * 0.9 - 0.45, 0, ((index * 0.61) % 1) * 0.9 - 0.45);
    crescents.add(crescent);
  }
  kit.anchor('crescents', crescents);

  const setBasis = (target: { value: Vector3 }, from: Vec3) => target.value.copy(vectorOf(from));
  const setState = (reading: GroundReading, view: GroundView) => {
    const { look, shadow, stand, basis, brightness, glasses } = reading;
    setShadow(uniforms, shadow);
    setBasis(uniforms.uStand, stand);
    setBasis(uniforms.uEast, basis.east);
    setBasis(uniforms.uNorth, basis.north);
    setBasis(uniforms.uUp, basis.up);
    uniforms.uBrightness.value = glasses ? 0 : brightness;
    const light = glasses ? 0 : clamp((look.left + 5e-4) * brightness, TWILIGHT, 1);
    tones.forEach(({ material, color }) => material.color.copy(color).multiplyScalar(light));
    terrace.visible = view === 'floor';
    crescents.visible = !look.dark;
    picture.position.copy(azel(look.azimuthDeg, look.altitudeDeg).multiplyScalar(SKY_M));
    picture.position.y += STANDPOINT.eyeM;
    picture.lookAt(0, STANDPOINT.eyeM, 0);
    moon.position.set(look.offset[0] * size, look.offset[1] * size, 0);
    moon.scale.setScalar(look.ratio);
    corona.visible = look.dark && !glasses;
    face.material.color.set(glasses ? SUN.glasses : SUN.face);
    bodies.forEach(({ id, mesh }) => {
      const body = reading.bodies.find((each) => isNamed(each.id) && each.id === id);
      mesh.visible = Boolean(body && body.shown > 0 && !glasses);
      if (body) mesh.position.copy(azel(body.azimuthDeg, body.altitudeDeg).multiplyScalar(SKY_M));
    });
  };
  setState(first, firstView);
  return {
    root: kit.root,
    setState,
    update: () => false,
    labelAnchors: () => kit.anchors,
    warmUp: (compile) => kit.compile(compile),
    dispose: () => kit.dispose(),
  };
}
