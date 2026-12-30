import { FilesetResolver, HandLandmarker, type HandLandmarkerResult } from '@mediapipe/tasks-vision';
import type { GestureFrame, Point3D, TrackedHand } from '../types';
import {
  detectDownwardAirTap,
  detectSwipe,
  estimateMotion,
  fingerExtended,
  isFist,
  isOpenPalm,
  pinchStrength,
  updatePinchState,
  wristRotation,
  type MotionSample
} from './landmarks';

type Listener = (frame: GestureFrame) => void;

interface HandMotionState {
  samples: MotionSample[];
  velocity: Point3D;
  pinchActive: boolean;
  enterFrames: number;
  releaseFrames: number;
  lastAirTapAt: number;
  lastSwipeAt: number;
  lastSeenAt: number;
}

const initialMotionState = (): HandMotionState => ({
  samples: [],
  velocity: { x: 0, y: 0, z: 0 },
  pinchActive: false,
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
  private error: string | undefined;
  private readonly modelUrl = import.meta.env.VITE_HAND_MODEL_URL || '/models/hand_landmarker.task';
  private readonly wasmBase = import.meta.env.VITE_MEDIAPIPE_WASM_BASE || '/wasm';

  onFrame(listener: Listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  get status() { return { modelReady: this.modelReady, error: this.error }; }

  async initialize() {
    try {
      const vision = await FilesetResolver.forVisionTasks(this.wasmBase);
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: this.modelUrl, delegate: 'GPU' },
        runningMode: 'VIDEO', numHands: 2,
        minHandDetectionConfidence: 0.58,
        minHandPresenceConfidence: 0.58,
        minTrackingConfidence: 0.58
      });
      this.modelReady = true;
      this.error = undefined;
    } catch (error) {
      this.modelReady = false;
      this.error = error instanceof Error ? error.message : 'Unable to initialize the hand model';
      throw error;
    }
  }

  start(video: HTMLVideoElement) {
    if (!this.landmarker) throw new Error('Hand Landmarker is not initialized');
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      const now = performance.now();
      if (video.readyState >= 2 && video.currentTime !== this.lastVideoTime) {
        this.lastVideoTime = video.currentTime;
        const result = this.landmarker!.detectForVideo(video, now);
        this.emit(result, now, video.videoWidth, video.videoHeight);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  stop() { this.running = false; this.previous.clear(); }

  private emit(result: HandLandmarkerResult, now: number, videoWidth: number, videoHeight: number) {
    const delta = now - this.lastFrameAt;
    const hands: TrackedHand[] = result.landmarks.map((landmarks, i) => {
      const points = landmarks as Point3D[];
      const handedness = result.handednesses[i]?.[0]?.displayName === 'Left' ? 'Left' : result.handednesses[i]?.[0]?.displayName === 'Right' ? 'Right' : 'Unknown';
      const key = handedness === 'Unknown' ? `Unknown-${i}` : handedness;
      const stored = this.previous.get(key);
      const prior = stored && now - stored.lastSeenAt <= 350 ? stored : initialMotionState();
      const current = points[0];
      const samples = [
        ...prior.samples.filter(sample => now - sample.timestamp <= 260),
        { point: current, timestamp: now }
      ];
      const motion = estimateMotion(samples, now, 150);
      const alpha = 0.62;
      const velocity = {
        x: prior.velocity.x * (1 - alpha) + motion.velocity.x * alpha,
        y: prior.velocity.y * (1 - alpha) + motion.velocity.y * alpha,
        z: prior.velocity.z * (1 - alpha) + motion.velocity.z * alpha
      };
      const strength = pinchStrength(points);
      const pinchState = updatePinchState(prior, strength);
      const indexIsExtended = fingerExtended(points, 8, 6);
      const airTap = detectDownwardAirTap(samples, now, indexIsExtended, prior.lastAirTapAt);
      const swipe = detectSwipe(samples, now, prior.lastSwipeAt);

      this.previous.set(key, {
        samples,
        velocity,
        ...pinchState,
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
        pinch: pinchState.active,
        pinchStrength: strength,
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
      error: this.error
    };
    this.lastFrameAt = now;
    this.listeners.forEach(listener => listener(frame));
  }
}
