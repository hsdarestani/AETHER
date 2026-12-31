import type { Point3D, TrackedHand } from '../types';
import { distance } from '../gesture/landmarks';

/** Maps normalized camera landmarks to the mirrored object-fit:cover viewport. */
export function canvasPoint(
  point: Point3D,
  width: number,
  height: number,
  mirror = true,
  sourceWidth?: number,
  sourceHeight?: number
) {
  const x = mirror ? 1 - point.x : point.x;
  if (!sourceWidth || !sourceHeight || sourceWidth <= 0 || sourceHeight <= 0) {
    return { x: x * width, y: point.y * height, z: point.z };
  }

  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const renderedWidth = sourceWidth * scale;
  const renderedHeight = sourceHeight * scale;
  const cropX = (renderedWidth - width) / 2;
  const cropY = (renderedHeight - height) / 2;
  return {
    x: x * renderedWidth - cropX,
    y: point.y * renderedHeight - cropY,
    z: point.z
  };
}

export function nearestSegmentDistance(p: {x:number;y:number}, a: {x:number;y:number}, b: {x:number;y:number}) {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx === 0 && dy === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x-a.x)*dx + (p.y-a.y)*dy)/(dx*dx+dy*dy)));
  return Math.hypot(p.x-(a.x+t*dx), p.y-(a.y+t*dy));
}

export function segmentSegmentDistance(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  q1: { x: number; y: number },
  q2: { x: number; y: number }
) {
  const orientation = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const o1 = orientation(p1, p2, q1);
  const o2 = orientation(p1, p2, q2);
  const o3 = orientation(q1, q2, p1);
  const o4 = orientation(q1, q2, p2);
  if ((o1 > 0) !== (o2 > 0) && (o3 > 0) !== (o4 > 0)) return 0;
  return Math.min(
    nearestSegmentDistance(p1, q1, q2),
    nearestSegmentDistance(p2, q1, q2),
    nearestSegmentDistance(q1, p1, p2),
    nearestSegmentDistance(q2, p1, p2)
  );
}
export function handDistance(a: TrackedHand, b: TrackedHand) { return distance(a.landmarks[0], b.landmarks[0]); }

export interface PianoLayout { left: number; top: number; width: number; height: number; keys: number }
export interface DrumZone { id: string; label: string; x: number; y: number; radius: number; midi: number }

/** Shared render and hit-test geometry. Every instrument calls these helpers. */
export function pianoLayout(width: number, height: number, keys = 12): PianoLayout {
  return { left: width * 0.06, top: height * 0.72, width: width * 0.88, height: height * 0.22, keys };
}

export function pianoKeyAt(point: { x: number; y: number }, width: number, height: number, keys = 12): number | null {
  const layout = pianoLayout(width, height, keys);
  if (point.x < layout.left || point.x > layout.left + layout.width || point.y < layout.top || point.y > layout.top + layout.height) return null;
  return Math.min(keys - 1, Math.max(0, Math.floor(((point.x - layout.left) / layout.width) * keys)));
}

export function drumZones(width: number, height: number): DrumZone[] {
  const radius = Math.max(28, Math.min(width, height) * 0.075);
  return [
    { id: 'kick', label: 'KICK', x: width * 0.22, y: height * 0.72, radius: radius * 1.2, midi: 36 },
    { id: 'snare', label: 'SNARE', x: width * 0.5, y: height * 0.65, radius, midi: 38 },
    { id: 'hat', label: 'HAT', x: width * 0.78, y: height * 0.53, radius: radius * 0.82, midi: 42 },
    { id: 'cymbal', label: 'CYMBAL', x: width * 0.78, y: height * 0.28, radius: radius * 0.92, midi: 46 },
    { id: 'tom', label: 'TOM', x: width * 0.28, y: height * 0.38, radius: radius, midi: 40 }
  ];
}

export function drumZoneAt(point: { x: number; y: number }, width: number, height: number): DrumZone | null {
  return drumZones(width, height)
    .map(zone => ({ zone, distance: Math.hypot(point.x - zone.x, point.y - zone.y) }))
    .filter(entry => entry.distance <= entry.zone.radius)
    .sort((a, b) => a.distance - b.distance)[0]?.zone ?? null;
}

export function synthZoneAt(point: { x: number; y: number }, width: number, height: number, zones = 8): number | null {
  const left = width * 0.08;
  const right = width * 0.92;
  const top = height * 0.14;
  const bottom = height * 0.84;
  if (point.x < left || point.x > right || point.y < top || point.y > bottom) return null;
  return Math.min(zones - 1, Math.max(0, Math.floor((point.x - left) / (right - left) * zones)));
}
