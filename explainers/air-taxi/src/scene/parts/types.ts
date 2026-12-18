import type { DirectionalLight, Group, Matrix4, Object3D, Vector3 } from 'three';
import type { Scheme } from '@core/theme';
import type { Steps } from '@core/scene/pacing';
import type { FlightReading, PartId, Point, StationId, ViewOptions } from '../../ids';
import type { PartContext } from './context';

export interface DiscFrame {
  readonly station: StationId;
  readonly centre: Point;
  readonly axis: Point;
  readonly rpm: number;
  readonly share: number;
  readonly stopped: boolean;
}

export type SurfaceKind = 'deck' | 'roof' | 'ground' | 'water';

export interface PartBase {
  readonly group: Group;
  readonly labels: ReadonlyMap<PartId, Object3D>;
  dispose(): void;
}

export interface AirframePart extends PartBase {
  update(flight: FlightReading, view: ViewOptions): void;
  setScheme(scheme: Scheme): void;
}

export interface PropulsionPart extends PartBase {
  readonly rightLinkage: Object3D;
  readonly rightTipPod: Object3D;
  update(flight: FlightReading, view: ViewOptions, deltaSeconds: number, playing: boolean): boolean;
  discFrames(): readonly DiscFrame[];
}

export interface WorldPart extends PartBase {
  readonly sun: DirectionalLight | null;
  readonly vdxDeck: Object3D;
  readonly vmrDeck: Object3D;
  update(camera: Vector3, flight: FlightReading, deltaSeconds: number): boolean;
  surfaceAt(x: number, z: number): SurfaceKind;
  groundHeightAt(x: number, z: number): number;
  setScheme(scheme: Scheme): void;
}

export interface EffectSources {
  discFrames(): readonly DiscFrame[];
  surfaceAt(x: number, z: number): SurfaceKind;
  groundHeightAt(x: number, z: number): number;
  aircraftMatrix(): Matrix4;
  sunDirection(): Vector3;
}

export interface EffectsPart {
  readonly worldGroup: Group;
  readonly forcesGroup: Group;
  readonly labels: ReadonlyMap<PartId, Object3D>;
  update(flight: FlightReading, view: ViewOptions, deltaSeconds: number, playing: boolean): boolean;
  setScheme(scheme: Scheme): void;
  dispose(): void;
}

export type BuildAirframe = (context: PartContext) => Steps<AirframePart>;
export type BuildPropulsion = (context: PartContext) => Steps<PropulsionPart>;
export type BuildWorld = (context: PartContext) => Steps<WorldPart>;
export type BuildEffects = (context: PartContext, sources: EffectSources) => Steps<EffectsPart>;

export interface PartBuilders {
  readonly airframe: BuildAirframe;
  readonly propulsion: BuildPropulsion;
  readonly world: BuildWorld;
  readonly effects: BuildEffects;
}
