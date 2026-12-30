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

function gestureDistance(a: Point3D, b: Point3D) {
  // MediaPipe z is useful, but noisier than x/y on a front-facing phone camera.
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * 0.55);
}

export function pinchStrength(points: Point3D[]): number {
  const thumb = points[THUMB_TIP];
  const index = points[INDEX_TIP];
  const span = gestureDistance(points[WRIST], points[MIDDLE_TIP]) || 1;
  return clamp(1 - gestureDistance(thumb, index) / (span * 0.62), 0, 1);
}

export interface PinchLatchState {
  active: boolean;
  enterFrames: number;
  releaseFrames: number;
}

/** Two-frame hysteresis prevents a real pinch flickering on landmark jitter. */
export function updatePinchState(
  state: PinchLatchState,
  strength: number,
  enterThreshold = 0.58,
  releaseThreshold = 0.42,
  stableFrames = 2
): PinchLatchState {
  if (!state.active) {
    const enterFrames = strength >= enterThreshold ? state.enterFrames + 1 : 0;
    return enterFrames >= stableFrames
      ? { active: true, enterFrames: 0, releaseFrames: 0 }
      : { ...state, enterFrames, releaseFrames: 0 };
  }

  const releaseFrames = strength <= releaseThreshold ? state.releaseFrames + 1 : 0;
  return releaseFrames >= stableFrames
    ? { active: false, enterFrames: 0, releaseFrames: 0 }
    : { ...state, enterFrames: 0, releaseFrames };
}

export function fingerExtended(points: Point3D[], tip: number, pip: number): boolean {
  const mcp = points[pip - 1];
  const joint = points[pip];
  const fingertip = points[tip];
  if (!mcp || !joint || !fingertip) return false;

  const ax = mcp.x - joint.x;
  const ay = mcp.y - joint.y;
  const az = mcp.z - joint.z;
  const bx = fingertip.x - joint.x;
  const by = fingertip.y - joint.y;
  const bz = fingertip.z - joint.z;
  const aLength = Math.hypot(ax, ay, az);
  const bLength = Math.hypot(bx, by, bz);
  if (aLength < 1e-5 || bLength < 1e-5) return false;

  const cosine = clamp((ax * bx + ay * by + az * bz) / (aLength * bLength), -1, 1);
  const angle = Math.acos(cosine) * 180 / Math.PI;
  const reach = distance(fingertip, mcp) / Math.max(distance(joint, mcp), 1e-5);
  return angle >= 145 && reach >= 1.08;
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

export interface MotionSample {
  point: Point3D;
  timestamp: number;
}

export interface MotionEstimate {
  velocity: Point3D;
  delta: Point3D;
  durationMs: number;
}

/** Estimate motion across a short time window instead of one noisy video frame. */
export function estimateMotion(samples: MotionSample[], now: number, windowMs = 150): MotionEstimate {
  const recent = samples.filter(sample => now - sample.timestamp <= Math.max(260, windowMs * 2));
  if (recent.length < 2) {
    return { velocity: { x: 0, y: 0, z: 0 }, delta: { x: 0, y: 0, z: 0 }, durationMs: 0 };
  }

  const current = recent[recent.length - 1];
  const cutoff = now - windowMs;
  let anchor = recent.find(sample => sample.timestamp >= cutoff) ?? recent[0];
  if (anchor === current) anchor = recent[recent.length - 2];
  const durationMs = current.timestamp - anchor.timestamp;
  if (durationMs < 50) {
    return { velocity: { x: 0, y: 0, z: 0 }, delta: { x: 0, y: 0, z: 0 }, durationMs };
  }

  const delta = {
    x: current.point.x - anchor.point.x,
    y: current.point.y - anchor.point.y,
    z: current.point.z - anchor.point.z
  };
  const scale = 1000 / durationMs;
  return {
    velocity: { x: delta.x * scale, y: delta.y * scale, z: delta.z * scale },
    delta,
    durationMs
  };
}

/** A downward index-finger tap is a short trajectory, not a single-frame speed spike. */
export function detectDownwardAirTap(
  samples: MotionSample[],
  now: number,
  indexIsExtended: boolean,
  lastTriggeredAt = Number.NEGATIVE_INFINITY
): boolean {
  if (!indexIsExtended || now - lastTriggeredAt < 340) return false;
  const motion = estimateMotion(samples, now, 160);
  const downwardSpeed = motion.velocity.y;
  const horizontalAllowance = Math.max(0.13, motion.delta.y * 2.4);
  return motion.durationMs >= 60
    && motion.durationMs <= 260
    && motion.delta.y >= 0.045
    && downwardSpeed >= 0.25
    && Math.abs(motion.delta.x) <= horizontalAllowance;
}

/** A swipe is likewise detected over a short trajectory and emitted as a pulse. */
export function detectSwipe(
  samples: MotionSample[],
  now: number,
  lastTriggeredAt = Number.NEGATIVE_INFINITY
): boolean {
  if (now - lastTriggeredAt < 360) return false;
  const motion = estimateMotion(samples, now, 145);
  return motion.durationMs >= 60
    && Math.hypot(motion.delta.x, motion.delta.y) >= 0.085
    && Math.hypot(motion.velocity.x, motion.velocity.y) >= 0.48;
}

export function hasSwipe(hand: TrackedHand, axis: 'x' | 'y', direction: -1 | 1, threshold = 0.55): boolean {
  return hand.velocity[axis] * direction > threshold;
}
