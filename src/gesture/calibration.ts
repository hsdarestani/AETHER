import type { CalibrationProfile, GestureFrame, Point3D } from '../types';
import { clamp, distance } from './landmarks';

export const DEFAULT_CALIBRATION: CalibrationProfile = {
  handScale: 0.22,
  center: { x: 0.5, y: 0.5 },
  radius: { x: 0.34, y: 0.34 },
  pinchEnter: 0.58,
  pinchRelease: 0.42,
  motionScale: 1,
  samples: 0,
  calibratedAt: 0
};

export function palmScale(points: Point3D[]): number {
  const wrist = points[0];
  const middleMcp = points[9];
  const palmWidth = distance(points[5], points[17]);
  if (!wrist || !middleMcp) return Math.max(palmWidth, 0.16);
  return Math.max(0.5 * (distance(wrist, middleMcp) + palmWidth), 0.08);
}

/**
 * Learns the user's real interaction envelope from the hands they actually put
 * in front of the camera. It never advances onboarding by itself. The caller
 * decides when a deliberate gesture was shown and when to finalize the profile.
 */
export class CalibrationSession {
  private readonly positions: Array<{ x: number; y: number }> = [];
  private readonly scales: number[] = [];
  private readonly pinchValues: number[] = [];
  private startedAt = 0;

  observe(frame: GestureFrame) {
    if (frame.hands.length === 0) return;
    if (!this.startedAt) this.startedAt = frame.timestamp || performance.now();
    const hand = frame.hands[0];
    const wrist = hand.landmarks[0];
    if (!wrist) return;
    this.positions.push({ x: wrist.x, y: wrist.y });
    this.scales.push(hand.scale ?? palmScale(hand.landmarks));
    this.pinchValues.push(hand.pinchStrength);
    // Keep calibration bounded on low-memory phones while preserving a useful
    // range of motion samples from the most recent interaction.
    if (this.positions.length > 240) this.positions.shift();
    if (this.scales.length > 240) this.scales.shift();
    if (this.pinchValues.length > 240) this.pinchValues.shift();
  }

  get sampleCount() { return this.positions.length; }
  get durationMs() { return this.startedAt ? Math.max(0, performance.now() - this.startedAt) : 0; }

  finalize(now = performance.now()): CalibrationProfile {
    if (!this.positions.length || !this.scales.length) {
      return { ...DEFAULT_CALIBRATION, calibratedAt: now };
    }
    const xs = this.positions.map(p => p.x);
    const ys = this.positions.map(p => p.y);
    const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const scale = clamp(average(this.scales), 0.12, 0.55);
    const center = { x: average(xs), y: average(ys) };
    const radius = {
      x: clamp(Math.max(...xs) - Math.min(...xs), 0.16, 0.8) / 2 + 0.08,
      y: clamp(Math.max(...ys) - Math.min(...ys), 0.16, 0.8) / 2 + 0.08
    };
    const sortedPinch = [...this.pinchValues].sort((a, b) => a - b);
    const lower = sortedPinch[Math.floor(sortedPinch.length * 0.35)] ?? DEFAULT_CALIBRATION.pinchRelease;
    const upper = sortedPinch[Math.floor(sortedPinch.length * 0.65)] ?? DEFAULT_CALIBRATION.pinchEnter;
    // Calibration adjusts the user's margin around the robust observed values,
    // while retaining a floor that prevents accidental activation.
    const pinchEnter = clamp(Math.max(0.54, upper - 0.04), 0.54, 0.78);
    const pinchRelease = clamp(Math.min(0.46, lower + 0.04), 0.28, pinchEnter - 0.08);
    return {
      handScale: scale,
      center,
      radius,
      pinchEnter,
      pinchRelease,
      motionScale: clamp(scale / DEFAULT_CALIBRATION.handScale, 0.72, 1.65),
      samples: this.positions.length,
      calibratedAt: now
    };
  }
}
