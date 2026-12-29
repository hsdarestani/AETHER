import type { Point3D, TrackedHand } from '../types';

export const WRIST = 0;
export const THUMB_TIP = 4;
export const INDEX_MCP = 5;
export const INDEX_PIP = 6;
export const INDEX_TIP = 8;
export const MIDDLE_TIP = 12;
export const RING_TIP = 16;
export const PINKY_TIP = 20;

export const distance = (a: Point3D, b: Point3D) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const midpoint = (a: Point3D, b: Point3D): Point3D => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });

export function pinchStrength(points: Point3D[]): number {
  const thumb = points[THUMB_TIP];
  const index = points[INDEX_TIP];
  const span = distance(points[WRIST], points[MIDDLE_TIP]) || 1;
  return clamp(1 - distance(thumb, index) / (span * 0.62), 0, 1);
}

export function fingerExtended(points: Point3D[], tip: number, pip: number): boolean {
  const wrist = points[WRIST];
  return distance(points[tip], wrist) > distance(points[pip], wrist) * 1.12;
}

export function isOpenPalm(points: Point3D[]): boolean {
  return [INDEX_TIP, MIDDLE_TIP, RING_TIP, PINKY_TIP].every((tip, index) => {
    const pip = [INDEX_PIP, 10, 14, 18][index];
    return fingerExtended(points, tip, pip);
  });
}

export function isFist(points: Point3D[]): boolean {
  return [INDEX_TIP, MIDDLE_TIP, RING_TIP, PINKY_TIP].every((tip, index) => {
    const pip = [INDEX_PIP, 10, 14, 18][index];
    return distance(points[tip], points[WRIST]) < distance(points[pip], points[WRIST]) * 1.08;
  });
}

export function wristRotation(points: Point3D[]): number {
  const index = points[INDEX_MCP];
  const pinky = points[17];
  return Math.atan2(index.y - pinky.y, index.x - pinky.x);
}

export function normalizedVelocity(current: Point3D, previous: Point3D | undefined, deltaMs: number): Point3D {
  if (!previous || deltaMs <= 0) return { x: 0, y: 0, z: 0 };
  const scale = 1000 / deltaMs;
  return { x: (current.x - previous.x) * scale, y: (current.y - previous.y) * scale, z: (current.z - previous.z) * scale };
}

export function hasSwipe(hand: TrackedHand, axis: 'x' | 'y', direction: -1 | 1, threshold = 0.55): boolean {
  return hand.velocity[axis] * direction > threshold;
}
