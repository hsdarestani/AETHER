import { describe, expect, it } from 'vitest';
import {
  clamp,
  detectDownwardAirTap,
  detectSwipe,
  distance,
  estimateMotion,
  fingerExtended,
  normalizedVelocity,
  pinchStrength,
  updatePinchState,
  type MotionSample
} from '../src/gesture/landmarks';
import { canvasPoint } from '../src/instruments/geometry';

const hand = (thumbIndexDistance: number) => {
  const points = Array.from({ length: 21 }, () => ({ x: 0.1, y: 0.2, z: 0 }));
  points[0] = { x: 0, y: 0.8, z: 0 };
  points[12] = { x: 0, y: 0.1, z: 0 };
  points[4] = { x: thumbIndexDistance, y: 0.2, z: 0 };
  points[8] = { x: 0, y: 0.2, z: 0 };
  return points;
};

const motionSamples = (points: Array<{x:number;y:number}>, interval = 40): MotionSample[] =>
  points.map((point, index) => ({ point: { ...point, z: 0 }, timestamp: index * interval }));

describe('gesture mathematics and stable gesture events', () => {
  it('clamps a value to a stable range', () => {
    expect(clamp(2, 0, 1)).toBe(1);
    expect(clamp(-1, 0, 1)).toBe(0);
  });

  it('computes Euclidean distance', () => {
    expect(distance({x:0,y:0,z:0},{x:3,y:4,z:0})).toBe(5);
  });

  it('normalizes velocity by elapsed time', () => {
    expect(normalizedVelocity({x:.5,y:0,z:0},{x:0,y:0,z:0},500).x).toBe(1);
  });

  it('recognizes a straight index finger from its joint angle, not only wrist distance', () => {
    const points = Array.from({length:21}, () => ({x:0,y:0,z:0}));
    points[0]={x:0,y:.95,z:0};
    points[5]={x:0,y:.72,z:0};
    points[6]={x:0,y:.52,z:0};
    points[7]={x:0,y:.31,z:0};
    points[8]={x:0,y:.1,z:0};
    expect(fingerExtended(points,8,6)).toBe(true);

    points[8]={x:.2,y:.5,z:0};
    expect(fingerExtended(points,8,6)).toBe(false);
  });

  it('increases pinch strength as thumb and index approach', () => {
    expect(pinchStrength(hand(.02))).toBeGreaterThan(pinchStrength(hand(.18)));
  });

  it('uses hysteresis so a pinch does not flicker on borderline frames', () => {
    let state = { active:false, enterFrames:0, releaseFrames:0 };
    state = updatePinchState(state,.7);
    expect(state.active).toBe(false);
    state = updatePinchState(state,.7);
    expect(state.active).toBe(true);
    state = updatePinchState(state,.5);
    expect(state.active).toBe(true);
    state = updatePinchState(state,.3);
    expect(state.active).toBe(true);
    state = updatePinchState(state,.3);
    expect(state.active).toBe(false);
  });

  it('estimates movement over a time window instead of one frame', () => {
    const samples = motionSamples([{x:.4,y:.3},{x:.4,y:.32},{x:.41,y:.35},{x:.41,y:.38},{x:.42,y:.42}]);
    const motion = estimateMotion(samples,160,150);
    expect(motion.durationMs).toBeGreaterThanOrEqual(100);
    expect(motion.velocity.y).toBeGreaterThan(.25);
  });

  it('detects an air tap from a short downward trajectory with an extended index', () => {
    const samples = motionSamples([{x:.4,y:.3},{x:.4,y:.315},{x:.405,y:.335},{x:.405,y:.36},{x:.41,y:.39}]);
    expect(detectDownwardAirTap(samples,160,true)).toBe(true);
    expect(detectDownwardAirTap(samples,160,false)).toBe(false);
    expect(detectDownwardAirTap(samples,300,true,200)).toBe(false);
  });

  it('detects a tap from the index fingertip even when the wrist stays still', () => {
    const wristSamples = motionSamples([
      {x:.45,y:.55},{x:.45,y:.55},{x:.45,y:.55},{x:.45,y:.55},{x:.45,y:.55}
    ]);
    const indexTipSamples = motionSamples([
      {x:.45,y:.25},{x:.45,y:.27},{x:.46,y:.31},{x:.46,y:.36},{x:.46,y:.41}
    ]);
    expect(detectDownwardAirTap(wristSamples,160,true)).toBe(false);
    expect(detectDownwardAirTap(indexTipSamples,160,true)).toBe(true);
  });

  it('does not classify a stationary hand as an air tap or swipe', () => {
    const samples = motionSamples([{x:.4,y:.3},{x:.4,y:.3},{x:.4,y:.3},{x:.4,y:.3},{x:.4,y:.3}]);
    expect(detectDownwardAirTap(samples,160,true)).toBe(false);
    expect(detectSwipe(samples,160)).toBe(false);
  });

  it('detects a swipe from a multi-frame trajectory', () => {
    const samples = motionSamples([{x:.2,y:.3},{x:.23,y:.3},{x:.27,y:.31},{x:.31,y:.31},{x:.36,y:.32}]);
    expect(detectSwipe(samples,160)).toBe(true);
    expect(detectSwipe(samples,200,100)).toBe(false);
  });

  it('maps mirrored landmarks through the same object-fit cover crop as the camera', () => {
    const center = canvasPoint({x:.5,y:.5,z:0},390,844,true,1280,720);
    expect(center.x).toBeCloseTo(195,0);
    expect(center.y).toBeCloseTo(422,0);

    const uncropped = canvasPoint({x:.5,y:.5,z:0},390,844,true);
    expect(uncropped.x).toBeCloseTo(195,0);
    expect(uncropped.y).toBeCloseTo(422,0);
  });
});
