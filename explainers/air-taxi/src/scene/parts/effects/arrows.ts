import { CylinderGeometry, InstancedMesh, Matrix4, Quaternion, Vector2, Vector3 } from 'three';
import type { Color, IUniform, Material, Object3D, WebGLRenderer } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { materialOf } from '../context';
import type { PartContext } from '../context';
import { ARROW_EDGE, ARROW_FINISH, FORCES, RENDER_ORDER } from './constants';
import type { ArrowStyle } from './constants';

export type ViewportUniform = IUniform<Vector2>;

export function createViewportUniform(): ViewportUniform {
  return { value: new Vector2(1, 1) };
}

export function trackViewport(object: Object3D, viewport: ViewportUniform): void {
  object.onBeforeRender = (renderer: WebGLRenderer) => {
    renderer.getDrawingBufferSize(viewport.value);
  };
}

const UP = new Vector3(0, 1, 0);
const SHAFT_SIDES = 12;
const HEAD_SIDES = 16;
const HALF = 0.5;
const EMISSIVE_CHUNK = '#include <emissivemap_fragment>';
const OUTPUT_CHUNK = '#include <opaque_fragment>';
const DIGITS = 3;
const EDGE_GLSL = `float arrowFacing = abs(dot(normal, normalize(vViewPosition)));
outgoingLight *= mix(${glslFloat(ARROW_EDGE.shade, DIGITS)}, 1.0, smoothstep(${glslFloat(ARROW_EDGE.from, DIGITS)}, ${glslFloat(ARROW_EDGE.to, DIGITS)}, arrowFacing));`;
const turn = new Quaternion();
const at = new Vector3();
const size = new Vector3();
const placed = new Matrix4();

function arrowTone(shader: { fragmentShader: string }): void {
  shader.fragmentShader = shader.fragmentShader
    .replace(EMISSIVE_CHUNK, `${EMISSIVE_CHUNK}\ntotalEmissiveRadiance *= vColor.rgb;`)
    .replace(OUTPUT_CHUNK, `${EDGE_GLSL}\n${OUTPUT_CHUNK}`);
}

function arrowMaterial(context: PartContext): Material {
  return chainShaderPatch(materialOf(context, 'liftArrows', ARROW_FINISH), 'arrowTone', arrowTone);
}

function batch(
  context: PartContext,
  radiusTop: number,
  sides: number,
  material: Material,
  capacity: number,
  tone: Color,
): InstancedMesh {
  const geometry = new CylinderGeometry(radiusTop, 1, 1, sides).translate(0, HALF, 0);
  const mesh = new InstancedMesh(context.tracker.track(geometry), material, capacity);
  mesh.frustumCulled = false;
  for (let index = 0; index < capacity; index++) mesh.setColorAt(index, tone);
  mesh.count = 0;
  return mesh;
}

export class ArrowBatch {
  readonly shafts: InstancedMesh;
  readonly heads: InstancedMesh;

  constructor(context: PartContext, shafts: number, heads: number, tone: Color) {
    const material = arrowMaterial(context);
    this.shafts = batch(context, 1, SHAFT_SIDES, material, shafts, tone);
    this.heads = batch(context, 0, HEAD_SIDES, material, heads, tone);
    this.shafts.renderOrder = RENDER_ORDER.shafts;
    this.heads.renderOrder = RENDER_ORDER.heads;
  }

  begin(): void {
    this.shafts.count = 0;
    this.heads.count = 0;
  }

  arrow(
    origin: Vector3,
    direction: Vector3,
    length: number,
    style: ArrowStyle,
    tone: Color,
    dashed = false,
  ): void {
    if (length <= FORCES.shown) return;
    this.shaft(origin, direction, 0, length - style.headLength, style, tone, dashed);
    this.head(origin, direction, length, style, tone);
  }

  shaft(
    origin: Vector3,
    direction: Vector3,
    from: number,
    to: number,
    style: ArrowStyle,
    tone: Color,
    dashed = false,
  ): void {
    if (to - from <= FORCES.shown) return;
    turn.setFromUnitVectors(UP, direction);
    const step = dashed ? FORCES.dash + FORCES.gap : to - from;
    const piece = dashed ? FORCES.dash : to - from;
    for (let start = from; start < to; start += step) {
      at.copy(origin).addScaledVector(direction, start);
      size.set(style.shaft, Math.min(piece, to - start), style.shaft);
      this.put(this.shafts, tone);
    }
  }

  head(origin: Vector3, direction: Vector3, length: number, style: ArrowStyle, tone: Color): void {
    if (length <= FORCES.shown) return;
    const share = Math.min(1, length / style.headLength);
    turn.setFromUnitVectors(UP, direction);
    at.copy(origin).addScaledVector(direction, length - style.headLength * share);
    size.set(style.head, style.headLength, style.head).multiplyScalar(share);
    this.put(this.heads, tone);
  }

  end(): void {
    [this.shafts, this.heads].forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }

  private put(mesh: InstancedMesh, tone: Color): void {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(mesh.count, placed.compose(at, turn, size));
    mesh.setColorAt(mesh.count, tone);
    mesh.count += 1;
  }
}
