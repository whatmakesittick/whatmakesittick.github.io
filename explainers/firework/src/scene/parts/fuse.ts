import {
  AdditiveBlending,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
} from 'three';
import type { CanvasTexture, CircleGeometry } from 'three';
import { lerp } from '@core/math';
import { registered } from '@core/scene/meshes';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { seededRandom } from '@core/random';
import { FUSE_PATH, SHELL } from '../../model/geometry';
import { FINISH } from '../finishes';
import { paintedTexture } from '../geometry/canvas';
import { part } from './context';
import type { PartContext } from './context';
import { shadeCavity } from './cavity';
import type { CavityLight } from './cavity';

export interface Fuse {
  readonly ember: Group;
  set(share: number, lit: boolean): void;
}

const RADIUS = FUSE_PATH.width / 2;
const CUT_AT = 2.4;
const HALF_WIDTH = Math.sqrt(RADIUS ** 2 - CUT_AT ** 2);
const CUT_ANGLE = Math.acos(CUT_AT / RADIUS);
const WHOLE_END = 9;
const CUT_BOTTOM = FUSE_PATH.bottom + WHOLE_END;
const SEGMENTS = 28;
const EMBER = { radius: 1.7, halo: 26, core: 9 } as const;
const COLLAR = { radius: 7.4, tube: 2.3 } as const;
const GRIT = 900;
const UNLIT = FUSE_PATH.bottom - 100;

const CORD = `
#include <color_fragment>
float twist = sin(atan(vSpot.x, -vSpot.z) * 5. + vSpot.y * 1.9);
float weave = sin(atan(vSpot.x, -vSpot.z) * 5. - vSpot.y * 1.9);
diffuseColor.rgb *= .78 + .2 * smoothstep(-.7, .6, twist) + .1 * smoothstep(.2, .9, weave);
`;

const BURNT = `
#include <color_fragment>
float core = smoothstep(${glslFloat(HALF_WIDTH * 0.62, 2)}, ${glslFloat(HALF_WIDTH * 0.52, 2)}, abs(vSpot.x));
float gone = smoothstep(.5, -.5, vSpot.y - uBurn);
float ash = fract(sin(dot(floor(vSpot.xy * 2.3), vec2(12.9, 78.2))) * 4375.);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .115, .1) * (.6 + ash), core * gone);
diffuseColor.rgb *= 1. - (1. - core) * gone * .3;
`;

const GLOW = `
#include <emissivemap_fragment>
float heat = exp(-abs(vSpot.y - uBurn) * (vSpot.y > uBurn ? .9 : .28));
totalEmissiveRadiance += vec3(1., .3, .06) * heat * (.4 + core * 1.6);
`;

function cutTexture(): CanvasTexture {
  const random = seededRandom(FUSE_PATH.width);
  return paintedTexture(64, 512, (context) => {
    const bands: readonly [string, number][] = [
      ['#d8bd8c', 64],
      ['#a98450', 56],
      ['#cfae78', 50],
      ['#8d6b3f', 42],
      ['#1d1917', 38],
    ];
    bands.forEach(([color, width]) => {
      context.fillStyle = color;
      context.fillRect(32 - width / 2, 0, width, 512);
    });
    for (let count = 0; count < GRIT; count += 1) {
      const tone = 18 + random() * 58;
      context.fillStyle = `rgb(${tone},${tone * 0.9},${tone * 0.8})`;
      context.fillRect(14 + random() * 35, random() * 512, 1.6, 1.6);
    }
  });
}

export function buildFuse(context: PartContext, root: Group, light: CavityLight): Fuse {
  const uBurn = { value: UNLIT };
  const cord = registered(
    context,
    'fuse',
    shadeCavity(new MeshStandardMaterial({ ...FINISH.cord }), light),
  );
  chainShaderPatch(cord, 'firework-cord', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', CORD);
  });
  const face = registered(
    context,
    'fuse',
    shadeCavity(
      new MeshStandardMaterial({ map: context.tracker.track(cutTexture()), roughness: 0.9 }),
      light,
    ),
  );
  chainShaderPatch(face, 'firework-burnt', (shader) => {
    Object.assign(shader.uniforms, { uBurn });
    shader.fragmentShader = `uniform float uBurn;\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', BURNT)
      .replace('#include <emissivemap_fragment>', GLOW);
  });
  const length = FUSE_PATH.top - CUT_BOTTOM;
  const middle = (FUSE_PATH.top + CUT_BOTTOM) / 2;
  const mesh = (geometry: CylinderGeometry | CircleGeometry | PlaneGeometry, material = cord) =>
    new Mesh(context.tracker.track(geometry), material);
  const flank = mesh(
    new CylinderGeometry(
      RADIUS,
      RADIUS,
      length,
      SEGMENTS,
      1,
      true,
      CUT_ANGLE,
      2 * (Math.PI - CUT_ANGLE),
    ).translate(0, middle, 0),
  );
  const end = mesh(
    new CylinderGeometry(RADIUS, RADIUS, WHOLE_END, SEGMENTS).translate(
      0,
      FUSE_PATH.bottom + WHOLE_END / 2,
      0,
    ),
  );
  const cut = mesh(new PlaneGeometry(HALF_WIDTH * 2, length).translate(0, middle, CUT_AT), face);
  const collar = part(
    context,
    'casing',
    new TorusGeometry(COLLAR.radius, COLLAR.tube, 10, SEGMENTS).rotateX(Math.PI / 2),
    FINISH.collar,
  );
  collar.position.y = -SHELL.radius - 0.6;
  const ember = new Group();
  const hot = registered(context, 'ember', new MeshBasicMaterial({ color: '#fff0c8' }));
  const halo = (color: string, size: number) => {
    const material = registered(
      context,
      'ember',
      new SpriteMaterial({
        map: context.textures.glow,
        color,
        blending: AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    const sprite = new Sprite(material);
    sprite.scale.setScalar(size);
    sprite.position.z = 6;
    return sprite;
  };
  ember.add(
    mesh(new SphereGeometry(EMBER.radius, 14, 10) as never, hot as never),
    halo('#ff7a24', EMBER.halo),
    halo('#ffd48a', EMBER.core),
  );
  root.add(flank, end, cut, collar, ember);
  return {
    ember,
    set(share, lit) {
      const y = lerp(CUT_BOTTOM, FUSE_PATH.top, share);
      ember.visible = lit;
      ember.position.set(0, y, CUT_AT);
      uBurn.value = lit ? y : UNLIT;
    },
  };
}
