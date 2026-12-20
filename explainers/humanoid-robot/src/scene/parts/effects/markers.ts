import {
  CircleGeometry,
  CylinderGeometry,
  Group,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MaterialFinish } from '@core/scene/materials';
import type { Scheme } from '@core/theme';
import type { AssemblyState } from '../../../ids';
import { SCHEME_COLORS, schemeColors } from '../../../theme';
import { materialOf, meshOf, owned } from '../context';
import type { MaterialGroup, PartContext } from '../context';
import { MARKER, RENDER_ORDER } from './constants';
import type { ViewScale } from './constants';

const DISC = { segments: 40, ringFrom: 1.4, ringTo: 1.62, opacity: 0.95 } as const;
const DOT = { width: 20, height: 14, ring: 2, tube: 0.17, tubeSides: 6, ringSegments: 44 } as const;
const PLUMB = { sides: 6, opacity: 0.75 } as const;
const TICK = { from: 0.5, segments: 32 } as const;
const FLAT = -Math.PI / 2;
const HALF = 0.5;
const OVERLAY = { transparent: true, depthTest: false, depthWrite: false } as const;

function dotFinish(scheme: Scheme): MaterialFinish {
  const tone = SCHEME_COLORS[scheme].centreOfMass;
  return {
    color: tone,
    emissive: tone,
    emissiveIntensity: 0.6,
    roughness: 0.35,
    metalness: 0,
    ...OVERLAY,
  };
}

const DOT_FINISH: Readonly<Record<Scheme, MaterialFinish>> = {
  dark: dotFinish('dark'),
  light: dotFinish('light'),
};

function merged(parts: BufferGeometry[]): BufferGeometry {
  const geometry = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return geometry;
}

function flatMaterial(
  context: PartContext,
  group: MaterialGroup,
  color: string,
): MeshBasicMaterial {
  return owned(context, group, new MeshBasicMaterial({ color, ...OVERLAY }));
}

function overlayMesh(mesh: Mesh): Mesh {
  mesh.renderOrder = RENDER_ORDER.marker;
  mesh.frustumCulled = false;
  return mesh;
}

export class BalanceMarkers {
  readonly group = new Group();
  readonly pressureAnchor = new Object3D();
  readonly massAnchor = new Object3D();
  private readonly disc: Mesh;
  private readonly dot: Mesh;
  private readonly plumb: Mesh;
  private readonly tick: Mesh;
  private readonly discMaterial: MeshBasicMaterial;
  private readonly lineMaterial: MeshBasicMaterial;
  private state: AssemblyState | null = null;

  constructor(context: PartContext) {
    const colors = schemeColors(context.scheme);
    this.discMaterial = flatMaterial(context, 'pressurePoint', colors.centreOfPressure);
    this.lineMaterial = flatMaterial(context, 'centreOfMass', colors.centreOfMass);
    const disc = merged([
      new CircleGeometry(1, DISC.segments).rotateX(FLAT),
      new RingGeometry(DISC.ringFrom, DISC.ringTo, DISC.segments).rotateX(FLAT),
    ]);
    const dot = merged([
      new SphereGeometry(1, DOT.width, DOT.height),
      new TorusGeometry(DOT.ring, DOT.tube, DOT.tubeSides, DOT.ringSegments).rotateX(FLAT),
    ]);
    const plumb = new CylinderGeometry(1, 1, 1, PLUMB.sides, 1, true).translate(0, HALF, 0);
    const tick = new RingGeometry(TICK.from, 1, TICK.segments).rotateX(FLAT);
    this.disc = overlayMesh(meshOf(context, disc, this.discMaterial));
    this.dot = overlayMesh(
      meshOf(context, dot, materialOf(context, 'centreOfMass', DOT_FINISH[context.scheme])),
    );
    this.plumb = overlayMesh(meshOf(context, plumb, this.lineMaterial));
    this.tick = overlayMesh(meshOf(context, tick, this.lineMaterial));
    this.disc.add(this.pressureAnchor);
    this.dot.add(this.massAnchor);
    this.group.add(this.disc, this.dot, this.plumb, this.tick);
  }

  setState(state: AssemblyState, view: ViewScale): void {
    this.state = state;
    this.layout(view);
  }

  layout({ size, quiet }: ViewScale): void {
    if (!this.state) return;
    const { cop, com } = this.state.reading.balance;
    const [x, height, z] = com;
    const dotRadius = Math.min(MARKER.dot * size, MARKER.dotMax);
    const line = MARKER.plumb * size;
    this.disc.position.set(cop[0], MARKER.lift, cop[2]);
    this.disc.scale.setScalar(Math.min(MARKER.disc * size, MARKER.discMax));
    this.dot.position.set(...com);
    this.dot.scale.setScalar(dotRadius);
    this.plumb.position.set(x, 0, z);
    this.plumb.scale.set(line, Math.max(height - dotRadius, 0), line);
    this.tick.position.set(x, MARKER.lift, z);
    this.tick.scale.setScalar(Math.min(MARKER.tick * size, MARKER.tickMax));
    this.discMaterial.opacity = DISC.opacity * quiet;
    this.lineMaterial.opacity = PLUMB.opacity * quiet;
  }
}
