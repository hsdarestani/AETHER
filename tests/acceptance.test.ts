import { describe, expect, it } from 'vitest';
import { AudioEngine } from '../src/audio/AudioEngine';
import { GestureEngine } from '../src/gesture/GestureEngine';
import { CalibrationSession } from '../src/gesture/calibration';
import { detectDownwardAirTap, detectSwipe, type MotionSample } from '../src/gesture/landmarks';
import { drumZoneAt, pianoKeyAt, segmentSegmentDistance, synthZoneAt } from '../src/instruments/geometry';
import type { GestureFrame, Point3D, TrackedHand } from '../src/types';

const sample = (x: number, y: number, timestamp: number): MotionSample => ({ point: { x, y, z: 0 }, timestamp });
function hand(x: number, y: number, options: Partial<TrackedHand> = {}): TrackedHand {
  const landmarks: Point3D[] = Array.from({ length: 21 }, () => ({ x, y, z: 0 }));
  landmarks[0] = { x, y, z: 0 }; landmarks[5] = { x: x - .05, y: y - .08, z: 0 }; landmarks[9] = { x, y: y - .1, z: 0 }; landmarks[17] = { x: x + .05, y: y - .08, z: 0 };
  return { landmarks, handedness: 'Right', confidence: 1, timestamp: 0, velocity: { x: 0, y: 0, z: 0 }, indexVelocity: { x: 0, y: 0, z: 0 }, pinch: false, pinchStrength: 0, openPalm: false, fist: false, indexExtended: true, wristRotation: 0, ...options };
}
function frame(timestamp: number, hands: TrackedHand[]): GestureFrame { return { hands, timestamp, fps: 30, inputLatencyMs: 0, modelReady: true }; }

describe('functional recovery acceptance contracts', () => {
  it('keeps gesture timing stable across 15, 30 and 60 FPS trajectories', () => {
    for (const interval of [66, 33, 16]) {
      const points = Array.from({ length: 5 }, (_, i) => sample(.4, .3 + i * .025, i * interval));
      const now = points.at(-1)!.timestamp;
      expect(detectDownwardAirTap(points, now, true, Number.NEGATIVE_INFINITY, .3)).toBe(true);
    }
  });

  it('rejects noise and slow drift as musical events', () => {
    const noise = [sample(.4, .3, 0), sample(.402, .302, 70), sample(.399, .301, 140), sample(.401, .303, 210)];
    expect(detectDownwardAirTap(noise, 210, true)).toBe(false);
    expect(detectSwipe(noise, 210)).toBe(false);
    const slow = [sample(.4, .3, 0), sample(.42, .32, 500), sample(.44, .34, 1000)];
    expect(detectSwipe(slow, 1000)).toBe(false);
  });

  it('learns hand scale, comfortable area and pinch margins from real frames', () => {
    const session = new CalibrationSession();
    session.observe(frame(0, [hand(.35, .45, { scale: .18, pinchStrength: .32 })]));
    session.observe(frame(100, [hand(.5, .5, { scale: .24, pinchStrength: .72 })]));
    session.observe(frame(200, [hand(.65, .56, { scale: .27, pinchStrength: .78 })]));
    const profile = session.finalize(250);
    expect(profile.samples).toBe(3);
    expect(profile.handScale).toBeGreaterThan(.17);
    expect(profile.center.x).toBeCloseTo(.5, 1);
    expect(profile.radius.x).toBeGreaterThan(.15);
    expect(profile.pinchEnter).toBeGreaterThanOrEqual(.54);
  });

  it('uses the same visible geometry for piano, drums and synth hit testing', () => {
    expect(pianoKeyAt({ x: 100, y: 700 }, 1000, 1000)).toBeNull();
    expect(pianoKeyAt({ x: 500, y: 800 }, 1000, 1000)).toBe(6);
    const kick = drumZoneAt({ x: 220, y: 720 }, 1000, 1000);
    expect(kick?.id).toBe('kick');
    expect(drumZoneAt({ x: 990, y: 990 }, 1000, 1000)).toBeNull();
    expect(synthZoneAt({ x: 500, y: 500 }, 1000, 1000)).toBe(4);
  });

  it('detects an actual fingertip crossing of a string segment', () => {
    expect(segmentSegmentDistance({ x: 100, y: 120 }, { x: 100, y: 220 }, { x: 40, y: 170 }, { x: 160, y: 170 })).toBe(0);
    expect(segmentSegmentDistance({ x: 100, y: 20 }, { x: 100, y: 60 }, { x: 40, y: 170 }, { x: 160, y: 170 })).toBeGreaterThan(100);
  });

  it('records audio intents and cleans up safely even without a physical AudioContext', () => {
    const audio = new AudioEngine();
    audio.note(60, .8, 'piano');
    expect(audio.lastEvent).toBe('piano:60');
    audio.note(36, .8, 'drums');
    expect(audio.lastEvent).toBe('drums:36');
    audio.sustainNote('hand-1', 64);
    expect(audio.lastEvent).toBe('synth:64');
    expect(() => audio.stopAll()).not.toThrow();
  });
});

it('runs raw landmarks through the same recognizer used by the camera loop', () => {
  const engine = new GestureEngine();
  const makeLandmarks = (tipY: number): Point3D[] => {
    const points = Array.from({ length: 21 }, () => ({ x: .5, y: .5, z: 0 }));
    points[0] = { x: .5, y: .82, z: 0 }; points[5] = { x: .45, y: .68, z: 0 }; points[6] = { x: .5, y: .54, z: 0 }; points[7] = { x: .5, y: .38, z: 0 }; points[8] = { x: .5, y: tipY, z: 0 }; points[9] = { x: .5, y: .62, z: 0 }; points[17] = { x: .56, y: .7, z: 0 }; points[4] = { x: .42, y: .55, z: 0 };
    return points;
  };
  let last = engine.ingestLandmarks([makeLandmarks(.12)], [[{ displayName: 'Right', score: .95 }]], 0);
  const firstId = last.hands[0].id;
  let sawTap = false;
  for (let i = 1; i < 5; i++) { last = engine.ingestLandmarks([makeLandmarks(.12 + i * .025)], [[{ displayName: i === 4 ? 'Unknown' : 'Right', score: .95 }]], i * 40); sawTap ||= Boolean(last.hands[0].airTap); }
  expect(last.hands[0].id).toBe(firstId);
  expect(last.hands[0].indexExtended).toBe(true);
  expect(sawTap).toBe(true);
  expect(last.sequence).toBe(5);
});
