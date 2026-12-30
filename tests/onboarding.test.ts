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
    indexVelocity: { x: 0, y: 0, z: 0 },
    pinch: false,
    pinchStrength: 0,
    openPalm: false,
    fist: false,
    indexExtended: false,
    wristRotation: 0,
    airTap: false,
    swipe: false,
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
  makeFrame(makeHand({ swipe: true, velocity: { x: 0.6, y: 0, z: 0 } })),
  makeFrame(makeHand({ fist: true })),
  makeFrame(makeHand({ openPalm: true })),
  makeFrame(makeHand({ wristX: 0.3 }), makeHand({ wristX: 0.55, handedness: 'Left' })),
  makeFrame(makeHand({ wristRotation: 0.4 })),
  makeFrame(makeHand({ airTap: true, velocity: { x: 0, y: 0, z: 0 }, indexVelocity: { x: 0, y: 0.6, z: 0 }, indexExtended: true }))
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

    const bounds: InstrumentSelectionBounds = { left:20, top:300, width:350, height:300, columns:2, viewportWidth:390, viewportHeight:844 };
    // This camera point maps to the centre of the first mobile card after the mirrored 16:9 crop.
    const handX = 1 - ((107.5 + 555) / 1500);
    const handY = 375 / 844;
    let selection = createInitialInstrumentSelectionProgress();
    const sample = makeFrame(makeHand({ pinch:true, indexX:handX, indexY:handY }));
    sample.videoWidth = 1280;
    sample.videoHeight = 720;
    selection = advanceInstrumentSelection(selection,sample,2000,bounds).progress;
    expect(selection.hoveredIndex).toBe(0);
    expect(selection.dwellStartedAt).toBe(2000);
    expect(advanceInstrumentSelection(selection,sample,2100,bounds).selected).toBeUndefined();
    const completed = advanceInstrumentSelection(selection,sample,2220,bounds);
    expect(completed.selected).toBe('strings');
    expect(completed.progress.dwellStartedAt).toBeNull();
    expect(completed.progress.lastSelectedAt).toBe(2220);
  });

  it('maps all six mobile cards in a two-column, three-row grid', () => {
    const bounds: InstrumentSelectionBounds = { left:20, top:300, width:350, height:300, columns:2, viewportWidth:390, viewportHeight:844 };
    const handX = 1 - ((282.5 + 555) / 1500);
    const handY = 550 / 844;
    const sample = makeFrame(makeHand({ pinch:true, indexX:handX, indexY:handY }));
    sample.videoWidth = 1280;
    sample.videoHeight = 720;
    let selection = createInitialInstrumentSelectionProgress();
    selection = advanceInstrumentSelection(selection,sample,2000,bounds).progress;
    expect(selection.hoveredIndex).toBe(5);
    expect(advanceInstrumentSelection(selection,sample,2220,bounds).selected).toBe('conductor');
  });

  it('requires a pinch hold inside the actual card grid before selecting', () => {
    const bounds: InstrumentSelectionBounds = { left:20, top:300, width:350, height:300, columns:2, viewportWidth:390, viewportHeight:844 };
    const sample = makeFrame(makeHand({ pinch:false, indexX:.95, indexY:.2 }));
    let selection = createInitialInstrumentSelectionProgress();
    for (let time = 2000; time < 2400; time += 40) {
      const result = advanceInstrumentSelection(selection,sample,time,bounds);
      selection = result.progress;
      expect(result.selected).toBeUndefined();
    }
    expect(selection.dwellStartedAt).toBeNull();
  });
});
