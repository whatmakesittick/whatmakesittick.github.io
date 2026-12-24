import { Color, Float32BufferAttribute, Group, Mesh } from 'three';
import type { BufferGeometry, Material, Matrix4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ResourceTracker } from '@core/scene/resources';

export interface LookForm<Sheet extends string> {
  readonly sheet: Sheet;
  readonly roughness: number;
  readonly metalness: number;
  readonly tile?: number;
}

const KEPT = ['position', 'normal', 'uv', 'color', 'surface', 'rig'];
const SURFACE_SIZE = 3;

function boxProjection(geometry: BufferGeometry, tile: number): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const nz = Math.abs(normal.getZ(i));
    if (nx >= ny && nx >= nz) uv.set([z / tile, y / tile], i * 2);
    else if (ny >= nz) uv.set([x / tile, z / tile], i * 2);
    else uv.set([x / tile, y / tile], i * 2);
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
}

function tintBy(geometry: BufferGeometry, tint: Color): void {
  const count = geometry.getAttribute('position').count;
  const color = geometry.getAttribute('color');
  const values = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    values[i * 3] = tint.r * (color ? color.getX(i) : 1);
    values[i * 3 + 1] = tint.g * (color ? color.getY(i) : 1);
    values[i * 3 + 2] = tint.b * (color ? color.getZ(i) : 1);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(values, 3));
}

function indexed(geometry: BufferGeometry): void {
  if (geometry.index) return;
  geometry.setIndex([...Array(geometry.getAttribute('position').count).keys()]);
}

export class Batch<Look extends string, Sheet extends string> {
  private readonly parts = new Map<Sheet, BufferGeometry[]>();
  private readonly forms: Readonly<Record<Look, LookForm<Sheet>>>;
  private readonly isRigged: boolean;
  private heat = 0;
  private bone = 0;
  private frame?: Matrix4;

  constructor(forms: Readonly<Record<Look, LookForm<Sheet>>>, isRigged = false) {
    this.forms = forms;
    this.isRigged = isRigged;
  }

  warm(heat: number): this {
    this.heat = heat;
    return this;
  }

  within(frame: Matrix4 | undefined): this {
    this.frame = frame;
    return this;
  }

  on(bone: number): this {
    this.bone = bone;
    return this;
  }

  add(look: Look, geometry: BufferGeometry, tint = '#ffffff', at?: Matrix4): this {
    const { sheet, tile, roughness, metalness } = this.forms[look];
    if (tile) boxProjection(geometry, tile);
    tintBy(geometry, new Color(tint));
    const count = geometry.getAttribute('position').count;
    const surface = new Float32Array(count * SURFACE_SIZE);
    for (let i = 0; i < count; i += 1)
      surface.set([roughness, metalness, this.heat], i * SURFACE_SIZE);
    geometry.setAttribute('surface', new Float32BufferAttribute(surface, SURFACE_SIZE));
    if (this.isRigged)
      geometry.setAttribute(
        'rig',
        new Float32BufferAttribute(new Float32Array(count).fill(this.bone), 1),
      );
    indexed(geometry);
    if (at) geometry.applyMatrix4(at);
    if (this.frame) geometry.applyMatrix4(this.frame);
    Object.keys(geometry.attributes)
      .filter((name) => !KEPT.includes(name))
      .forEach((name) => geometry.deleteAttribute(name));
    const parts = this.parts.get(sheet) ?? [];
    parts.push(geometry);
    this.parts.set(sheet, parts);
    return this;
  }

  build(name: string, materialOf: (sheet: Sheet) => Material, tracker: ResourceTracker): Group {
    const group = new Group();
    group.name = name;
    this.parts.forEach((parts, sheet) => {
      const mesh = new Mesh(tracker.track(mergeGeometries(parts)), materialOf(sheet));
      parts.forEach((part) => part.dispose());
      mesh.name = `${name}-${sheet}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    });
    this.parts.clear();
    return group;
  }
}
