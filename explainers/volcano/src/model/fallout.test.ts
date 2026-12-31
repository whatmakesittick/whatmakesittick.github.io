import { describe, expect, it } from 'vitest';
import { WIND_IDS } from '../ids';
import type { PieceKind, PieceReading, WindId } from '../ids';
import { PIECE_RANGE, blockEdgeM, downwindPoint, pieceAt, windDirection } from './fallout';
import { UEKAHUNA } from './layout';
import { toMetres } from './scale';

const STEPS = Array.from({ length: PIECE_RANGE.max + 1 }, (_, step) => step);
const PAHALA_M = 30_000;

function piecesOf(kind: PieceKind, wind: WindId): PieceReading[] {
  return STEPS.map((step) => pieceAt(step, wind)).filter((piece) => piece.kind === kind);
}

function landings(kind: PieceKind, wind: WindId = 'trade'): number[] {
  return piecesOf(kind, wind).map(({ landsM }) => landsM);
}

describe('fallout', () => {
  it('blows south-west with the trade wind and north-east with the other', () => {
    const [tradeX, , tradeZ] = windDirection('trade');
    expect(tradeX).toBeLessThan(0);
    expect(tradeZ).toBeGreaterThan(0);
    const [x, , z] = windDirection('southwest');
    expect(x).toBeGreaterThan(0);
    expect(z).toBeLessThan(0);
    expect(Math.hypot(...downwindPoint('trade', 3000))).toBeCloseTo(30, 9);
  });

  it('carries a lighter piece further, never less far', () => {
    WIND_IDS.forEach((wind) => {
      const far = STEPS.map((step) => pieceAt(step, wind).landsM);
      far.slice(1).forEach((metres, step) => expect(metres).toBeGreaterThanOrEqual(far[step]));
    });
  });

  it('gives every kind a fifth of the slider', () => {
    expect([0, 19, 20, 39, 40, 60, 80, 100].map((step) => pieceAt(step, 'trade').kind)).toEqual([
      'spatter',
      'spatter',
      'cinder',
      'cinder',
      'pumice',
      'reticulite',
      'hair',
      'hair',
    ]);
  });

  it('lands each kind where the facts sheet finds it', () => {
    expect(Math.max(...landings('spatter'))).toBeLessThan(210);
    expect(Math.max(...landings('cinder'))).toBeLessThan(3000);
    expect(pieceAt(81, 'trade').landsM).toBeGreaterThan(15_000);
    expect(Math.max(...landings('hair'))).toBeGreaterThan(PAHALA_M);
  });

  it('drops pumice at the distance of the overlook in the south-west wind', () => {
    const overlook = toMetres(Math.hypot(UEKAHUNA[0], UEKAHUNA[2]));
    const pumice = landings('pumice', 'southwest');
    expect(Math.min(...pumice)).toBeLessThan(overlook);
    expect(Math.max(...pumice)).toBeGreaterThan(overlook);
  });

  it('knows what leaves the block', () => {
    expect(blockEdgeM('trade')).toBeCloseTo(4808, 0);
    expect(blockEdgeM('southwest')).toBeCloseTo(5616, 0);
    expect(pieceAt(30, 'trade').onBlock).toBe(true);
    expect(pieceAt(90, 'trade').onBlock).toBe(false);
  });
});
