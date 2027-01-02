import {
  BufferAttribute,
  DynamicDrawUsage,
  Group,
  Mesh,
  Object3D,
  PlaneGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, CatmullRomCurve3, Material } from 'three';
import type { BodyId, NoseStepId, PartId } from '../../../ids';
import type { Anatomy, WhaleBody } from '../contracts';
import type { PartContext } from '../context';
import type { WaterLight } from '../sea/waterLight';
import type { BodyGeometry, WhaleMeshSet } from '../whale/meshData';
import type { LocalFollow } from '../whale/motion/localRig';
import { QUARTER_TURN } from '@core/math';
import { registered } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { runNow, runPaced, yieldToMain } from '@core/scene/pacing';
import {
  AnatomyMaterial,
  GLOW_RENDER_ORDER,
  HaloMaterial,
  PathGlowMaterial,
  RingMaterial,
} from './anatomyMaterial';
import { PART_SPECS } from './catalog';
import type { Display } from './catalog';
import { CLICK_LOOP_S, PAUSED_CYCLE, pulseFrame } from './clickPulse';
import type { PulseFrame } from './clickPulse';
import { loadAnatomyMesh } from './loadAnatomyMesh';
import { buildNose, CLICK_PATH, PATH_SEGMENTS, ringCentre } from './noseParts';
import type { NoseBuild } from './noseParts';
import { createRibRig, foldRibs, LUNG_FLOOR, lungScale, lungShift } from './squeeze';
import type { LungPivots, RibRig } from './squeeze';

const AXES = 3;
const GROUP = 'anatomy';
const HALO_LIPS_M = 0.36;
const HALO_HEAD_M = 0.22;
const HALO_HEAD_GAIN = 0.75;
const HALO_LIPS_REST = 0.6;
const RING_FADE = 0.5;
const DISTAL_SAC_SHARE = 0.5;
const RING_START_M = 0.12;
const RING_GROWTH_M = 0.45;
const RING_TUBE = 0.035;
const RING_SEGMENTS = 48;
const RING_SIDES = 6;
const PLANE_SIDE = 2;
const SPINE_LABEL_SHARES = [0.5, 0.6] as const;

export interface AttachableWhale extends WhaleBody {
  attach(
    parts: Readonly<Record<string, BodyGeometry>>,
    materialOf: (id: string) => Material,
    followOf: (id: string) => LocalFollow,
  ): Mesh[];
  detach(meshes: readonly Mesh[]): void;
  skinShown(): void;
}

const BONE_FOLLOW: Readonly<Record<string, LocalFollow>> = { jaw: 'jaw', flipperBones: 'flipper' };

export function boneFollow(id: string): LocalFollow {
  return BONE_FOLLOW[id] ?? 'none';
}

type AnchorPart = Extract<
  PartId,
  | 'spermacetiOrgan'
  | 'junk'
  | 'phonicLips'
  | 'airSacs'
  | 'skull'
  | 'lungs'
  | 'ribcage'
  | 'heart'
  | 'spine'
>;

const ANCHOR_VIEWS: Record<AnchorPart, readonly BodyId[]> = {
  spermacetiOrgan: ['organs'],
  junk: ['organs'],
  phonicLips: ['organs'],
  airSacs: ['organs'],
  lungs: ['organs'],
  heart: ['organs'],
  ribcage: ['organs', 'bones'],
  skull: ['bones'],
  spine: ['bones'],
};

interface ShownPart {
  readonly mesh: Mesh;
  readonly solid?: AnatomyMaterial;
  readonly faint?: AnatomyMaterial;
}

interface Anchor {
  readonly object: Object3D;
  readonly rest: Vector3;
}

function centroid(positions: Float32Array, keep: (v: number) => boolean = () => true): Vector3 {
  const sum = new Vector3();
  let count = 0;
  for (let v = 0; v < positions.length / AXES; v++) {
    if (!keep(v)) continue;
    sum.x += positions[v * AXES];
    sum.y += positions[v * AXES + 1];
    sum.z += positions[v * AXES + 2];
    count++;
  }
  return sum.divideScalar(Math.max(1, count));
}

function shiftAttributes(
  geometry: BufferGeometry,
  count: number,
): [BufferAttribute, BufferAttribute] {
  const shift = new BufferAttribute(new Float32Array(count * AXES), AXES).setUsage(
    DynamicDrawUsage,
  );
  const bend = new BufferAttribute(new Float32Array(count * AXES), AXES).setUsage(DynamicDrawUsage);
  geometry.setAttribute('aShift', shift);
  geometry.setAttribute('aBend', bend);
  return [shift, bend];
}

interface Prepared {
  readonly nose: NoseBuild;
  readonly ribRig: RibRig;
  readonly lungLeftCentre: Vector3;
  readonly rests: Record<AnchorPart, Vector3>;
}

function* prepareAnatomy(mesh: WhaleMeshSet): Steps<Prepared> {
  const { parts } = mesh;
  const nose = buildNose(mesh);
  yield;
  const ribs = parts.ribs;
  const ribRig = createRibRig(ribs.positions, ribs.normals, ribs.regions);
  yield;
  const lungs = parts.lungs;
  const lungLeftCentre = centroid(lungs.positions, (v) => lungs.positions[v * AXES + 2] < 0);
  yield;
  const spine = parts.spine;
  const shareOf = (x: number) => (mesh.lengthM / 2 - x) / mesh.lengthM;
  const rests = {} as Record<AnchorPart, Vector3>;
  const centroids: [AnchorPart, () => Vector3][] = [
    ['spermacetiOrgan', () => centroid(parts.spermacetiOrgan.positions)],
    ['junk', () => centroid(parts.junk.positions)],
    ['phonicLips', () => nose.lips.clone()],
    ['airSacs', () => nose.frontalSac.clone()],
    ['skull', () => centroid(parts.skull.positions)],
    ['lungs', () => lungLeftCentre.clone()],
    ['ribcage', () => centroid(ribs.positions, (v) => ribs.positions[v * AXES + 2] < 0)],
    ['heart', () => centroid(parts.heart.positions)],
    [
      'spine',
      () =>
        centroid(spine.positions, (v) => {
          const share = shareOf(spine.positions[v * AXES]);
          return share > SPINE_LABEL_SHARES[0] && share < SPINE_LABEL_SHARES[1];
        }),
    ],
  ];
  for (const [part, compute] of centroids) {
    rests[part] = compute();
    yield;
  }
  return { nose, ribRig, lungLeftCentre, rests };
}

export class WhaleAnatomy implements Anatomy {
  readonly group = new Group();
  private readonly whale: AttachableWhale;
  private readonly parts = new Map<string, ShownPart>();
  private readonly anchors = new Map<AnchorPart, Anchor>();
  private readonly lungRest: Float32Array;
  private readonly lungPivots: LungPivots;
  private readonly lungAttributes: [BufferAttribute, BufferAttribute];
  private readonly lungLeftCentre: Vector3;
  private readonly ribRig: RibRig;
  private readonly ribAttributes: [BufferAttribute, BufferAttribute];
  private readonly nose: NoseBuild;
  private readonly pathGlow: PathGlowMaterial;
  private readonly halo: Mesh;
  private readonly haloMaterial: HaloMaterial;
  private readonly ring: Mesh;
  private readonly ringMaterial: RingMaterial;
  private readonly meshSet: WhaleMeshSet;
  private readonly anchorRests: Record<AnchorPart, Vector3>;
  private view: BodyId = 'skin';
  private step: NoseStepId | null = null;
  private cycle = PAUSED_CYCLE;
  private playing = false;
  private squeeze: [number, number] = [-1, -1];
  private readonly scratch = new Vector3();
  private readonly posed = new Vector3();
  private readonly ringA = new Vector3();
  private readonly ringB = new Vector3();

  constructor(
    context: PartContext,
    whale: AttachableWhale,
    light: WaterLight,
    mesh: WhaleMeshSet,
    prepared: Prepared = runNow(prepareAnatomy(mesh)),
  ) {
    this.whale = whale;
    this.meshSet = mesh;
    this.group.name = 'anatomy';
    this.nose = prepared.nose;
    this.anchorRests = prepared.rests;
    const track = <T extends Material>(material: T) => registered(context, GROUP, material);
    const materials = new Map<string, { solid?: AnatomyMaterial; faint?: AnatomyMaterial }>();
    for (const [id, spec] of Object.entries(PART_SPECS)) {
      materials.set(id, {
        solid: spec.solid && track(new AnatomyMaterial(light.uniforms, spec.solid)),
        faint: spec.faint && track(new AnatomyMaterial(light.uniforms, spec.faint)),
      });
    }
    this.pathGlow = track(new PathGlowMaterial());
    const geometries = { ...mesh.parts, ...this.nose.parts };
    const attached = whale.attach(
      geometries,
      (id) => {
        if (id === CLICK_PATH) return this.pathGlow;
        const pair = materials.get(id);
        const material = pair?.solid ?? pair?.faint;
        if (!material) throw new Error(`No anatomy look for ${id}`);
        return material;
      },
      boneFollow,
    );
    Object.keys(geometries).forEach((id, k) => {
      const shown = { mesh: attached[k], ...materials.get(id) };
      this.parts.set(id, shown);
    });
    const pathMesh = this.parts.get(CLICK_PATH)!.mesh;
    pathMesh.geometry.setAttribute('aPath', new BufferAttribute(this.nose.pathParameter, 1));
    pathMesh.renderOrder = GLOW_RENDER_ORDER;
    pathMesh.frustumCulled = false;

    const lungs = mesh.parts.lungs;
    this.lungRest = lungs.positions;
    this.lungPivots = { left: mesh.points.lungLeft, right: mesh.points.lungRight };
    this.lungAttributes = shiftAttributes(
      this.parts.get('lungs')!.mesh.geometry,
      lungs.vertexCount,
    );
    this.lungLeftCentre = prepared.lungLeftCentre;
    const ribs = mesh.parts.ribs;
    this.ribRig = prepared.ribRig;
    this.ribAttributes = shiftAttributes(this.parts.get('ribs')!.mesh.geometry, ribs.vertexCount);

    this.haloMaterial = track(new HaloMaterial());
    this.halo = new Mesh(
      context.tracker.track(new PlaneGeometry(PLANE_SIDE, PLANE_SIDE)),
      this.haloMaterial,
    );
    this.halo.frustumCulled = false;
    this.halo.renderOrder = GLOW_RENDER_ORDER;
    this.ringMaterial = track(new RingMaterial());
    this.ring = new Mesh(
      context.tracker.track(new TorusGeometry(1, RING_TUBE, RING_SIDES, RING_SEGMENTS)),
      this.ringMaterial,
    );
    this.ring.rotation.y = QUARTER_TURN;
    this.ring.renderOrder = GLOW_RENDER_ORDER;
    this.group.add(this.halo, this.ring);
    this.createAnchors();
    whale.root.add(this.group);
    this.setSqueeze(1, 0);
    this.setView('skin');
  }

  setView(view: BodyId): void {
    this.view = view;
    for (const [id, part] of this.parts) {
      if (id === CLICK_PATH) continue;
      const display: Display | undefined = PART_SPECS[id]?.views[view];
      const material = display === 'faint' ? part.faint : part.solid;
      part.mesh.visible = Boolean(display && material);
      if (material) {
        part.mesh.material = material;
        part.mesh.renderOrder = AnatomyMaterial.renderOrderOf(
          display === 'faint' ? PART_SPECS[id].faint! : PART_SPECS[id].solid!,
        );
      }
    }
    for (const [part, anchor] of this.anchors) {
      anchor.object.visible = ANCHOR_VIEWS[part].includes(view);
    }
    this.applyPulse();
  }

  setSqueeze(lungShare: number, ribFold: number): void {
    if (this.squeeze[0] === lungShare && this.squeeze[1] === ribFold) return;
    this.squeeze = [lungShare, ribFold];
    const scale = lungScale(lungShare);
    const [lungShiftAttr] = this.lungAttributes;
    lungShift(this.lungRest, this.lungPivots, scale, lungShiftAttr.array as Float32Array);
    lungShiftAttr.needsUpdate = true;
    this.parts.get('lungs')!.solid!.setDense((1 - scale) / (1 - LUNG_FLOOR));
    const [ribShift, ribBend] = this.ribAttributes;
    foldRibs(this.ribRig, ribFold, ribShift.array as Float32Array, ribBend.array as Float32Array);
    ribShift.needsUpdate = true;
    ribBend.needsUpdate = true;
    this.refreshAnchors();
  }

  setNoseStep(step: NoseStepId | null): void {
    if (step !== this.step) this.cycle = PAUSED_CYCLE;
    this.step = step;
    this.applyPulse();
  }

  setPlaying(playing: boolean): void {
    if (playing === this.playing) return;
    this.playing = playing;
    if (playing) return;
    this.cycle = PAUSED_CYCLE;
    this.applyPulse();
  }

  update(deltaSeconds: number): boolean {
    this.refreshAnchors();
    if (!this.step || this.view !== 'organs') return false;
    this.cycle = (this.cycle + deltaSeconds / CLICK_LOOP_S) % 1;
    this.applyPulse();
    return true;
  }

  anchor(part: PartId): Object3D | null {
    return this.anchors.get(part as AnchorPart)?.object ?? null;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.whale.detach([...this.parts.values()].map((part) => part.mesh));
    this.parts.clear();
  }

  private createAnchors(): void {
    for (const [part, rest] of Object.entries(this.anchorRests) as [AnchorPart, Vector3][]) {
      const object = new Object3D();
      object.name = `anchor-${part}`;
      this.group.add(object);
      this.anchors.set(part, { object, rest });
    }
  }

  private refreshAnchors(): void {
    const scale = lungScale(this.squeeze[0]);
    const pivot = this.scratch.fromArray(this.lungPivots.left);
    const lungs = this.anchors.get('lungs');
    if (lungs) lungs.rest.copy(this.lungLeftCentre).sub(pivot).multiplyScalar(scale).add(pivot);
    for (const anchor of this.anchors.values()) {
      anchor.object.position.copy(this.whale.bodyPoint(anchor.rest, this.posed));
    }
  }

  private posedPathPoint(parameter: number, target: Vector3): Vector3 {
    const legs = this.nose.curves.length;
    const leg = Math.min(legs - 1, Math.max(0, Math.floor(parameter)));
    const row = Math.min(1, Math.max(0, parameter - leg)) * PATH_SEGMENTS;
    const first = Math.floor(row);
    const next = Math.min(PATH_SEGMENTS, first + 1);
    const positions = this.parts.get(CLICK_PATH)!.mesh.geometry.getAttribute('position').array;
    ringCentre(positions, leg, first, this.ringA);
    ringCentre(positions, leg, next, this.ringB);
    return target.lerpVectors(this.ringA, this.ringB, row - first);
  }

  private pointOnPath(parameter: number, target: Vector3): Vector3 {
    const curves: readonly CatmullRomCurve3[] = this.nose.curves;
    const leg = Math.min(curves.length - 1, Math.max(0, Math.floor(parameter)));
    return curves[leg].getPointAt(Math.min(1, Math.max(0, parameter - leg)), target);
  }

  private shareAt = (parameter: number): number => {
    const lengthM = this.meshSet.lengthM;
    return (lengthM / 2 - this.pointOnPath(parameter, this.scratch).x) / lengthM;
  };

  private applyPulse(): void {
    const active = this.step !== null && this.view === 'organs';
    const pathMesh = this.parts.get(CLICK_PATH)?.mesh;
    if (pathMesh) pathMesh.visible = active;
    this.halo.visible = active;
    this.ring.visible = active && this.step === 'out';
    this.whale.skinShown();
    const frame = active ? pulseFrame(this.step!, this.cycle, this.shareAt) : null;
    this.applyOrganGlow(frame);
    if (!frame) return;
    const state = this.pathGlow.state;
    state.uHead.value = frame.head;
    state.uLegStart.value = frame.legStart;
    state.uTrail.value = frame.trail;
    state.uStrength.value = frame.strength;
    const lipsStep = this.step === 'lips';
    this.posedPathPoint(frame.head, this.halo.position);
    this.haloMaterial.set(
      lipsStep
        ? HALO_LIPS_M * (HALO_LIPS_REST + (1 - HALO_LIPS_REST) * frame.lipsFlash)
        : HALO_HEAD_M,
      lipsStep ? frame.lipsFlash : frame.strength * HALO_HEAD_GAIN,
    );
    if (this.step === 'out') {
      this.ring.position.copy(this.halo.position);
      this.ring.scale.setScalar(RING_START_M + RING_GROWTH_M * frame.ring);
      this.ringMaterial.setStrength(frame.strength * (1 - frame.ring * RING_FADE));
    }
  }

  private applyOrganGlow(frame: PulseFrame | null): void {
    const organ = this.parts.get('spermacetiOrgan')?.solid;
    const junk = this.parts.get('junk')?.solid;
    organ?.setPulse(frame?.organ.share ?? 0, frame?.organ.width ?? 1, frame?.organ.strength ?? 0);
    junk?.setPulse(frame?.junk.share ?? 0, frame?.junk.width ?? 1, frame?.junk.strength ?? 0);
    this.parts.get('phonicLips')?.solid?.setFlash(frame?.lipsFlash ?? 0);
    this.parts.get('frontalSac')?.solid?.setFlash(frame?.sacFlash ?? 0);
    this.parts.get('distalSac')?.solid?.setFlash((frame?.lipsFlash ?? 0) * DISTAL_SAC_SHARE);
  }
}

function* buildAnatomy(
  context: PartContext,
  whale: AttachableWhale,
  light: WaterLight,
  mesh: WhaleMeshSet,
): Steps<WhaleAnatomy> {
  const prepared = yield* prepareAnatomy(mesh);
  return new WhaleAnatomy(context, whale, light, mesh, prepared);
}

export async function createAnatomy(
  context: PartContext,
  whale: AttachableWhale,
  light: WaterLight,
): Promise<Anatomy> {
  const mesh = await loadAnatomyMesh();
  await yieldToMain();
  return runPaced(buildAnatomy(context, whale, light, mesh));
}
