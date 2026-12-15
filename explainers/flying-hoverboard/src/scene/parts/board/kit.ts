import { Group, Mesh } from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import type { MaterialFinish, MaterialLibrary } from '@core/scene/materials';
import type { ResourceTracker } from '@core/scene/resources';
import type { BoardFinishes } from '../../finishes';
import { merge } from './geometry';
import type { BoardPartId } from './index';

export type Look = MaterialFinish | Material;

interface Batch {
  group: BoardPartId;
  parts: BufferGeometry[];
}

function isMaterial(look: Look): look is Material {
  return 'isMaterial' in look && look.isMaterial === true;
}

export class BoardKit {
  readonly roots: Readonly<Record<BoardPartId, Group>>;
  readonly finishes: BoardFinishes;
  readonly tracker: ResourceTracker;
  private readonly materials: MaterialLibrary;
  private readonly batches = new Map<Material, Batch>();

  constructor(
    finishes: BoardFinishes,
    materials: MaterialLibrary,
    tracker: ResourceTracker,
    parts: readonly BoardPartId[],
    parent: Object3D,
  ) {
    this.finishes = finishes;
    this.materials = materials;
    this.tracker = tracker;
    this.roots = Object.fromEntries(
      parts.map((id) => {
        const root = new Group();
        root.name = id;
        parent.add(root);
        return [id, root];
      }),
    ) as Record<BoardPartId, Group>;
  }

  material(group: BoardPartId, look: Look): Material {
    return isMaterial(look) ? look : this.materials.get(group, look);
  }

  register<T extends Material>(group: BoardPartId, material: T): T {
    this.materials.register(group, this.tracker.track(material));
    return material;
  }

  add(group: BoardPartId, look: Look, ...geometries: BufferGeometry[]): void {
    const material = this.material(group, look);
    const batch = this.batches.get(material) ?? { group, parts: [] };
    batch.parts.push(...geometries);
    this.batches.set(material, batch);
  }

  mesh(group: BoardPartId, look: Look, geometry: BufferGeometry): Mesh {
    const mesh = new Mesh(this.tracker.track(geometry), this.material(group, look));
    this.roots[group].add(mesh);
    return mesh;
  }

  flush(): number {
    this.batches.forEach(({ group, parts }, material) => {
      const mesh = new Mesh(this.tracker.track(merge(parts)), material);
      this.roots[group].add(mesh);
    });
    const count = this.batches.size;
    this.batches.clear();
    return count;
  }
}
