import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { BOARD } from '../../../model/layout';
import { deckOutline, planEdges, planeProjection, silhouette } from './silhouette';
import type { PlanEdge } from './silhouette';

const PLANE_Y = 0.02;

function planDistance(edges: readonly PlanEdge[], x: number, z: number): number {
  return Math.max(...edges.map((edge) => edge.nx * x + edge.nz * z - edge.offset));
}

describe('shadow silhouette', () => {
  it('projects points onto the plane along the light', () => {
    const light = new Vector3(-0.5, 1, 0.25).normalize();
    const point = new Vector3(1, 2.02, -1).applyMatrix4(planeProjection(light, PLANE_Y));
    expect(point.y).toBeCloseTo(PLANE_Y, 6);
    expect(point.x).toBeCloseTo(2, 6);
    expect(point.z).toBeCloseTo(-1.5, 6);
  });

  it('measures the deck outline as negative inside and positive outside', () => {
    const corners = deckOutline().map(([x, z]) => new Vector3(x, 0, z));
    const edges = planEdges(corners, [] as PlanEdge[]);
    expect(planDistance(edges, 0, 0)).toBeCloseTo(-BOARD.deck.width / 2, 1);
    expect(planDistance(edges, 0, 1)).toBeGreaterThan(0.5);
    expect(planDistance(edges, 1.2, 0)).toBeGreaterThan(0.1);
  });

  it('draws the rider, the board and ten propeller discs', () => {
    const shapes = silhouette();
    expect(shapes.filter((shape) => shape.motor >= 0)).toHaveLength(10);
    expect(Math.max(...shapes.map((shape) => Math.max(shape.a[1], shape.b[1])))).toBeGreaterThan(2);
  });
});
