import { Float32BufferAttribute, Mesh } from 'three';
import type { BufferGeometry, Material, Matrix4, Object3D } from 'three';
import { Bin } from '../../geometry/bin';
import type { PartContext } from '../context';

interface Stretch {
  readonly from: number;
  readonly across: boolean;
  readonly shine: number;
  readonly circuit: number;
}

const COMPONENTS = 3;

export class CabinBin {
  readonly solid = new Bin();
  private readonly stretches: Stretch[] = [];

  lit(across: boolean, shine = 0, circuit = 0): Bin {
    this.stretches.push({ from: this.solid.vertexCount, across, shine, circuit });
    return this.solid;
  }

  build(): BufferGeometry {
    const geometry = this.solid.build();
    const cabin = new Float32Array(this.solid.vertexCount * COMPONENTS);
    this.stretches.forEach(({ from, across, shine, circuit }, i) => {
      const to = this.stretches[i + 1]?.from ?? this.solid.vertexCount;
      for (let vertex = from; vertex < to; vertex += 1)
        cabin.set([across ? 1 : 0, shine, circuit], vertex * COMPONENTS);
    });
    geometry.setAttribute('cabin', new Float32BufferAttribute(cabin, COMPONENTS));
    return geometry;
  }

  mesh(context: PartContext, material: Material, name: string, parent: Object3D): Mesh {
    const mesh = new Mesh(context.tracker.track(this.build()), material);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }
}

export class CabinPen {
  private readonly bin: CabinBin;
  private readonly frame: Matrix4;
  private readonly across: boolean;
  private readonly circuit: number;

  constructor(bin: CabinBin, frame: Matrix4, across: boolean, circuit = 0) {
    this.bin = bin;
    this.frame = frame;
    this.across = across;
    this.circuit = circuit;
  }

  on(circuit: number): CabinPen {
    return new CabinPen(this.bin, this.frame, this.across, circuit);
  }

  at(matrix: Matrix4): CabinPen {
    return new CabinPen(this.bin, this.frame.clone().multiply(matrix), this.across, this.circuit);
  }

  lit(shine = 0, circuit = this.circuit): Bin {
    return this.bin.lit(this.across, shine, circuit).at(this.frame);
  }
}
