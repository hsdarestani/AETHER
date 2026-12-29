import type { Point3D, TrackedHand } from '../types';
import { distance } from '../gesture/landmarks';

export function canvasPoint(point: Point3D, width: number, height: number, mirror = true) {
  return { x: (mirror ? 1 - point.x : point.x) * width, y: point.y * height, z: point.z };
}
export function nearestSegmentDistance(p: {x:number;y:number}, a: {x:number;y:number}, b: {x:number;y:number}) {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx === 0 && dy === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x-a.x)*dx + (p.y-a.y)*dy)/(dx*dx+dy*dy)));
  return Math.hypot(p.x-(a.x+t*dx), p.y-(a.y+t*dy));
}
export function handDistance(a: TrackedHand, b: TrackedHand) { return distance(a.landmarks[0], b.landmarks[0]); }
