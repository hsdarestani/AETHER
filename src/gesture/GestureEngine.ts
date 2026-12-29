import { FilesetResolver, HandLandmarker, type HandLandmarkerResult } from '@mediapipe/tasks-vision';
import type { GestureFrame, Point3D, TrackedHand } from '../types';
import { fingerExtended, isFist, isOpenPalm, normalizedVelocity, pinchStrength, wristRotation } from './landmarks';

type Listener = (frame: GestureFrame) => void;

interface PreviousHand { point: Point3D; timestamp: number; }

export class GestureEngine {
  private landmarker: HandLandmarker | null = null;
  private previous = new Map<string, PreviousHand>();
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
        this.emit(result, now);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  stop() { this.running = false; this.previous.clear(); }

  private emit(result: HandLandmarkerResult, now: number) {
    const delta = now - this.lastFrameAt;
    const hands: TrackedHand[] = result.landmarks.map((landmarks, i) => {
      const points = landmarks as Point3D[];
      const handedness = result.handednesses[i]?.[0]?.displayName === 'Left' ? 'Left' : result.handednesses[i]?.[0]?.displayName === 'Right' ? 'Right' : 'Unknown';
      const key = `${handedness}-${i}`;
      const current = points[0];
      const previous = this.previous.get(key);
      const velocity = normalizedVelocity(current, previous?.point, now - (previous?.timestamp ?? now));
      this.previous.set(key, { point: current, timestamp: now });
      const pinch = pinchStrength(points);
      return {
        landmarks: points,
        handedness,
        confidence: result.handednesses[i]?.[0]?.score ?? 0,
        timestamp: now,
        velocity,
        pinch: pinch > 0.72,
        pinchStrength: pinch,
        openPalm: isOpenPalm(points),
        fist: isFist(points),
        indexExtended: fingerExtended(points, 8, 6),
        wristRotation: wristRotation(points)
      };
    });
    const frame: GestureFrame = { hands, timestamp: now, fps: delta > 0 ? 1000 / delta : 0, inputLatencyMs: Math.max(0, performance.now() - now), modelReady: this.modelReady, error: this.error };
    this.lastFrameAt = now;
    this.listeners.forEach(listener => listener(frame));
  }
}
