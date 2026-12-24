import { DoubleSide, Group, Mesh, NoColorSpace, SRGBColorSpace, Vector2 } from 'three';
import type {
  IUniform,
  MeshStandardMaterial,
  MeshStandardMaterialParameters,
  Texture,
} from 'three';
import type { Steps } from '@core/scene/pacing';
import { ANY_HEADING, foldField } from '../../geometry/repair/folds';
import type { FoldStyle, HeightField } from '../../geometry/repair/folds';
import { Batch } from '../../geometry/repair/batch';
import type { LookForm } from '../../geometry/repair/batch';
import type { Rig } from '../../geometry/repair/rig';
import type { PartContext, SceneGroup } from '../context';
import { lampLit } from '../site/lamps';
import { spaceMaterial } from '../space';
import { paintLabels } from './labels';
import { fadeMaterial, rigMaterial, rigShadow } from './rigShader';
import { reliefTexture, weaveTexture, wearTexture } from './textures';
import { visorMaterial, visorView } from './visor';
import type { VisorView } from './visor';

export type Look =
  | 'cloth'
  | 'canvas'
  | 'cover'
  | 'metal'
  | 'paint'
  | 'rubber'
  | 'label'
  | 'visor'
  | 'lamp'
  | 'flake'
  | 'liquid';

export type Sheet = 'cloth' | 'canvas' | 'cover' | 'hard' | 'label' | 'visor' | 'lamp';

export interface Skin {
  readonly group: SceneGroup;
  readonly rig?: Rig;
  readonly fade?: IUniform<number>;
  readonly glow?: IUniform<number>;
}

export interface RepairKit {
  readonly context: PartContext;
  readonly sheets: Readonly<Record<Sheet, MeshStandardMaterialParameters>>;
  readonly gathers: HeightField;
  readonly crumple: HeightField;
  readonly detail: number;
  readonly visor: VisorView;
}

export const GATHER_TILE = 0.32;
export const CRUMPLE_TILE = 0.62;
const WEAR_TILE = 0.7;
const BASE_DETAIL = 0.6;
const SOFTWARE_DETAIL = 0.36;
const FIELD_SIZE = 512;
const WEAR_SIZE = 256;

const GATHERS: readonly FoldStyle[] = [
  {
    seed: 11,
    count: 46,
    length: [0.3, 0.8],
    reach: [0.025, 0.06],
    height: [0.0012, 0.0034],
    crest: 0.006,
    heading: 0,
    spread: 0.55,
    bend: 0.05,
    dents: 0.35,
  },
  {
    seed: 5,
    count: 150,
    length: [0.08, 0.3],
    reach: [0.008, 0.02],
    height: [0.0002, 0.0008],
    crest: 0.003,
    heading: 0,
    spread: 1.1,
    bend: 0.02,
    dents: 0.5,
  },
];

const CRUMPLE: readonly FoldStyle[] = [
  {
    seed: 23,
    count: 26,
    length: [0.35, 0.9],
    reach: [0.08, 0.2],
    height: [0.002, 0.0055],
    crest: 0.006,
    heading: 0.6,
    spread: ANY_HEADING * 2,
    bend: 0.06,
    dents: 0.45,
  },
  {
    seed: 31,
    count: 120,
    length: [0.08, 0.35],
    reach: [0.014, 0.05],
    height: [0.0003, 0.0013],
    crest: 0.0035,
    heading: 0,
    spread: ANY_HEADING * 2,
    bend: 0.03,
    dents: 0.5,
  },
];

const WEAR: readonly FoldStyle[] = [
  {
    seed: 3,
    count: 60,
    length: [0.2, 0.7],
    reach: [0.06, 0.2],
    height: [0.05, 0.22],
    crest: 0.01,
    heading: 0,
    spread: ANY_HEADING * 2,
    bend: 0.1,
    dents: 0.4,
  },
  {
    seed: 8,
    count: 380,
    length: [0.1, 0.5],
    reach: [0.004, 0.008],
    height: [0.02, 0.09],
    crest: 0.001,
    heading: 0,
    spread: 0.05,
    bend: 0,
    dents: 0.4,
  },
];

const FORMS: Readonly<Record<Look, LookForm<Sheet>>> = {
  cloth: { sheet: 'cloth', roughness: 0.94, metalness: 0 },
  canvas: { sheet: 'canvas', roughness: 0.94, metalness: 0 },
  cover: { sheet: 'cover', roughness: 0.78, metalness: 0 },
  metal: { sheet: 'hard', roughness: 0.52, metalness: 0.86, tile: WEAR_TILE },
  paint: { sheet: 'hard', roughness: 0.62, metalness: 0, tile: WEAR_TILE },
  rubber: { sheet: 'hard', roughness: 0.7, metalness: 0, tile: WEAR_TILE },
  label: { sheet: 'label', roughness: 0.6, metalness: 0 },
  visor: { sheet: 'visor', roughness: 0.05, metalness: 1 },
  lamp: { sheet: 'lamp', roughness: 0.3, metalness: 0 },
  flake: { sheet: 'hard', roughness: 0.3, metalness: 0 },
  liquid: { sheet: 'hard', roughness: 0.12, metalness: 0 },
};
const SHADOWLESS: ReadonlySet<Sheet> = new Set(['label', 'visor', 'lamp']);

function* sheetsOf(
  gathers: HeightField,
  crumple: HeightField,
  isSoftware: boolean,
  keep: <T extends Texture>(texture: T) => T,
): Steps<RepairKit['sheets']> {
  const wear = foldField(WEAR_SIZE, WEAR);
  yield;
  const worn = keep(wearTexture(wear, 0.36, SRGBColorSpace));
  const dull = keep(wearTexture(wear, 0.7, NoColorSpace));
  yield;
  const weave = { lines: 12, lineDepth: 0.045, hollow: 0.0011, hollowDepth: 0.26, soil: wear };
  const quilted = { ...weave, lines: 1, lineDepth: 0, hollow: 0.0022, hollowDepth: 0.26 };
  const relief = (texture: Texture, depth: number) =>
    isSoftware ? {} : { normalMap: texture, normalScale: new Vector2(depth, depth) };
  const cloth = keep(weaveTexture(gathers, weave));
  yield;
  const canvas = keep(weaveTexture(crumple, { ...quilted, lines: 23, lineDepth: 0.032 }));
  yield;
  const cover = keep(weaveTexture(crumple, quilted));
  yield;
  const gathered = keep(reliefTexture(gathers, GATHER_TILE));
  yield;
  const creased = keep(reliefTexture(crumple, CRUMPLE_TILE));
  yield;
  const labels = keep(paintLabels());
  yield;
  return {
    cloth: { side: DoubleSide, map: cloth, ...relief(gathered, 1.05) },
    canvas: { side: DoubleSide, map: canvas, ...relief(creased, 1) },
    cover: { side: DoubleSide, map: cover, ...relief(creased, 0.85) },
    hard: { map: worn, roughnessMap: dull },
    label: { map: labels },
    visor: { color: '#e9c398' },
    lamp: { emissive: '#fff6e4', emissiveIntensity: 1.6 },
  };
}

export function* createRepairKit(context: PartContext): Steps<RepairKit> {
  const gathers = foldField(FIELD_SIZE, GATHERS);
  yield;
  const crumple = foldField(FIELD_SIZE, CRUMPLE);
  yield;
  const sheets = yield* sheetsOf(gathers, crumple, context.software, (texture) =>
    context.tracker.track(texture),
  );
  return {
    context,
    gathers,
    crumple,
    sheets,
    detail: context.software ? SOFTWARE_DETAIL : BASE_DETAIL,
    visor: visorView(),
  };
}

const drawn = new WeakMap<Skin, Map<Sheet, MeshStandardMaterial>>();

export function materialOf({ context, sheets, visor }: RepairKit, skin: Skin, sheet: Sheet) {
  const known = drawn.get(skin) ?? new Map<Sheet, MeshStandardMaterial>();
  drawn.set(skin, known);
  const made = known.get(sheet);
  if (made) return made;
  const { group, rig, fade, glow } = skin;
  const material = spaceMaterial(context, group, sheets[sheet], [], glow);
  if (rig) rigMaterial(material, rig);
  if (!context.software) lampLit(material, context.space);
  if (sheet === 'visor' && !context.software) visorMaterial(material, visor);
  if (fade) fadeMaterial(material, fade);
  known.set(sheet, material);
  return material;
}

export type Parts = Batch<Look, Sheet>;

export const createBatch = (rig?: Rig): Parts => new Batch(FORMS, rig !== undefined);

export function buildBatch(kit: RepairKit, parts: Parts, name: string, skin: Skin): Group {
  const { context } = kit;
  const group = parts.build(name, (sheet) => materialOf(kit, skin, sheet), context.tracker);
  const shadow = skin.rig && context.tracker.track(rigShadow(skin.rig, skin.fade));
  (group.children as Mesh[]).forEach((mesh) => {
    mesh.castShadow = !SHADOWLESS.has(sheetOf(mesh));
    if (!shadow) return;
    mesh.customDepthMaterial = shadow;
    mesh.frustumCulled = false;
  });
  return group;
}

const sheetOf = (mesh: Mesh): Sheet => mesh.name.split('-').pop() as Sheet;

export function twin(kit: RepairKit, group: Group, skin: Skin): Group {
  const copy = new Group();
  copy.name = `${group.name}-twin`;
  (group.children as Mesh[]).forEach((mesh) => {
    const next = new Mesh(mesh.geometry, materialOf(kit, skin, sheetOf(mesh)));
    next.name = mesh.name;
    next.castShadow = mesh.castShadow;
    next.receiveShadow = true;
    next.customDepthMaterial = mesh.customDepthMaterial;
    next.frustumCulled = mesh.frustumCulled;
    copy.add(next);
  });
  return copy;
}
