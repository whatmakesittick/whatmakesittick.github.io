import {
  AdditiveBlending,
  Box3,
  Color,
  Matrix4,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { Blending, BufferGeometry, IUniform } from 'three';
import { smoothstep } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { FlightReading } from '../../../ids';
import { SUN_POSITIONS, sunDirection } from '../../../theme';
import type { Scheme } from '@core/theme';
import type { BuildContext } from '../context';
import { RENDER_ORDER, RIM_GLOW, SHADOW, SHADOW_LIGHT } from './constants';
import type { EffectsLook } from './constants';
import { surfaceY } from './downwash';
import type { BoardFrame } from './frame';
import { deckOutline, planEdges, planeProjection, shiftedPoint, silhouette } from './silhouette';
import type { PlanEdge } from './silhouette';

const CORNERS = deckOutline().length;
const UP = new Vector3(0, 1, 0);

const VERTEX = /* glsl */ `
varying vec2 vPlan;
void main() {
vec4 world = modelMatrix * vec4(position, 1.0);
vPlan = world.xz;
gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const DECK = /* glsl */ `
uniform vec3 uEdges[${CORNERS}];
varying vec2 vPlan;
float deckDistance() {
float distance = -1e3;
for (int i = 0; i < ${CORNERS}; i++) distance = max(distance, dot(vPlan, uEdges[i].xy) - uEdges[i].z);
return distance;
}
`;

const SHADOW_FRAGMENT = /* glsl */ `
uniform vec4 uEnds[SEGMENTS];
uniform vec4 uShapes[SEGMENTS];
uniform vec3 uColour;
uniform vec2 uSoft;
uniform float uDeckHeight;
uniform float uOpacity;
${DECK}
float cover(float distance, float height) {
float soft = uSoft.x + uSoft.y * max(height, 0.0);
return 1.0 - smoothstep(-soft, soft, distance);
}
void main() {
float shade = cover(deckDistance(), uDeckHeight) * ${SHADOW.deckAlpha.toFixed(2)};
for (int i = 0; i < SEGMENTS; i++) {
if (uShapes[i].w <= 0.0) continue;
vec2 from = uEnds[i].xy;
vec2 span = uEnds[i].zw - from;
vec2 offset = vPlan - from;
float along = clamp(dot(offset, span) / max(dot(span, span), 1e-6), 0.0, 1.0);
float distance = length(offset - span * along) - uShapes[i].x;
shade = max(shade, cover(distance, mix(uShapes[i].y, uShapes[i].z, along)) * uShapes[i].w);
}
gl_FragColor = vec4(uColour, shade * uOpacity);
#include <colorspace_fragment>
}
`;

const GLOW_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform vec4 uGlow;
${DECK}
void main() {
float distance = deckDistance();
float band = exp(-distance * distance / (uGlow.y * uGlow.y));
float fill = 1.0 - smoothstep(-uGlow.y, uGlow.y, distance);
gl_FragColor = vec4(uColour, (band * uGlow.z + fill * uGlow.w) * uGlow.x);
#include <colorspace_fragment>
}
`;

type Uniforms = Record<string, IUniform>;

const point = new Vector3();
const other = new Vector3();
const projection = new Matrix4();
const bounds = new Box3();
const middle = new Vector3();
const size = new Vector3();

function quadGeometry(context: BuildContext): BufferGeometry {
  return context.tracker.track(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
}

function decalMesh(
  context: BuildContext,
  geometry: BufferGeometry,
  group: string,
  fragmentShader: string,
  uniforms: Uniforms,
  blending: Blending,
  defines: Record<string, number> = {},
): Mesh {
  const material = context.tracker.track(
    new ShaderMaterial({
      uniforms,
      defines,
      vertexShader: VERTEX,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -4,
    }),
  );
  context.materials.register(group, material);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

function edgeUniform(): IUniform<Vector3[]> {
  return { value: Array.from({ length: CORNERS }, () => new Vector3()) };
}

function writeEdges(edges: readonly PlanEdge[], uniform: IUniform<Vector3[]>): void {
  edges.forEach((edge, index) => uniform.value[index].set(edge.nx, edge.nz, edge.offset));
}

function cover(mesh: Mesh, reach: number, y: number): void {
  bounds.expandByScalar(reach).getCenter(middle);
  bounds.getSize(size);
  mesh.position.set(middle.x, y, middle.z);
  mesh.scale.set(size.x, 1, size.z);
}

export function shadowLight(scheme: Scheme): Vector3 {
  const sun = SUN_POSITIONS[scheme];
  const elevationDeg = Math.max(sun.elevationDeg, SHADOW_LIGHT.minElevationDeg);
  return new Vector3(...sunDirection({ ...sun, elevationDeg }));
}

export class SurfaceDecals {
  readonly shadow: Mesh;
  readonly glow: Mesh;
  private readonly shapes = silhouette();
  private readonly outline = deckOutline();
  private readonly corners = this.outline.map(() => new Vector3());
  private readonly edges: PlanEdge[] = [];
  private readonly light: Vector3;
  private readonly look: EffectsLook;
  private readonly shadowUniforms: Uniforms;
  private readonly glowUniforms: Uniforms;

  constructor(context: BuildContext, look: EffectsLook, rim: string, scheme: Scheme) {
    this.look = look;
    this.light = shadowLight(scheme);
    const quad = quadGeometry(context);
    const segments = this.shapes.length;
    this.shadowUniforms = {
      uEnds: { value: this.shapes.map(() => new Vector4()) },
      uShapes: { value: this.shapes.map(() => new Vector4()) },
      uEdges: edgeUniform(),
      uColour: { value: new Color(look.shadow) },
      uSoft: { value: new Vector2(...look.shadowSoft) },
      uDeckHeight: { value: 0 },
      uOpacity: { value: 0 },
    };
    this.glowUniforms = {
      uEdges: edgeUniform(),
      uColour: { value: new Color(rim) },
      uGlow: { value: new Vector4() },
    };
    this.shadow = decalMesh(
      context,
      quad,
      UNDIMMED_GROUP,
      SHADOW_FRAGMENT,
      this.shadowUniforms,
      NormalBlending,
      {
        SEGMENTS: segments,
      },
    );
    this.shadow.renderOrder = RENDER_ORDER.shadow;
    this.glow = decalMesh(
      context,
      quad,
      'lightRim',
      GLOW_FRAGMENT,
      this.glowUniforms,
      AdditiveBlending,
    );
    this.glow.renderOrder = RENDER_ORDER.glow;
  }

  setState(flight: FlightReading, frame: BoardFrame): number {
    const ground = surfaceY(flight);
    const height = point.setFromMatrixPosition(frame.matrix).y - ground;
    const fade = 1 - smoothstep(height, ...SHADOW.fade);
    this.shadow.visible = fade > 0;
    if (fade > 0) this.placeShadow(flight, frame, ground, fade);
    return this.placeGlow(frame, ground);
  }

  private placeShadow(
    flight: FlightReading,
    frame: BoardFrame,
    ground: number,
    fade: number,
  ): void {
    const water = flight.surface === 'water';
    const planeY = ground + (water ? SHADOW.waterLift : SHADOW.lift);
    planeProjection(this.light, planeY, projection);
    const uniforms = this.shadowUniforms;
    const [soft, perMetre] = this.look.shadowSoft;
    bounds.makeEmpty();
    let highest = 0;
    let widest = 0;
    this.shapes.forEach((shape, index) => {
      const [followA, followB] = shape.follow;
      shiftedPoint(shape.a, flight.riderShift, followA, point).applyMatrix4(frame.matrix);
      shiftedPoint(shape.b, flight.riderShift, followB, other).applyMatrix4(frame.matrix);
      const heightA = point.y - planeY;
      const heightB = other.y - planeY;
      highest = Math.max(highest, heightA, heightB);
      point.applyMatrix4(projection);
      other.applyMatrix4(projection);
      const alpha =
        shape.motor < 0
          ? 1
          : SHADOW.propAlpha * Math.min(flight.propRevPerSecond[shape.motor] / SHADOW.blurRev, 1);
      uniforms.uEnds.value[index].set(point.x, point.z, other.x, other.z);
      uniforms.uShapes.value[index].set(shape.radius, heightA, heightB, alpha);
      bounds.expandByPoint(point).expandByPoint(other);
      widest = Math.max(widest, shape.radius);
    });
    const deckHeight = this.projectDeck(frame, SHADOW.deckY, planeY, projection);
    writeEdges(planEdges(this.corners, this.edges), uniforms.uEdges);
    this.corners.forEach((corner) => bounds.expandByPoint(corner));
    uniforms.uDeckHeight.value = deckHeight;
    uniforms.uOpacity.value = this.look.shadowOpacity * fade * (water ? SHADOW.waterShare : 1);
    cover(this.shadow, widest + (soft + perMetre * highest) * 2 + SHADOW.margin, planeY);
  }

  private projectDeck(frame: BoardFrame, deckY: number, planeY: number, flatten: Matrix4): number {
    let total = 0;
    this.outline.forEach(([x, z], index) => {
      const corner = this.corners[index].set(x, deckY, z).applyMatrix4(frame.matrix);
      total += corner.y - planeY;
      corner.applyMatrix4(flatten);
    });
    return total / this.outline.length;
  }

  private placeGlow(frame: BoardFrame, ground: number): number {
    const planeY = ground + RIM_GLOW.lift;
    const height = this.projectDeck(
      frame,
      RIM_GLOW.deckY,
      planeY,
      planeProjection(UP, planeY, projection),
    );
    const strength = 1 - smoothstep(height, ...RIM_GLOW.fade);
    this.glow.visible = strength > 0;
    if (strength <= 0) return 0;
    writeEdges(planEdges(this.corners, this.edges), this.glowUniforms.uEdges);
    const [soft, perMetre] = RIM_GLOW.soft;
    this.glowUniforms.uGlow.value.set(
      strength * this.look.rimGlow,
      soft + perMetre * height,
      RIM_GLOW.band,
      RIM_GLOW.fill,
    );
    bounds.setFromPoints(this.corners);
    cover(this.glow, RIM_GLOW.reach, planeY);
    return strength;
  }
}
