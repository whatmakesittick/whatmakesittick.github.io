import {
  AdditiveBlending,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MeshBasicMaterial,
  ShaderMaterial,
} from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Scheme } from '@core/theme';
import { schemeColors } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf, meshOf, owned, WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { CEILING_HEIGHT, LAMP_HEIGHT, POOLS } from './hall';
import type { Pool } from './hall';
import { merged, rod } from './shapes';

const BEAM = { top: 0.17, floorShare: 0.8, sides: 40 } as const;
const LAMP = { radius: 0.2, flare: 0.26, height: 0.16, rod: 0.012, lens: 0.17 } as const;
const STRENGTH: Readonly<Record<Scheme, number>> = { dark: 0.16, light: 0.07 };
const FADE = { near: 0.6, clear: 2.2, far: 30 } as const;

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

function cone({ x, z, radius, beam }: Pool): BufferGeometry {
  const geometry = new CylinderGeometry(
    BEAM.top,
    radius * BEAM.floorShare,
    LAMP_HEIGHT,
    BEAM.sides,
    1,
    true,
  );
  geometry.translate(x, LAMP_HEIGHT / 2, z);
  const strength = new Float32Array(geometry.getAttribute('position').count).fill(beam);
  geometry.setAttribute('strength', new Float32BufferAttribute(strength, 1));
  return geometry;
}

function cones(context: PartContext): BufferGeometry {
  const lit = POOLS.filter(({ beam }) => beam > 0);
  const parts = lit.map(cone);
  const geometry = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return context.tracker.track(geometry);
}

function beamMaterial(context: PartContext): ShaderMaterial {
  const colors = schemeColors(context.scheme);
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      tint: { value: new Color(colors.lightPool).multiplyScalar(STRENGTH[context.scheme]) },
      fade: { value: [FADE.near, FADE.clear, FADE.far] },
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  return owned(context, WORLD_GROUP, material);
}

function housings(): BufferGeometry {
  return merged(
    POOLS.flatMap(({ x, z }) => {
      const shade = new CylinderGeometry(LAMP.radius, LAMP.flare, LAMP.height, 24, 1, true);
      shade.translate(x, LAMP_HEIGHT + LAMP.height / 2, z);
      const cap = new CylinderGeometry(LAMP.radius * 0.6, LAMP.radius, 0.05, 20);
      cap.translate(x, LAMP_HEIGHT + LAMP.height, z);
      return [shade, cap, rod([x, LAMP_HEIGHT, z], [x, CEILING_HEIGHT, z], LAMP.rod, 6)];
    }),
  );
}

function lenses(): BufferGeometry {
  return merged(
    POOLS.map(({ x, z }) => {
      const lens = new CircleGeometry(LAMP.lens, 20);
      lens.rotateX(Math.PI / 2);
      lens.translate(x, LAMP_HEIGHT + 0.02, z);
      return lens;
    }),
  );
}

export function buildBeams(context: PartContext): Group {
  const colors = schemeColors(context.scheme);
  const group = new Group();
  const shade = materialOf(context, WORLD_GROUP, { ...FINISH.satinBlack, side: DoubleSide });
  const lens = owned(context, WORLD_GROUP, new MeshBasicMaterial({ color: colors.lightPool }));
  const beams = meshOf(context, cones(context), beamMaterial(context));
  beams.renderOrder = 2;
  group.add(meshOf(context, housings(), shade), meshOf(context, lenses(), lens), beams);
  return group;
}
