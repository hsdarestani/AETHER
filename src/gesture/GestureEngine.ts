import { FilesetResolver, HandLandmarker, type HandLandmarkerResult } from '@mediapipe/tasks-vision';
import type { CalibrationProfile, GestureFrame, Point3D, TrackedHand } from '../types';
import {
  detectDownwardAirTap,
  detectSwipe,
  estimateMotion,
  fingerExtended,
  handScale,
  isFist,
  isOpenPalm,
  pinchStrength,
  updatePinchStateTimed,
  wristRotation,
  type MotionSample
} from './landmarks';

type Listener = (frame: GestureFrame) => void;

const distanceBetween = (a: Point3D, b: Point3D) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

interface HandMotionState {
  id: string;
  wrist: Point3D;
  samples: MotionSample[];
  indexSamples: MotionSample[];
  velocity: Point3D;
  indexVelocity: Point3D;
  active: boolean;
  enterFrames: number;
  releaseFrames: number;
  lastAirTapAt: number;
  lastSwipeAt: number;
  lastSeenAt: number;
}

const initialMotionState = (): HandMotionState => ({
  id: '',
  wrist: { x: 0, y: 0, z: 0 },
  samples: [],
  indexSamples: [],
  velocity: { x: 0, y: 0, z: 0 },
  indexVelocity: { x: 0, y: 0, z: 0 },
  active: false,
  enterFrames: 0,
  releaseFrames: 0,
  lastAirTapAt: Number.NEGATIVE_INFINITY,
  lastSwipeAt: Number.NEGATIVE_INFINITY,
  lastSeenAt: 0
});

export class GestureEngine {
  private landmarker: HandLandmarker | null = null;
  private previous = new Map<string, HandMotionState>();
  private listeners = new Set<Listener>();
  private lastFrameAt = performance.now();
  private modelReady = false;
  private running = false;
  private lastVideoTime = -1;
  private lastInferenceAt = 0;
  private animationFrame: number | null = null;
  private activeVideo: HTMLVideoElement | null = null;
  private nextHandId = 1;
  private frameSequence = 0;
  private calibration: CalibrationProfile | null = null;
  private targetInferenceMs = 1000 / 30;
  private error: string | undefined;
  private readonly modelUrl = import.meta.env.VITE_HAND_MODEL_URL || '/models/hand_landmarker.task';
  private readonly wasmBase = import.meta.env.VITE_MEDIAPIPE_WASM_BASE || '/wasm';

  onFrame(listener: Listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  get status() { return { modelReady: this.modelReady, error: this.error }; }
  setCalibrationProfile(profile: CalibrationProfile | null) { this.calibration = profile; }
  get calibrationProfile() { return this.calibration; }

  /**
   * Deterministic camera-to-gesture entry point used by prerecorded acceptance
   * tests and the local diagnostic harness. Production frames enter through
   * MediaPipe's VIDEO loop and use the exact same recognizer.
   */
  ingestLandmarks(landmarks: Point3D[][], handednesses: Array<Array<{ displayName?: string; score?: number }>> = [], timestamp = performance.now(), videoWidth = 1280, videoHeight = 720): GestureFrame {
    let output: GestureFrame | undefined;
    const listener = (frame: GestureFrame) => { output = frame; };
    this.listeners.add(listener);
    this.emit({ landmarks, handednesses, worldLandmarks: [], handedness: [] } as unknown as HandLandmarkerResult, timestamp, videoWidth, videoHeight, 0);
    this.listeners.delete(listener);
    return output!;
  }

  async initialize() {
    try {
      const vision = await FilesetResolver.forVisionTasks(this.wasmBase);
      const options = (delegate: 'GPU' | 'CPU') => ({
        baseOptions: { modelAssetPath: this.modelUrl, delegate },
        runningMode: 'VIDEO' as const, numHands: 2,
        minHandDetectionConfidence: 0.58,
        minHandPresenceConfidence: 0.58,
        minTrackingConfidence: 0.58
      });
      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, options('GPU'));
      } catch (gpuError) {
        // Some mobile browsers expose WebGL but cannot run the task reliably.
        // Retry on CPU so initialization remains recoverable and truthful.
        this.landmarker = await HandLandmarker.createFromOptions(vision, options('CPU'));
        this.error = `GPU unavailable, using CPU fallback: ${gpuError instanceof Error ? gpuError.message : 'delegate error'}`;
      }
      this.modelReady = true;
      if (!this.error?.startsWith('GPU unavailable')) this.error = undefined;
    } catch (error) {
      this.modelReady = false;
      this.error = error instanceof Error ? error.message : 'Unable to initialize the hand model';
      throw error;
    }
  }

  start(video: HTMLVideoElement) {
    if (!this.landmarker) throw new Error('Hand Landmarker is not initialized');
    if (this.running && this.activeVideo === video) return;
    if (this.running) this.stop();
    this.running = true;
    this.activeVideo = video;
    const mobile = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 760px)').matches;
    this.targetInferenceMs = 1000 / (mobile ? 24 : 30);
    const loop = () => {
      if (!this.running || this.activeVideo !== video) return;
      const now = performance.now();
      if (video.readyState >= 2 && video.currentTime !== this.lastVideoTime && now - this.lastInferenceAt >= this.targetInferenceMs) {
        this.lastVideoTime = video.currentTime;
        this.lastInferenceAt = now;
        const started = performance.now();
        try {
          const result = this.landmarker!.detectForVideo(video, now);
          this.emit(result, now, video.videoWidth, video.videoHeight, performance.now() - started);
        } catch (error) {
          this.error = error instanceof Error ? error.message : 'Hand tracking failed for this frame';
          this.emit({ landmarks: [], handednesses: [], worldLandmarks: [], handedness: [] } as HandLandmarkerResult, now, video.videoWidth, video.videoHeight, performance.now() - started);
        }
      }
      this.animationFrame = requestAnimationFrame(loop);
    };
    this.animationFrame = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    this.activeVideo = null;
    if (this.animationFrame !== null && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(this.animationFrame);
    this.animationFrame = null;
    this.previous.clear();
    this.lastVideoTime = -1;
  }

  private assignHandIds(result: HandLandmarkerResult, now: number): string[] {
    const used = new Set<string>();
    const identities = [...this.previous.values()].filter(state => now - state.lastSeenAt <= 420);
    return result.landmarks.map((landmarks, index) => {
      const handedness = result.handednesses[index]?.[0]?.displayName;
      const wrist = landmarks[0] as Point3D;
      let candidate = identities
        .filter(state => !used.has(state.id) && (handedness === undefined || handedness === 'Unknown' || state.id.endsWith(`-${handedness}`) || state.id.includes('unknown')))
        .sort((a, b) => distanceBetween(a.wrist, wrist) - distanceBetween(b.wrist, wrist))[0];
      if (!candidate || distanceBetween(candidate.wrist, wrist) > 0.24) {
        const suffix = handedness === 'Left' || handedness === 'Right' ? handedness : 'unknown';
        candidate = { ...initialMotionState(), id: `hand-${this.nextHandId++}-${suffix}` };
      }
      used.add(candidate.id);
      return candidate.id;
    });
  }

  private emit(result: HandLandmarkerResult, now: number, videoWidth: number, videoHeight: number, inferenceLatencyMs = 0) {
    const delta = now - this.lastFrameAt;
    const ids = this.assignHandIds(result, now);
    const hands: TrackedHand[] = result.landmarks.map((landmarks, i) => {
      const points = landmarks as Point3D[];
      const handedness = result.handednesses[i]?.[0]?.displayName === 'Left' ? 'Left' : result.handednesses[i]?.[0]?.displayName === 'Right' ? 'Right' : 'Unknown';
      const key = ids[i];
      const stored = this.previous.get(key);
      const prior = stored && now - stored.lastSeenAt <= 350 ? stored : initialMotionState();
      const current = points[0];
      const indexTip = points[8];
      const samples = [
        ...prior.samples.filter(sample => now - sample.timestamp <= 260),
        { point: current, timestamp: now }
      ];
      const indexSamples = [
        ...prior.indexSamples.filter(sample => now - sample.timestamp <= 320),
        { point: indexTip, timestamp: now }
      ];
      const motion = estimateMotion(samples, now, 150);
      const indexMotion = estimateMotion(indexSamples, now, 160);
      const alpha = 0.62;
      const velocity = {
        x: prior.velocity.x * (1 - alpha) + motion.velocity.x * alpha,
        y: prior.velocity.y * (1 - alpha) + motion.velocity.y * alpha,
        z: prior.velocity.z * (1 - alpha) + motion.velocity.z * alpha
      };
      const indexVelocity = {
        x: prior.indexVelocity.x * (1 - alpha) + indexMotion.velocity.x * alpha,
        y: prior.indexVelocity.y * (1 - alpha) + indexMotion.velocity.y * alpha,
        z: prior.indexVelocity.z * (1 - alpha) + indexMotion.velocity.z * alpha
      };
      const scale = handScale(points);
      const strength = pinchStrength(points);
      const pinchState = updatePinchStateTimed(
        prior,
        strength,
        now,
        this.calibration?.pinchEnter ?? 0.58,
        this.calibration?.pinchRelease ?? 0.42,
        58
      );
      const indexIsExtended = fingerExtended(points, 8, 6);
      // Air Tap follows the index fingertip, not the wrist: a wrist can remain still while the finger moves through the interaction zone.
      const sensitivity = this.calibration?.motionScale ?? 1;
      const airTap = detectDownwardAirTap(indexSamples, now, indexIsExtended, prior.lastAirTapAt, scale, sensitivity);
      const swipe = detectSwipe(samples, now, prior.lastSwipeAt, scale, sensitivity);
      const latch = {
        active: pinchState.active,
        enterFrames: pinchState.enterFrames,
        releaseFrames: pinchState.releaseFrames,
        enterSince: pinchState.enterSince,
        releaseSince: pinchState.releaseSince
      };

      this.previous.set(key, {
        id: key,
        wrist: current,
        samples,
        indexSamples,
        velocity,
        indexVelocity,
        ...latch,
        lastAirTapAt: airTap ? now : prior.lastAirTapAt,
        lastSwipeAt: swipe ? now : prior.lastSwipeAt,
        lastSeenAt: now
      });

      return {
        landmarks: points,
        handedness,
        confidence: result.handednesses[i]?.[0]?.score ?? 0,
        timestamp: now,
        velocity,
        indexVelocity,
        pinch: pinchState.active,
        pinchStrength: strength,
        id: key,
        scale,
        openPalm: isOpenPalm(points),
        fist: isFist(points),
        indexExtended: indexIsExtended,
        airTap,
        swipe,
        wristRotation: wristRotation(points)
      };
    });

    const frame: GestureFrame = {
      hands,
      timestamp: now,
      fps: delta > 0 ? 1000 / delta : 0,
      inputLatencyMs: Math.max(0, performance.now() - now),
      modelReady: this.modelReady,
      videoWidth,
      videoHeight,
      error: this.error,
      sequence: ++this.frameSequence,
      inferenceLatencyMs
    };
    this.lastFrameAt = now;
    this.listeners.forEach(listener => listener(frame));
  }
}
