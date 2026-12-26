import { DoubleSide } from 'three';
import type { MaterialFinish } from '@core/scene/materials';

export const FINISHES = {
  satellite: {
    color: '#ffffff',
    vertexColors: true,
    flatShading: true,
    side: DoubleSide,
    roughness: 0.42,
    metalness: 0.25,
  },
  engine: {
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.35,
    metalness: 0.5,
  },
  hull: {
    color: '#d5dbe8',
    vertexColors: true,
    roughness: 0.32,
    metalness: 0.05,
    side: DoubleSide,
  },
  teak: { color: '#ffffff', vertexColors: true, roughness: 0.62, metalness: 0, side: DoubleSide },
  sails: {
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.85,
    metalness: 0,
    side: DoubleSide,
    emissive: '#ff9a55',
    emissiveIntensity: 0.1,
  },
  steel: { color: '#ffffff', vertexColors: true, roughness: 0.22, metalness: 0.85 },
  spars: { color: '#ffffff', vertexColors: true, roughness: 0.4, metalness: 0.35 },
  lamps: { color: '#000000', emissive: '#ffb765', emissiveIntensity: 1.6 },
  dish: { color: '#f1f4f7', roughness: 0.38, metalness: 0.02 },
  board: { color: '#56606e', roughness: 0.6, metalness: 0.1 },
  cover: {
    color: '#dfe8f2',
    roughness: 0.22,
    metalness: 0,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  },
  domes: { color: '#ffffff', vertexColors: true, roughness: 0.55, metalness: 0 },
  debris: {
    color: '#ffffff',
    vertexColors: true,
    flatShading: true,
    side: DoubleSide,
    roughness: 0.7,
    metalness: 0.4,
  },
} as const satisfies Record<string, MaterialFinish>;
