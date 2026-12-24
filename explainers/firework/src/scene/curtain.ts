import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial } from 'three';
import type { Camera } from 'three';

const COVERS_THE_SCREEN = [-1, -1, 0, 3, -1, 0, -1, 3, 0];
const DRAWN_LAST = Number.MAX_SAFE_INTEGER;
const CURTAIN_LAYER = 1;

const VERTEX = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAGMENT =
  'uniform float uClosed; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uClosed); }';

export class Curtain {
  readonly mesh: Mesh;
  private readonly geometry = new BufferGeometry();
  private readonly closed = { value: 0 };
  private readonly material = new ShaderMaterial({
    uniforms: { uClosed: this.closed },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });

  constructor(coveredCamera: Camera) {
    coveredCamera.layers.enable(CURTAIN_LAYER);
    this.geometry.setAttribute('position', new Float32BufferAttribute(COVERS_THE_SCREEN, 3));
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = DRAWN_LAST;
    this.mesh.layers.set(CURTAIN_LAYER);
    this.close(0);
  }

  close(share: number): void {
    this.closed.value = share;
    this.mesh.visible = share > 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
