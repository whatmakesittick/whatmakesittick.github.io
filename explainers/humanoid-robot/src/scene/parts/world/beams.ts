import {
  AdditiveBlending,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  MeshBasicMaterial,
  ShaderMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { registered, meshOf } from '@core/scene/meshes';
import { schemeColors } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf, WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { POOLS } from './hall';
import { CEILING_HEIGHT } from './roof';
import { filled, merged, rod } from './shapes';

const LAMP_HEIGHT = 5.2;
const SHADE = 0.2;
const SHADE_HEIGHT = 0.16;
const STRENGTH = { dark: 0.16, light: 0.03 } as const;
const FADE = [0.6, 2.2, 30];

const VERTEX = /* glsl */ `
attribute float strength;
varying vec3 vNormal;
varying vec3 vView;
varying vec2 vBeam;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalMatrix * normal;
  vView = view.xyz;
  vBeam = vec2(uv.y, strength);
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 tint;
uniform vec3 fade;
varying vec3 vNormal;
varying vec3 vView;
varying vec2 vBeam;
void main() {
  float facing = abs(dot(normalize(vNormal), normalize(vView)));
  float h = vBeam.x;
  float along = mix(0.3, 1.0, h) * smoothstep(0.0, 0.18, h) * smoothstep(1.0, 0.94, h);
  float depth = length(vView);
  float seen = smoothstep(fade.x, fade.y, depth) * (1.0 - smoothstep(fade.y, fade.z, depth));
  gl_FragColor = vec4(tint * vBeam.y * facing * facing * facing * along * seen, 1.0);
}`;

export function buildBeams(context: PartContext): Group {
  const colors = schemeColors(context.scheme);
  const cones = POOLS.filter(({ beam }) => beam > 0).map(({ x, z, radius, beam }) => {
    const cone = new CylinderGeometry(0.17, radius * 0.8, LAMP_HEIGHT, 40, 1, true);
    return filled(cone.translate(x, LAMP_HEIGHT / 2, z), 'strength', [beam]);
  });
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      tint: { value: new Color(colors.lightPool).multiplyScalar(STRENGTH[context.scheme]) },
      fade: { value: FADE },
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const beams = meshOf(
    context,
    mergeGeometries(cones, false),
    registered(context, WORLD_GROUP, material),
  );
  cones.forEach((cone) => cone.dispose());
  beams.renderOrder = 2;
  const housings = POOLS.flatMap(({ x, z }) => [
    new CylinderGeometry(SHADE, 0.26, SHADE_HEIGHT, 24, 1, true).translate(
      x,
      LAMP_HEIGHT + SHADE_HEIGHT / 2,
      z,
    ),
    new CylinderGeometry(SHADE * 0.6, SHADE, 0.05, 20).translate(x, LAMP_HEIGHT + SHADE_HEIGHT, z),
    rod([x, LAMP_HEIGHT, z], [x, CEILING_HEIGHT, z], 0.012, 6),
  ]);
  const lenses = POOLS.map(({ x, z }) =>
    new CircleGeometry(0.17, 20).rotateX(Math.PI / 2).translate(x, LAMP_HEIGHT + 0.02, z),
  );
  const shade = materialOf(context, WORLD_GROUP, { ...FINISH.satinBlack, side: DoubleSide });
  const lens = registered(context, WORLD_GROUP, new MeshBasicMaterial({ color: colors.lightPool }));
  const group = new Group();
  group.add(meshOf(context, merged(housings), shade), meshOf(context, merged(lenses), lens), beams);
  return group;
}
