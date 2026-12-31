import { describe, expect, it } from 'vitest';
import type { GestureFrame, Point3D, TrackedHand } from '../src/types';
import {
  academySteps,
  advanceInstrumentSelection,
  advanceOnboarding,
  calibrationSteps,
  createInitialInstrumentSelectionProgress,
  createInitialOnboardingProgress,
  enterNextOnboardingStage,
  getNextOnboardingStage,
  type InstrumentSelectionBounds
} from '../src/onboarding';

type HandOptions = Partial<Omit<TrackedHand, 'landmarks'>> & { wristX?: number; wristY?: number; indexX?: number; indexY?: number };
function makeHand(options: HandOptions = {}): TrackedHand {
  const { wristX = .4, wristY = .5, indexX = .45, indexY = .35, ...tracked } = options;
  const landmarks: Point3D[] = Array.from({ length: 21 }, () => ({ x: .5, y: .5, z: 0 }));
  landmarks[0] = { x: wristX, y: wristY, z: 0 }; landmarks[8] = { x: indexX, y: indexY, z: 0 };
  return { landmarks, handedness: 'Right', confidence: 1, timestamp: 0, velocity: { x: 0, y: 0, z: 0 }, indexVelocity: { x: 0, y: 0, z: 0 }, pinch: false, pinchStrength: 0, openPalm: false, fist: false, indexExtended: false, wristRotation: 0, airTap: false, swipe: false, ...tracked };
}
function makeFrame(timestamp: number, ...hands: TrackedHand[]): GestureFrame { return { hands, timestamp, fps: 30, inputLatencyMs: 0, modelReady: true }; }

const calibrationFrames = [
  makeFrame(0, makeHand()), makeFrame(220, makeHand()),
  makeFrame(260, makeHand({ openPalm: true })), makeFrame(540, makeHand({ openPalm: true })),
  makeFrame(600, makeHand({ pinch: true })), makeFrame(700, makeHand({ pinch: true })),
  makeFrame(760, makeHand({ airTap: true, indexExtended: true }))
];

describe('AETHER onboarding and camera selection', () => {
  it('uses a short genuine calibration with visible demonstrations', () => {
    expect(calibrationSteps).toHaveLength(4);
    expect(calibrationSteps.every(step => step.title && step.instruction && step.faTitle && step.faInstruction)).toBe(true);
    let progress = createInitialOnboardingProgress();
    calibrationFrames.forEach(sample => { progress = advanceOnboarding(progress, sample, sample.timestamp); });
    expect(progress.calibrationStep).toBe(4);
    expect(getNextOnboardingStage(progress)).toBe('selector');
    expect(enterNextOnboardingStage(progress).stage).toBe('selector');
  });

  it('does not pass a step from a missing hand or a single unstable frame', () => {
    let progress = createInitialOnboardingProgress();
    const empty = makeFrame(0);
    expect(advanceOnboarding(progress, empty, 0)).toBe(progress);
    progress = advanceOnboarding(progress, makeFrame(10, makeHand()), 10);
    expect(progress.calibrationStep).toBe(0);
    progress = advanceOnboarding(progress, makeFrame(200, makeHand()), 200);
    expect(progress.calibrationStep).toBe(1);
  });

  it('keeps Gesture Academy optional and returns to the selector after training', () => {
    let progress = { stage: 'academy' as const, calibrationStep: 4, academyStep: 0, candidateSince: null };
    const pinch = makeFrame(0, makeHand({ pinch: true }));
    progress = advanceOnboarding(progress, pinch, 0);
    progress = advanceOnboarding(progress, makeFrame(130, makeHand({ pinch: true })), 130);
    expect(progress.academyStep).toBe(1);
    progress = advanceOnboarding(progress, makeFrame(140, makeHand()), 140);
    progress = advanceOnboarding(progress, makeFrame(280, makeHand()), 280);
    expect(progress.academyStep).toBe(2);
    progress = advanceOnboarding(progress, makeFrame(300, makeHand({ swipe: true })), 300);
    expect(progress.academyStep).toBe(3);
    expect(academySteps).toHaveLength(8);
  });

  it('maps every mobile card using the visible DOM rectangle and mirrored crop', () => {
    const bounds: InstrumentSelectionBounds = { left: 20, top: 300, width: 350, height: 300, columns: 2, viewportWidth: 390, viewportHeight: 844 };
    const handX = 1 - ((282.5 + 555) / 1500);
    const handY = 550 / 844;
    const sample = makeFrame(2000, makeHand({ pinch: true, indexX: handX, indexY: handY }));
    sample.videoWidth = 1280; sample.videoHeight = 720;
    let selection = createInitialInstrumentSelectionProgress();
    selection = advanceInstrumentSelection(selection, sample, 2000, bounds).progress;
    expect(selection.hoveredIndex).toBe(5);
    expect(advanceInstrumentSelection(selection, sample, 2220, bounds).selected).toBe('conductor');
  });

  it('requires pinch dwell inside a card and never selects from an outside pointer', () => {
    const bounds: InstrumentSelectionBounds = { left: 20, top: 300, width: 350, height: 300, columns: 2, viewportWidth: 390, viewportHeight: 844 };
    const sample = makeFrame(2000, makeHand({ pinch: true, indexX: .95, indexY: .2 }));
    sample.videoWidth = 1280; sample.videoHeight = 720;
    let selection = createInitialInstrumentSelectionProgress();
    for (let time = 2000; time < 2500; time += 40) {
      const result = advanceInstrumentSelection(selection, sample, time, bounds);
      selection = result.progress;
      expect(result.selected).toBeUndefined();
    }
    expect(selection.dwellStartedAt).toBeNull();
  });
});
