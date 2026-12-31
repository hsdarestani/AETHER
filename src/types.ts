export type Language = 'en' | 'fa';
export type AppStage = 'entry' | 'calibration' | 'academy' | 'selector' | 'performance';
export type InstrumentId = 'strings' | 'piano' | 'drums' | 'theremin' | 'synth' | 'conductor';

export interface Point3D { x: number; y: number; z: number }
export interface HandSample {
  landmarks: Point3D[];
  handedness: 'Left' | 'Right' | 'Unknown';
  confidence: number;
  timestamp: number;
}
export interface TrackedHand extends HandSample {
  /** Stable identity assigned by the tracker. It survives brief occlusion and handedness jitter. */
  id?: string;
  /** Scale of the visible palm in normalized camera coordinates. */
  scale?: number;
  /** Wrist/palm motion, used for whole-hand swipes and spatial control. */
  velocity: Point3D;
  /** Index fingertip motion, used for taps and percussive actions. */
  indexVelocity: Point3D;
  pinch: boolean;
  pinchStrength: number;
  openPalm: boolean;
  fist: boolean;
  indexExtended: boolean;
  /** One-frame pulse emitted after a stable downward index-finger trajectory. */
  airTap?: boolean;
  /** One-frame pulse emitted after a stable short swipe trajectory. */
  swipe?: boolean;
  wristRotation: number;
}
export interface GestureFrame {
  hands: TrackedHand[];
  timestamp: number;
  fps: number;
  inputLatencyMs: number;
  modelReady: boolean;
  /** Source video dimensions, used to align the mirrored overlay with object-fit: cover. */
  videoWidth?: number;
  videoHeight?: number;
  error?: string;
  /** Monotonic frame sequence. Consumers can process transient pulses without relying on React renders. */
  sequence?: number;
  /** Time spent in MediaPipe inference for this frame. */
  inferenceLatencyMs?: number;
}
export interface CalibrationState {
  step: number;
  complete: boolean;
}

export interface CalibrationProfile {
  handScale: number;
  center: { x: number; y: number };
  radius: { x: number; y: number };
  pinchEnter: number;
  pinchRelease: number;
  motionScale: number;
  samples: number;
  calibratedAt: number;
}
export interface InstrumentDefinition {
  id: InstrumentId;
  number: string;
  name: string;
  faName: string;
  description: string;
  hint: string;
  accent: string;
}
