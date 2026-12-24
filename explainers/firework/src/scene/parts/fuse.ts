import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import type { BufferGeometry, CanvasTexture, Material } from 'three';
import { lerp } from '@core/math';
import { registered } from '@core/scene/meshes';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { FUSE_PATH, SHELL } from '../../model/geometry';
import { FINISH } from '../finishes';
import { paintedTexture, speckle } from '../geometry/canvas';
import { part } from './context';
import type { PartContext } from './context';
import { shadeCavity } from './cavity';
import type { CavityLight } from './cavity';
import { glowSprite } from './material';

export interface Fuse {
  readonly ember: Group;
  set(share: number, lit: boolean): void;
  setTurn(turn: number): void;
}

const RADIUS = FUSE_PATH.width / 2;
const CUT_AT = 2.4;
const HALF_WIDTH = Math.sqrt(RADIUS ** 2 - CUT_AT ** 2);
const CUT_ANGLE = Math.acos(CUT_AT / RADIUS);
const WHOLE_END = 9;
const CUT_BOTTOM = FUSE_PATH.bottom + WHOLE_END;
const SEGMENTS = 28;
const EMBER = { radius: 1.7, halo: 26, core: 9, haloAhead: 6 } as const;
const COLLAR = { radius: 7.4, tube: 2.3 } as const;
const BANDS: readonly (readonly [color: string, width: number])[] = [
  ['#d8bd8c', 64],
  ['#a98450', 56],
  ['#cfae78', 50],
  ['#8d6b3f', 42],
  ['#1d1917', 38],
];
const UNLIT = FUSE_PATH.bottom - 100;

const CORD = `
#include <color_fragment>
float twist = sin(atan(vSpot.x, -vSpot.z) * 5. + vSpot.y * 1.9);
diffuseColor.rgb *= .78 + .24 * smoothstep(-.7, .6, twist);
`;

const BURNT = `
#include <color_fragment>
float core = smoothstep(${glslFloat(HALF_WIDTH * 0.62, 2)}, ${glslFloat(HALF_WIDTH * 0.52, 2)}, abs(vSpot.x));
float gone = smoothstep(.5, -.5, vSpot.y - uBurn);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + .08, core * gone);
diffuseColor.rgb *= 1. - (1. - core) * gone * .3;
`;

const GLOW = `
#include <emissivemap_fragment>
float heat = exp(-abs(vSpot.y - uBurn) * (vSpot.y > uBurn ? .9 : .28));
totalEmissiveRadiance += vec3(1., .3, .06) * heat * (.4 + core * 1.6);
`;

function cutTexture(): CanvasTexture {
  return paintedTexture(64, 512, (context) => {
    BANDS.forEach(([color, width]) => {
      context.fillStyle = color;
      context.fillRect(32 - width / 2, 0, width, 512);
    });
    context.translate(14, 0);
    speckle(context, 900, [35, 512], [18, 74]);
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
  const mesh = (geometry: BufferGeometry, material: Material = cord) =>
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
  const halos = new Group();
  const halo = (color: string, size: number) => {
    const sprite = glowSprite(context, 'ember', color, size);
    sprite.position.z = EMBER.haloAhead;
    return sprite;
  };
  halos.add(halo('#ff7a24', EMBER.halo), halo('#ffd48a', EMBER.core));
  ember.add(mesh(new SphereGeometry(EMBER.radius, 14, 10), hot), halos);
  root.add(flank, end, cut, collar, ember);
  return {
    ember,
    set(share, lit) {
      const y = lerp(CUT_BOTTOM, FUSE_PATH.top, share);
      ember.visible = lit;
      ember.position.set(0, y, CUT_AT);
      uBurn.value = lit ? y : UNLIT;
    },
    setTurn(turn) {
      halos.rotation.y = -turn;
    },
  };
}
