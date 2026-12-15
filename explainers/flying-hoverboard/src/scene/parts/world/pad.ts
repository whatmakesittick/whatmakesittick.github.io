import { Group } from 'three';
import type { MeshStandardMaterial } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { MaterialLibrary } from '@core/scene/materials';
import type { ResourceTracker } from '@core/scene/resources';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import type { SiteFinishes } from './finishes';
import { STONE_TILE_M } from './paint/layouts';
import { meshOf, metreUvs, post, slab } from './shapes';
import { LOOK } from './look';
import { withRimLight } from './rim';
import type { RimUniforms } from './rim';
import { worldMaterial } from './shading';
import { APRON, JETTY } from './site';
import type { Span } from './site';

const APRON_SEGMENTS = 2;
const COPING = { reach: 0.15, depth: 0.22 } as const;
const LIGHT_SIDES = 12;

function apronGeometry() {
  const length = APRON.x[1] - APRON.x[0];
  const width = APRON.z[1] - APRON.z[0];
  const geometry = new RoundedBoxGeometry(
    length,
    APRON.thickness,
    width,
    APRON_SEGMENTS,
    APRON.bevel,
  );
  geometry.translate(
    (APRON.x[0] + APRON.x[1]) / 2,
    -APRON.thickness / 2,
    (APRON.z[0] + APRON.z[1]) / 2,
  );
  return geometry;
}

function widen([from, to]: Span, by: number): Span {
  return [from - by, to + by];
}

function stoneParts() {
  const { head, neck, top, base, kerb } = JETTY;
  const coping: Span = [top - COPING.depth, top];
  const kerbY: Span = [top, top + kerb.height];
  const kerbZ: Span = [kerb.from, neck.z[1] - 2];
  return [
    slab(head.x, [base, coping[0]], head.z),
    slab(widen(head.x, COPING.reach), coping, widen(head.z, COPING.reach)),
    slab(neck.x, [base, top], neck.z),
    slab([neck.x[0], neck.x[0] + kerb.width], kerbY, kerbZ),
    slab([neck.x[1] - kerb.width, neck.x[1]], kerbY, kerbZ),
  ].map((part) => metreUvs(part, STONE_TILE_M));
}

function bollardSpots(): (readonly [number, number])[] {
  const { neck, kerb, bollards } = JETTY;
  const spots: (readonly [number, number])[] = [];
  for (let z = bollards.from; z <= bollards.to; z += bollards.spacing) {
    spots.push([neck.x[0] + kerb.width / 2, z], [neck.x[1] - kerb.width / 2, z]);
  }
  return spots;
}

function lightSpots(): (readonly [number, number])[] {
  const { inset } = APRON.lights;
  const xs = [APRON.x[0] + inset, 0, APRON.x[1] - inset];
  const zs = [APRON.z[0] + inset, APRON.z[1] - inset];
  return xs.flatMap((x) => zs.map((z) => [x, z] as const));
}

const PAD_GLINT = 0.55;

const PUDDLES = /* glsl */ `
float roughnessFactor = roughness * mix(${glslFloat(LOOK.wet.dry, 2)}, 1.0, texture2D(map, vMapUv).a);
`;

function puddled(material: MeshStandardMaterial): MeshStandardMaterial {
  return chainShaderPatch(material, 'world-puddles', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      PUDDLES,
    );
  });
}

export function buildTakeOffPad(
  materials: MaterialLibrary,
  tracker: ResourceTracker,
  finishes: SiteFinishes,
  rim: RimUniforms,
): Group {
  const material = (finish: keyof SiteFinishes) =>
    worldMaterial(materials, 'takeOffPad', finishes[finish]);
  const wet = withRimLight(puddled(material('concrete')), rim, LOOK.wet.spread, PAD_GLINT);
  const { bollards, top, kerb } = JETTY;
  const bollardTop = top + kerb.height + bollards.height;
  const { radius, height } = APRON.lights;
  const pad = new Group();
  pad.name = 'take-off-pad';
  pad.add(
    meshOf(tracker, 'apron', [apronGeometry()], wet),
    meshOf(tracker, 'jetty', stoneParts(), material('stone')),
    meshOf(
      tracker,
      'bollards',
      bollardSpots().map(([x, z]) => post(x, z, [top, bollardTop - bollards.cap], bollards.radius)),
      material('metal'),
    ),
    meshOf(
      tracker,
      'pad-lights',
      [
        ...bollardSpots().map(([x, z]) =>
          post(x, z, [bollardTop - bollards.cap, bollardTop], bollards.radius),
        ),
        ...lightSpots().map(([x, z]) => post(x, z, [-height, height / 2], radius, LIGHT_SIDES)),
      ],
      material('lamps'),
    ),
  );
  return pad;
}
