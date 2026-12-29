import { describe, expect, it } from 'vitest';
import { clamp, distance, fingerExtended, normalizedVelocity, pinchStrength } from '../src/gesture/landmarks';

const hand = (thumbIndexDistance: number) => {
  const points = Array.from({ length: 21 }, (_, i) => ({ x: i === 4 ? thumbIndexDistance : i === 8 ? 0 : 0.1, y: i === 8 ? 0 : 0.2, z: 0 }));
  points[0] = { x: 0, y: 0.8, z: 0 }; points[12] = { x: 0, y: 0.1, z: 0 };
  return points;
};

describe('gesture mathematics', () => {
  it('clamps a value to a stable range', () => { expect(clamp(2, 0, 1)).toBe(1); expect(clamp(-1, 0, 1)).toBe(0); });
  it('computes Euclidean distance', () => { expect(distance({x:0,y:0,z:0},{x:3,y:4,z:0})).toBe(5); });
  it('normalizes velocity by elapsed time', () => { expect(normalizedVelocity({x:.5,y:0,z:0},{x:0,y:0,z:0},500).x).toBe(1); });
  it('detects an extended finger from wrist geometry', () => {
    const points = Array.from({length:21}, () => ({x:0,y:0,z:0})); points[0]={x:0,y:.8,z:0}; points[6]={x:0,y:.45,z:0}; points[8]={x:0,y:.1,z:0};
    expect(fingerExtended(points,8,6)).toBe(true);
  });
  it('increases pinch strength as thumb and index approach', () => { expect(pinchStrength(hand(.02))).toBeGreaterThan(pinchStrength(hand(.18))); });
});
