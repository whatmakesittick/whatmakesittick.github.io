import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  GreaterDepth,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import { clamp, smoothstep } from '@core/math';
import type { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import type { PartId, ReactionReading } from '../../ids';
import { MEETING_PHI, MEETING_POINT, MERGE_ENDS, PLASMA, cylinderPoint } from '../../model';
import type { FusionReactorColors } from '../../theme';
import { NUCLEON_IDS, NUCLEON_RADIUS_M, nucleonPlace } from '../geometry/nucleons';
import type { NucleonId } from '../geometry/nucleons';
import {
  HELIUM_TRACK_STEPS,
  TRACK_SIDES,
  flownAt,
  heliumTrack,
  meetingFieldLine,
  neutronDistance,
} from '../geometry/reactionTracks';
import { ink } from './kit';

export interface Reaction {
  readonly group: Group;
  set(reaction: ReactionReading, presence: number): void;
  dispose(): void;
}

const BALL_SEGMENTS = 24;
const BALL_RINGS = 16;
const INDICES_PER_SIDE = 6;
const HIDDEN_BALL = 0.35;
const HIDDEN_FROM_M = 0.3;
const HIDDEN_TRACK = 0.4;
const TRACK_RADIUS_M = 0.009;
const COOL_SHARE = 0.55;
const FIELD_LINE_OPACITY = 0.55;
const GROWN_BY = 0.06;
const FULL_FROM = 0.5;
const FLASH = { size: 0.42, from: 0.33, peak: MERGE_ENDS, to: 0.6 } as const;
const MARK = { radius: 0.085, tube: 0.011, crossing: 2.46, grows: 0.06, burst: 1.6 } as const;
const ORDER = { hidden: 6, track: 7, flash: 8, mark: 9 } as const;
const PROTONS: readonly NucleonId[] = ['deuteronProton', 'tritonProton'];

const FLASH_VERTEX = `varying vec2 vSpot; uniform float uSize;
void main() { vSpot = position.xy * 2.0; gl_Position = projectionMatrix * (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0) + vec4(position.xy * 2.0 * uSize, 0.0, 0.0)); }`;
const FLASH_FRAGMENT = `varying vec2 vSpot; uniform float uLevel; uniform vec3 uColor;
void main() { float r = length(vSpot); float core = exp(-r * r * 30.0), halo = exp(-r * r * 5.0) * (1.0 - smoothstep(0.6, 1.0, r)); gl_FragColor = vec4((uColor * halo * 0.7 + core) * uLevel, 1.0); }`;

export function flashLevel(share: number): number {
  return smoothstep(share, FLASH.from, FLASH.peak) * (1 - smoothstep(share, FLASH.peak, FLASH.to));
}

export function presenceAt({ share, strength }: ReactionReading): number {
  return smoothstep(share, 0, GROWN_BY) * clamp(strength / FULL_FROM, 0, 1);
}

export function neutronColor(colors: FusionReactorColors): Color {
  return new Color(colors.neutron).lerp(new Color(colors.electron), COOL_SHARE);
}

class ReactionView implements Reaction {
  readonly group = new Group();
  private readonly tracker = new ResourceTracker();
  private readonly materials: MaterialLibrary;
  private readonly colors: FusionReactorColors;
  private readonly balls: InstancedMesh;
  private readonly hiddenNeutron: Mesh;
  private readonly neutronTracks: readonly Mesh[];
  private readonly heliumTracks: readonly Mesh[];
  private readonly mark: Mesh;
  private readonly flash: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly place = new Matrix4();

  constructor(materials: MaterialLibrary, colors: FusionReactorColors) {
    this.materials = materials;
    this.colors = colors;
    this.balls = this.buildBalls();
    const cool = neutronColor(colors);
    this.add(meetingFieldLine(), this.line('fieldLine', colors.fieldLine, FIELD_LINE_OPACITY));
    this.hiddenNeutron = this.buildHiddenNeutron(cool);
    this.neutronTracks = this.throughWalls(
      new CylinderGeometry(TRACK_RADIUS_M, TRACK_RADIUS_M, 1, TRACK_SIDES)
        .translate(0, 0.5, 0)
        .rotateX(Math.PI / 2),
      'neutron',
      cool,
    );
    this.neutronTracks.forEach((track) => {
      track.position.set(...MEETING_POINT);
      track.rotation.y = MEETING_PHI;
    });
    this.heliumTracks = this.throughWalls(heliumTrack(), 'helium', new Color(colors.helium));
    this.mark = this.buildMark(cool);
    this.flash = this.buildFlash();
    this.group.visible = false;
  }

  set(reaction: ReactionReading, presence: number): void {
    const shown = presence * presenceAt(reaction);
    this.group.visible = shown > 0;
    if (!this.group.visible) return;
    this.placeBalls(reaction, shown);
    this.placeTracks(reaction.share);
    this.placeMark(neutronDistance(reaction.share));
    const level = flashLevel(reaction.share) * shown;
    this.flash.visible = level > 0;
    this.flash.material.uniforms.uLevel.value = level;
    this.flash.material.uniforms.uSize.value = FLASH.size * (0.6 + 0.4 * level);
  }

  dispose(): void {
    this.balls.dispose();
    this.tracker.dispose();
  }

  private material<M extends Material>(part: PartId, material: M): M {
    this.materials.register(part, material);
    return this.tracker.track(material);
  }

  private add<M extends Material>(geometry: BufferGeometry, material: M): Mesh<BufferGeometry, M> {
    const mesh = new Mesh(this.tracker.track(geometry), material);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  private line(part: PartId, color: string | Color, opacity: number): MeshBasicMaterial {
    return this.material(
      part,
      new MeshBasicMaterial({
        color,
        opacity,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
  }

  private throughWalls(geometry: BufferGeometry, part: PartId, color: Color): readonly Mesh[] {
    const seen = this.add(geometry, this.line(part, color, 1));
    const hidden = this.add(geometry, this.line(part, color, HIDDEN_TRACK));
    hidden.material.depthFunc = GreaterDepth;
    [hidden, seen].forEach((mesh) => (mesh.renderOrder = ORDER.track));
    return [seen, hidden];
  }

  private buildBalls(): InstancedMesh {
    const geometry = this.tracker.track(
      new SphereGeometry(NUCLEON_RADIUS_M, BALL_SEGMENTS, BALL_RINGS),
    );
    const solid = this.material(
      'helium',
      new MeshStandardMaterial({ roughness: 0.35, metalness: 0, envMapIntensity: 1.6 }),
    );
    const balls = new InstancedMesh(geometry, solid, NUCLEON_IDS.length);
    const warm = new Color(this.colors.ion);
    const cool = neutronColor(this.colors);
    NUCLEON_IDS.forEach((id, index) => balls.setColorAt(index, PROTONS.includes(id) ? warm : cool));
    balls.frustumCulled = false;
    this.group.add(balls);
    return balls;
  }

  private buildHiddenNeutron(color: Color): Mesh {
    const material = this.line('neutron', color, HIDDEN_BALL);
    material.depthFunc = GreaterDepth;
    const ball = this.add(this.balls.geometry, material);
    ball.renderOrder = ORDER.hidden;
    return ball;
  }

  private buildMark(color: Color): Mesh {
    const material = this.line('neutron', color, 1);
    material.depthTest = false;
    const mark = this.add(new TorusGeometry(MARK.radius, MARK.tube, 8, 32), material);
    mark.position.set(...cylinderPoint(MARK.crossing, 0, MEETING_PHI));
    mark.rotation.y = MEETING_PHI;
    mark.renderOrder = ORDER.mark;
    return mark;
  }

  private buildFlash(): Mesh<BufferGeometry, ShaderMaterial> {
    const material = this.material(
      'helium',
      new ShaderMaterial({
        vertexShader: FLASH_VERTEX,
        fragmentShader: FLASH_FRAGMENT,
        uniforms: {
          uSize: { value: 0 },
          uLevel: { value: 0 },
          uColor: { value: ink(this.colors.helium) },
        },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    const flash = this.add(new PlaneGeometry(1, 1), material);
    flash.position.set(...MEETING_POINT);
    flash.renderOrder = ORDER.flash;
    return flash;
  }

  private placeBalls(reaction: ReactionReading, scale: number): void {
    NUCLEON_IDS.forEach((id, index) => {
      this.place.makeScale(scale, scale, scale).setPosition(...nucleonPlace(id, reaction));
      this.balls.setMatrixAt(index, this.place);
    });
    this.balls.instanceMatrix.needsUpdate = true;
    this.hiddenNeutron.visible = neutronDistance(reaction.share) > HIDDEN_FROM_M;
    this.hiddenNeutron.position.set(...reaction.neutron);
    this.hiddenNeutron.scale.setScalar(scale);
  }

  private placeTracks(share: number): void {
    const flown = flownAt(share);
    const length = neutronDistance(share);
    this.neutronTracks.forEach((track) => {
      track.visible = length > 0;
      track.scale.z = Math.max(length, Number.EPSILON);
    });
    const steps = Math.floor(flown * HELIUM_TRACK_STEPS);
    this.heliumTracks.forEach((track) => {
      track.visible = steps > 0;
      track.geometry.setDrawRange(0, steps * TRACK_SIDES * INDICES_PER_SIDE);
    });
  }

  private placeMark(distance: number): void {
    const past = distance - (MARK.crossing - PLASMA.majorRadius);
    this.mark.visible = past > 0;
    const settled = clamp(past / MARK.grows, 0, 1);
    this.mark.scale.setScalar(MARK.burst + (1 - MARK.burst) * settled);
  }
}

export function buildReaction(materials: MaterialLibrary, colors: FusionReactorColors): Reaction {
  return new ReactionView(materials, colors);
}
