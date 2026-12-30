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
  getNextOnboardingStage
} from '../src/onboarding';

type HandOptions = Partial<Omit<TrackedHand, 'landmarks'>> & {
  wristX?: number;
  wristY?: number;
  indexX?: number;
  indexY?: number;
};

function makeHand(options: HandOptions = {}): TrackedHand {
  const {
    wristX = 0.4,
    wristY = 0.5,
    indexX = 0.45,
    indexY = 0.35,
    ...tracked
  } = options;
  const landmarks: Point3D[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  landmarks[0] = { x: wristX, y: wristY, z: 0 };
  landmarks[8] = { x: indexX, y: indexY, z: 0 };

  return {
    landmarks,
    handedness: 'Right',
    confidence: 1,
    timestamp: 0,
    velocity: { x: 0, y: 0, z: 0 },
    pinch: false,
    pinchStrength: 0,
    openPalm: false,
    fist: false,
    indexExtended: false,
    wristRotation: 0,
    ...tracked
  };
}

const makeFrame = (...hands: TrackedHand[]): GestureFrame => ({
  hands,
  timestamp: 0,
  fps: 30,
  inputLatencyMs: 0,
  modelReady: true
});

const calibrationFrames = [
  makeFrame(makeHand()),
  makeFrame(makeHand({ wristX: 0.2 }), makeHand({ wristX: 0.7, handedness: 'Left' })),
  makeFrame(makeHand({ openPalm: true })),
  makeFrame(makeHand({ fist: true })),
  makeFrame(makeHand({ pinch: true })),
  makeFrame(makeHand({ wristX: 0.2 }), makeHand({ wristX: 0.5, handedness: 'Left' }))
];

const academyFrames = [
  makeFrame(makeHand({ pinch: true })),
  makeFrame(makeHand()),
  makeFrame(makeHand({ velocity: { x: 0.6, y: 0, z: 0 } })),
  makeFrame(makeHand({ fist: true })),
  makeFrame(makeHand({ openPalm: true })),
  makeFrame(makeHand({ wristX: 0.3 }), makeHand({ wristX: 0.55, handedness: 'Left' })),
  makeFrame(makeHand({ wristRotation: 0.4 })),
  makeFrame(makeHand({ velocity: { x: 0, y: 0.6, z: 0 }, indexExtended: true }))
];

describe('AETHER onboarding state machine', () => {
  it('keeps every displayed calibration instruction paired with one real gesture condition', () => {
    expect(calibrationSteps).toHaveLength(6);
    expect(calibrationSteps.every(step => step.title && step.instruction && step.faTitle && step.faInstruction)).toBe(true);

    let progress = createInitialOnboardingProgress();
    calibrationFrames.forEach((sample, index) => {
      progress = advanceOnboarding(progress, sample);
      expect(progress.calibrationStep).toBe(index + 1);
    });
    expect(getNextOnboardingStage(progress)).toBe('academy');
  });

  it('does not count a missing hand as a released pinch', () => {
    const release = { stage: 'academy' as const, calibrationStep: 6, academyStep: 1 };
    expect(academySteps[1].matches(makeFrame())).toBe(false);
    expect(advanceOnboarding(release, makeFrame())).toBe(release);
  });

  it('advances all eight academy gestures and reaches the selector exactly once', () => {
    expect(academySteps).toHaveLength(8);
    expect(academySteps.every(step => step.title && step.instruction && step.faTitle && step.faInstruction)).toBe(true);

    let progress = { stage: 'academy' as const, calibrationStep: 6, academyStep: 0 };
    academyFrames.forEach((sample, index) => {
      progress = advanceOnboarding(progress, sample) as typeof progress;
      expect(progress.academyStep).toBe(index + 1);
    });

    expect(getNextOnboardingStage(progress)).toBe('selector');
    const selector = enterNextOnboardingStage(progress);
    expect(selector.stage).toBe('selector');
    expect(getNextOnboardingStage(selector)).toBeNull();
    expect(advanceOnboarding(selector, academyFrames[0])).toBe(selector);
  });

  it('consumes the final calibration and academy gesture once without requiring a second frame', () => {
    const calibration = { stage: 'calibration' as const, calibrationStep: 5, academyStep: 0 };
    const completedCalibration = advanceOnboarding(calibration, calibrationFrames[5]);
    expect(completedCalibration.calibrationStep).toBe(6);
    expect(advanceOnboarding(completedCalibration, calibrationFrames[5])).toBe(completedCalibration);
    expect(getNextOnboardingStage(completedCalibration)).toBe('academy');
    expect(enterNextOnboardingStage(completedCalibration).stage).toBe('academy');

    const academy = { stage: 'academy' as const, calibrationStep: 6, academyStep: 7 };
    const completedAcademy = advanceOnboarding(academy, academyFrames[7]);
    expect(completedAcademy.academyStep).toBe(8);
    expect(advanceOnboarding(completedAcademy, academyFrames[7])).toBe(completedAcademy);
    expect(getNextOnboardingStage(completedAcademy)).toBe('selector');
    expect(enterNextOnboardingStage(completedAcademy).stage).toBe('selector');
  });

  it('completes the full gesture journey through pinch-and-hold instrument selection', () => {
    let progress = createInitialOnboardingProgress();
    calibrationFrames.forEach(sample => { progress = advanceOnboarding(progress, sample); });
    progress = enterNextOnboardingStage(progress);
    expect(progress.stage).toBe('academy');

    academyFrames.forEach(sample => { progress = advanceOnboarding(progress, sample); });
    progress = enterNextOnboardingStage(progress);
    expect(progress.stage).toBe('selector');

    let selection = createInitialInstrumentSelectionProgress();
    let selected: string | undefined;
    for (let frame = 0; frame < 9; frame += 1) {
      const result = advanceInstrumentSelection(
        selection,
        makeFrame(makeHand({ pinch: true, indexX: 0.95, indexY: 0.2 })),
        2000 + frame * 16
      );
      selection = result.progress;
      selected = result.selected ?? selected;
    }

    expect(selected).toBe('strings');
    expect(selection.dwellFrames).toBe(0);
    expect(selection.lastSelectedAt).toBeGreaterThan(0);
  });

  it('requires a pinch hold on the same instrument before selecting', () => {
    let selection = createInitialInstrumentSelectionProgress();
    for (let frame = 0; frame < 8; frame += 1) {
      const result = advanceInstrumentSelection(
        selection,
        makeFrame(makeHand({ pinch: false, indexX: 0.95, indexY: 0.2 })),
        2000 + frame * 16
      );
      selection = result.progress;
      expect(result.selected).toBeUndefined();
    }
    expect(selection.dwellFrames).toBe(0);
  });
});
